import os from 'node:os';
import { Router, type Response } from 'express';
import { asc, count, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db/index.ts';
import {
  academicYears,
  attendance,
  auditLogs,
  courses,
  departments,
  enrollments,
  examinations,
  faculty,
  marks,
  marksheetFiles,
  notifications,
  results,
  revaluationRequests,
  semesters,
  students,
  subjects,
} from '../db/schema.ts';
import { ensureDatabaseSeeded } from '../db/seed.ts';
import { requireAuth, requireRoles, type AuthRequest } from '../middleware/auth.ts';

export const systemRouter = Router();

export const runtimeTelemetry = {
  startedAt: Date.now(),
  totalRequests: 0,
  errorResponses: 0,
};

systemRouter.use(requireAuth);

systemRouter.get('/notifications', async (req: AuthRequest, res: Response) => {
  try {
    await ensureDatabaseSeeded();
    const user = req.dbUser!;
    const allNotes = await db.select().from(notifications).orderBy(desc(notifications.createdAt)).limit(40);
    const mine = allNotes.filter(
      (n) => n.userId === user.id || n.targetRole === 'all' || n.targetRole === user.role
    );
    res.json({ notifications: mine });
  } catch (error) {
    console.error('Error fetching notifications:', error);
    res.status(500).json({ error: 'Failed to load notifications.' });
  }
});

systemRouter.patch('/notifications/:id/read', async (req: AuthRequest, res: Response) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isFinite(id)) {
      res.status(400).json({ error: 'Invalid notification ID' });
      return;
    }
    const [updated] = await db
      .update(notifications)
      .set({ isRead: true })
      .where(eq(notifications.id, id))
      .returning();
    res.json({ notification: updated ?? null });
  } catch (error) {
    console.error('Error marking notification read:', error);
    res.status(500).json({ error: 'Failed to update notification.' });
  }
});

systemRouter.get('/audit-logs', requireRoles('admin', 'faculty'), async (_req: AuthRequest, res: Response) => {
  try {
    await ensureDatabaseSeeded();
    const logs = await db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(80);
    res.json({ auditLogs: logs });
  } catch (error) {
    console.error('Error loading audit logs:', error);
    res.status(500).json({ error: 'Failed to load audit logs.' });
  }
});

systemRouter.get('/monitoring', requireRoles('admin'), async (_req: AuthRequest, res: Response) => {
  try {
    await ensureDatabaseSeeded();
    const [stuList, facList, examList, markList, revalList] = await Promise.all([
      db.select({ id: students.id }).from(students),
      db.select({ id: faculty.id }).from(faculty),
      db.select({ id: examinations.id }).from(examinations),
      db.select({ id: marks.id }).from(marks),
      db.select({ id: revaluationRequests.id }).from(revaluationRequests),
    ]);

    const uptimeSec = Math.round((Date.now() - runtimeTelemetry.startedAt) / 1000);
    const mem = process.memoryUsage();
    const errorRate =
      runtimeTelemetry.totalRequests > 0
        ? Math.round((runtimeTelemetry.errorResponses / runtimeTelemetry.totalRequests) * 1000) / 10
        : 0;

    res.json({
      serviceHealth: {
        status: 'Operational',
        uptimeSeconds: uptimeSec,
        nodeVersion: process.version,
        platform: os.platform(),
        memoryUsedMb: Math.round(mem.rss / (1024 * 1024)),
        totalApiRequests: runtimeTelemetry.totalRequests,
        errorRatePercent: errorRate,
      },
      recordTotals: {
        students: stuList.length,
        faculty: facList.length,
        examinations: examList.length,
        marksEntries: markList.length,
        revaluationAppeals: revalList.length,
      },
    });
  } catch (error) {
    console.error('Error loading monitoring stats:', error);
    res.status(500).json({ error: 'Failed to load service health metrics.' });
  }
});

