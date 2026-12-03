import { Router, type Response } from 'express';
import { asc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db/index.ts';
import * as XLSX from 'xlsx';
import {
  academicYears,
  attendance,
  auditLogs,
  courses,
  departments,
  enrollments,
  examinations,
  faculty,
  facultyAllocations,
  grades,
  marks,
  marksheetFiles,
  results,
  revaluationRequests,
  semesters,
  students,
  subjects,
  timetableSlots,
  users,
} from '../db/schema.ts';
import { ensureDatabaseSeeded } from '../db/seed.ts';
import { recalculateSemesterResults } from '../db/academic-engine.ts';
import { requireAuth, requireRoles, type AuthRequest } from '../middleware/auth.ts';

export const academicRouter = Router();

academicRouter.use(requireAuth);

academicRouter.get('/structure', async (_req: AuthRequest, res: Response) => {
  try {
    await ensureDatabaseSeeded();
    const [allDepts, allYears, allCourses, allSemesters, allSubjects, allGrades, allAllocations, allFaculty, allSlots] =
      await Promise.all([
        db.select().from(departments).orderBy(asc(departments.id)),
        db.select().from(academicYears).orderBy(asc(academicYears.id)),
        db.select().from(courses).orderBy(asc(courses.id)),
        db.select().from(semesters).orderBy(asc(semesters.id)),
        db.select().from(subjects).orderBy(asc(subjects.id)),
        db.select().from(grades).orderBy(asc(grades.id)),
        db.select().from(facultyAllocations),
        db.select().from(faculty),
        db.select().from(timetableSlots).orderBy(asc(timetableSlots.periodNumber)),
      ]);

    const facultyMap = new Map(allFaculty.map((f) => [f.id, f]));
    const subjectMap = new Map(allSubjects.map((s) => [s.id, s]));

    const allocations = allAllocations.map((a) => ({
      ...a,
      facultyName: facultyMap.get(a.facultyId)?.fullName ?? 'TBA',
      facultyCourseCode: facultyMap.get(a.facultyId)?.courseCode ?? '',
      facultyDesignation: facultyMap.get(a.facultyId)?.designation ?? '',
      subjectCode: subjectMap.get(a.subjectId)?.code ?? '',
      subjectShortCode: subjectMap.get(a.subjectId)?.shortCode ?? '',
      subjectName: subjectMap.get(a.subjectId)?.name ?? '',
    }));

    res.json({
      departments: allDepts,
      academicYears: allYears,
      courses: allCourses,
      semesters: allSemesters,
      subjects: allSubjects,
      grades: allGrades,
      allocations,
      timetableSlots: allSlots,
    });
  } catch (error) {
    console.error('Error loading academic structure:', error);
    res.status(500).json({ error: 'Failed to load academic structure.' });
  }
});

academicRouter.get('/students', async (req: AuthRequest, res: Response) => {
  try {
    await ensureDatabaseSeeded();
    const user = req.dbUser!;

    const [allResults, allDepts] = await Promise.all([
      db.select().from(results),
      db.select().from(departments),
    ]);
    const resultMap = new Map(allResults.map((r) => [r.studentId, r]));
    const deptMap = new Map(allDepts.map((d) => [d.id, d]));

    let rows = await db.select().from(students).orderBy(asc(students.srn));
    if (user.role === 'student') {
      rows = user.student ? rows.filter((s) => s.id === user.student!.id) : [];
    }

    const enriched = rows.map((s) => {
      const r = resultMap.get(s.id);
      return {
        ...s,
        departmentCode: deptMap.get(s.departmentId)?.code ?? 'CSE',
        departmentName: deptMap.get(s.departmentId)?.name ?? 'Computer Science & Engineering',
        sgpa: r?.sgpa ?? 0,
        backlogCount: r?.backlogCount ?? 0,
        resultStatus: r?.resultStatus ?? 'PENDING',
        rankInSection: r?.rankInSection ?? null,
      };
    });

    res.json({ students: enriched });
  } catch (error) {
    console.error('Error loading students:', error);
    res.status(500).json({ error: 'Failed to load student roster.' });
  }
});

academicRouter.get('/students/template', requireRoles('admin', 'faculty'), async (req: AuthRequest, res: Response) => {
  try {
    await ensureDatabaseSeeded();
    const format = String(req.query.format || 'csv').toLowerCase();
    const existing = await db.select().from(students).orderBy(asc(students.srn)).limit(5);
    const sampleRows =
      existing.length > 0
        ? existing.map((s) => ({
            SRN: s.srn,
            FullName: s.fullName,
            Batch: s.batch,
            ProctorGroup: s.proctorGroup,
            IsLateralEntry: s.isLateralEntry ? 'YES' : 'NO',
            GuardianName: s.guardianName ?? '',
            GuardianPhone: s.guardianPhone ?? '',
            Address: s.address ?? 'Bengaluru, Karnataka',
            Sem1SGPA: s.sem1Sgpa || 8.2,
            Sem2SGPA: s.sem2Sgpa || 8.3,
            Sem3SGPA: s.sem3Sgpa || 8.4,
            Sem4SGPA: s.sem4Sgpa || 8.5,
          }))
        : [
            {
              SRN: '24SUUBECS1450',
              FullName: 'AARAV SHARMA',
              Batch: 'B1',
              ProctorGroup: 'P1',
              IsLateralEntry: 'NO',
              GuardianName: 'Rajesh Sharma',
              GuardianPhone: '+91-98450-12345',
              Address: 'Bengaluru, Karnataka',
              Sem1SGPA: 8.5,
              Sem2SGPA: 8.6,
              Sem3SGPA: 8.7,
              Sem4SGPA: 8.8,
            },
          ];

    if (format === 'xlsx') {
      const wb = XLSX.utils.book_new();
      const ws = XLSX.utils.json_to_sheet(sampleRows);
      XLSX.utils.book_append_sheet(wb, ws, '5CSE24_Roster');
      const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', 'attachment; filename="CloudCampus_5CSE24_Students_Template.xlsx"');
      res.send(buf);
      return;
    }

    const ws = XLSX.utils.json_to_sheet(sampleRows);
    const csv = XLSX.utils.sheet_to_csv(ws);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="CloudCampus_5CSE24_Students_Template.csv"');
    res.send(csv);
  } catch (error) {
    console.error('Error generating student template:', error);
    res.status(500).json({ error: 'Failed to generate student roster template.' });
  }
});

academicRouter.get('/students/:id/profile', async (req: AuthRequest, res: Response) => {
  try {
    await ensureDatabaseSeeded();
    const studentId = Number(req.params.id);
    if (!Number.isFinite(studentId)) {
      res.status(400).json({ error: 'Invalid student ID' });
      return;
    }
    if (req.dbUser!.role === 'student' && req.dbUser!.student?.id !== studentId) {
      res.status(403).json({ error: 'Students may only inspect their own full academic profile.' });
      return;
    }

    const [stu] = await db.select().from(students).where(eq(students.id, studentId)).limit(1);
    if (!stu) {
      res.status(404).json({ error: 'Student record not found in Cloud SQL.' });
      return;
    }

    const [stuUserRows, stuMarks, stuResults, stuAttendance, stuVault, allSubs, [dept], [sem5]] = await Promise.all([
      db.select().from(users).where(eq(users.id, stu.userId)).limit(1),
      db.select().from(marks).where(eq(marks.studentId, stu.id)),
      db.select().from(results).where(eq(results.studentId, stu.id)),
      db.select().from(attendance).where(eq(attendance.studentId, stu.id)),
      db.select().from(marksheetFiles).where(eq(marksheetFiles.studentId, stu.id)),
      db.select().from(subjects),
      db.select().from(departments).where(eq(departments.id, stu.departmentId)).limit(1),
      db.select().from(semesters).where(eq(semesters.isActive, true)).limit(1),
    ]);

    const subMap = new Map(allSubs.map((s) => [s.id, s]));
    const summary = stuResults[0] ?? null;
    const currentSgpa = summary?.sgpa ?? 0;

    const subjectMarks = stuMarks.map((m) => {
      const sub = subMap.get(m.subjectId);
      return {
        markId: m.id,
        code: sub?.code ?? '',
        shortCode: sub?.shortCode ?? '',
        name: sub?.name ?? '',
        credits: sub?.credits ?? 3,
        internalMarks: m.internalMarks,
        externalMarks: m.externalMarks,
        totalMarks: m.totalMarks,
        grade: m.grade,
        gradePoints: m.gradePoints,
        isPass: m.isPass,
        status: m.status,
      };
    });

    const attBySub = new Map<number, { total: number; present: number }>();
    let totalAtt = 0;
    let presentAtt = 0;
    for (const a of stuAttendance) {
      const cur = attBySub.get(a.subjectId) ?? { total: 0, present: 0 };
      cur.total += 1;
      totalAtt += 1;
      if (a.status === 'present' || a.status === 'late' || a.status === 'excused') {
        cur.present += 1;
        presentAtt += 1;
      }
      attBySub.set(a.subjectId, cur);
    }

    const s1 = stu.sem1Sgpa > 0 ? stu.sem1Sgpa : Math.max(6.2, Number((stu.cgpa - 0.3).toFixed(2)));
    const s2 = stu.sem2Sgpa > 0 ? stu.sem2Sgpa : Math.max(6.4, Number((stu.cgpa - 0.2).toFixed(2)));
    const s3 = stu.sem3Sgpa > 0 ? stu.sem3Sgpa : Math.max(6.6, Number((stu.cgpa - 0.1).toFixed(2)));
    const s4 = stu.sem4Sgpa > 0 ? stu.sem4Sgpa : Math.max(6.8, Number((stu.cgpa - 0.04).toFixed(2)));

    res.json({
      student: {
        ...stu,
        email: stuUserRows[0]?.email ?? `${stu.srn.toLowerCase()}@cloudcampus.edu`,
        departmentName: dept?.name ?? 'Computer Science & Engineering',
        departmentCode: dept?.code ?? 'CSE',
        classAdvisor: sem5?.classAdvisor ?? 'Preetheshnaatha S R',
      },
      summary,
      semesterProgression: [
        { semester: 'Sem I', sgpa: s1, credits: stu.isLateralEntry ? 0 : 26 },
        { semester: 'Sem II', sgpa: s2, credits: stu.isLateralEntry ? 0 : 28 },
        { semester: 'Sem III', sgpa: s3, credits: 29 },
        { semester: 'Sem IV', sgpa: s4, credits: 29 },
        { semester: 'Sem V', sgpa: currentSgpa || stu.cgpa, credits: summary?.creditsEarned ?? 29 },
      ],
      subjectMarks,
      attendanceOverallPct: totalAtt > 0 ? Math.round((presentAtt / totalAtt) * 1000) / 10 : 92.0,
      attendanceSubjects: Array.from(attBySub.entries()).map(([subjectId, val]) => ({
        subjectId,
        shortCode: subMap.get(subjectId)?.shortCode ?? '',
        name: subMap.get(subjectId)?.name ?? '',
        present: val.present,
        total: val.total,
        percentage: val.total > 0 ? Math.round((val.present / val.total) * 1000) / 10 : 0,
      })),
      vaultFiles: stuVault,
    });
  } catch (error) {
    console.error('Error fetching student full profile:', error);
    res.status(500).json({ error: 'Failed to load student academic profile.' });
  }
});

const createStudentSchema = z.object({
  srn: z
    .string()
    .trim()
    .min(6)
    .max(24)
    .transform((v) => v.toUpperCase().replace(/\s+/g, '')),
  fullName: z.string().trim().min(2).max(120),
  email: z.string().email().optional(),
  departmentId: z.number().int().positive().default(1),
  courseId: z.number().int().positive().default(1),
  batch: z.enum(['B1', 'B2']).default('B1'),
  proctorGroup: z.enum(['P1', 'P2']).default('P1'),
  isLateralEntry: z.boolean().default(false),
  guardianName: z.string().optional(),
  guardianPhone: z.string().optional(),
  address: z.string().optional(),
  sem1Sgpa: z.number().min(0).max(10).default(8.2),
  sem2Sgpa: z.number().min(0).max(10).default(8.3),
  sem3Sgpa: z.number().min(0).max(10).default(8.4),
  sem4Sgpa: z.number().min(0).max(10).default(8.5),
});

academicRouter.post('/students', requireRoles('admin', 'faculty'), async (req: AuthRequest, res: Response) => {
  try {
    const parsed = createStudentSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid student data', details: parsed.error.flatten() });
      return;
    }

    const srn = parsed.data.srn;
    if (!/^24SUUBE(L)?CS\d{2,4}$/.test(srn)) {
      res.status(400).json({
        error: 'SRN must follow canonical university format without spaces (e.g., 24SUUBECS1450 or 24SUUBELCS056).',
      });
      return;
    }

    const existing = await db.select().from(students).where(eq(students.srn, srn)).limit(1);
    if (existing.length > 0) {
      res.status(409).json({ error: `Student with SRN ${srn} already exists in Cloud SQL.` });
      return;
    }

    const parts = parsed.data.fullName.split(/\s+/);
    const email = (parsed.data.email || `${srn.toLowerCase()}@cloudcampus.edu`).toLowerCase();

    const [createdUser] = await db
      .insert(users)
      .values({
        uid: `seed-student-${srn}`,
        email,
        firstName: parts[0] || srn,
        lastName: parts.slice(1).join(' ') || 'CSE',
        role: 'student',
        avatarUrl: '/assets/images/avatar_student_profile.jpg',
      })
      .returning();

    const avgPrior = Number(
      ((parsed.data.sem1Sgpa + parsed.data.sem2Sgpa + parsed.data.sem3Sgpa + parsed.data.sem4Sgpa) / 4).toFixed(2)
    );

    const [createdStudent] = await db
      .insert(students)
      .values({
        userId: createdUser.id,
        srn,
        fullName: parsed.data.fullName.toUpperCase(),
        departmentId: parsed.data.departmentId,
        courseId: parsed.data.courseId,
        currentSemester: 5,
        section: '5CSE24',
        batch: parsed.data.batch,
        proctorGroup: parsed.data.proctorGroup,
        isLateralEntry: parsed.data.isLateralEntry,
        admissionYear: 2024,
        guardianName: parsed.data.guardianName ?? null,
        guardianPhone: parsed.data.guardianPhone ?? null,
        address: parsed.data.address ?? 'Bengaluru, Karnataka',
        sem1Sgpa: parsed.data.sem1Sgpa,
        sem2Sgpa: parsed.data.sem2Sgpa,
        sem3Sgpa: parsed.data.sem3Sgpa,
        sem4Sgpa: parsed.data.sem4Sgpa,
        creditsCompleted: parsed.data.isLateralEntry ? 64 : 112,
        cgpa: avgPrior,
        percentile: 50.0,
        academicStanding: avgPrior >= 8.5 ? 'Distinction' : 'Good Standing',
      })
      .returning();

    // Auto-enroll in active Semester V subjects
    const [sem5] = await db.select().from(semesters).where(eq(semesters.isActive, true)).limit(1);
    const [curYear] = await db.select().from(academicYears).where(eq(academicYears.isCurrent, true)).limit(1);
    const allSubs = await db.select().from(subjects).where(eq(subjects.semesterNumber, 5));
    if (sem5 && curYear) {
      const enrollRows = allSubs
        .filter((sub) => sub.subjectType !== 'proctor' && sub.subjectType !== 'vap')
        .map((sub) => ({
          studentId: createdStudent.id,
          subjectId: sub.id,
          semesterId: sem5.id,
          academicYearId: curYear.id,
          status: 'active',
        }));
      if (enrollRows.length > 0) {
        await db.insert(enrollments).values(enrollRows).onConflictDoNothing();
      }
    }

    await db.insert(auditLogs).values({
      userId: req.dbUser!.id,
      actorEmail: req.dbUser!.email,
      actorRole: req.dbUser!.role,
      action: 'CREATE_STUDENT',
      resourceType: 'student',
      resourceId: createdStudent.srn,
      details: `Inserted student ${createdStudent.fullName} (${createdStudent.srn}) into Cloud SQL 5CSE24 (Batch ${createdStudent.batch}, Proctor ${createdStudent.proctorGroup}, CGPA ${createdStudent.cgpa}).`,
      ipAddress: req.ip || '127.0.0.1',
    });

    res.status(201).json({ student: createdStudent });
  } catch (error) {
    console.error('Error creating student:', error);
    res.status(500).json({ error: 'Failed to register student in Cloud SQL.' });
  }
});

