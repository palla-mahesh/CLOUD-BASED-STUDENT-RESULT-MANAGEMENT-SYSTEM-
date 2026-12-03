import { Router, type Request, type Response } from 'express';
import { asc, count, desc, eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  auditLogs,
  examinations,
  faculty,
  marks,
  marksheetFiles,
  results,
  semesters,
  students,
  subjects,
  timetableSlots,
} from '../db/schema.ts';
import { ensureDatabaseSeeded } from '../db/seed.ts';

export const publicRouter = Router();

publicRouter.get('/overview', async (_req: Request, res: Response) => {
  try {
    await ensureDatabaseSeeded();

    const [
      [studentCountRow],
      [facultyCountRow],
      [subjectCountRow],
      [marksCountRow],
      [vaultCountRow],
      allExams,
      allResults,
      allSubjects,
      allFaculty,
      [activeSem],
      recentSyncLogs,
    ] = await Promise.all([
      db.select({ value: count() }).from(students),
      db.select({ value: count() }).from(faculty),
      db.select({ value: count() }).from(subjects),
      db.select({ value: count() }).from(marks),
      db.select({ value: count() }).from(marksheetFiles),
      db.select().from(examinations),
      db.select().from(results),
      db.select().from(subjects),
      db.select().from(faculty).orderBy(asc(faculty.courseCode)),
      db.select().from(semesters).where(eq(semesters.isActive, true)).limit(1),
      db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(6),
    ]);

    const slots = activeSem
      ? await db.select().from(timetableSlots).where(eq(timetableSlots.semesterId, activeSem.id))
      : [];

    const publishedExams = allExams.filter((e) => e.publishStatus === 'published').length;
    const passedResults = allResults.filter((r) => r.resultStatus === 'PASS').length;
    const passRate = allResults.length > 0 ? Math.round((passedResults / allResults.length) * 1000) / 10 : 0;
    const avgCgpa =
      allResults.length > 0
        ? Math.round((allResults.reduce((acc, r) => acc + r.cgpa, 0) / allResults.length) * 100) / 100
        : 0;

    res.json({
      cohort: {
        section: activeSem?.section ?? '5CSE24',
        semesterName: activeSem?.name ?? 'Semester V',
        classAdvisor: activeSem?.classAdvisor ?? 'Preetheshnaatha S R',
        totalStudents: Number(studentCountRow?.value ?? 0),
        totalFaculty: Number(facultyCountRow?.value ?? 0),
        totalSubjects: Number(subjectCountRow?.value ?? 0),
        publishedExams,
        totalExams: allExams.length,
        passRate,
        avgCgpa,
      },
      cloudTelemetry: {
        provider: 'Google Cloud SQL',
        engine: 'PostgreSQL 16',
        region: 'asia-southeast1',
        srnRange: '24SUUBECS1388 – 24SUUBELCS055',
        totalMarksRows: Number(marksCountRow?.value ?? 0),
        totalVaultArtifacts: Number(vaultCountRow?.value ?? 0),
        recentSyncEvents: recentSyncLogs.map((l) => ({
          id: l.id,
          action: l.action,
          resourceType: l.resourceType,
          createdAt: l.createdAt,
        })),
      },
      subjects: allSubjects.map((s) => ({
        code: s.code,
        shortCode: s.shortCode,
        name: s.name,
        subjectType: s.subjectType,
        credits: s.credits,
      })),
      facultyDirectory: allFaculty.map((f) => ({
        courseCode: f.courseCode,
        fullName: f.fullName,
        designation: f.designation,
        specialization: f.specialization,
      })),
      timetablePreview: slots.slice(0, 16),
    });
  } catch (error) {
    console.error('Public overview error:', error);
    res.status(500).json({ error: 'Unable to load institutional overview.' });
  }
});
