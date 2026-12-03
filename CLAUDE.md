# CLAUDE.md — CloudCampus Project Guide

## Overview
CloudCampus is an intelligent, scalable Cloud-Based Student Management System featuring:
- **Backend**: FastAPI + SQLAlchemy 2.0 (asyncio) + Pydantic v2 + Alembic + PostgreSQL
- **Frontend**: React 18 + Vite + TypeScript + Tailwind CSS + shadcn/ui + Recharts + React Router + TanStack Query
- **Architecture**: Modular REST API with strict RBAC (`admin`, `faculty`, `student`)
- **Key Modules**: Auth, Students, Faculty, Courses, Subjects, Attendance, Exams, Marks, Assignments, Timetable, Notifications, Academic Analytics (Pandas/SQL), AI Assistant (Gemini/Claude), Cloud Monitoring Dashboard (Prometheus/Grafana).

## Directory Structure
- `backend/`: FastAPI application (`app/main.py`), routers, services, models, schemas, utils
- `frontend/`: Vite React application (`src/App.tsx`), components for Admin, Faculty, Student
- `database/`: `schema.sql` (19 tables DDL), `seed_data.sql` (demo records with realistic data)
- `docs/`: `ARCHITECTURE.md`, `DATABASE.md`, `API.md`, `DEPLOYMENT.md`, `SECURITY.md`
- `infrastructure/`: Dockerfiles, AWS ECS/CloudFormation templates, S3 policies
- `monitoring/`: Prometheus and Grafana configuration and dashboard JSONs
- `tests/`: Pytest suite testing auth, RBAC permissions, analytics, AI isolation, student privacy

## Core Commands
- **Backend start**: `cd backend && uvicorn app.main:app --reload --port 8000`
- **Frontend dev**: `cd frontend && npm run dev`
- **Docker Compose**: `docker compose up -d`
- **Run tests**: `pytest tests/ -v`

## Key Design Patterns & Guidelines
- Enforce permissions strictly on backend dependencies (`CurrentUser`, `AdminUser`, `FacultyUser`).
- Never expose peer student data: student endpoints must filter on `current_user.student.id`.
- Support both PostgreSQL and SQLite fallback for local developer ergonomics.
- Seed data passwords are all `password123`.
