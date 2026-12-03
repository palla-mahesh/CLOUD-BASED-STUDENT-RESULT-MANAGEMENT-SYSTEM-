-- ============================================================================
-- CloudCampus Student Management System — PostgreSQL Database Schema
-- ============================================================================
-- Version: 1.0.0
-- Description: Complete DDL for the CloudCampus platform
-- PostgreSQL Version: 15+
-- ============================================================================

-- Enable required extensions
CREATE EXTENSION IF NOT EXISTS "pgcrypto";   -- gen_random_uuid()
CREATE EXTENSION IF NOT EXISTS "pg_trgm";    -- trigram indexes for search

-- ============================================================================
-- CUSTOM TYPES (ENUMS)
-- ============================================================================

CREATE TYPE user_role AS ENUM ('admin', 'faculty', 'student');
CREATE TYPE gender_type AS ENUM ('male', 'female', 'other');
CREATE TYPE attendance_status AS ENUM ('present', 'absent', 'leave');
CREATE TYPE exam_type AS ENUM ('midterm', 'final', 'quiz', 'assignment', 'practical');
CREATE TYPE day_of_week AS ENUM ('monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday');
CREATE TYPE notification_type AS ENUM ('info', 'warning', 'success', 'error', 'reminder');
CREATE TYPE submission_status AS ENUM ('submitted', 'late', 'graded', 'returned');
CREATE TYPE semester_status AS ENUM ('upcoming', 'active', 'completed');
CREATE TYPE announcement_target AS ENUM ('all', 'admin', 'faculty', 'student');

-- ============================================================================
-- 1. USERS
-- ============================================================================
COMMENT ON TYPE user_role IS 'Platform-wide roles: admin, faculty, or student';

CREATE TABLE users (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email           VARCHAR(255) NOT NULL,
    password_hash   VARCHAR(255) NOT NULL,
    first_name      VARCHAR(100) NOT NULL,
    last_name       VARCHAR(100) NOT NULL,
    role            user_role    NOT NULL,
    phone           VARCHAR(20),
    avatar_url      TEXT,
    is_active       BOOLEAN      NOT NULL DEFAULT TRUE,
    email_verified  BOOLEAN      NOT NULL DEFAULT FALSE,
    last_login_at   TIMESTAMPTZ,
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),

    CONSTRAINT uq_users_email UNIQUE (email)
);

COMMENT ON TABLE users IS 'Central authentication table for all platform users (admins, faculty, students)';

CREATE INDEX idx_users_email ON users (email);
CREATE INDEX idx_users_role ON users (role);
CREATE INDEX idx_users_active ON users (is_active) WHERE is_active = TRUE;

-- ============================================================================
-- 2. DEPARTMENTS
-- ============================================================================

CREATE TABLE departments (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name            VARCHAR(200) NOT NULL,
    code            VARCHAR(20)  NOT NULL,
    description     TEXT,
    head_faculty_id UUID,          -- set after faculty table exists
    established_year INTEGER,
    is_active       BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),

    CONSTRAINT uq_departments_code UNIQUE (code),
    CONSTRAINT uq_departments_name UNIQUE (name)
);

COMMENT ON TABLE departments IS 'Academic departments (e.g. Computer Science, Electronics)';

CREATE INDEX idx_departments_code ON departments (code);

-- ============================================================================
-- 3. FACULTY
-- ============================================================================

CREATE TABLE faculty (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id         UUID         NOT NULL,
    department_id   UUID         NOT NULL,
    employee_id     VARCHAR(50)  NOT NULL,
    designation     VARCHAR(100) NOT NULL DEFAULT 'Assistant Professor',
    qualification   VARCHAR(255),
    specialization  VARCHAR(255),
    date_of_joining DATE         NOT NULL DEFAULT CURRENT_DATE,
    experience_years INTEGER     DEFAULT 0,
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),

    CONSTRAINT uq_faculty_user_id UNIQUE (user_id),
    CONSTRAINT uq_faculty_employee_id UNIQUE (employee_id),
    CONSTRAINT fk_faculty_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT fk_faculty_department FOREIGN KEY (department_id) REFERENCES departments(id) ON DELETE RESTRICT,
    CONSTRAINT chk_faculty_experience CHECK (experience_years >= 0)
);

