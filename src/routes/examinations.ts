import { Router, type Response } from 'express';
import { asc, eq } from 'drizzle-orm';
import * as XLSX from 'xlsx';
import { z } from 'zod';
import { db } from '../db/index.ts';
import {
  auditLogs,
  examinations,
  facultyAllocations,
  marks,
  notifications,
  students,
  subjects,
} from '../db/schema.ts';
import { ensureDatabaseSeeded } from '../db/seed.ts';
import { computeMarkEvaluation, recalculateSemesterResults } from '../db/academic-engine.ts';
import { requireAuth, requireRoles, type AuthRequest } from '../middleware/auth.ts';

export const examsRouter = Router();

examsRouter.use(requireAuth);

examsRouter.get('/', async (req: AuthRequest, res: Response) => {
  try {
    await ensureDatabaseSeeded();
    const [allExams, allSubjects, allMarks, allStudents, allAllocations] = await Promise.all([
      db.select().from(examinations).orderBy(asc(examinations.id)),
      db.select().from(subjects),
      db.select().from(marks),
      db.select().from(students),
      db.select().from(facultyAllocations),
    ]);

    const subMap = new Map(allSubjects.map((s) => [s.id, s]));
    const totalStudents = allStudents.length;
    const facId = req.dbUser?.faculty?.id ?? null;

    const list = allExams.map((e) => {
      const sub = subMap.get(e.subjectId);
      const examMarks = allMarks.filter((m) => m.examinationId === e.id);
      const passed = examMarks.filter((m) => m.isPass).length;
      const avg =
        examMarks.length > 0
          ? Math.round((examMarks.reduce((acc, m) => acc + m.totalMarks, 0) / examMarks.length) * 10) / 10
          : 0;
      const assignedToMe = facId
        ? allAllocations.some((a) => a.facultyId === facId && a.subjectId === e.subjectId)
        : false;

      return {
        ...e,
        subjectCode: sub?.code ?? '',
        subjectShortCode: sub?.shortCode ?? '',
        subjectName: sub?.name ?? '',
        subjectType: sub?.subjectType ?? 'theory',
        credits: sub?.credits ?? 3,
        enteredCount: examMarks.length,
        totalStudents,
        passedCount: passed,
        averageMarks: avg,
        assignedToMe,
      };
    });

    res.json({ examinations: list });
  } catch (error) {
    console.error('Error listing examinations:', error);
    res.status(500).json({ error: 'Failed to load examinations.' });
  }
});

