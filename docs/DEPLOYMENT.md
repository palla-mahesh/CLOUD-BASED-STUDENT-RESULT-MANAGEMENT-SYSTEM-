# CloudCampus — Cloud Deployment Guide

> Production deployment specification for AWS (ECS Fargate, RDS PostgreSQL, S3, CloudFront).

---

## 1. Cloud Architecture Overview

CloudCampus is designed to run in a highly available, multi-AZ configuration on Amazon Web Services (AWS):

```
                        ┌───────────────────────────────┐
                        │      AWS Route 53 (DNS)       │
                        └───────────────┬───────────────┘
                                        │
                        ┌───────────────▼───────────────┐
                        │        AWS CloudFront         │
                        │    (Global Edge CDN + SSL)    │
                        └───────┬───────────────┬───────┘
                                │               │
          Static React Assets   ▼               ▼   API Traffic
      ┌───────────────────────────┐   ┌───────────────────────────┐
      │       Amazon S3           │   │  Application Load Balancer│
      │    Frontend Hosting       │   │        (Public ALB)       │
      └───────────────────────────┘   └─────────────┬─────────────┘
                                                    │
                                      ┌─────────────▼─────────────┐
                                      │   AWS ECS Fargate Cluster │
                                      │   FastAPI Backend Tasks   │
                                      └───────┬─────────────┬─────┘
                                              │             │
                        ┌─────────────────────┴──┐       ┌──┴────────────────────┐
                        ▼                        ▼       ▼                       ▼
            ┌───────────────────────┐ ┌────────────────────┐ ┌───────────────────┐
            │   Amazon RDS Multi-AZ │ │    Amazon ElastiCache│ │     Amazon S3     │
            │   PostgreSQL Engine   │ │     (Redis 7 Cache)│ │  Document Storage │
            └───────────────────────┘ └────────────────────┘ └───────────────────┘
```

---

## 2. Infrastructure Deployment Steps

### Step 1: Deploy CloudFormation Stack
```bash
aws cloudformation create-stack \
  --stack-name cloudcampus-production \
  --template-body file://infrastructure/aws/cloudformation.yaml \
  --parameters \
      ParameterKey=Environment,ParameterValue=production \
      ParameterKey=DbUsername,ParameterValue=cloudcampus_admin \
      ParameterKey=DbPassword,ParameterValue=SuperSecretProdPwd123! \
  --capabilities CAPABILITY_IAM
```

### Step 2: Push Backend Docker Image to ECR
```bash
# Authenticate with Amazon ECR
aws ecr get-login-password --region us-east-1 | docker login --username AWS --password-stdin <ACCOUNT_ID>.dkr.ecr.us-east-1.amazonaws.com

# Build and push
docker build -t cloudcampus-backend ./backend
docker tag cloudcampus-backend:latest <ACCOUNT_ID>.dkr.ecr.us-east-1.amazonaws.com/cloudcampus-backend:latest
docker push <ACCOUNT_ID>.dkr.ecr.us-east-1.amazonaws.com/cloudcampus-backend:latest
```

### Step 3: Register Task Definition and Update ECS Service
```bash
aws ecs register-task-definition --cli-input-json file://infrastructure/aws/ecs-task-definition.json
aws ecs update-service --cluster cloudcampus-cluster-production --service cloudcampus-backend-service --force-new-deployment
```

### Step 4: Deploy Frontend to S3 and Invalidate CloudFront
```bash
cd frontend
npm ci
npm run build
aws s3 sync dist/ s3://cloudcampus-production-frontend --delete
aws cloudfront create-invalidation --distribution-id <DISTRIBUTION_ID> --paths "/*"
```

---

## 3. Database Backup & Disaster Recovery Plan

1. **Automated RDS Snapshots**: Daily point-in-time snapshots enabled with 30-day retention.
2. **Multi-AZ Replication**: Synchronous standby replica in secondary Availability Zone with automatic failover (< 60 seconds).
3. **Cross-Region Snapshot Copy**: Weekly snapshots copied to disaster recovery AWS region.