const updateStudentSchema = z.object({
  fullName: z.string().trim().min(2).max(120).optional(),
  batch: z.enum(['B1', 'B2']).optional(),
  proctorGroup: z.enum(['P1', 'P2']).optional(),
  isLateralEntry: z.boolean().optional(),
  guardianName: z.string().max(120).nullable().optional(),
  guardianPhone: z.string().max(32).nullable().optional(),
  address: z.string().max(240).nullable().optional(),
  sem1Sgpa: z.number().min(0).max(10).optional(),
  sem2Sgpa: z.number().min(0).max(10).optional(),
  sem3Sgpa: z.number().min(0).max(10).optional(),
  sem4Sgpa: z.number().min(0).max(10).optional(),
  academicStanding: z.string().max(48).optional(),
});

academicRouter.patch('/students/:id', requireRoles('admin', 'faculty'), async (req: AuthRequest, res: Response) => {
  try {
    const studentId = Number(req.params.id);
    const parsed = updateStudentSchema.safeParse(req.body);
    if (!parsed.success || !Number.isFinite(studentId)) {
      res.status(400).json({ error: 'Invalid student update payload', details: parsed.success ? null : parsed.error.flatten() });
      return;
    }

    const [existing] = await db.select().from(students).where(eq(students.id, studentId)).limit(1);
    if (!existing) {
      res.status(404).json({ error: 'Student not found in Cloud SQL.' });
      return;
    }

    const changes: string[] = [];
    const updatePayload: Record<string, unknown> = {};
    if (parsed.data.fullName !== undefined && parsed.data.fullName.toUpperCase() !== existing.fullName) {
      updatePayload.fullName = parsed.data.fullName.toUpperCase();
      changes.push(`name: ${existing.fullName} -> ${updatePayload.fullName}`);
    }
    if (parsed.data.batch !== undefined && parsed.data.batch !== existing.batch) {
      updatePayload.batch = parsed.data.batch;
      changes.push(`batch: ${existing.batch} -> ${parsed.data.batch}`);
    }
    if (parsed.data.proctorGroup !== undefined && parsed.data.proctorGroup !== existing.proctorGroup) {
      updatePayload.proctorGroup = parsed.data.proctorGroup;
      changes.push(`proctor: ${existing.proctorGroup} -> ${parsed.data.proctorGroup}`);
    }
    if (parsed.data.isLateralEntry !== undefined) updatePayload.isLateralEntry = parsed.data.isLateralEntry;
    if (parsed.data.guardianName !== undefined) updatePayload.guardianName = parsed.data.guardianName;
    if (parsed.data.guardianPhone !== undefined) updatePayload.guardianPhone = parsed.data.guardianPhone;
    if (parsed.data.address !== undefined) updatePayload.address = parsed.data.address;
    if (parsed.data.sem1Sgpa !== undefined) updatePayload.sem1Sgpa = parsed.data.sem1Sgpa;
    if (parsed.data.sem2Sgpa !== undefined) updatePayload.sem2Sgpa = parsed.data.sem2Sgpa;
    if (parsed.data.sem3Sgpa !== undefined) updatePayload.sem3Sgpa = parsed.data.sem3Sgpa;
    if (parsed.data.sem4Sgpa !== undefined) updatePayload.sem4Sgpa = parsed.data.sem4Sgpa;
    if (parsed.data.academicStanding !== undefined) {
      updatePayload.academicStanding = parsed.data.academicStanding;
      changes.push(`standing: ${existing.academicStanding} -> ${parsed.data.academicStanding}`);
    }

    if (Object.keys(updatePayload).length === 0) {
      res.json({ student: existing });
      return;
    }

    const [updated] = await db
      .update(students)
      .set(updatePayload)
      .where(eq(students.id, studentId))
      .returning();

    if (parsed.data.fullName) {
      const parts = parsed.data.fullName.trim().split(/\s+/);
      await db
        .update(users)
        .set({
          firstName: parts[0] || updated.srn,
          lastName: parts.slice(1).join(' ') || 'CSE',
        })
        .where(eq(users.id, existing.userId));
    }

    const [sem5] = await db.select().from(semesters).where(eq(semesters.isActive, true)).limit(1);
    if (
      sem5 &&
      (parsed.data.sem1Sgpa !== undefined ||
        parsed.data.sem2Sgpa !== undefined ||
        parsed.data.sem3Sgpa !== undefined ||
        parsed.data.sem4Sgpa !== undefined)
    ) {
      await recalculateSemesterResults(sem5.id);
    }

    const [fresh] = await db.select().from(students).where(eq(students.id, studentId)).limit(1);

    await db.insert(auditLogs).values({
      userId: req.dbUser!.id,
      actorEmail: req.dbUser!.email,
      actorRole: req.dbUser!.role,
      action: 'UPDATE_STUDENT',
      resourceType: 'student',
      resourceId: existing.srn,
      details:
        changes.length > 0
          ? `Updated ${existing.srn}: ${changes.join(', ')}.`
          : `Updated profile / Sem I-IV stats for ${existing.srn} in Cloud SQL.`,
      ipAddress: req.ip || '127.0.0.1',
    });

    res.json({ student: fresh ?? updated });
  } catch (error) {
    console.error('Error updating student:', error);
    res.status(500).json({ error: 'Failed to update student record in Cloud SQL.' });
  }
});