systemRouter.get('/backup', requireRoles('admin'), async (req: AuthRequest, res: Response) => {
  try {
    await ensureDatabaseSeeded();
    const [
      allDepts,
      allYears,
      allCourses,
      allSemesters,
      allSubjects,
      allStudents,
      allFaculty,
      allExams,
      allMarks,
      allResults,
      allRevals,
    ] = await Promise.all([
      db.select().from(departments),
      db.select().from(academicYears),
      db.select().from(courses),
      db.select().from(semesters),
      db.select().from(subjects),
      db.select().from(students),
      db.select().from(faculty),
      db.select().from(examinations),
      db.select().from(marks),
      db.select().from(results),
      db.select().from(revaluationRequests),
    ]);

    const snapshot = {
      exportedAt: new Date().toISOString(),
      exportedBy: req.dbUser!.email,
      version: '2.0.0',
      data: {
        departments: allDepts,
        academicYears: allYears,
        courses: allCourses,
        semesters: allSemesters,
        subjects: allSubjects,
        students: allStudents,
        faculty: allFaculty,
        examinations: allExams,
        marks: allMarks,
        results: allResults,
        revaluationRequests: allRevals,
      },
    };

    await db.insert(auditLogs).values({
      userId: req.dbUser!.id,
      actorEmail: req.dbUser!.email,
      actorRole: 'admin',
      action: 'EXPORT_BACKUP_SNAPSHOT',
      resourceType: 'system_backup',
      resourceId: snapshot.exportedAt,
      details: `Generated full institutional backup snapshot (${allStudents.length} students, ${allMarks.length} marks).`,
      ipAddress: req.ip || '127.0.0.1',
    });

    res.setHeader('Content-Type', 'application/json');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="CloudCampus_Backup_${new Date().toISOString().slice(0, 10)}.json"`
    );
    res.send(JSON.stringify(snapshot, null, 2));
  } catch (error) {
    console.error('Error generating backup snapshot:', error);
    res.status(500).json({ error: 'Failed to generate backup snapshot.' });
  }
});

systemRouter.post('/attendance/bulk', requireRoles('faculty', 'admin'), async (req: AuthRequest, res: Response) => {
  try {
    const schema = z.object({
      subjectId: z.number().int().positive(),
      semesterId: z.number().int().positive().default(1),
      date: z.string().trim().min(6),
      records: z.array(
        z.object({
          studentId: z.number().int().positive(),
          status: z.enum(['present', 'absent', 'late', 'excused']),
        })
      ),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid attendance payload' });
      return;
    }

    for (const rec of parsed.data.records) {
      await db.insert(attendance).values({
        studentId: rec.studentId,
        subjectId: parsed.data.subjectId,
        semesterId: parsed.data.semesterId,
        date: parsed.data.date,
        status: rec.status,
        markedByUserId: req.dbUser!.id,
      });
    }

    await db.insert(auditLogs).values({
      userId: req.dbUser!.id,
      actorEmail: req.dbUser!.email,
      actorRole: req.dbUser!.role,
      action: 'MARK_ATTENDANCE',
      resourceType: 'attendance',
      resourceId: String(parsed.data.subjectId),
      details: `Marked attendance for ${parsed.data.records.length} students on ${parsed.data.date}.`,
      ipAddress: req.ip || '127.0.0.1',
    });

    res.json({ recorded: parsed.data.records.length });
  } catch (error) {
    console.error('Error marking attendance:', error);
    res.status(500).json({ error: 'Failed to save attendance records.' });
  }
});

systemRouter.get('/cloud-db', requireRoles('admin', 'faculty'), async (req: AuthRequest, res: Response) => {
  try {
    await ensureDatabaseSeeded();
    const table = String(req.query.table || 'students').toLowerCase();
    const q = String(req.query.q || '').trim().toLowerCase();
    const limit = Math.min(100, Math.max(10, Number(req.query.limit || 65)));

    const [
      [stuCnt],
      [facCnt],
      [markCnt],
      [resCnt],
      [examCnt],
      [revCnt],
      [vaultCnt],
      [auditCnt],
      [enrollCnt],
      [attCnt],
      recentChanges,
    ] = await Promise.all([
      db.select({ value: count() }).from(students),
      db.select({ value: count() }).from(faculty),
      db.select({ value: count() }).from(marks),
      db.select({ value: count() }).from(results),
      db.select({ value: count() }).from(examinations),
      db.select({ value: count() }).from(revaluationRequests),
      db.select({ value: count() }).from(marksheetFiles),
      db.select({ value: count() }).from(auditLogs),
      db.select({ value: count() }).from(enrollments),
      db.select({ value: count() }).from(attendance),
      db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt), desc(auditLogs.id)).limit(40),
    ]);

    const tableCounts = {
      students: Number(stuCnt?.value ?? 0),
      faculty: Number(facCnt?.value ?? 0),
      marks: Number(markCnt?.value ?? 0),
      results: Number(resCnt?.value ?? 0),
      examinations: Number(examCnt?.value ?? 0),
      revaluation_requests: Number(revCnt?.value ?? 0),
      marksheet_files: Number(vaultCnt?.value ?? 0),
      audit_logs: Number(auditCnt?.value ?? 0),
      enrollments: Number(enrollCnt?.value ?? 0),
      attendance: Number(attCnt?.value ?? 0),
    };

    let columns: string[] = [];
    let rows: Array<Record<string, unknown>> = [];

    if (table === 'students') {
      columns = ['id', 'srn', 'fullName', 'batch', 'proctorGroup', 'sem1Sgpa', 'sem4Sgpa', 'cgpa', 'percentile', 'creditsCompleted', 'academicStanding'];
      const [allStudents, allResults] = await Promise.all([
        db.select().from(students).orderBy(asc(students.srn)),
        db.select().from(results),
      ]);
      const resMap = new Map(allResults.map((r) => [r.studentId, r]));
      rows = allStudents
        .map((s) => ({
          id: s.id,
          srn: s.srn,
          fullName: s.fullName,
          batch: s.batch,
          proctorGroup: s.proctorGroup,
          sem1Sgpa: s.sem1Sgpa,
          sem2Sgpa: s.sem2Sgpa,
          sem3Sgpa: s.sem3Sgpa,
          sem4Sgpa: s.sem4Sgpa,
          sem5Sgpa: resMap.get(s.id)?.sgpa ?? 0,
          cgpa: s.cgpa,
          percentile: s.percentile,
          creditsCompleted: s.creditsCompleted,
          academicStanding: s.academicStanding,
          isLateralEntry: s.isLateralEntry,
          createdAt: s.createdAt,
        }))
        .filter((r) => !q || String(r.srn).toLowerCase().includes(q) || String(r.fullName).toLowerCase().includes(q))
        .slice(0, limit);
    } else if (table === 'faculty') {
      columns = ['id', 'courseCode', 'fullName', 'designation', 'specialization', 'departmentCode', 'isClassAdvisor', 'createdAt'];
      const [allFaculty, allDepts] = await Promise.all([
        db.select().from(faculty).orderBy(asc(faculty.courseCode), asc(faculty.id)),
        db.select().from(departments),
      ]);
      const deptMap = new Map(allDepts.map((d) => [d.id, d.code]));
      rows = allFaculty
        .map((f) => ({
          id: f.id,
          courseCode: f.courseCode,
          fullName: f.fullName,
          designation: f.designation,
          specialization: f.specialization ?? '—',
          departmentCode: deptMap.get(f.departmentId) ?? 'CSE',
          isClassAdvisor: f.isClassAdvisor ? 'Yes' : 'No',
          createdAt: f.createdAt,
        }))
        .filter(
          (r) =>
            !q ||
            r.courseCode.toLowerCase().includes(q) ||
            r.fullName.toLowerCase().includes(q) ||
            r.designation.toLowerCase().includes(q) ||
            r.specialization.toLowerCase().includes(q)
        )
        .slice(0, limit);
    } else if (table === 'marks') {
      columns = ['id', 'srn', 'subjectCode', 'internalMarks', 'externalMarks', 'totalMarks', 'grade', 'status', 'updatedAt'];
      const [allMarks, allStudents, allSubjects] = await Promise.all([
        db.select().from(marks).orderBy(desc(marks.updatedAt), desc(marks.id)).limit(250),
        db.select().from(students),
        db.select().from(subjects),
      ]);
      const stuMap = new Map(allStudents.map((s) => [s.id, s]));
      const subMap = new Map(allSubjects.map((s) => [s.id, s]));
      rows = allMarks
        .map((m) => ({
          id: m.id,
          srn: stuMap.get(m.studentId)?.srn ?? `#${m.studentId}`,
          studentName: stuMap.get(m.studentId)?.fullName ?? '',
          subjectCode: subMap.get(m.subjectId)?.shortCode ?? '',
          internalMarks: m.internalMarks,
          externalMarks: m.externalMarks,
          totalMarks: m.totalMarks,
          grade: m.grade,
          status: m.status,
          updatedAt: m.updatedAt,
        }))
        .filter((r) => !q || r.srn.toLowerCase().includes(q) || r.subjectCode.toLowerCase().includes(q) || r.studentName.toLowerCase().includes(q))
        .slice(0, limit);
    } else if (table === 'results') {
      columns = ['id', 'srn', 'fullName', 'sgpa', 'cgpa', 'percentage', 'backlogCount', 'rankInSection', 'resultStatus'];
      const [allResults, allStudents] = await Promise.all([
        db.select().from(results).orderBy(asc(results.rankInSection)),
        db.select().from(students),
      ]);
      const stuMap = new Map(allStudents.map((s) => [s.id, s]));
      rows = allResults
        .map((r) => ({
          id: r.id,
          srn: stuMap.get(r.studentId)?.srn ?? '',
          fullName: stuMap.get(r.studentId)?.fullName ?? '',
          sgpa: r.sgpa,
          cgpa: r.cgpa,
          percentage: r.percentage,
          backlogCount: r.backlogCount,
          rankInSection: r.rankInSection,
          resultStatus: r.resultStatus,
          updatedAt: r.updatedAt,
        }))
        .filter((r) => !q || r.srn.toLowerCase().includes(q) || r.fullName.toLowerCase().includes(q))
        .slice(0, limit);
    } else if (table === 'examinations') {
      columns = ['id', 'subjectCode', 'name', 'examType', 'examDate', 'roomCode', 'publishStatus'];
      const [allExams, allSubs] = await Promise.all([
        db.select().from(examinations).orderBy(asc(examinations.id)),
        db.select().from(subjects),
      ]);
      const subMap = new Map(allSubs.map((s) => [s.id, s]));
      rows = allExams
        .map((e) => ({
          id: e.id,
          subjectCode: subMap.get(e.subjectId)?.code ?? '',
          name: e.name,
          examType: e.examType,
          examDate: e.examDate,
          roomCode: e.roomCode,
          publishStatus: e.publishStatus,
        }))
        .filter((r) => !q || r.subjectCode.toLowerCase().includes(q) || r.name.toLowerCase().includes(q))
        .slice(0, limit);
    } else if (table === 'revaluation_requests') {
      columns = ['id', 'srn', 'subjectCode', 'component', 'originalTotal', 'proposedTotal', 'status', 'updatedAt'];
      const [allRevals, allStus, allSubs] = await Promise.all([
        db.select().from(revaluationRequests).orderBy(desc(revaluationRequests.updatedAt)),
        db.select().from(students),
        db.select().from(subjects),
      ]);
      const stuMap = new Map(allStus.map((s) => [s.id, s]));
      const subMap = new Map(allSubs.map((s) => [s.id, s]));
      rows = allRevals
        .map((rv) => ({
          id: rv.id,
          srn: stuMap.get(rv.studentId)?.srn ?? '',
          subjectCode: subMap.get(rv.subjectId)?.shortCode ?? '',
          component: rv.component,
          originalTotal: rv.originalTotal,
          proposedTotal: rv.proposedTotal,
          status: rv.status,
          updatedAt: rv.updatedAt,
        }))
        .filter((r) => !q || r.srn.toLowerCase().includes(q) || r.subjectCode.toLowerCase().includes(q))
        .slice(0, limit);
    } else if (table === 'marksheet_files') {
      columns = ['id', 'srn', 'fileName', 'checksumSha256', 'fileSizeBytes', 'generatedAt'];
      const [allFiles, allStus] = await Promise.all([
        db.select().from(marksheetFiles).orderBy(desc(marksheetFiles.generatedAt)),
        db.select().from(students),
      ]);
      const stuMap = new Map(allStus.map((s) => [s.id, s]));
      rows = allFiles
        .map((f) => ({
          id: f.id,
          studentId: f.studentId,
          srn: stuMap.get(f.studentId)?.srn ?? '',
          fileName: f.fileName,
          checksumSha256: f.checksumSha256,
          fileSizeBytes: f.fileSizeBytes,
          generatedAt: f.generatedAt,
        }))
        .filter((r) => !q || r.srn.toLowerCase().includes(q) || r.fileName.toLowerCase().includes(q))
        .slice(0, limit);
    } else {
      columns = ['id', 'action', 'resourceType', 'resourceId', 'actorEmail', 'details', 'createdAt'];
      rows = recentChanges
        .filter(
          (l) =>
            !q ||
            l.action.toLowerCase().includes(q) ||
            (l.resourceId ?? '').toLowerCase().includes(q) ||
            (l.details ?? '').toLowerCase().includes(q)
        )
        .slice(0, limit);
    }

    res.json({
      instance: {
        provider: 'Google Cloud SQL',
        engine: 'PostgreSQL 16',
        region: 'asia-southeast1',
        orm: 'Drizzle ORM Pooled',
        syncStatus: 'Live Synchronized',
        serverTime: new Date().toISOString(),
      },
      activeTable: table,
      tableCounts,
      columns,
      rows,
      changeStream: recentChanges,
    });
  } catch (error) {
    console.error('Error loading Cloud DB explorer:', error);
    res.status(500).json({ error: 'Failed to inspect Cloud SQL tables.' });
  }
});

