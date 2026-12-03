import crypto from 'node:crypto';
import { Router, type Response } from 'express';
import { desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db/index.ts';
import {
  academicYears,
  attendance,
  auditLogs,
  departments,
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
  timetableSlots,
} from '../db/schema.ts';
import { ensureDatabaseSeeded } from '../db/seed.ts';
import { computeMarkEvaluation, recalculateSemesterResults } from '../db/academic-engine.ts';
import { generateOfficialMarksheetPdf } from '../lib/pdf.ts';
import { requireAuth, requireRoles, type AuthRequest } from '../middleware/auth.ts';

export const resultsRouter = Router();

resultsRouter.use(requireAuth);

resultsRouter.get('/my', async (req: AuthRequest, res: Response) => {
  try {
    await ensureDatabaseSeeded();
    const user = req.dbUser!;

    // If student role, use linked student; otherwise allow ?studentId= preview for admin/faculty
    let targetStudent = user.student;
    if (!targetStudent && (user.role === 'admin' || user.role === 'faculty')) {
      const requestedId = Number(req.query.studentId);
      if (Number.isFinite(requestedId)) {
        const [found] = await db.select().from(students).where(eq(students.id, requestedId)).limit(1);
        targetStudent = found ?? null;
      }
      if (!targetStudent) {
        const [defaultSample] = await db.select().from(students).where(eq(students.srn, '24SUUBECS1401')).limit(1);
        targetStudent = defaultSample ?? null;
      }
    }

    if (!targetStudent) {
      res.status(404).json({ error: 'No student academic profile linked to this account yet.' });
      return;
    }

    const [allSubjects, allExams, studentMarks, studentResults, studentAttendance, allSlots, [activeSem], [curYear], [dept]] =
      await Promise.all([
        db.select().from(subjects),
        db.select().from(examinations),
        db.select().from(marks).where(eq(marks.studentId, targetStudent.id)),
        db.select().from(results).where(eq(results.studentId, targetStudent.id)),
        db.select().from(attendance).where(eq(attendance.studentId, targetStudent.id)),
        db.select().from(timetableSlots),
        db.select().from(semesters).where(eq(semesters.isActive, true)).limit(1),
        db.select().from(academicYears).where(eq(academicYears.isCurrent, true)).limit(1),
        db.select().from(departments).where(eq(departments.id, targetStudent.departmentId)).limit(1),
      ]);

    const subMap = new Map(allSubjects.map((s) => [s.id, s]));
    const examMap = new Map(allExams.map((e) => [e.id, e]));

    // Only expose published/corrected marks to student users
    const visibleMarks = studentMarks.filter((m) => {
      const ex = examMap.get(m.examinationId);
      return user.role !== 'student' || ex?.publishStatus === 'published' || m.status === 'published' || m.status === 'corrected';
    });

    const subjectResults = visibleMarks.map((m) => {
      const sub = subMap.get(m.subjectId);
      const ex = examMap.get(m.examinationId);
      return {
        markId: m.id,
        examinationId: m.examinationId,
        subjectId: m.subjectId,
        code: sub?.code ?? '',
        shortCode: sub?.shortCode ?? '',
        name: sub?.name ?? '',
        credits: sub?.credits ?? 3,
        subjectType: sub?.subjectType ?? 'theory',
        internalMarks: m.internalMarks,
        externalMarks: m.externalMarks,
        totalMarks: m.totalMarks,
        maxTotal: ex?.maxTotal ?? 100,
        percentage: m.percentage,
        grade: m.grade,
        gradePoints: m.gradePoints,
        isPass: m.isPass,
        isBacklog: m.isBacklog,
        status: m.status,
      };
    });

    const summary = studentResults[0] ?? null;
    const currentSgpa = summary?.sgpa ?? 0;
    const currentCgpa = summary?.cgpa ?? targetStudent.cgpa;

    // Attendance aggregation per subject
    const attBySub = new Map<number, { total: number; present: number }>();
    for (const a of studentAttendance) {
      const curr = attBySub.get(a.subjectId) ?? { total: 0, present: 0 };
      curr.total += 1;
      if (a.status === 'present' || a.status === 'late' || a.status === 'excused') curr.present += 1;
      attBySub.set(a.subjectId, curr);
    }

    let totalAtt = 0;
    let totalPresent = 0;
    const attendanceSummary = Array.from(attBySub.entries()).map(([subjectId, val]) => {
      totalAtt += val.total;
      totalPresent += val.present;
      const sub = subMap.get(subjectId);
      const pct = val.total > 0 ? Math.round((val.present / val.total) * 1000) / 10 : 0;
      return {
        subjectId,
        code: sub?.code ?? '',
        shortCode: sub?.shortCode ?? '',
        name: sub?.name ?? '',
        present: val.present,
        total: val.total,
        percentage: pct,
      };
    });

    const overallAttendance = totalAtt > 0 ? Math.round((totalPresent / totalAtt) * 1000) / 10 : 92.0;
    const s1 = targetStudent.sem1Sgpa > 0 ? targetStudent.sem1Sgpa : Math.max(6.2, Math.round((currentCgpa - 0.35) * 100) / 100);
    const s2 = targetStudent.sem2Sgpa > 0 ? targetStudent.sem2Sgpa : Math.max(6.4, Math.round((currentCgpa - 0.22) * 100) / 100);
    const s3 = targetStudent.sem3Sgpa > 0 ? targetStudent.sem3Sgpa : Math.max(6.6, Math.round((currentCgpa - 0.14) * 100) / 100);
    const s4 = targetStudent.sem4Sgpa > 0 ? targetStudent.sem4Sgpa : Math.max(6.7, Math.round((currentCgpa - 0.05) * 100) / 100);
    const semesterHistory = [
      { semester: 'Sem I', sgpa: s1, percentage: Math.round(s1 * 9.5 * 10) / 10 },
      { semester: 'Sem II', sgpa: s2, percentage: Math.round(s2 * 9.5 * 10) / 10 },
      { semester: 'Sem III', sgpa: s3, percentage: Math.round(s3 * 9.5 * 10) / 10 },
      { semester: 'Sem IV', sgpa: s4, percentage: Math.round(s4 * 9.5 * 10) / 10 },
      { semester: 'Sem V', sgpa: currentSgpa, percentage: summary?.percentage ?? 0 },
    ];

    res.json({
      student: {
        ...targetStudent,
        departmentName: dept?.name ?? 'Computer Science & Engineering',
        semesterName: activeSem?.name ?? 'Semester V',
        academicYear: curYear?.label ?? '2025-26',
        classAdvisor: activeSem?.classAdvisor ?? 'Preetheshnaatha S R',
      },
      summary,
      subjectResults,
      backlogs: subjectResults.filter((s) => s.isBacklog),
      semesterHistory,
      attendance: {
        overallPercentage: overallAttendance,
        subjects: attendanceSummary,
      },
      timetable: allSlots,
    });
  } catch (error) {
    console.error('Error loading student results:', error);
    res.status(500).json({ error: 'Failed to load academic results.' });
  }
});

resultsRouter.get('/student/:studentId/pdf', async (req: AuthRequest, res: Response) => {
  try {
    await ensureDatabaseSeeded();
    const studentId = Number(req.params.studentId);
    if (!Number.isFinite(studentId)) {
      res.status(400).json({ error: 'Invalid student ID' });
      return;
    }

    if (req.dbUser!.role === 'student' && req.dbUser!.student?.id !== studentId) {
      res.status(403).json({ error: 'Students may only download their own official marksheet PDF.' });
      return;
    }

    const [stu] = await db.select().from(students).where(eq(students.id, studentId)).limit(1);
    if (!stu) {
      res.status(404).json({ error: 'Student not found' });
      return;
    }

    const [[dept], [sem], [yr], stuMarks, stuResults, allSubs] = await Promise.all([
      db.select().from(departments).where(eq(departments.id, stu.departmentId)).limit(1),
      db.select().from(semesters).where(eq(semesters.isActive, true)).limit(1),
      db.select().from(academicYears).where(eq(academicYears.isCurrent, true)).limit(1),
      db.select().from(marks).where(eq(marks.studentId, stu.id)),
      db.select().from(results).where(eq(results.studentId, stu.id)),
      db.select().from(subjects),
    ]);

    const subMap = new Map(allSubs.map((s) => [s.id, s]));
    const publishedMarks = stuMarks.filter((m) => m.status === 'published' || m.status === 'corrected');
    const summary = stuResults[0];

    const pdfBuffer = generateOfficialMarksheetPdf({
      studentName: stu.fullName,
      srn: stu.srn,
      section: stu.section,
      department: dept?.name ?? 'Computer Science & Engineering',
      semesterName: sem?.name ?? 'Semester V',
      academicYear: yr?.label ?? '2025-26',
      classAdvisor: sem?.classAdvisor ?? 'Preetheshnaatha S R',
      sgpa: summary?.sgpa ?? 0,
      cgpa: summary?.cgpa ?? stu.cgpa,
      overallPercentage: summary?.percentage ?? 0,
      resultStatus: summary?.resultStatus ?? 'PENDING',
      rankInSection: summary?.rankInSection ?? null,
      subjects: publishedMarks.map((m) => {
        const sub = subMap.get(m.subjectId);
        return {
          code: sub?.code ?? '',
          name: sub?.name ?? '',
          credits: sub?.credits ?? 3,
          internal: m.internalMarks,
          external: m.externalMarks,
          total: m.totalMarks,
          maxTotal: 100,
          grade: m.grade,
          gradePoints: m.gradePoints,
          status: m.isPass ? 'PASS' : 'FAIL',
        };
      }),
    });

    const checksum = crypto.createHash('sha256').update(pdfBuffer).digest('hex');
    const fileName = `CloudCampus_${stu.srn}_Sem5_Marksheet.pdf`;

    if (sem) {
      await db.insert(marksheetFiles).values({
        studentId: stu.id,
        semesterId: sem.id,
        fileName,
        storagePath: `/cloud-storage/marksheets/${stu.srn}/${fileName}`,
        checksumSha256: checksum,
        fileSizeBytes: pdfBuffer.length,
      });
    }

    await db.insert(auditLogs).values({
      userId: req.dbUser!.id,
      actorEmail: req.dbUser!.email,
      actorRole: req.dbUser!.role,
      action: 'DOWNLOAD_MARKSHEET_PDF',
      resourceType: 'marksheet',
      resourceId: stu.srn,
      details: `Generated official marksheet PDF (${fileName}, SHA256=${checksum.slice(0, 12)}...).`,
      ipAddress: req.ip || '127.0.0.1',
    });

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    res.send(pdfBuffer);
  } catch (error) {
    console.error('Error generating marksheet PDF:', error);
    res.status(500).json({ error: 'Failed to generate official PDF marksheet.' });
  }
});

resultsRouter.get('/cohort', requireRoles('admin', 'faculty', 'student'), async (_req: AuthRequest, res: Response) => {
  try {
    await ensureDatabaseSeeded();
    const [allStudents, allResults, allMarksheets] = await Promise.all([
      db.select().from(students),
      db.select().from(results),
      db.select().from(marksheetFiles).orderBy(desc(marksheetFiles.generatedAt)),
    ]);

    const stuMap = new Map(allStudents.map((s) => [s.id, s]));
    const rows = allResults
      .map((r) => {
        const s = stuMap.get(r.studentId);
        return {
          ...r,
          srn: s?.srn ?? '',
          fullName: s?.fullName ?? '',
          batch: s?.batch ?? 'B1',
          proctorGroup: s?.proctorGroup ?? 'P1',
          percentile: s?.percentile ?? 0,
          creditsCompleted: s?.creditsCompleted ?? 112,
          sem1Sgpa: s?.sem1Sgpa ?? 0,
          sem2Sgpa: s?.sem2Sgpa ?? 0,
          sem3Sgpa: s?.sem3Sgpa ?? 0,
          sem4Sgpa: s?.sem4Sgpa ?? 0,
          academicStanding: s?.academicStanding ?? 'Good Standing',
        };
      })
      .sort((a, b) => (a.rankInSection ?? 999) - (b.rankInSection ?? 999));

    res.json({
      cohortResults: rows,
      toppers: rows.slice(0, 10),
      backlogs: rows.filter((r) => r.backlogCount > 0),
      recentMarksheets: allMarksheets.slice(0, 20),
    });
  } catch (error) {
    console.error('Error loading cohort results:', error);
    res.status(500).json({ error: 'Failed to load cohort results.' });
  }
});

// =========================================================================
// REVALUATION & MARKS CORRECTION WORKFLOW
// =========================================================================
resultsRouter.get('/revaluations', async (req: AuthRequest, res: Response) => {
  try {
    await ensureDatabaseSeeded();
    const user = req.dbUser!;

    const [allRevals, allStudents, allSubjects] = await Promise.all([
      db.select().from(revaluationRequests).orderBy(desc(revaluationRequests.createdAt)),
      db.select().from(students),
      db.select().from(subjects),
    ]);

    const stuMap = new Map(allStudents.map((s) => [s.id, s]));
    const subMap = new Map(allSubjects.map((s) => [s.id, s]));

    let filtered = allRevals;
    if (user.role === 'student') {
      filtered = user.student ? allRevals.filter((r) => r.studentId === user.student!.id) : [];
    }

    const enriched = filtered.map((r) => ({
      ...r,
      srn: stuMap.get(r.studentId)?.srn ?? '',
      studentName: stuMap.get(r.studentId)?.fullName ?? '',
      subjectCode: subMap.get(r.subjectId)?.code ?? '',
      subjectShortCode: subMap.get(r.subjectId)?.shortCode ?? '',
      subjectName: subMap.get(r.subjectId)?.name ?? '',
    }));

    res.json({ revaluations: enriched });
  } catch (error) {
    console.error('Error listing revaluation requests:', error);
    res.status(500).json({ error: 'Failed to load revaluation requests.' });
  }
});

resultsRouter.post('/revaluations', requireRoles('student'), async (req: AuthRequest, res: Response) => {
  try {
    const stu = req.dbUser!.student;
    if (!stu) {
      res.status(400).json({ error: 'Link your student SRN profile before submitting revaluation appeals.' });
      return;
    }

    const schema = z.object({
      markId: z.number().int().positive(),
      component: z.enum(['internal', 'external', 'totaling']).default('external'),
      reason: z.string().trim().min(10).max(500),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Provide a valid reason (minimum 10 characters).', details: parsed.error.flatten() });
      return;
    }

    const [markRow] = await db.select().from(marks).where(eq(marks.id, parsed.data.markId)).limit(1);
    if (!markRow || markRow.studentId !== stu.id) {
      res.status(404).json({ error: 'Mark record not found for your student account.' });
      return;
    }
    if (markRow.status !== 'published' && markRow.status !== 'corrected') {
      res.status(409).json({ error: 'Revaluation appeals can only be submitted after official result publication.' });
      return;
    }

    const existingOpen = await db
      .select()
      .from(revaluationRequests)
      .where(eq(revaluationRequests.markId, markRow.id));
    if (existingOpen.some((r) => r.status === 'pending' || r.status === 'faculty_reviewed')) {
      res.status(409).json({ error: 'An active revaluation request already exists for this subject.' });
      return;
    }

    const [created] = await db
      .insert(revaluationRequests)
      .values({
        studentId: stu.id,
        markId: markRow.id,
        subjectId: markRow.subjectId,
        examinationId: markRow.examinationId,
        component: parsed.data.component,
        reason: parsed.data.reason,
        originalInternal: markRow.internalMarks,
        originalExternal: markRow.externalMarks,
        originalTotal: markRow.totalMarks,
        status: 'pending',
      })
      .returning();

    const [sub] = await db.select().from(subjects).where(eq(subjects.id, markRow.subjectId)).limit(1);
    await db.insert(notifications).values({
      targetRole: 'faculty',
      title: `New Revaluation Request (${stu.srn})`,
      message: `${stu.fullName} (${stu.srn}) requested ${parsed.data.component} verification for ${sub?.shortCode ?? 'subject'}.`,
      category: 'revaluation',
    });

    await db.insert(auditLogs).values({
      userId: req.dbUser!.id,
      actorEmail: req.dbUser!.email,
      actorRole: 'student',
      action: 'SUBMIT_REVALUATION',
      resourceType: 'revaluation_request',
      resourceId: String(created.id),
      details: `${stu.srn} requested ${parsed.data.component} revaluation on ${sub?.code}.`,
      ipAddress: req.ip || '127.0.0.1',
    });

    res.status(201).json({ revaluation: created });
  } catch (error) {
    console.error('Error creating revaluation request:', error);
    res.status(500).json({ error: 'Failed to submit revaluation request.' });
  }
});

resultsRouter.patch('/revaluations/:id/review', requireRoles('faculty', 'admin'), async (req: AuthRequest, res: Response) => {
  try {
    const reqId = Number(req.params.id);
    const schema = z.object({
      decision: z.enum(['faculty_recommend', 'approve', 'reject']),
      proposedInternal: z.number().min(0).max(50).optional(),
      proposedExternal: z.number().min(0).max(50).optional(),
      comment: z.string().trim().min(3).max(500),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success || !Number.isFinite(reqId)) {
      res.status(400).json({ error: 'Invalid revaluation review payload.' });
      return;
    }

    const [rev] = await db.select().from(revaluationRequests).where(eq(revaluationRequests.id, reqId)).limit(1);
    if (!rev) {
      res.status(404).json({ error: 'Revaluation request not found.' });
      return;
    }

    const user = req.dbUser!;
    const [markRow] = await db.select().from(marks).where(eq(marks.id, rev.markId)).limit(1);
    const [sub] = await db.select().from(subjects).where(eq(subjects.id, rev.subjectId)).limit(1);
    const [stu] = await db.select().from(students).where(eq(students.id, rev.studentId)).limit(1);

    if (parsed.data.decision === 'faculty_recommend') {
      const pInt = parsed.data.proposedInternal ?? rev.originalInternal;
      const pExt = parsed.data.proposedExternal ?? rev.originalExternal;
      const [updated] = await db
        .update(revaluationRequests)
        .set({
          proposedInternal: pInt,
          proposedExternal: pExt,
          proposedTotal: pInt + pExt,
          status: 'faculty_reviewed',
          facultyComment: parsed.data.comment,
          reviewedByFacultyId: user.faculty?.id ?? null,
          updatedAt: new Date(),
        })
        .where(eq(revaluationRequests.id, reqId))
        .returning();

      await db.insert(notifications).values({
        targetRole: 'admin',
        title: `Revaluation Ready for Final Approval (${stu?.srn})`,
        message: `Faculty reviewed appeal for ${sub?.shortCode}: proposed total ${pInt + pExt} (was ${rev.originalTotal}).`,
        category: 'revaluation',
      });

      res.json({ revaluation: updated });
      return;
    }

    if (user.role !== 'admin') {
      res.status(403).json({ error: 'Only Administrator / Controller of Examinations can finalize approvals or rejections.' });
      return;
    }

    if (parsed.data.decision === 'approve' && markRow) {
      const finalInt = parsed.data.proposedInternal ?? rev.proposedInternal ?? rev.originalInternal;
      const finalExt = parsed.data.proposedExternal ?? rev.proposedExternal ?? rev.originalExternal;
      const evalRes = computeMarkEvaluation({
        internalMarks: finalInt,
        externalMarks: finalExt,
        maxTotal: sub?.maxTotalMarks ?? 100,
        passMinTotal: sub?.passMinTotal ?? 40,
        passMinExternal: sub?.passMinExternal ?? 18,
      });

      await db
        .update(marks)
        .set({
          internalMarks: finalInt,
          externalMarks: finalExt,
          totalMarks: evalRes.totalMarks,
          percentage: evalRes.percentage,
          grade: evalRes.grade,
          gradePoints: evalRes.gradePoints,
          isPass: evalRes.isPass,
          isBacklog: evalRes.isBacklog,
          status: 'corrected',
          remarks: `Revaluation Approved: ${parsed.data.comment}`,
          updatedAt: new Date(),
        })
        .where(eq(marks.id, markRow.id));

      await recalculateSemesterResults(markRow.semesterId);

      const [updated] = await db
        .update(revaluationRequests)
        .set({
          proposedInternal: finalInt,
          proposedExternal: finalExt,
          proposedTotal: evalRes.totalMarks,
          status: 'approved',
          adminComment: parsed.data.comment,
          resolvedByAdminId: user.id,
          updatedAt: new Date(),
        })
        .where(eq(revaluationRequests.id, reqId))
        .returning();

      await db.insert(notifications).values({
        userId: stu?.userId ?? null,
        targetRole: 'student',
        title: `Revaluation Approved (${sub?.shortCode})`,
        message: `Updated score for ${sub?.name}: ${evalRes.totalMarks}/100 (${evalRes.grade}). SGPA/CGPA recalculated.`,
        category: 'revaluation',
      });

      await db.insert(auditLogs).values({
        userId: user.id,
        actorEmail: user.email,
        actorRole: 'admin',
        action: 'APPROVE_REVALUATION_CORRECTION',
        resourceType: 'revaluation_request',
        resourceId: String(reqId),
        details: `Approved score update for ${stu?.srn} in ${sub?.code}: ${rev.originalTotal} -> ${evalRes.totalMarks} (${evalRes.grade}).`,
        ipAddress: req.ip || '127.0.0.1',
      });

      res.json({ revaluation: updated });
      return;
    }

    // Reject branch
    const [rejected] = await db
      .update(revaluationRequests)
      .set({
        status: 'rejected',
        adminComment: parsed.data.comment,
        resolvedByAdminId: user.id,
        updatedAt: new Date(),
      })
      .where(eq(revaluationRequests.id, reqId))
      .returning();

    await db.insert(notifications).values({
      userId: stu?.userId ?? null,
      targetRole: 'student',
      title: `Revaluation Appeal Closed (${sub?.shortCode})`,
      message: `Original marks stand unchanged for ${sub?.name}: ${parsed.data.comment}`,
      category: 'revaluation',
    });

    res.json({ revaluation: rejected });
  } catch (error) {
    console.error('Error reviewing revaluation:', error);
    res.status(500).json({ error: 'Failed to process revaluation review.' });
  }
});
