#!/usr/bin/env bash
# ==============================================================================
# CloudCampus AWS Production Deployment Script
# Deploys Backend container to ECS and syncs Frontend assets to CloudFront/S3
# ==============================================================================

set -euo pipefail

AWS_REGION="${AWS_REGION:-us-east-1}"
AWS_ACCOUNT_ID="${AWS_ACCOUNT_ID:-123456789012}"
ECR_REPO_BACKEND="${AWS_ACCOUNT_ID}.dkr.ecr.${AWS_REGION}.amazonaws.com/cloudcampus-backend"
ECS_CLUSTER="cloudcampus-cluster-production"
ECS_SERVICE="cloudcampus-backend-service"

echo "=== 1. Logging into AWS ECR ==="
aws ecr get-login-password --region "${AWS_REGION}" | docker login --username AWS --password-stdin "${AWS_ACCOUNT_ID}.dkr.ecr.${AWS_REGION}.amazonaws.com"

echo "=== 2. Building & Tagging Backend Docker Image ==="
docker build -t cloudcampus-backend ./backend
docker tag cloudcampus-backend:latest "${ECR_REPO_BACKEND}:latest"

echo "=== 3. Pushing Backend Image to ECR ==="
docker push "${ECR_REPO_BACKEND}:latest"

echo "=== 4. Updating ECS Service ==="
aws ecs update-service --cluster "${ECS_CLUSTER}" --service "${ECS_SERVICE}" --force-new-deployment --region "${AWS_REGION}"

echo "=== 5. Building & Deploying Frontend to S3 / CloudFront ==="
cd frontend
npm ci
npm run build
aws s3 sync dist/ s3://cloudcampus-frontend-assets --delete
aws cloudfront create-invalidation --distribution-id E1234EXAMPLE --paths "/*"

echo "=== CloudCampus Deployment Completed Successfully! ==="