examsRouter.post('/', requireRoles('admin'), async (req: AuthRequest, res: Response) => {
  try {
    const schema = z.object({
      semesterId: z.number().int().positive(),
      subjectId: z.number().int().positive(),
      name: z.string().trim().min(3).max(140),
      examType: z.enum(['internal', 'external', 'final', 'practical']).default('final'),
      examDate: z.string().trim().min(4),
      startTime: z.string().trim().default('09:30'),
      roomCode: z.string().trim().default('A409'),
      maxInternal: z.number().int().min(0).max(100).default(50),
      maxExternal: z.number().int().min(0).max(100).default(50),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid examination payload', details: parsed.error.flatten() });
      return;
    }

    const [created] = await db
      .insert(examinations)
      .values({
        ...parsed.data,
        maxTotal: parsed.data.maxInternal + parsed.data.maxExternal,
        publishStatus: 'draft',
      })
      .returning();

    await db.insert(auditLogs).values({
      userId: req.dbUser!.id,
      actorEmail: req.dbUser!.email,
      actorRole: req.dbUser!.role,
      action: 'SCHEDULE_EXAM',
      resourceType: 'examination',
      resourceId: String(created.id),
      details: `Scheduled ${created.name} on ${created.examDate} (${created.roomCode}).`,
      ipAddress: req.ip || '127.0.0.1',
    });

    res.status(201).json({ examination: created });
  } catch (error) {
    console.error('Error scheduling examination:', error);
    res.status(500).json({ error: 'Failed to schedule examination.' });
  }
});

examsRouter.get('/:examId/marks', async (req: AuthRequest, res: Response) => {
  try {
    const examId = Number(req.params.examId);
    if (!Number.isFinite(examId)) {
      res.status(400).json({ error: 'Invalid examination ID' });
      return;
    }

    const [exam] = await db.select().from(examinations).where(eq(examinations.id, examId)).limit(1);
    if (!exam) {
      res.status(404).json({ error: 'Examination not found' });
      return;
    }

    const [sub] = await db.select().from(subjects).where(eq(subjects.id, exam.subjectId)).limit(1);
    const allStudents = await db.select().from(students).orderBy(asc(students.srn));
    const examMarks = await db.select().from(marks).where(eq(marks.examinationId, examId));
    const markByStudent = new Map(examMarks.map((m) => [m.studentId, m]));

    if (req.dbUser!.role === 'student') {
      const myStudent = req.dbUser!.student;
      if (!myStudent || exam.publishStatus !== 'published') {
        res.json({ examination: exam, subject: sub, rows: [] });
        return;
      }
      const m = markByStudent.get(myStudent.id);
      res.json({
        examination: exam,
        subject: sub,
        rows: m
          ? [
              {
                studentId: myStudent.id,
                srn: myStudent.srn,
                fullName: myStudent.fullName,
                batch: myStudent.batch,
                markId: m.id,
                internalMarks: m.internalMarks,
                externalMarks: m.externalMarks,
                totalMarks: m.totalMarks,
                percentage: m.percentage,
                grade: m.grade,
                gradePoints: m.gradePoints,
                isPass: m.isPass,
                isBacklog: m.isBacklog,
                status: m.status,
                remarks: m.remarks,
              },
            ]
          : [],
      });
      return;
    }

    const rows = allStudents.map((stu) => {
      const m = markByStudent.get(stu.id);
      return {
        studentId: stu.id,
        srn: stu.srn,
        fullName: stu.fullName,
        batch: stu.batch,
        markId: m?.id ?? null,
        internalMarks: m?.internalMarks ?? null,
        externalMarks: m?.externalMarks ?? null,
        totalMarks: m?.totalMarks ?? null,
        percentage: m?.percentage ?? null,
        grade: m?.grade ?? null,
        gradePoints: m?.gradePoints ?? null,
        isPass: m?.isPass ?? null,
        isBacklog: m?.isBacklog ?? null,
        status: m?.status ?? 'pending',
        remarks: m?.remarks ?? null,
      };
    });

    res.json({ examination: exam, subject: sub, rows });
  } catch (error) {
    console.error('Error fetching exam marks:', error);
    res.status(500).json({ error: 'Failed to load examination marksheet.' });
  }
});

examsRouter.post('/:examId/marks', requireRoles('admin', 'faculty'), async (req: AuthRequest, res: Response) => {
  try {
    const examId = Number(req.params.examId);
    const schema = z.object({
      studentId: z.number().int().positive(),
      internalMarks: z.number().min(0),
      externalMarks: z.number().min(0),
      remarks: z.string().max(240).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success || !Number.isFinite(examId)) {
      res.status(400).json({ error: 'Invalid mark entry payload', details: parsed.success ? null : parsed.error.flatten() });
      return;
    }

    const [exam] = await db.select().from(examinations).where(eq(examinations.id, examId)).limit(1);
    if (!exam) {
      res.status(404).json({ error: 'Examination not found' });
      return;
    }

    if (exam.publishStatus === 'published') {
      res.status(409).json({
        error: 'Results for this examination are published and locked. Use the Revaluation workflow for post-publish corrections.',
      });
      return;
    }

    if (parsed.data.internalMarks > exam.maxInternal || parsed.data.externalMarks > exam.maxExternal) {
      res.status(400).json({
        error: `Marks out of range. Allowed CIE: 0–${exam.maxInternal}, SEE: 0–${exam.maxExternal}.`,
      });
      return;
    }

    const [sub] = await db.select().from(subjects).where(eq(subjects.id, exam.subjectId)).limit(1);
    const evalRes = computeMarkEvaluation({
      internalMarks: parsed.data.internalMarks,
      externalMarks: parsed.data.externalMarks,
      maxTotal: exam.maxTotal,
      passMinTotal: sub?.passMinTotal ?? 40,
      passMinExternal: sub?.passMinExternal ?? 18,
    });

    const [upserted] = await db
      .insert(marks)
      .values({
        studentId: parsed.data.studentId,
        examinationId: exam.id,
        subjectId: exam.subjectId,
        semesterId: exam.semesterId,
        internalMarks: parsed.data.internalMarks,
        externalMarks: parsed.data.externalMarks,
        totalMarks: evalRes.totalMarks,
        percentage: evalRes.percentage,
        grade: evalRes.grade,
        gradePoints: evalRes.gradePoints,
        isPass: evalRes.isPass,
        isBacklog: evalRes.isBacklog,
        status: exam.publishStatus,
        remarks: parsed.data.remarks ?? null,
        enteredByUserId: req.dbUser!.id,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: [marks.studentId, marks.examinationId],
        set: {
          internalMarks: parsed.data.internalMarks,
          externalMarks: parsed.data.externalMarks,
          totalMarks: evalRes.totalMarks,
          percentage: evalRes.percentage,
          grade: evalRes.grade,
          gradePoints: evalRes.gradePoints,
          isPass: evalRes.isPass,
          isBacklog: evalRes.isBacklog,
          remarks: parsed.data.remarks ?? null,
          enteredByUserId: req.dbUser!.id,
          updatedAt: new Date(),
        },
      })
      .returning();

    await recalculateSemesterResults(exam.semesterId);

    await db.insert(auditLogs).values({
      userId: req.dbUser!.id,
      actorEmail: req.dbUser!.email,
      actorRole: req.dbUser!.role,
      action: 'UPSERT_STUDENT_MARKS',
      resourceType: 'mark',
      resourceId: String(upserted.id),
      details: `Updated marks for student #${parsed.data.studentId} in ${sub?.shortCode ?? exam.name}: CIE=${parsed.data.internalMarks}, SEE=${parsed.data.externalMarks}, Total=${evalRes.totalMarks} (${evalRes.grade}).`,
      ipAddress: req.ip || '127.0.0.1',
    });

    res.json({ mark: upserted });
  } catch (error) {
    console.error('Error upserting mark:', error);
    res.status(500).json({ error: 'Failed to save student marks.' });
  }
});

examsRouter.get('/:examId/template', requireRoles('admin', 'faculty'), async (req: AuthRequest, res: Response) => {
  try {
    const examId = Number(req.params.examId);
    const format = String(req.query.format || 'csv').toLowerCase();
    const [exam] = await db.select().from(examinations).where(eq(examinations.id, examId)).limit(1);
    if (!exam) {
      res.status(404).json({ error: 'Examination not found' });
      return;
    }

    const [sub] = await db.select().from(subjects).where(eq(subjects.id, exam.subjectId)).limit(1);
    const allStudents = await db.select().from(students).orderBy(asc(students.srn));
    const examMarks = await db.select().from(marks).where(eq(marks.examinationId, examId));
    const markMap = new Map(examMarks.map((m) => [m.studentId, m]));

    const sheetRows = allStudents.map((stu) => {
      const m = markMap.get(stu.id);
      return {
        SRN: stu.srn,
        StudentName: stu.fullName,
        Batch: stu.batch,
        InternalMarks: m ? m.internalMarks : 40,
        ExternalMarks: m ? m.externalMarks : 38,
        Remarks: m?.remarks ?? '',
      };
    });

    if (format === 'xlsx') {
      const wb = XLSX.utils.book_new();
      const ws = XLSX.utils.json_to_sheet(sheetRows);
      XLSX.utils.book_append_sheet(wb, ws, sub?.shortCode || 'Marks');
      const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', `attachment; filename="${sub?.code || 'exam'}_5CSE24_template.xlsx"`);
      res.send(buf);
      return;
    }

    const ws = XLSX.utils.json_to_sheet(sheetRows);
    const csv = XLSX.utils.sheet_to_csv(ws);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${sub?.code || 'exam'}_5CSE24_template.csv"`);
    res.send(csv);
  } catch (error) {
    console.error('Error generating marks template:', error);
    res.status(500).json({ error: 'Failed to generate roster template.' });
  }
});

examsRouter.post('/:examId/import', requireRoles('admin', 'faculty'), async (req: AuthRequest, res: Response) => {
  try {
    const examId = Number(req.params.examId);
    const schema = z.object({
      fileBase64: z.string().optional(),
      csvText: z.string().optional(),
      rows: z
        .array(
          z.object({
            srn: z.string(),
            internalMarks: z.union([z.number(), z.string()]),
            externalMarks: z.union([z.number(), z.string()]),
            remarks: z.string().optional(),
          })
        )
        .optional(),
    });

    const parsed = schema.safeParse(req.body);
    if (!parsed.success || !Number.isFinite(examId)) {
      res.status(400).json({ error: 'Invalid bulk import payload' });
      return;
    }

    const [exam] = await db.select().from(examinations).where(eq(examinations.id, examId)).limit(1);
    if (!exam) {
      res.status(404).json({ error: 'Examination not found' });
      return;
    }

    if (exam.publishStatus === 'published') {
      res.status(409).json({ error: 'Cannot bulk import into a published examination.' });
      return;
    }

    let rawRows: Array<Record<string, unknown>> = [];
    if (parsed.data.fileBase64) {
      const base64Clean = parsed.data.fileBase64.includes(',')
        ? parsed.data.fileBase64.split(',')[1]
        : parsed.data.fileBase64;
      const buf = Buffer.from(base64Clean, 'base64');
      const wb = XLSX.read(buf, { type: 'buffer' });
      const firstSheet = wb.Sheets[wb.SheetNames[0]];
      rawRows = XLSX.utils.sheet_to_json(firstSheet);
    } else if (parsed.data.csvText) {
      const wb = XLSX.read(parsed.data.csvText, { type: 'string' });
      const firstSheet = wb.Sheets[wb.SheetNames[0]];
      rawRows = XLSX.utils.sheet_to_json(firstSheet);
    } else if (parsed.data.rows) {
      rawRows = parsed.data.rows;
    } else {
      res.status(400).json({ error: 'Provide an Excel (.xlsx), CSV file, or rows payload.' });
      return;
    }

    const [sub] = await db.select().from(subjects).where(eq(subjects.id, exam.subjectId)).limit(1);
    const allStudents = await db.select().from(students);
    const studentBySrn = new Map(allStudents.map((s) => [s.srn.toUpperCase(), s]));

    const seenSrns = new Set<string>();
    const errors: Array<{ row: number; srn: string; message: string }> = [];
    const validEntries: Array<{
      studentId: number;
      srn: string;
      internal: number;
      external: number;
      remarks: string | null;
    }> = [];

    for (let i = 0; i < rawRows.length; i += 1) {
      const r = rawRows[i];
      const srnVal = String(r.SRN ?? r.srn ?? r['Roll Number'] ?? '').toUpperCase().trim();
      const internalVal = Number(r.InternalMarks ?? r.internalMarks ?? r.CIE ?? r.Internal ?? NaN);
      const externalVal = Number(r.ExternalMarks ?? r.externalMarks ?? r.SEE ?? r.External ?? NaN);
      const remarksVal = r.Remarks ?? r.remarks ?? null;

      if (!srnVal) {
        errors.push({ row: i + 1, srn: '(missing)', message: 'Missing SRN column value.' });
        continue;
      }
      if (seenSrns.has(srnVal)) {
        errors.push({ row: i + 1, srn: srnVal, message: 'Duplicate SRN detected in uploaded sheet.' });
        continue;
      }
      seenSrns.add(srnVal);

      const stu = studentBySrn.get(srnVal);
      if (!stu) {
        errors.push({ row: i + 1, srn: srnVal, message: 'SRN not found in 5CSE24 enrollment roster.' });
        continue;
      }

      if (!Number.isFinite(internalVal) || internalVal < 0 || internalVal > exam.maxInternal) {
        errors.push({
          row: i + 1,
          srn: srnVal,
          message: `Internal marks must be between 0 and ${exam.maxInternal}.`,
        });
        continue;
      }
      if (!Number.isFinite(externalVal) || externalVal < 0 || externalVal > exam.maxExternal) {
        errors.push({
          row: i + 1,
          srn: srnVal,
          message: `External marks must be between 0 and ${exam.maxExternal}.`,
        });
        continue;
      }

      validEntries.push({
        studentId: stu.id,
        srn: srnVal,
        internal: internalVal,
        external: externalVal,
        remarks: remarksVal ? String(remarksVal) : null,
      });
    }

    if (validEntries.length === 0) {
      res.status(400).json({
        error: 'No valid rows found in uploaded file.',
        errors,
      });
      return;
    }

    for (const entry of validEntries) {
      const evalRes = computeMarkEvaluation({
        internalMarks: entry.internal,
        externalMarks: entry.external,
        maxTotal: exam.maxTotal,
        passMinTotal: sub?.passMinTotal ?? 40,
        passMinExternal: sub?.passMinExternal ?? 18,
      });

      await db
        .insert(marks)
        .values({
          studentId: entry.studentId,
          examinationId: exam.id,
          subjectId: exam.subjectId,
          semesterId: exam.semesterId,
          internalMarks: entry.internal,
          externalMarks: entry.external,
          totalMarks: evalRes.totalMarks,
          percentage: evalRes.percentage,
          grade: evalRes.grade,
          gradePoints: evalRes.gradePoints,
          isPass: evalRes.isPass,
          isBacklog: evalRes.isBacklog,
          status: exam.publishStatus,
          remarks: entry.remarks,
          enteredByUserId: req.dbUser!.id,
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: [marks.studentId, marks.examinationId],
          set: {
            internalMarks: entry.internal,
            externalMarks: entry.external,
            totalMarks: evalRes.totalMarks,
            percentage: evalRes.percentage,
            grade: evalRes.grade,
            gradePoints: evalRes.gradePoints,
            isPass: evalRes.isPass,
            isBacklog: evalRes.isBacklog,
            remarks: entry.remarks,
            enteredByUserId: req.dbUser!.id,
            updatedAt: new Date(),
          },
        });
    }

    await recalculateSemesterResults(exam.semesterId);

    await db.insert(auditLogs).values({
      userId: req.dbUser!.id,
      actorEmail: req.dbUser!.email,
      actorRole: req.dbUser!.role,
      action: 'BULK_IMPORT_MARKS',
      resourceType: 'examination',
      resourceId: String(exam.id),
      details: `Imported ${validEntries.length} rows (${errors.length} skipped) for ${sub?.shortCode ?? exam.name}.`,
      ipAddress: req.ip || '127.0.0.1',
    });

    res.json({
      importedCount: validEntries.length,
      skippedCount: errors.length,
      errors,
    });
  } catch (error) {
    console.error('Error importing bulk marks:', error);
    res.status(500).json({ error: 'Failed to process CSV/Excel import.' });
  }
});

examsRouter.post('/:examId/submit', requireRoles('faculty', 'admin'), async (req: AuthRequest, res: Response) => {
  try {
    const examId = Number(req.params.examId);
    const [exam] = await db.select().from(examinations).where(eq(examinations.id, examId)).limit(1);
    if (!exam) {
      res.status(404).json({ error: 'Examination not found' });
      return;
    }
    if (exam.publishStatus === 'published') {
      res.status(409).json({ error: 'Examination is already published.' });
      return;
    }

    const existingMarks = await db.select().from(marks).where(eq(marks.examinationId, examId));
    if (existingMarks.length === 0) {
      res.status(400).json({ error: 'Enter at least one student mark before submitting for approval.' });
      return;
    }

    const [updatedExam] = await db
      .update(examinations)
      .set({
        publishStatus: 'submitted',
        submittedByFacultyId: req.dbUser?.faculty?.id ?? exam.submittedByFacultyId,
      })
      .where(eq(examinations.id, examId))
      .returning();

    await db.update(marks).set({ status: 'submitted', updatedAt: new Date() }).where(eq(marks.examinationId, examId));

    const [sub] = await db.select().from(subjects).where(eq(subjects.id, exam.subjectId)).limit(1);
    await db.insert(notifications).values({
      targetRole: 'admin',
      title: `${sub?.shortCode ?? 'Subject'} Marks Submitted for Approval`,
      message: `${req.dbUser!.firstName} ${req.dbUser!.lastName} submitted ${existingMarks.length} student records for ${sub?.name ?? exam.name}.`,
      category: 'exam',
    });

    await db.insert(auditLogs).values({
      userId: req.dbUser!.id,
      actorEmail: req.dbUser!.email,
      actorRole: req.dbUser!.role,
      action: 'SUBMIT_EXAM_MARKS',
      resourceType: 'examination',
      resourceId: String(examId),
      details: `Submitted ${existingMarks.length} marks for Controller approval (${sub?.code}).`,
      ipAddress: req.ip || '127.0.0.1',
    });

    res.json({ examination: updatedExam });
  } catch (error) {
    console.error('Error submitting exam:', error);
    res.status(500).json({ error: 'Failed to submit examination marks.' });
  }
});

examsRouter.post('/:examId/publish', requireRoles('admin'), async (req: AuthRequest, res: Response) => {
  try {
    const examId = Number(req.params.examId);
    const [exam] = await db.select().from(examinations).where(eq(examinations.id, examId)).limit(1);
    if (!exam) {
      res.status(404).json({ error: 'Examination not found' });
      return;
    }

    const [updatedExam] = await db
      .update(examinations)
      .set({
        publishStatus: 'published',
        approvedByUserId: req.dbUser!.id,
        publishedAt: new Date(),
      })
      .where(eq(examinations.id, examId))
      .returning();

    await db.update(marks).set({ status: 'published', updatedAt: new Date() }).where(eq(marks.examinationId, examId));
    await recalculateSemesterResults(exam.semesterId);

    const [sub] = await db.select().from(subjects).where(eq(subjects.id, exam.subjectId)).limit(1);
    await db.insert(notifications).values({
      targetRole: 'student',
      title: `Official Result Published: ${sub?.shortCode ?? exam.name}`,
      message: `Marks and grades for ${sub?.code ?? ''} ${sub?.name ?? exam.name} are now live. Download your updated marksheet PDF.`,
      category: 'result',
    });

    await db.insert(auditLogs).values({
      userId: req.dbUser!.id,
      actorEmail: req.dbUser!.email,
      actorRole: req.dbUser!.role,
      action: 'PUBLISH_EXAM_RESULTS',
      resourceType: 'examination',
      resourceId: String(examId),
      details: `Approved and published official results for ${sub?.code} (${sub?.name}).`,
      ipAddress: req.ip || '127.0.0.1',
    });

    res.json({ examination: updatedExam });
  } catch (error) {
    console.error('Error publishing exam:', error);
    res.status(500).json({ error: 'Failed to publish examination results.' });
  }
});