COMMENT ON TABLE faculty IS 'Faculty members linked to users; each belongs to a department';

CREATE INDEX idx_faculty_user_id ON faculty (user_id);
CREATE INDEX idx_faculty_department_id ON faculty (department_id);

-- Now add the deferred FK from departments.head_faculty_id -> faculty.id
ALTER TABLE departments
    ADD CONSTRAINT fk_departments_head_faculty
    FOREIGN KEY (head_faculty_id) REFERENCES faculty(id) ON DELETE SET NULL;

-- ============================================================================
-- 4. STUDENTS
-- ============================================================================

CREATE TABLE students (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id         UUID         NOT NULL,
    department_id   UUID         NOT NULL,
    enrollment_no   VARCHAR(50)  NOT NULL,
    roll_number     VARCHAR(30),
    admission_year  INTEGER      NOT NULL,
    current_semester INTEGER     NOT NULL DEFAULT 1,
    date_of_birth   DATE,
    gender          gender_type,
    guardian_name   VARCHAR(200),
    guardian_phone  VARCHAR(20),
    address         TEXT,
    cgpa            NUMERIC(4,2) DEFAULT 0.00,
    is_active       BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),

    CONSTRAINT uq_students_user_id UNIQUE (user_id),
    CONSTRAINT uq_students_enrollment_no UNIQUE (enrollment_no),
    CONSTRAINT fk_students_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT fk_students_department FOREIGN KEY (department_id) REFERENCES departments(id) ON DELETE RESTRICT,
    CONSTRAINT chk_students_semester CHECK (current_semester BETWEEN 1 AND 8),
    CONSTRAINT chk_students_cgpa CHECK (cgpa >= 0.00 AND cgpa <= 10.00)
);

COMMENT ON TABLE students IS 'Student profiles linked to users; tracks academic info';

CREATE INDEX idx_students_user_id ON students (user_id);
CREATE INDEX idx_students_department_id ON students (department_id);
CREATE INDEX idx_students_enrollment_no ON students (enrollment_no);
CREATE INDEX idx_students_admission_year ON students (admission_year);

-- ============================================================================
-- 5. SEMESTERS
-- ============================================================================

CREATE TABLE semesters (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name            VARCHAR(100) NOT NULL,
    academic_year   VARCHAR(9)   NOT NULL,  -- e.g. '2026-2027'
    semester_number INTEGER      NOT NULL,  -- 1 = odd, 2 = even
    start_date      DATE         NOT NULL,
    end_date        DATE         NOT NULL,
    status          semester_status NOT NULL DEFAULT 'upcoming',
    is_current      BOOLEAN      NOT NULL DEFAULT FALSE,
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),

    CONSTRAINT uq_semesters_name UNIQUE (name),
    CONSTRAINT chk_semesters_dates CHECK (end_date > start_date),
    CONSTRAINT chk_semesters_number CHECK (semester_number IN (1, 2))
);

COMMENT ON TABLE semesters IS 'Academic semesters / terms (e.g. Fall 2026, Spring 2027)';

CREATE INDEX idx_semesters_status ON semesters (status);
CREATE INDEX idx_semesters_current ON semesters (is_current) WHERE is_current = TRUE;

-- ============================================================================
-- 6. COURSES
-- ============================================================================

CREATE TABLE courses (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    department_id   UUID         NOT NULL,
    name            VARCHAR(200) NOT NULL,
    code            VARCHAR(20)  NOT NULL,
    description     TEXT,
    credits         INTEGER      NOT NULL DEFAULT 3,
    duration_years  INTEGER      NOT NULL DEFAULT 4,
    degree_type     VARCHAR(50)  NOT NULL DEFAULT 'B.Tech',
    is_active       BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),

    CONSTRAINT uq_courses_code UNIQUE (code),
    CONSTRAINT fk_courses_department FOREIGN KEY (department_id) REFERENCES departments(id) ON DELETE RESTRICT,
    CONSTRAINT chk_courses_credits CHECK (credits > 0),
    CONSTRAINT chk_courses_duration CHECK (duration_years > 0)
);

