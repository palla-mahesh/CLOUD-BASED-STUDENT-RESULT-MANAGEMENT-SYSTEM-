# CloudCampus Database Schema (Cloud SQL PostgreSQL + Drizzle ORM)

## Normalized Entities
1. `users`: Firebase UID (`uid`), institutional `email`, `role` (`admin | faculty | student`), optional `mfa_enabled`.
2. `departments`, `academic_years`, `courses`, `semesters`: Institutional hierarchy including Semester V Section `5CSE24` (Class Advisor: `Preetheshnaatha S R`).
3. `students`: Unique `srn` (`UBECS1388`–`UBECS1449`, `UBELCS054`–`UBELCS055`), `batch` (`B1`/`B2`), `proctor_group` (`P1`/`P2`), `is_lateral_entry`, `cgpa`, `academic_standing`.
4. `faculty` & `faculty_allocations`: 17 faculty/lab instructors mapped to Semester V subjects and batches.
5. `subjects`: 14 Semester V subjects/activities (`24BECSE501` CCT through `24BECSE599` PWM) with CIE/SEE max marks and passing thresholds.
6. `timetable_slots`: Full Mon–Fri Periods 1–8 schedule with rooms (`A409`, `A322`, `A321`, `DWM-407`, `A403`, `A404`, `A407`, `A408`, `A41*`, `A42*`).
7. `examinations`, `marks`, `results`, `grades`: Examination schedules, unique `(student_id, examination_id)` marks entries, publish-lock status, and computed SGPA/CGPA/rank summaries.
8. `revaluation_requests`: Student appeal -> Faculty verification -> Controller approval/rejection workflow.
9. `marksheet_files`, `notifications`, `audit_logs`, `attendance`, `ai_conversations`: Supporting governance, storage metadata, and analytics logs.
