import { relations } from 'drizzle-orm';
import {
  boolean,
  integer,
  pgTable,
  real,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull().unique(),
  firstName: text('first_name').notNull(),
  lastName: text('last_name').notNull(),
  role: text('role').notNull().default('student'), // 'admin' | 'faculty' | 'student'
  avatarUrl: text('avatar_url'),
  phone: text('phone'),
  mfaEnabled: boolean('mfa_enabled').notNull().default(false),
  mfaCodeHint: text('mfa_code_hint'),
  isActive: boolean('is_active').notNull().default(true),
  lastLogin: timestamp('last_login'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const departments = pgTable('departments', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  name: text('name').notNull(),
  headName: text('head_name').notNull(),
  description: text('description'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const academicYears = pgTable('academic_years', {
  id: serial('id').primaryKey(),
  label: text('label').notNull().unique(), // e.g., '2025-26'
  startDate: text('start_date').notNull(),
  endDate: text('end_date').notNull(),
  isCurrent: boolean('is_current').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const courses = pgTable('courses', {
  id: serial('id').primaryKey(),
  departmentId: integer('department_id')
    .references(() => departments.id)
    .notNull(),
  code: text('code').notNull().unique(),
  name: text('name').notNull(),
  durationSemesters: integer('duration_semesters').notNull().default(8),
  totalCredits: integer('total_credits').notNull().default(160),
  description: text('description'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const semesters = pgTable('semesters', {
  id: serial('id').primaryKey(),
  academicYearId: integer('academic_year_id')
    .references(() => academicYears.id)
    .notNull(),
  courseId: integer('course_id')
    .references(() => courses.id)
    .notNull(),
  number: integer('number').notNull(),
  name: text('name').notNull(), // e.g., 'Semester V'
  section: text('section').notNull(), // e.g., '5CSE24'
  classAdvisor: text('class_advisor').notNull(),
  startDate: text('start_date').notNull(),
  endDate: text('end_date').notNull(),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const students = pgTable('students', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id)
    .notNull(),
  srn: text('srn').notNull().unique(),
  fullName: text('full_name').notNull(),
  departmentId: integer('department_id')
    .references(() => departments.id)
    .notNull(),
  courseId: integer('course_id')
    .references(() => courses.id)
    .notNull(),
  currentSemester: integer('current_semester').notNull().default(5),
  section: text('section').notNull().default('5CSE24'),
  batch: text('batch').notNull().default('B1'), // 'B1' | 'B2'
  proctorGroup: text('proctor_group').notNull().default('P1'), // 'P1' | 'P2'
  isLateralEntry: boolean('is_lateral_entry').notNull().default(false),
  admissionYear: integer('admission_year').notNull().default(2024),
  guardianName: text('guardian_name'),
  guardianPhone: text('guardian_phone'),
  address: text('address'),
  sem1Sgpa: real('sem1_sgpa').notNull().default(0),
  sem2Sgpa: real('sem2_sgpa').notNull().default(0),
  sem3Sgpa: real('sem3_sgpa').notNull().default(0),
  sem4Sgpa: real('sem4_sgpa').notNull().default(0),
  creditsCompleted: integer('credits_completed').notNull().default(112),
  percentile: real('percentile').notNull().default(0),
  cgpa: real('cgpa').notNull().default(0),
  academicStanding: text('academic_standing').notNull().default('Good Standing'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const faculty = pgTable('faculty', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id)
    .notNull(),
  employeeId: text('employee_id').notNull().unique(),
  courseCode: text('course_code').notNull().default(''),
  fullName: text('full_name').notNull(),
  departmentId: integer('department_id')
    .references(() => departments.id)
    .notNull(),
  designation: text('designation').notNull(),
  specialization: text('specialization'),
  qualification: text('qualification'),
  isClassAdvisor: boolean('is_class_advisor').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const subjects = pgTable('subjects', {
  id: serial('id').primaryKey(),
  courseId: integer('course_id')
    .references(() => courses.id)
    .notNull(),
  departmentId: integer('department_id')
    .references(() => departments.id)
    .notNull(),
  semesterNumber: integer('semester_number').notNull().default(5),
  code: text('code').notNull().unique(),
  shortCode: text('short_code').notNull(),
  name: text('name').notNull(),
  subjectType: text('subject_type').notNull().default('theory'), // 'theory' | 'lab' | 'elective' | 'vap' | 'proctor'
  credits: integer('credits').notNull().default(3),
  maxInternalMarks: integer('max_internal_marks').notNull().default(50),
  maxExternalMarks: integer('max_external_marks').notNull().default(50),
  maxTotalMarks: integer('max_total_marks').notNull().default(100),
  passMinTotal: integer('pass_min_total').notNull().default(40),
  passMinExternal: integer('pass_min_external').notNull().default(18),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const facultyAllocations = pgTable('faculty_allocations', {
  id: serial('id').primaryKey(),
  facultyId: integer('faculty_id')
    .references(() => faculty.id)
    .notNull(),
  subjectId: integer('subject_id')
    .references(() => subjects.id)
    .notNull(),
  semesterId: integer('semester_id')
    .references(() => semesters.id)
    .notNull(),
  section: text('section').notNull().default('5CSE24'),
  batchGroup: text('batch_group').notNull().default('ALL'), // 'ALL' | 'B1' | 'B2' | 'P1' | 'P2' | 'CTVA1' | 'CTVA2'
  roomCode: text('room_code'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const enrollments = pgTable(
  'enrollments',
  {
    id: serial('id').primaryKey(),
    studentId: integer('student_id')
      .references(() => students.id)
      .notNull(),
    subjectId: integer('subject_id')
      .references(() => subjects.id)
      .notNull(),
    semesterId: integer('semester_id')
      .references(() => semesters.id)
      .notNull(),
    academicYearId: integer('academic_year_id')
      .references(() => academicYears.id)
      .notNull(),
    status: text('status').notNull().default('active'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('enrollments_student_subject_sem_idx').on(table.studentId, table.subjectId, table.semesterId)]
);

export const timetableSlots = pgTable('timetable_slots', {
  id: serial('id').primaryKey(),
  semesterId: integer('semester_id')
    .references(() => semesters.id)
    .notNull(),
  section: text('section').notNull().default('5CSE24'),
  dayOfWeek: text('day_of_week').notNull(), // 'MON' | 'TUE' | 'WED' | 'THUR' | 'FRI'
  periodNumber: integer('period_number').notNull(),
  timeRange: text('time_range').notNull(),
  subjectId: integer('subject_id').references(() => subjects.id),
  shortLabel: text('short_label').notNull(),
  facultyName: text('faculty_name'),
  roomCode: text('room_code'),
  batchGroup: text('batch_group').notNull().default('ALL'),
  slotType: text('slot_type').notNull().default('lecture'), // 'lecture' | 'lab' | 'vap' | 'proctor' | 'activity' | 'break'
});

export const examinations = pgTable('examinations', {
  id: serial('id').primaryKey(),
  semesterId: integer('semester_id')
    .references(() => semesters.id)
    .notNull(),
  subjectId: integer('subject_id')
    .references(() => subjects.id)
    .notNull(),
  name: text('name').notNull(),
  examType: text('exam_type').notNull().default('final'),
  examDate: text('exam_date').notNull(),
  startTime: text('start_time').notNull().default('09:30'),
  roomCode: text('room_code').notNull().default('A409'),
  maxInternal: integer('max_internal').notNull().default(50),
  maxExternal: integer('max_external').notNull().default(50),
  maxTotal: integer('max_total').notNull().default(100),
  publishStatus: text('publish_status').notNull().default('draft'), // 'draft' | 'submitted' | 'approved' | 'published'
  submittedByFacultyId: integer('submitted_by_faculty_id').references(() => faculty.id),
  approvedByUserId: integer('approved_by_user_id').references(() => users.id),
  publishedAt: timestamp('published_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const marks = pgTable(
  'marks',
  {
    id: serial('id').primaryKey(),
    studentId: integer('student_id')
      .references(() => students.id)
      .notNull(),
    examinationId: integer('examination_id')
      .references(() => examinations.id)
      .notNull(),
    subjectId: integer('subject_id')
      .references(() => subjects.id)
      .notNull(),
    semesterId: integer('semester_id')
      .references(() => semesters.id)
      .notNull(),
    internalMarks: real('internal_marks').notNull().default(0),
    externalMarks: real('external_marks').notNull().default(0),
    totalMarks: real('total_marks').notNull().default(0),
    percentage: real('percentage').notNull().default(0),
    grade: text('grade').notNull().default('F'),
    gradePoints: real('grade_points').notNull().default(0),
    isPass: boolean('is_pass').notNull().default(false),
    isBacklog: boolean('is_backlog').notNull().default(false),
    status: text('status').notNull().default('draft'), // 'draft' | 'submitted' | 'published' | 'corrected'
    remarks: text('remarks'),
    enteredByUserId: integer('entered_by_user_id').references(() => users.id),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('marks_student_exam_idx').on(table.studentId, table.examinationId)]
);

export const results = pgTable(
  'results',
  {
    id: serial('id').primaryKey(),
    studentId: integer('student_id')
      .references(() => students.id)
      .notNull(),
    semesterId: integer('semester_id')
      .references(() => semesters.id)
      .notNull(),
    semesterNumber: integer('semester_number').notNull(),
    totalMarksObtained: real('total_marks_obtained').notNull().default(0),
    totalMaxMarks: real('total_max_marks').notNull().default(0),
    percentage: real('percentage').notNull().default(0),
    sgpa: real('sgpa').notNull().default(0),
    cgpa: real('cgpa').notNull().default(0),
    creditsEarned: integer('credits_earned').notNull().default(0),
    creditsTotal: integer('credits_total').notNull().default(0),
    backlogCount: integer('backlog_count').notNull().default(0),
    resultStatus: text('result_status').notNull().default('PENDING'), // 'PASS' | 'FAIL' | 'PENDING'
    rankInSection: integer('rank_in_section'),
    publishStatus: text('publish_status').notNull().default('draft'), // 'draft' | 'published'
    publishedAt: timestamp('published_at'),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('results_student_sem_idx').on(table.studentId, table.semesterId)]
);

export const grades = pgTable('grades', {
  id: serial('id').primaryKey(),
  letter: text('letter').notNull().unique(),
  minPercentage: real('min_percentage').notNull(),
  maxPercentage: real('max_percentage').notNull(),
  gradePoints: real('grade_points').notNull(),
  description: text('description').notNull(),
});

export const revaluationRequests = pgTable('revaluation_requests', {
  id: serial('id').primaryKey(),
  studentId: integer('student_id')
    .references(() => students.id)
    .notNull(),
  markId: integer('mark_id')
    .references(() => marks.id)
    .notNull(),
  subjectId: integer('subject_id')
    .references(() => subjects.id)
    .notNull(),
  examinationId: integer('examination_id')
    .references(() => examinations.id)
    .notNull(),
  component: text('component').notNull().default('external'), // 'internal' | 'external' | 'totaling'
  reason: text('reason').notNull(),
  originalInternal: real('original_internal').notNull(),
  originalExternal: real('original_external').notNull(),
  originalTotal: real('original_total').notNull(),
  proposedInternal: real('proposed_internal'),
  proposedExternal: real('proposed_external'),
  proposedTotal: real('proposed_total'),
  status: text('status').notNull().default('pending'), // 'pending' | 'faculty_reviewed' | 'approved' | 'rejected'
  facultyComment: text('faculty_comment'),
  adminComment: text('admin_comment'),
  reviewedByFacultyId: integer('reviewed_by_faculty_id').references(() => faculty.id),
  resolvedByAdminId: integer('resolved_by_admin_id').references(() => users.id),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const marksheetFiles = pgTable('marksheet_files', {
  id: serial('id').primaryKey(),
  studentId: integer('student_id')
    .references(() => students.id)
    .notNull(),
  semesterId: integer('semester_id')
    .references(() => semesters.id)
    .notNull(),
  fileName: text('file_name').notNull(),
  storagePath: text('storage_path').notNull(),
  checksumSha256: text('checksum_sha256').notNull(),
  fileSizeBytes: integer('file_size_bytes').notNull(),
  generatedAt: timestamp('generated_at').defaultNow().notNull(),
});

export const notifications = pgTable('notifications', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').references(() => users.id),
  targetRole: text('target_role').notNull().default('all'),
  title: text('title').notNull(),
  message: text('message').notNull(),
  category: text('category').notNull().default('system'), // 'result' | 'revaluation' | 'exam' | 'system'
  isRead: boolean('is_read').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const auditLogs = pgTable('audit_logs', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').references(() => users.id),
  actorEmail: text('actor_email'),
  actorRole: text('actor_role'),
  action: text('action').notNull(),
  resourceType: text('resource_type').notNull(),
  resourceId: text('resource_id'),
  details: text('details'),
  ipAddress: text('ip_address'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const attendance = pgTable('attendance', {
  id: serial('id').primaryKey(),
  studentId: integer('student_id')
    .references(() => students.id)
    .notNull(),
  subjectId: integer('subject_id')
    .references(() => subjects.id)
    .notNull(),
  semesterId: integer('semester_id')
    .references(() => semesters.id)
    .notNull(),
  date: text('date').notNull(),
  status: text('status').notNull().default('present'), // 'present' | 'absent' | 'late' | 'excused'
  markedByUserId: integer('marked_by_user_id').references(() => users.id),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const aiConversations = pgTable('ai_conversations', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id)
    .notNull(),
  roleContext: text('role_context').notNull().default('student'),
  prompt: text('prompt').notNull(),
  response: text('response').notNull(),
  modelUsed: text('model_used').notNull().default('gemini-4-hydrogen'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// Relations
export const usersRelations = relations(users, ({ one, many }) => ({
  student: one(students, { fields: [users.id], references: [students.userId] }),
  faculty: one(faculty, { fields: [users.id], references: [faculty.userId] }),
  notifications: many(notifications),
  auditLogs: many(auditLogs),
}));

export const studentsRelations = relations(students, ({ one, many }) => ({
  user: one(users, { fields: [students.userId], references: [users.id] }),
  department: one(departments, { fields: [students.departmentId], references: [departments.id] }),
  course: one(courses, { fields: [students.courseId], references: [courses.id] }),
  marks: many(marks),
  results: many(results),
  revaluationRequests: many(revaluationRequests),
}));

export const facultyRelations = relations(faculty, ({ one, many }) => ({
  user: one(users, { fields: [faculty.userId], references: [users.id] }),
  department: one(departments, { fields: [faculty.departmentId], references: [departments.id] }),
  allocations: many(facultyAllocations),
}));

export const subjectsRelations = relations(subjects, ({ one, many }) => ({
  course: one(courses, { fields: [subjects.courseId], references: [courses.id] }),
  department: one(departments, { fields: [subjects.departmentId], references: [departments.id] }),
  examinations: many(examinations),
  allocations: many(facultyAllocations),
}));

export const marksRelations = relations(marks, ({ one }) => ({
  student: one(students, { fields: [marks.studentId], references: [students.id] }),
  examination: one(examinations, { fields: [marks.examinationId], references: [examinations.id] }),
  subject: one(subjects, { fields: [marks.subjectId], references: [subjects.id] }),
  semester: one(semesters, { fields: [marks.semesterId], references: [semesters.id] }),
}));
