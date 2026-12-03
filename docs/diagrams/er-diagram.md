# CloudCampus — Entity Relationship Diagram

> Complete ER diagram for the CloudCampus Student Management System showing all 19 entities and their relationships.

```mermaid
erDiagram
    USERS {
        UUID id PK
        VARCHAR email UK
        VARCHAR password_hash
        VARCHAR first_name
        VARCHAR last_name
        ENUM role "admin | faculty | student"
        VARCHAR phone
        TEXT avatar_url
        BOOLEAN is_active
        BOOLEAN email_verified
        TIMESTAMPTZ last_login_at
        TIMESTAMPTZ created_at
        TIMESTAMPTZ updated_at
    }

    DEPARTMENTS {
        UUID id PK
        VARCHAR name UK
        VARCHAR code UK
        TEXT description
        UUID head_faculty_id FK
        INTEGER established_year
        BOOLEAN is_active
        TIMESTAMPTZ created_at
        TIMESTAMPTZ updated_at
    }

    FACULTY {
        UUID id PK
        UUID user_id FK "UK"
        UUID department_id FK
        VARCHAR employee_id UK
        VARCHAR designation
        VARCHAR qualification
        VARCHAR specialization
        DATE date_of_joining
        INTEGER experience_years
        TIMESTAMPTZ created_at
        TIMESTAMPTZ updated_at
    }

    STUDENTS {
        UUID id PK
        UUID user_id FK "UK"
        UUID department_id FK
        VARCHAR enrollment_no UK
        VARCHAR roll_number
        INTEGER admission_year
        INTEGER current_semester
        DATE date_of_birth
        ENUM gender "male | female | other"
        VARCHAR guardian_name
        VARCHAR guardian_phone
        TEXT address
        NUMERIC cgpa
        BOOLEAN is_active
        TIMESTAMPTZ created_at
        TIMESTAMPTZ updated_at
    }

    SEMESTERS {
        UUID id PK
        VARCHAR name UK
        VARCHAR academic_year
        INTEGER semester_number
        DATE start_date
        DATE end_date
        ENUM status "upcoming | active | completed"
        BOOLEAN is_current
        TIMESTAMPTZ created_at
        TIMESTAMPTZ updated_at
    }

    COURSES {
        UUID id PK
        UUID department_id FK
        VARCHAR name
        VARCHAR code UK
        TEXT description
        INTEGER credits
        INTEGER duration_years
        VARCHAR degree_type
        BOOLEAN is_active
        TIMESTAMPTZ created_at
        TIMESTAMPTZ updated_at
    }

    SUBJECTS {
        UUID id PK
        UUID course_id FK
        VARCHAR name
        VARCHAR code UK
        INTEGER semester_number
        INTEGER credits
        TEXT description
        BOOLEAN is_lab
        BOOLEAN is_elective
        UUID faculty_id FK
        TIMESTAMPTZ created_at
        TIMESTAMPTZ updated_at
    }

    ENROLLMENTS {
        UUID id PK
        UUID student_id FK
        UUID course_id FK
        UUID semester_id FK
        DATE enrollment_date
        BOOLEAN is_active
        TIMESTAMPTZ created_at
        TIMESTAMPTZ updated_at
    }

    ATTENDANCE {
        UUID id PK
        UUID student_id FK
        UUID subject_id FK
        UUID semester_id FK
        DATE date
        ENUM status "present | absent | leave"
        UUID marked_by FK
        TEXT remarks
        TIMESTAMPTZ created_at
        TIMESTAMPTZ updated_at
    }

    EXAMINATIONS {
        UUID id PK
        UUID subject_id FK
        UUID semester_id FK
        ENUM exam_type "midterm | final | quiz | assignment | practical"
        VARCHAR title
        TEXT description
        DATE date
        TIME start_time
        INTEGER duration_minutes
        NUMERIC max_marks
        NUMERIC passing_marks
        VARCHAR room
        UUID created_by FK
        TIMESTAMPTZ created_at
        TIMESTAMPTZ updated_at
    }

    MARKS {
        UUID id PK
        UUID student_id FK
        UUID examination_id FK
        NUMERIC marks_obtained
        TEXT remarks
        UUID graded_by FK
        TIMESTAMPTZ graded_at
        TIMESTAMPTZ created_at
        TIMESTAMPTZ updated_at
    }

    ASSIGNMENTS {
        UUID id PK
        UUID subject_id FK
        UUID faculty_id FK
        VARCHAR title
        TEXT description
        TEXT file_url
        TIMESTAMPTZ due_date
        NUMERIC max_marks
        BOOLEAN is_published
        TIMESTAMPTZ created_at
        TIMESTAMPTZ updated_at
    }

    SUBMISSIONS {
        UUID id PK
        UUID assignment_id FK
        UUID student_id FK
        TEXT file_url
        TEXT content
        TIMESTAMPTZ submitted_at
        ENUM status "submitted | late | graded | returned"
        NUMERIC grade
        TEXT feedback
        UUID graded_by FK
        TIMESTAMPTZ graded_at
        TIMESTAMPTZ created_at
        TIMESTAMPTZ updated_at
    }

    TIMETABLES {
        UUID id PK
        UUID course_id FK
        UUID subject_id FK
        UUID faculty_id FK
        UUID semester_id FK
        ENUM day_of_week "monday-saturday"
        TIME start_time
        TIME end_time
        VARCHAR room
        VARCHAR building
        TIMESTAMPTZ created_at
        TIMESTAMPTZ updated_at
    }

    ANNOUNCEMENTS {
        UUID id PK
        VARCHAR title
        TEXT content
        UUID author_id FK
        ENUM target_role "all | admin | faculty | student"
        UUID department_id FK
        BOOLEAN is_pinned
        BOOLEAN is_active
        TIMESTAMPTZ published_at
        TIMESTAMPTZ expires_at
        TIMESTAMPTZ created_at
        TIMESTAMPTZ updated_at
    }

    NOTIFICATIONS {
        UUID id PK
        UUID user_id FK
        VARCHAR title
        TEXT message
        ENUM type "info | warning | success | error | reminder"
        BOOLEAN is_read
        TIMESTAMPTZ read_at
        TEXT link
        TIMESTAMPTZ created_at
        TIMESTAMPTZ updated_at
    }

    AI_CONVERSATIONS {
        UUID id PK
        UUID student_id FK
        VARCHAR title
        JSONB messages
        VARCHAR model
        INTEGER token_count
        BOOLEAN is_archived
        TIMESTAMPTZ created_at
        TIMESTAMPTZ updated_at
    }

    AUDIT_LOGS {
        UUID id PK
        UUID user_id FK
        VARCHAR action
        VARCHAR entity_type
        UUID entity_id
        JSONB old_values
        JSONB new_values
        INET ip_address
        TEXT user_agent
        TEXT description
        TIMESTAMPTZ created_at
    }

    %% ===== Relationships =====

    %% Users -> Profiles
    USERS ||--o| STUDENTS : "has student profile"
    USERS ||--o| FACULTY : "has faculty profile"

    %% Departments
    DEPARTMENTS ||--o{ FACULTY : "employs"
    DEPARTMENTS ||--o{ STUDENTS : "enrolls"
    DEPARTMENTS ||--o{ COURSES : "offers"
    DEPARTMENTS o|--o| FACULTY : "headed by"

    %% Courses & Subjects
    COURSES ||--o{ SUBJECTS : "contains"
    SUBJECTS }o--o| FACULTY : "taught by"

    %% Enrollments
    STUDENTS ||--o{ ENROLLMENTS : "enrolls in"
    COURSES ||--o{ ENROLLMENTS : "enrolled for"
    SEMESTERS ||--o{ ENROLLMENTS : "during"

    %% Attendance
    STUDENTS ||--o{ ATTENDANCE : "has attendance"
    SUBJECTS ||--o{ ATTENDANCE : "tracked for"
    SEMESTERS ||--o{ ATTENDANCE : "in semester"
    FACULTY ||--o{ ATTENDANCE : "marked by"

    %% Examinations & Marks
    SUBJECTS ||--o{ EXAMINATIONS : "has exams"
    SEMESTERS ||--o{ EXAMINATIONS : "in semester"
    FACULTY ||--o{ EXAMINATIONS : "created by"
    EXAMINATIONS ||--o{ MARKS : "results in"
    STUDENTS ||--o{ MARKS : "scores"
    FACULTY ||--o{ MARKS : "graded by"

    %% Assignments & Submissions
    SUBJECTS ||--o{ ASSIGNMENTS : "has"
    FACULTY ||--o{ ASSIGNMENTS : "created by"
    ASSIGNMENTS ||--o{ SUBMISSIONS : "submitted for"
    STUDENTS ||--o{ SUBMISSIONS : "submits"
    FACULTY ||--o{ SUBMISSIONS : "graded by"

    %% Timetable
    COURSES ||--o{ TIMETABLES : "scheduled"
    SUBJECTS ||--o{ TIMETABLES : "scheduled"
    FACULTY ||--o{ TIMETABLES : "teaches"
    SEMESTERS ||--o{ TIMETABLES : "in semester"

    %% Communication
    USERS ||--o{ ANNOUNCEMENTS : "publishes"
    DEPARTMENTS ||--o{ ANNOUNCEMENTS : "targeted at"
    USERS ||--o{ NOTIFICATIONS : "receives"

    %% AI
    STUDENTS ||--o{ AI_CONVERSATIONS : "chats with AI"

    %% Audit
    USERS ||--o{ AUDIT_LOGS : "performed action"
```