academicRouter.delete('/students/:id', requireRoles('admin', 'faculty'), async (req: AuthRequest, res: Response) => {
  try {
    const studentId = Number(req.params.id);
    if (!Number.isFinite(studentId)) {
      res.status(400).json({ error: 'Invalid student ID' });
      return;
    }

    const [existing] = await db.select().from(students).where(eq(students.id, studentId)).limit(1);
    if (!existing) {
      res.status(404).json({ error: 'Student record not found in Cloud SQL.' });
      return;
    }

    if (req.dbUser!.student?.id === studentId) {
      res.status(409).json({ error: 'Cannot delete the student profile currently bound to your active session.' });
      return;
    }

    await db.transaction(async (tx) => {
      await tx.delete(revaluationRequests).where(eq(revaluationRequests.studentId, studentId));
      await tx.delete(marksheetFiles).where(eq(marksheetFiles.studentId, studentId));
      await tx.delete(attendance).where(eq(attendance.studentId, studentId));
      await tx.delete(marks).where(eq(marks.studentId, studentId));
      await tx.delete(results).where(eq(results.studentId, studentId));
      await tx.delete(enrollments).where(eq(enrollments.studentId, studentId));
      await tx.delete(students).where(eq(students.id, studentId));
    });

    const [sem5] = await db.select().from(semesters).where(eq(semesters.isActive, true)).limit(1);
    if (sem5) {
      await recalculateSemesterResults(sem5.id);
    }

    await db.insert(auditLogs).values({
      userId: req.dbUser!.id,
      actorEmail: req.dbUser!.email,
      actorRole: req.dbUser!.role,
      action: 'DELETE_STUDENT',
      resourceType: 'student',
      resourceId: existing.srn,
      details: `Removed student ${existing.fullName} (${existing.srn}) and cascaded dependent marks/enrollments in Cloud SQL.`,
      ipAddress: req.ip || '127.0.0.1',
    });

    res.json({ deletedSrn: existing.srn, studentId });
  } catch (error) {
    console.error('Error deleting student:', error);
    res.status(500).json({ error: 'Failed to delete student from Cloud SQL.' });
  }
});