COMMENT ON TABLE courses IS 'Degree programs offered by departments (e.g. B.Tech CSE)';

CREATE INDEX idx_courses_department_id ON courses (department_id);
CREATE INDEX idx_courses_code ON courses (code);

-- ============================================================================
-- 7. SUBJECTS
-- ============================================================================

CREATE TABLE subjects (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    course_id       UUID         NOT NULL,
    name            VARCHAR(200) NOT NULL,
    code            VARCHAR(20)  NOT NULL,
    semester_number INTEGER      NOT NULL,  -- which semester of the course
    credits         INTEGER      NOT NULL DEFAULT 3,
    description     TEXT,
    is_lab          BOOLEAN      NOT NULL DEFAULT FALSE,
    is_elective     BOOLEAN      NOT NULL DEFAULT FALSE,
    faculty_id      UUID,                   -- default assigned faculty
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),

    CONSTRAINT uq_subjects_code UNIQUE (code),
    CONSTRAINT fk_subjects_course FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE,
    CONSTRAINT fk_subjects_faculty FOREIGN KEY (faculty_id) REFERENCES faculty(id) ON DELETE SET NULL,
    CONSTRAINT chk_subjects_credits CHECK (credits > 0),
    CONSTRAINT chk_subjects_semester CHECK (semester_number BETWEEN 1 AND 8)
);

COMMENT ON TABLE subjects IS 'Individual subjects within a course (e.g. Data Structures in B.Tech CSE)';

CREATE INDEX idx_subjects_course_id ON subjects (course_id);
CREATE INDEX idx_subjects_faculty_id ON subjects (faculty_id);
CREATE INDEX idx_subjects_semester_number ON subjects (semester_number);

-- ============================================================================
-- 8. ENROLLMENTS
-- ============================================================================

CREATE TABLE enrollments (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id      UUID         NOT NULL,
    course_id       UUID         NOT NULL,
    semester_id     UUID         NOT NULL,
    enrollment_date DATE         NOT NULL DEFAULT CURRENT_DATE,
    is_active       BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),

    CONSTRAINT uq_enrollments_student_course_sem UNIQUE (student_id, course_id, semester_id),
    CONSTRAINT fk_enrollments_student FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
    CONSTRAINT fk_enrollments_course FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE RESTRICT,
    CONSTRAINT fk_enrollments_semester FOREIGN KEY (semester_id) REFERENCES semesters(id) ON DELETE RESTRICT
);

COMMENT ON TABLE enrollments IS 'Links students to courses within a specific semester';

CREATE INDEX idx_enrollments_student_id ON enrollments (student_id);
CREATE INDEX idx_enrollments_course_id ON enrollments (course_id);
CREATE INDEX idx_enrollments_semester_id ON enrollments (semester_id);
CREATE INDEX idx_enrollments_active ON enrollments (is_active) WHERE is_active = TRUE;

-- ============================================================================
-- 9. ATTENDANCE
-- ============================================================================

CREATE TABLE attendance (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id      UUID              NOT NULL,
    subject_id      UUID              NOT NULL,
    semester_id     UUID              NOT NULL,
    date            DATE              NOT NULL,
    status          attendance_status NOT NULL DEFAULT 'present',
    marked_by       UUID,                      -- faculty who marked
    remarks         TEXT,
    created_at      TIMESTAMPTZ       NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ       NOT NULL DEFAULT NOW(),

    CONSTRAINT uq_attendance_student_subject_date UNIQUE (student_id, subject_id, date),
    CONSTRAINT fk_attendance_student FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
    CONSTRAINT fk_attendance_subject FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE CASCADE,
    CONSTRAINT fk_attendance_semester FOREIGN KEY (semester_id) REFERENCES semesters(id) ON DELETE RESTRICT,
    CONSTRAINT fk_attendance_marked_by FOREIGN KEY (marked_by) REFERENCES faculty(id) ON DELETE SET NULL
);

COMMENT ON TABLE attendance IS 'Daily attendance records per student per subject';

