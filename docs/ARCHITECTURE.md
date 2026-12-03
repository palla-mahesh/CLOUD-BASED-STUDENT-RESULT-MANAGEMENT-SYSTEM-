# CloudCampus System Architecture

## Overview
CloudCampus is a full-stack Smart Student Academic Result Management and Analytics platform built on Node.js 22, Express, React/Vite, Drizzle ORM, Cloud SQL PostgreSQL, Firebase Authentication, and server-side Gemini (`gemini-4-hydrogen`) predictive analytics.

## Architectural Layers
- **Client SPA (React + TypeScript + Tailwind + Recharts)**:
  - Public Landing Page (`/`) presenting live institutional cohort metrics and Semester V curriculum.
  - Firebase Google Sign-In (`/login`) with institutional SRN / Faculty Employee ID / Admin role binding.
  - Role-separated portals (`/admin`, `/faculty`, `/student`) with light/dark theme parity.
- **API & Security Tier (Express + Firebase Admin)**:
  - Verifies Firebase ID tokens on all protected endpoints (`Authorization: Bearer <token>`).
  - Enforces Role-Based Access Control (`admin`, `faculty`, `student`) and Zod request validation.
  - Applies sliding-window rate limiting and records immutable security/examination `audit_logs`.
- **Result Processing & Document Engine**:
  - Automatic total (`CIE + SEE`), percentage, 10-point CBCS letter grade, grade points, credit-weighted SGPA/CGPA, backlog detection, and section rank calculation.
  - Excel (`.xlsx`) & CSV template export and validated bulk upload (`xlsx`).
  - Official PDF marksheet generation with SHA-256 checksum archival metadata.
- **AI Academic Analytics (`@google/genai`)**:
  - Server-side `gemini-4-hydrogen` predictive insights and interactive academic advisor chat.
  - Explicitly labeled as predictive estimates, strictly separated from certified grades.
- **Persistence Tier (Cloud SQL PostgreSQL + Drizzle ORM)**:
  - Pooled `pg` connection using Unix socket/host environment variables (`SQL_HOST`, `SQL_USER`, `SQL_PASSWORD`, `SQL_DB_NAME`).