academicRouter.post('/students/import', requireRoles('admin', 'faculty'), async (req: AuthRequest, res: Response) => {
  try {
    await ensureDatabaseSeeded();
    const schema = z.object({
      fileBase64: z.string().optional(),
      csvText: z.string().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success || (!parsed.data.fileBase64 && !parsed.data.csvText)) {
      res.status(400).json({ error: 'Provide a CSV or Excel (.xlsx) roster file.' });
      return;
    }

    let rawRows: Array<Record<string, unknown>> = [];
    if (parsed.data.fileBase64) {
      const base64Clean = parsed.data.fileBase64.includes(',')
        ? parsed.data.fileBase64.split(',')[1]
        : parsed.data.fileBase64;
      const buf = Buffer.from(base64Clean, 'base64');
      const wb = XLSX.read(buf, { type: 'buffer' });
      rawRows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]]);
    } else if (parsed.data.csvText) {
      const wb = XLSX.read(parsed.data.csvText, { type: 'string' });
      rawRows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]]);
    }

    if (rawRows.length === 0) {
      res.status(400).json({ error: 'No student rows found in uploaded spreadsheet.' });
      return;
    }

    const [[dept], [course], [sem5], [curYear], allSubs, existingStudents] = await Promise.all([
      db.select().from(departments).limit(1),
      db.select().from(courses).limit(1),
      db.select().from(semesters).where(eq(semesters.isActive, true)).limit(1),
      db.select().from(academicYears).where(eq(academicYears.isCurrent, true)).limit(1),
      db.select().from(subjects).where(eq(subjects.semesterNumber, 5)),
      db.select().from(students),
    ]);

    const existingMap = new Map(existingStudents.map((s) => [s.srn.toUpperCase(), s]));
    const errors: Array<{ row: number; srn: string; message: string }> = [];
    let createdCount = 0;
    let updatedCount = 0;

    for (let i = 0; i < rawRows.length; i += 1) {
      const r = rawRows[i];
      const srn = String(r.SRN ?? r.srn ?? '').toUpperCase().replace(/\s+/g, '').trim();
      const fullName = String(r.FullName ?? r.Name ?? r.fullName ?? '').trim().toUpperCase();
      const batch = String(r.Batch ?? r.batch ?? 'B1').toUpperCase().trim() === 'B2' ? 'B2' : 'B1';
      const proctorGroup = String(r.ProctorGroup ?? r.proctorGroup ?? 'P1').toUpperCase().trim() === 'P2' ? 'P2' : 'P1';
      const isLateral = ['YES', 'TRUE', '1', 'LE'].includes(
        String(r.IsLateralEntry ?? r.isLateralEntry ?? 'NO').toUpperCase().trim()
      );
      const guardianName = r.GuardianName ? String(r.GuardianName).trim() : null;
      const guardianPhone = r.GuardianPhone ? String(r.GuardianPhone).trim() : null;
      const address = r.Address ? String(r.Address).trim() : 'Bengaluru, Karnataka';
      const s1 = Number(r.Sem1SGPA ?? r.sem1Sgpa ?? 8.2);
      const s2 = Number(r.Sem2SGPA ?? r.sem2Sgpa ?? 8.3);
      const s3 = Number(r.Sem3SGPA ?? r.sem3Sgpa ?? 8.4);
      const s4 = Number(r.Sem4SGPA ?? r.sem4Sgpa ?? 8.5);

      if (!/^24SUUBE(L)?CS\d{2,4}$/.test(srn)) {
        errors.push({ row: i + 1, srn: srn || '(empty)', message: 'SRN must match 24SUUBECS#### or 24SUUBELCS###.' });
        continue;
      }
      if (!fullName || fullName.length < 2) {
        errors.push({ row: i + 1, srn, message: 'Missing FullName column value.' });
        continue;
      }

      const existing = existingMap.get(srn);
      if (existing) {
        await db
          .update(students)
          .set({
            fullName,
            batch,
            proctorGroup,
            isLateralEntry: isLateral,
            guardianName: guardianName ?? existing.guardianName,
            guardianPhone: guardianPhone ?? existing.guardianPhone,
            address,
            sem1Sgpa: Number.isFinite(s1) && s1 >= 0 && s1 <= 10 ? s1 : existing.sem1Sgpa,
            sem2Sgpa: Number.isFinite(s2) && s2 >= 0 && s2 <= 10 ? s2 : existing.sem2Sgpa,
            sem3Sgpa: Number.isFinite(s3) && s3 >= 0 && s3 <= 10 ? s3 : existing.sem3Sgpa,
            sem4Sgpa: Number.isFinite(s4) && s4 >= 0 && s4 <= 10 ? s4 : existing.sem4Sgpa,
          })
          .where(eq(students.id, existing.id));
        updatedCount += 1;
      } else {
        const parts = fullName.split(/\s+/);
        const [newUser] = await db
          .insert(users)
          .values({
            uid: `seed-student-${srn}`,
            email: `${srn.toLowerCase()}@cloudcampus.edu`,
            firstName: parts[0] || srn,
            lastName: parts.slice(1).join(' ') || 'CSE',
            role: 'student',
            avatarUrl: '/assets/images/avatar_student_profile.jpg',
          })
          .onConflictDoNothing()
          .returning();

        const userRow =
          newUser ??
          (await db.select().from(users).where(eq(users.uid, `seed-student-${srn}`)).limit(1))[0];

        if (!userRow) {
          errors.push({ row: i + 1, srn, message: 'Unable to provision student user record.' });
          continue;
        }

        const avgPrior = Number((((s1 || 8.2) + (s2 || 8.3) + (s3 || 8.4) + (s4 || 8.5)) / 4).toFixed(2));
        const [createdStu] = await db
          .insert(students)
          .values({
            userId: userRow.id,
            srn,
            fullName,
            departmentId: dept?.id ?? 1,
            courseId: course?.id ?? 1,
            currentSemester: 5,
            section: '5CSE24',
            batch,
            proctorGroup,
            isLateralEntry: isLateral,
            admissionYear: 2024,
            guardianName,
            guardianPhone,
            address,
            sem1Sgpa: Number.isFinite(s1) ? s1 : 8.2,
            sem2Sgpa: Number.isFinite(s2) ? s2 : 8.3,
            sem3Sgpa: Number.isFinite(s3) ? s3 : 8.4,
            sem4Sgpa: Number.isFinite(s4) ? s4 : 8.5,
            creditsCompleted: isLateral ? 64 : 112,
            cgpa: avgPrior,
            percentile: 50.0,
            academicStanding: avgPrior >= 8.5 ? 'Distinction' : 'Good Standing',
          })
          .returning();

        if (sem5 && curYear) {
          const enrollRows = allSubs
            .filter((sub) => sub.subjectType !== 'proctor' && sub.subjectType !== 'vap')
            .map((sub) => ({
              studentId: createdStu.id,
              subjectId: sub.id,
              semesterId: sem5.id,
              academicYearId: curYear.id,
              status: 'active',
            }));
          if (enrollRows.length > 0) {
            await db.insert(enrollments).values(enrollRows).onConflictDoNothing();
          }
        }
        existingMap.set(srn, createdStu);
        createdCount += 1;
      }
    }

    await db.insert(auditLogs).values({
      userId: req.dbUser!.id,
      actorEmail: req.dbUser!.email,
      actorRole: req.dbUser!.role,
      action: 'BULK_ROSTER_SYNC',
      resourceType: 'student',
      resourceId: '5CSE24',
      details: `Synchronized CSV/Excel roster into Cloud SQL: ${createdCount} inserted, ${updatedCount} updated, ${errors.length} skipped.`,
      ipAddress: req.ip || '127.0.0.1',
    });

    res.json({ createdCount, updatedCount, skippedCount: errors.length, errors });
  } catch (error) {
    console.error('Error syncing CSV/Excel student roster:', error);
    res.status(500).json({ error: 'Failed to synchronize student roster into Cloud SQL.' });
  }
});