CREATE INDEX idx_attendance_student_id ON attendance (student_id);
CREATE INDEX idx_attendance_subject_id ON attendance (subject_id);
CREATE INDEX idx_attendance_date ON attendance (date);
CREATE INDEX idx_attendance_student_date ON attendance (student_id, date);
CREATE INDEX idx_attendance_semester_id ON attendance (semester_id);

-- ============================================================================
-- 10. EXAMINATIONS
-- ============================================================================

CREATE TABLE examinations (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    subject_id      UUID         NOT NULL,
    semester_id     UUID         NOT NULL,
    exam_type       exam_type    NOT NULL,
    title           VARCHAR(255) NOT NULL,
    description     TEXT,
    date            DATE         NOT NULL,
    start_time      TIME,
    duration_minutes INTEGER     NOT NULL DEFAULT 180,
    max_marks       NUMERIC(6,2) NOT NULL,
    passing_marks   NUMERIC(6,2),
    room            VARCHAR(50),
    created_by      UUID,
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),

    CONSTRAINT fk_examinations_subject FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE CASCADE,
    CONSTRAINT fk_examinations_semester FOREIGN KEY (semester_id) REFERENCES semesters(id) ON DELETE RESTRICT,
    CONSTRAINT fk_examinations_created_by FOREIGN KEY (created_by) REFERENCES faculty(id) ON DELETE SET NULL,
    CONSTRAINT chk_examinations_max_marks CHECK (max_marks > 0),
    CONSTRAINT chk_examinations_passing CHECK (passing_marks IS NULL OR passing_marks <= max_marks),
    CONSTRAINT chk_examinations_duration CHECK (duration_minutes > 0)
);

COMMENT ON TABLE examinations IS 'Scheduled exams (midterms, finals, quizzes) for subjects';

CREATE INDEX idx_examinations_subject_id ON examinations (subject_id);
CREATE INDEX idx_examinations_semester_id ON examinations (semester_id);
CREATE INDEX idx_examinations_date ON examinations (date);
CREATE INDEX idx_examinations_type ON examinations (exam_type);

-- ============================================================================
-- 11. MARKS
-- ============================================================================

CREATE TABLE marks (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id      UUID         NOT NULL,
    examination_id  UUID         NOT NULL,
    marks_obtained  NUMERIC(6,2) NOT NULL,
    remarks         TEXT,
    graded_by       UUID,
    graded_at       TIMESTAMPTZ,
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),

    CONSTRAINT uq_marks_student_exam UNIQUE (student_id, examination_id),
    CONSTRAINT fk_marks_student FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
    CONSTRAINT fk_marks_examination FOREIGN KEY (examination_id) REFERENCES examinations(id) ON DELETE CASCADE,
    CONSTRAINT fk_marks_graded_by FOREIGN KEY (graded_by) REFERENCES faculty(id) ON DELETE SET NULL,
    CONSTRAINT chk_marks_obtained CHECK (marks_obtained >= 0)
);

COMMENT ON TABLE marks IS 'Individual student marks per examination';

CREATE INDEX idx_marks_student_id ON marks (student_id);
CREATE INDEX idx_marks_examination_id ON marks (examination_id);
CREATE INDEX idx_marks_student_exam ON marks (student_id, examination_id);

-- ============================================================================
-- 12. ASSIGNMENTS
-- ============================================================================

CREATE TABLE assignments (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    subject_id      UUID         NOT NULL,
    faculty_id      UUID         NOT NULL,
    title           VARCHAR(255) NOT NULL,
    description     TEXT,
    file_url        TEXT,
    due_date        TIMESTAMPTZ  NOT NULL,
    max_marks       NUMERIC(6,2) NOT NULL DEFAULT 100,
    is_published    BOOLEAN      NOT NULL DEFAULT FALSE,
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),

    CONSTRAINT fk_assignments_subject FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE CASCADE,
    CONSTRAINT fk_assignments_faculty FOREIGN KEY (faculty_id) REFERENCES faculty(id) ON DELETE RESTRICT,
    CONSTRAINT chk_assignments_max_marks CHECK (max_marks > 0)
);

COMMENT ON TABLE assignments IS 'Assignments created by faculty for a subject';