systemRouter.get('/vault', requireRoles('admin', 'faculty'), async (_req: AuthRequest, res: Response) => {
  try {
    await ensureDatabaseSeeded();
    const [files, allStudents, allSemesters] = await Promise.all([
      db.select().from(marksheetFiles).orderBy(desc(marksheetFiles.generatedAt)).limit(50),
      db.select().from(students),
      db.select().from(semesters),
    ]);
    const stuMap = new Map(allStudents.map((s) => [s.id, s]));
    const semMap = new Map(allSemesters.map((s) => [s.id, s]));

    res.json({
      artifacts: files.map((f) => ({
        id: f.id,
        studentId: f.studentId,
        srn: stuMap.get(f.studentId)?.srn ?? '',
        studentName: stuMap.get(f.studentId)?.fullName ?? '',
        semesterName: semMap.get(f.semesterId)?.name ?? 'Semester V',
        fileName: f.fileName,
        storagePath: f.storagePath,
        checksumSha256: f.checksumSha256,
        fileSizeBytes: f.fileSizeBytes,
        generatedAt: f.generatedAt,
      })),
    });
  } catch (error) {
    console.error('Error loading marksheet storage vault:', error);
    res.status(500).json({ error: 'Failed to load Cloud Marksheet Storage Vault.' });
  }
});
