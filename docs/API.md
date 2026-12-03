# CloudCampus REST API Reference

Base URL: `/api/v1` (protected routes require `Authorization: Bearer <Firebase ID Token>`)

## Public
- `GET /public/overview` — Non-PII institutional KPIs and Section `5CSE24` curriculum summary.

## Authentication & Profile Binding
- `GET /auth/me` — Returns synchronized PostgreSQL user, linked student/faculty profile, and binding options.
- `POST /auth/bind-profile` — Links authenticated Google user to an institutional role (`student` SRN, `faculty` employeeId, or `admin`).
- `POST /auth/mfa` — Enables or disables optional multi-factor security indicator.

## Academic & Roster
- `GET /academic/structure` — Departments, courses, academic years, semesters, subjects, grade scale, allocations, and Mon–Fri timetable.
- `GET /academic/students` / `POST /academic/students` — Cohort roster (RBAC-scoped) and student enrollment.
- `GET /academic/faculty` — Faculty directory and subject allocations.
- `POST /academic/departments`, `POST /academic/subjects`, `POST /academic/allocations`, `GET /academic/users`, `PATCH /academic/users/:id` — Admin management endpoints.

## Examinations, Bulk Marks & Publishing
- `GET /exams` / `POST /exams` — List and schedule examinations.
- `GET /exams/:examId/marks` / `POST /exams/:examId/marks` — Fetch and upsert CIE/SEE marks (locked once published).
- `GET /exams/:examId/template?format=csv|xlsx` — Export pre-populated 5CSE24 SRN template.
- `POST /exams/:examId/import` — Validate and import CSV/Excel marksheets atomically.
- `POST /exams/:examId/submit` — Faculty submits marks for Controller approval.
- `POST /exams/:examId/publish` — Admin approves, locks marks, recalculates SGPA/CGPA/ranks, and notifies students.

## Results, PDF & Revaluation
- `GET /results/my` — Student Semester V marks, SGPA/CGPA, backlogs, history, attendance, and timetable.
- `GET /results/student/:studentId/pdf` — Generates downloadable PDF marksheet.
- `GET /results/cohort` — Section merit list, toppers, and backlog report.
- `GET /results/revaluations`, `POST /results/revaluations`, `PATCH /results/revaluations/:id/review` — Full appeal lifecycle.

## Analytics, AI & Governance
- `GET /analytics/dashboard` — Live PostgreSQL aggregations for Recharts visualizations.
- `POST /analytics/ai-insights` / `POST /analytics/ai-chat` — Server-side `gemini-4-hydrogen` predictive guidance (estimates only).
- `GET /system/notifications`, `GET /system/audit-logs`, `GET /system/monitoring`, `GET /system/backup`.