CREATE INDEX idx_assignments_subject_id ON assignments (subject_id);
CREATE INDEX idx_assignments_faculty_id ON assignments (faculty_id);
CREATE INDEX idx_assignments_due_date ON assignments (due_date);

-- ============================================================================
-- 13. SUBMISSIONS
-- ============================================================================

CREATE TABLE submissions (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    assignment_id   UUID              NOT NULL,
    student_id      UUID              NOT NULL,
    file_url        TEXT,
    content         TEXT,
    submitted_at    TIMESTAMPTZ       NOT NULL DEFAULT NOW(),
    status          submission_status NOT NULL DEFAULT 'submitted',
    grade           NUMERIC(6,2),
    feedback        TEXT,
    graded_by       UUID,
    graded_at       TIMESTAMPTZ,
    created_at      TIMESTAMPTZ       NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ       NOT NULL DEFAULT NOW(),

    CONSTRAINT uq_submissions_assignment_student UNIQUE (assignment_id, student_id),
    CONSTRAINT fk_submissions_assignment FOREIGN KEY (assignment_id) REFERENCES assignments(id) ON DELETE CASCADE,
    CONSTRAINT fk_submissions_student FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
    CONSTRAINT fk_submissions_graded_by FOREIGN KEY (graded_by) REFERENCES faculty(id) ON DELETE SET NULL,
    CONSTRAINT chk_submissions_grade CHECK (grade IS NULL OR grade >= 0)
);

COMMENT ON TABLE submissions IS 'Student submissions for assignments, with grade and feedback';

CREATE INDEX idx_submissions_assignment_id ON submissions (assignment_id);
CREATE INDEX idx_submissions_student_id ON submissions (student_id);
CREATE INDEX idx_submissions_status ON submissions (status);

-- ============================================================================
-- 14. TIMETABLES
-- ============================================================================

CREATE TABLE timetables (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    course_id       UUID         NOT NULL,
    subject_id      UUID         NOT NULL,
    faculty_id      UUID         NOT NULL,
    semester_id     UUID         NOT NULL,
    day_of_week     day_of_week  NOT NULL,
    start_time      TIME         NOT NULL,
    end_time        TIME         NOT NULL,
    room            VARCHAR(50)  NOT NULL,
    building        VARCHAR(100),
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),

    CONSTRAINT fk_timetables_course FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE,
    CONSTRAINT fk_timetables_subject FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE CASCADE,
    CONSTRAINT fk_timetables_faculty FOREIGN KEY (faculty_id) REFERENCES faculty(id) ON DELETE RESTRICT,
    CONSTRAINT fk_timetables_semester FOREIGN KEY (semester_id) REFERENCES semesters(id) ON DELETE RESTRICT,
    CONSTRAINT chk_timetables_time CHECK (end_time > start_time)
);

COMMENT ON TABLE timetables IS 'Weekly class schedule: maps subject+faculty to a time slot and room';

CREATE INDEX idx_timetables_course_id ON timetables (course_id);
CREATE INDEX idx_timetables_subject_id ON timetables (subject_id);
CREATE INDEX idx_timetables_faculty_id ON timetables (faculty_id);
CREATE INDEX idx_timetables_semester_id ON timetables (semester_id);
CREATE INDEX idx_timetables_day ON timetables (day_of_week);

-- ============================================================================
-- 15. ANNOUNCEMENTS
-- ============================================================================