academicRouter.get('/faculty', async (_req: AuthRequest, res: Response) => {
  try {
    await ensureDatabaseSeeded();
    const [allFaculty, allDepts, allAllocations, allSubjects] = await Promise.all([
      db.select().from(faculty).orderBy(asc(faculty.courseCode), asc(faculty.id)),
      db.select().from(departments),
      db.select().from(facultyAllocations),
      db.select().from(subjects),
    ]);

    const deptMap = new Map(allDepts.map((d) => [d.id, d]));
    const subMap = new Map(allSubjects.map((s) => [s.id, s]));

    const enriched = allFaculty.map((f) => {
      const assigned = allAllocations
        .filter((a) => a.facultyId === f.id)
        .map((a) => ({
          subjectId: a.subjectId,
          code: subMap.get(a.subjectId)?.code ?? '',
          shortCode: subMap.get(a.subjectId)?.shortCode ?? '',
          name: subMap.get(a.subjectId)?.name ?? '',
          batchGroup: a.batchGroup,
          roomCode: a.roomCode,
        }));
      return {
        ...f,
        departmentCode: deptMap.get(f.departmentId)?.code ?? 'CSE',
        assignedSubjects: assigned,
      };
    });

    res.json({ faculty: enriched });
  } catch (error) {
    console.error('Error loading faculty:', error);
    res.status(500).json({ error: 'Failed to load faculty directory.' });
  }
});