CREATE TABLE announcements (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title           VARCHAR(255)      NOT NULL,
    content         TEXT              NOT NULL,
    author_id       UUID              NOT NULL,
    target_role     announcement_target NOT NULL DEFAULT 'all',
    department_id   UUID,                        -- NULL = all departments
    is_pinned       BOOLEAN           NOT NULL DEFAULT FALSE,
    is_active       BOOLEAN           NOT NULL DEFAULT TRUE,
    published_at    TIMESTAMPTZ       NOT NULL DEFAULT NOW(),
    expires_at      TIMESTAMPTZ,
    created_at      TIMESTAMPTZ       NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ       NOT NULL DEFAULT NOW(),

    CONSTRAINT fk_announcements_author FOREIGN KEY (author_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT fk_announcements_department FOREIGN KEY (department_id) REFERENCES departments(id) ON DELETE SET NULL
);

COMMENT ON TABLE announcements IS 'Platform announcements targeted by role and optionally by department';

CREATE INDEX idx_announcements_author_id ON announcements (author_id);
CREATE INDEX idx_announcements_target_role ON announcements (target_role);
CREATE INDEX idx_announcements_department_id ON announcements (department_id);
CREATE INDEX idx_announcements_published_at ON announcements (published_at DESC);
CREATE INDEX idx_announcements_active ON announcements (is_active) WHERE is_active = TRUE;

-- ============================================================================
-- 16. NOTIFICATIONS
-- ============================================================================

CREATE TABLE notifications (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id         UUID              NOT NULL,
    title           VARCHAR(255)      NOT NULL,
    message         TEXT              NOT NULL,
    type            notification_type NOT NULL DEFAULT 'info',
    is_read         BOOLEAN           NOT NULL DEFAULT FALSE,
    read_at         TIMESTAMPTZ,
    link            TEXT,              -- optional deep-link within the app
    created_at      TIMESTAMPTZ       NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ       NOT NULL DEFAULT NOW(),

    CONSTRAINT fk_notifications_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

COMMENT ON TABLE notifications IS 'Per-user notifications with read/unread tracking';

CREATE INDEX idx_notifications_user_id ON notifications (user_id);
CREATE INDEX idx_notifications_unread ON notifications (user_id, is_read) WHERE is_read = FALSE;
CREATE INDEX idx_notifications_created_at ON notifications (created_at DESC);
CREATE INDEX idx_notifications_type ON notifications (type);

-- ============================================================================
-- 17. AI CONVERSATIONS
-- ============================================================================

CREATE TABLE ai_conversations (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id      UUID         NOT NULL,
    title           VARCHAR(255),
    messages        JSONB        NOT NULL DEFAULT '[]'::JSONB,
    model           VARCHAR(100) DEFAULT 'gemini-pro',
    token_count     INTEGER      DEFAULT 0,
    is_archived     BOOLEAN      NOT NULL DEFAULT FALSE,
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),

    CONSTRAINT fk_ai_conversations_student FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
    CONSTRAINT chk_ai_conversations_tokens CHECK (token_count >= 0)
);

COMMENT ON TABLE ai_conversations IS 'AI assistant chat sessions for students; messages stored as JSONB';

CREATE INDEX idx_ai_conversations_student_id ON ai_conversations (student_id);
CREATE INDEX idx_ai_conversations_created_at ON ai_conversations (created_at DESC);
CREATE INDEX idx_ai_conversations_messages ON ai_conversations USING GIN (messages);

-- ============================================================================
-- 18. AUDIT LOGS
-- ============================================================================

CREATE TABLE audit_logs (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id         UUID,
    action          VARCHAR(100) NOT NULL,
    entity_type     VARCHAR(100) NOT NULL,
    entity_id       UUID,
    old_values      JSONB,
    new_values      JSONB,
    ip_address      INET,
    user_agent      TEXT,
    description     TEXT,
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),

    CONSTRAINT fk_audit_logs_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
);

COMMENT ON TABLE audit_logs IS 'Immutable audit trail of all data modifications for compliance and debugging';

-- Note: no updated_at — audit logs are immutable
CREATE INDEX idx_audit_logs_user_id ON audit_logs (user_id);
CREATE INDEX idx_audit_logs_entity ON audit_logs (entity_type, entity_id);
CREATE INDEX idx_audit_logs_action ON audit_logs (action);
CREATE INDEX idx_audit_logs_created_at ON audit_logs (created_at DESC);
CREATE INDEX idx_audit_logs_ip ON audit_logs (ip_address);

-- ============================================================================
-- 19. ROLES (via user_role enum on users table)
-- ============================================================================
-- Roles are implemented as an enum column on the users table rather than a
-- separate roles table, since CloudCampus has a fixed set of three roles
-- (admin, faculty, student). This simplifies queries and avoids a join for
-- every authorization check.
--
-- If granular permissions are needed in the future, a permissions table can
-- be added:
--
-- CREATE TABLE permissions (
--     id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
--     role        user_role    NOT NULL,
--     resource    VARCHAR(100) NOT NULL,
--     action      VARCHAR(50)  NOT NULL,
--     created_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
--     CONSTRAINT uq_permissions UNIQUE (role, resource, action)
-- );