academicRouter.patch('/faculty/:id', requireRoles('admin'), async (req: AuthRequest, res: Response) => {
  try {
    const facultyId = Number(req.params.id);
    const schema = z.object({
      courseCode: z.string().trim().min(3).max(24).optional(),
      designation: z.string().trim().min(2).max(120).optional(),
      specialization: z.string().trim().max(160).optional(),
      isClassAdvisor: z.boolean().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success || !Number.isFinite(facultyId)) {
      res.status(400).json({ error: 'Invalid faculty update payload.' });
      return;
    }

    const nextCourseCode = parsed.data.courseCode?.toUpperCase().trim();
    if (nextCourseCode && (/^24SUUBE/i.test(nextCourseCode) || /^UBE(L)?CS/i.test(nextCourseCode))) {
      res.status(400).json({
        error: 'Faculty members must use Subject Course Codes (e.g. 24BECSE501), never a Student SRN.',
      });
      return;
    }

    const [existing] = await db.select().from(faculty).where(eq(faculty.id, facultyId)).limit(1);
    if (!existing) {
      res.status(404).json({ error: 'Faculty record not found.' });
      return;
    }

    const [updated] = await db
      .update(faculty)
      .set({
        ...(nextCourseCode !== undefined ? { courseCode: nextCourseCode } : {}),
        ...(parsed.data.designation !== undefined ? { designation: parsed.data.designation } : {}),
        ...(parsed.data.specialization !== undefined ? { specialization: parsed.data.specialization } : {}),
        ...(parsed.data.isClassAdvisor !== undefined ? { isClassAdvisor: parsed.data.isClassAdvisor } : {}),
      })
      .where(eq(faculty.id, facultyId))
      .returning();

    await db.insert(auditLogs).values({
      userId: req.dbUser!.id,
      actorEmail: req.dbUser!.email,
      actorRole: req.dbUser!.role,
      action: 'UPDATE_FACULTY_COURSE_CODE',
      resourceType: 'faculty',
      resourceId: updated.courseCode || updated.employeeId,
      details: `Updated Faculty ${updated.fullName} subject course code (${existing.courseCode || '—'} -> ${updated.courseCode}).`,
      ipAddress: req.ip || '127.0.0.1',
    });

    res.json({ faculty: updated });
  } catch (error) {
    console.error('Error updating faculty record:', error);
    res.status(500).json({ error: 'Failed to update faculty course code.' });
  }
});

academicRouter.post('/departments', requireRoles('admin'), async (req: AuthRequest, res: Response) => {
  try {
    const schema = z.object({
      code: z.string().trim().min(2).max(12),
      name: z.string().trim().min(3).max(120),
      headName: z.string().trim().min(2).max(100),
      description: z.string().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid department payload' });
      return;
    }

    const [created] = await db
      .insert(departments)
      .values({
        code: parsed.data.code.toUpperCase(),
        name: parsed.data.name,
        headName: parsed.data.headName,
        description: parsed.data.description ?? null,
      })
      .returning();

    res.status(201).json({ department: created });
  } catch (error) {
    console.error('Error creating department:', error);
    res.status(500).json({ error: 'Failed to create department (code may already exist).' });
  }
});

academicRouter.post('/subjects', requireRoles('admin'), async (req: AuthRequest, res: Response) => {
  try {
    const schema = z.object({
      courseId: z.number().int().positive(),
      departmentId: z.number().int().positive(),
      semesterNumber: z.number().int().min(1).max(8),
      code: z.string().trim().min(3).max(24),
      shortCode: z.string().trim().min(2).max(12),
      name: z.string().trim().min(3).max(140),
      subjectType: z.enum(['theory', 'lab', 'elective', 'vap', 'proctor']).default('theory'),
      credits: z.number().int().min(0).max(6).default(3),
      maxInternalMarks: z.number().int().min(0).max(100).default(50),
      maxExternalMarks: z.number().int().min(0).max(100).default(50),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid subject payload' });
      return;
    }
    const maxTotal = parsed.data.maxInternalMarks + parsed.data.maxExternalMarks;
    const [created] = await db
      .insert(subjects)
      .values({
        courseId: parsed.data.courseId,
        departmentId: parsed.data.departmentId,
        semesterNumber: parsed.data.semesterNumber,
        code: parsed.data.code.toUpperCase(),
        shortCode: parsed.data.shortCode.toUpperCase(),
        name: parsed.data.name,
        subjectType: parsed.data.subjectType,
        credits: parsed.data.credits,
        maxInternalMarks: parsed.data.maxInternalMarks,
        maxExternalMarks: parsed.data.maxExternalMarks,
        maxTotalMarks: maxTotal,
        passMinTotal: Math.round(maxTotal * 0.4),
        passMinExternal: Math.round(parsed.data.maxExternalMarks * 0.36),
      })
      .returning();

    res.status(201).json({ subject: created });
  } catch (error) {
    console.error('Error creating subject:', error);
    res.status(500).json({ error: 'Failed to create subject.' });
  }
});

academicRouter.post('/allocations', requireRoles('admin'), async (req: AuthRequest, res: Response) => {
  try {
    const schema = z.object({
      facultyId: z.number().int().positive(),
      subjectId: z.number().int().positive(),
      semesterId: z.number().int().positive(),
      section: z.string().trim().default('5CSE24'),
      batchGroup: z.string().trim().default('ALL'),
      roomCode: z.string().trim().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid allocation payload' });
      return;
    }

    const [created] = await db
      .insert(facultyAllocations)
      .values({
        facultyId: parsed.data.facultyId,
        subjectId: parsed.data.subjectId,
        semesterId: parsed.data.semesterId,
        section: parsed.data.section,
        batchGroup: parsed.data.batchGroup,
        roomCode: parsed.data.roomCode ?? 'A409',
      })
      .returning();

    await db.insert(auditLogs).values({
      userId: req.dbUser!.id,
      actorEmail: req.dbUser!.email,
      actorRole: req.dbUser!.role,
      action: 'ASSIGN_FACULTY_SUBJECT',
      resourceType: 'faculty_allocation',
      resourceId: String(created.id),
      details: `Assigned faculty #${parsed.data.facultyId} to subject #${parsed.data.subjectId} (${parsed.data.batchGroup}).`,
      ipAddress: req.ip || '127.0.0.1',
    });

    res.status(201).json({ allocation: created });
  } catch (error) {
    console.error('Error creating faculty allocation:', error);
    res.status(500).json({ error: 'Failed to assign subject to faculty.' });
  }
});

academicRouter.post('/semesters', requireRoles('admin'), async (req: AuthRequest, res: Response) => {
  try {
    const schema = z.object({
      academicYearId: z.number().int().positive(),
      courseId: z.number().int().positive(),
      number: z.number().int().min(1).max(8),
      name: z.string().trim().min(3),
      section: z.string().trim().min(2),
      classAdvisor: z.string().trim().min(2),
      startDate: z.string().trim(),
      endDate: z.string().trim(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid semester payload' });
      return;
    }

    const [created] = await db.insert(semesters).values({ ...parsed.data, isActive: false }).returning();
    res.status(201).json({ semester: created });
  } catch (error) {
    console.error('Error creating semester:', error);
    res.status(500).json({ error: 'Failed to create semester.' });
  }
});

academicRouter.post('/years', requireRoles('admin'), async (req: AuthRequest, res: Response) => {
  try {
    const schema = z.object({
      label: z.string().trim().min(4),
      startDate: z.string().trim(),
      endDate: z.string().trim(),
      isCurrent: z.boolean().default(false),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid academic year payload' });
      return;
    }
    const [created] = await db.insert(academicYears).values(parsed.data).returning();
    res.status(201).json({ academicYear: created });
  } catch (error) {
    console.error('Error creating academic year:', error);
    res.status(500).json({ error: 'Failed to create academic year.' });
  }
});

academicRouter.get('/users', requireRoles('admin'), async (_req: AuthRequest, res: Response) => {
  try {
    const allUsers = await db.select().from(users).orderBy(asc(users.id));
    res.json({ users: allUsers });
  } catch (error) {
    console.error('Error listing users:', error);
    res.status(500).json({ error: 'Failed to load user directory.' });
  }
});

academicRouter.patch('/users/:id', requireRoles('admin'), async (req: AuthRequest, res: Response) => {
  try {
    const userId = Number(req.params.id);
    const schema = z.object({
      role: z.enum(['admin', 'faculty', 'student']).optional(),
      isActive: z.boolean().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success || !Number.isFinite(userId)) {
      res.status(400).json({ error: 'Invalid user update request' });
      return;
    }

    const [updated] = await db
      .update(users)
      .set(parsed.data)
      .where(eq(users.id, userId))
      .returning();

    if (!updated) {
      res.status(404).json({ error: 'User not found' });
      return;
    }

    await db.insert(auditLogs).values({
      userId: req.dbUser!.id,
      actorEmail: req.dbUser!.email,
      actorRole: req.dbUser!.role,
      action: 'UPDATE_USER_ACCESS',
      resourceType: 'user',
      resourceId: String(userId),
      details: `Updated user ${updated.email}: ${JSON.stringify(parsed.data)}`,
      ipAddress: req.ip || '127.0.0.1',
    });

    res.json({ user: updated });
  } catch (error) {
    console.error('Error updating user:', error);
    res.status(500).json({ error: 'Failed to update user account.' });
  }
});