-- ============================================================================
-- TRIGGER: Auto-update updated_at timestamp
-- ============================================================================

CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Apply the trigger to all tables with updated_at
DO $$
DECLARE
    tbl TEXT;
BEGIN
    FOR tbl IN
        SELECT table_name
        FROM information_schema.columns
        WHERE table_schema = 'public'
          AND column_name = 'updated_at'
          AND table_name != 'audit_logs'
    LOOP
        EXECUTE format(
            'CREATE TRIGGER trg_%s_updated_at
             BEFORE UPDATE ON %I
             FOR EACH ROW
             EXECUTE FUNCTION update_updated_at_column()',
            tbl, tbl
        );
    END LOOP;
END;
$$;

-- ============================================================================
-- TRIGGER: Auto-create notification on new announcement
-- ============================================================================

CREATE OR REPLACE FUNCTION notify_on_announcement()
RETURNS TRIGGER AS $$
BEGIN
    -- Insert a notification for every user matching the target role
    INSERT INTO notifications (user_id, title, message, type)
    SELECT u.id,
           'New Announcement: ' || NEW.title,
           LEFT(NEW.content, 200),
           'info'::notification_type
    FROM users u
    WHERE u.is_active = TRUE
      AND (
          NEW.target_role = 'all'
          OR u.role::TEXT = NEW.target_role::TEXT
      );
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_announcements_notify
AFTER INSERT ON announcements
FOR EACH ROW
EXECUTE FUNCTION notify_on_announcement();

-- ============================================================================
-- TRIGGER: Auto-create audit log entry helper (optional — app layer preferred)
-- ============================================================================

-- Audit logging is primarily handled at the application layer (FastAPI
-- middleware) for richer context (IP, user agent, request path). The triggers
-- below serve as a safety net for direct DB modifications.

CREATE OR REPLACE FUNCTION audit_log_trigger()
RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        INSERT INTO audit_logs (action, entity_type, entity_id, new_values)
        VALUES ('INSERT', TG_TABLE_NAME, NEW.id, to_jsonb(NEW));
    ELSIF TG_OP = 'UPDATE' THEN
        INSERT INTO audit_logs (action, entity_type, entity_id, old_values, new_values)
        VALUES ('UPDATE', TG_TABLE_NAME, NEW.id, to_jsonb(OLD), to_jsonb(NEW));
    ELSIF TG_OP = 'DELETE' THEN
        INSERT INTO audit_logs (action, entity_type, entity_id, old_values)
        VALUES ('DELETE', TG_TABLE_NAME, OLD.id, to_jsonb(OLD));
    END IF;
    RETURN NULL; -- after trigger, return value ignored
END;
$$ LANGUAGE plpgsql;

-- Apply audit trigger to critical tables
CREATE TRIGGER trg_users_audit AFTER INSERT OR UPDATE OR DELETE ON users
    FOR EACH ROW EXECUTE FUNCTION audit_log_trigger();
CREATE TRIGGER trg_students_audit AFTER INSERT OR UPDATE OR DELETE ON students
    FOR EACH ROW EXECUTE FUNCTION audit_log_trigger();
CREATE TRIGGER trg_faculty_audit AFTER INSERT OR UPDATE OR DELETE ON faculty
    FOR EACH ROW EXECUTE FUNCTION audit_log_trigger();
CREATE TRIGGER trg_enrollments_audit AFTER INSERT OR UPDATE OR DELETE ON enrollments
    FOR EACH ROW EXECUTE FUNCTION audit_log_trigger();
CREATE TRIGGER trg_marks_audit AFTER INSERT OR UPDATE OR DELETE ON marks
    FOR EACH ROW EXECUTE FUNCTION audit_log_trigger();

-- ============================================================================
-- END OF SCHEMA
-- ============================================================================
