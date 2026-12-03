import { eq, sql } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { examinations, marks, results, students, subjects } from '../db/schema.ts';

export interface GradeComputation {
  totalMarks: number;
  percentage: number;
  grade: string;
  gradePoints: number;
  isPass: boolean;
  isBacklog: boolean;
}

export const GRADE_SCALE = [
  { letter: 'O', minPercentage: 90, maxPercentage: 100, gradePoints: 10, description: 'Outstanding' },
  { letter: 'A+', minPercentage: 80, maxPercentage: 89.99, gradePoints: 9, description: 'Excellent' },
  { letter: 'A', minPercentage: 70, maxPercentage: 79.99, gradePoints: 8, description: 'Very Good' },
  { letter: 'B+', minPercentage: 60, maxPercentage: 69.99, gradePoints: 7, description: 'Good' },
  { letter: 'B', minPercentage: 55, maxPercentage: 59.99, gradePoints: 6, description: 'Above Average' },
  { letter: 'C', minPercentage: 50, maxPercentage: 54.99, gradePoints: 5, description: 'Average' },
  { letter: 'P', minPercentage: 40, maxPercentage: 49.99, gradePoints: 4, description: 'Pass' },
  { letter: 'F', minPercentage: 0, maxPercentage: 39.99, gradePoints: 0, description: 'Fail / Backlog' },
] as const;

export function computeMarkEvaluation(params: {
  internalMarks: number;
  externalMarks: number;
  maxTotal: number;
  passMinTotal: number;
  passMinExternal: number;
}): GradeComputation {
  const internal = Math.round(params.internalMarks * 10) / 10;
  const external = Math.round(params.externalMarks * 10) / 10;
  const totalMarks = Math.round((internal + external) * 10) / 10;
  const percentage = params.maxTotal > 0 ? Math.round((totalMarks / params.maxTotal) * 1000) / 10 : 0;

  const isPass = totalMarks >= params.passMinTotal && external >= params.passMinExternal;
  const isBacklog = !isPass;

  if (!isPass) {
    return {
      totalMarks,
      percentage,
      grade: 'F',
      gradePoints: 0,
      isPass: false,
      isBacklog: true,
    };
  }

  const matched =
    GRADE_SCALE.find((g) => g.letter !== 'F' && percentage >= g.minPercentage) ??
    GRADE_SCALE[GRADE_SCALE.length - 2];

  return {
    totalMarks,
    percentage,
    grade: matched.letter,
    gradePoints: matched.gradePoints,
    isPass: true,
    isBacklog: false,
  };
}

export async function recalculateSemesterResults(semesterId: number) {
  try {
    const [allStudents, allSubjects, allExams, allMarks] = await Promise.all([
      db.select().from(students),
      db.select().from(subjects),
      db.select().from(examinations).where(eq(examinations.semesterId, semesterId)),
      db.select().from(marks).where(eq(marks.semesterId, semesterId)),
    ]);

    const subjectMap = new Map(allSubjects.map((s) => [s.id, s]));
    const examMap = new Map(allExams.map((e) => [e.id, e]));

    const computedSummaries: Array<{
      studentId: number;
      isLateralEntry: boolean;
      totalMarksObtained: number;
      totalMaxMarks: number;
      percentage: number;
      sgpa: number;
      cgpa: number;
      creditsEarned: number;
      creditsTotal: number;
      creditsCompleted: number;
      backlogCount: number;
      resultStatus: 'PASS' | 'FAIL' | 'PENDING';
      publishStatus: 'draft' | 'published';
    }> = [];

    for (const student of allStudents) {
      const studentMarks = allMarks.filter((m) => m.studentId === student.id);
      if (studentMarks.length === 0) continue;

      let totalObtained = 0;
      let totalMax = 0;
      let weightedPoints = 0;
      let creditsTotal = 0;
      let creditsEarned = 0;
      let backlogCount = 0;
      let publishedCount = 0;

      for (const m of studentMarks) {
        const sub = subjectMap.get(m.subjectId);
        const exam = examMap.get(m.examinationId);
        const credits = sub?.credits ?? 3;
        const maxTotal = exam?.maxTotal ?? sub?.maxTotalMarks ?? 100;

        totalObtained += m.totalMarks;
        totalMax += maxTotal;

        if (credits > 0) {
          creditsTotal += credits;
          weightedPoints += m.gradePoints * credits;
          if (m.isPass) {
            creditsEarned += credits;
          }
        }
        if (m.isBacklog) backlogCount += 1;
        if (m.status === 'published' || m.status === 'corrected') publishedCount += 1;
      }

      const percentage = totalMax > 0 ? Math.round((totalObtained / totalMax) * 1000) / 10 : 0;
      const sgpa = creditsTotal > 0 ? Math.round((weightedPoints / creditsTotal) * 100) / 100 : 0;
      const hasPriorSem =
        student.sem1Sgpa > 0 && student.sem2Sgpa > 0 && student.sem3Sgpa > 0 && student.sem4Sgpa > 0;
      const priorAvg = hasPriorSem
        ? (student.sem1Sgpa + student.sem2Sgpa + student.sem3Sgpa + student.sem4Sgpa) / 4
        : Math.min(9.6, Math.max(6.4, Math.round((sgpa * 0.96 + (student.isLateralEntry ? 0.12 : 0.08)) * 100) / 100));
      const cgpa = Math.round(((priorAvg * 4 + sgpa) / 5) * 100) / 100;
      const resultStatus: 'PASS' | 'FAIL' | 'PENDING' =
        publishedCount === 0 ? 'PENDING' : backlogCount > 0 ? 'FAIL' : 'PASS';
      const publishStatus = publishedCount > 0 ? 'published' : 'draft';
      const creditsCompleted = (student.isLateralEntry ? 64 : 112) + creditsEarned;

      computedSummaries.push({
        studentId: student.id,
        isLateralEntry: student.isLateralEntry,
        totalMarksObtained: Math.round(totalObtained * 10) / 10,
        totalMaxMarks: Math.round(totalMax * 10) / 10,
        percentage,
        sgpa,
        cgpa,
        creditsEarned,
        creditsTotal,
        creditsCompleted,
        backlogCount,
        resultStatus,
        publishStatus,
      });
    }

    if (computedSummaries.length === 0) return 0;

    computedSummaries.sort((a, b) => b.sgpa - a.sgpa || b.percentage - a.percentage);

    const now = new Date();
    const valuesToUpsert = computedSummaries.map((item, idx) => ({
      studentId: item.studentId,
      semesterId,
      semesterNumber: 5,
      totalMarksObtained: item.totalMarksObtained,
      totalMaxMarks: item.totalMaxMarks,
      percentage: item.percentage,
      sgpa: item.sgpa,
      cgpa: item.cgpa,
      creditsEarned: item.creditsEarned,
      creditsTotal: item.creditsTotal,
      backlogCount: item.backlogCount,
      resultStatus: item.resultStatus,
      rankInSection: idx + 1,
      publishStatus: item.publishStatus,
      publishedAt: item.publishStatus === 'published' ? now : null,
      updatedAt: now,
    }));

    await db
      .insert(results)
      .values(valuesToUpsert)
      .onConflictDoUpdate({
        target: [results.studentId, results.semesterId],
        set: {
          totalMarksObtained: sql`excluded.total_marks_obtained`,
          totalMaxMarks: sql`excluded.total_max_marks`,
          percentage: sql`excluded.percentage`,
          sgpa: sql`excluded.sgpa`,
          cgpa: sql`excluded.cgpa`,
          creditsEarned: sql`excluded.credits_earned`,
          creditsTotal: sql`excluded.credits_total`,
          backlogCount: sql`excluded.backlog_count`,
          resultStatus: sql`excluded.result_status`,
          rankInSection: sql`excluded.rank_in_section`,
          publishStatus: sql`excluded.publish_status`,
          publishedAt: sql`excluded.published_at`,
          updatedAt: sql`excluded.updated_at`,
        },
      });

    // Update student CGPA, creditsCompleted, percentile & standing in parallel
    const totalCohort = computedSummaries.length;
    await Promise.all(
      computedSummaries.map((item, idx) => {
        const standing =
          item.backlogCount > 0
            ? 'At-Risk / Backlog'
            : item.cgpa >= 8.5
              ? 'Distinction'
              : 'Good Standing';
        const percentile = Math.min(
          99.9,
          Math.max(5.0, Math.round(((totalCohort - idx) / totalCohort) * 1000) / 10)
        );
        return db
          .update(students)
          .set({
            cgpa: item.cgpa,
            creditsCompleted: item.creditsCompleted,
            percentile,
            academicStanding: standing,
          })
          .where(eq(students.id, item.studentId));
      })
    );

    return computedSummaries.length;
  } catch (error) {
    console.error('Database query failed in recalculateSemesterResults:', error);
    throw new Error('Failed to recalculate semester results.', { cause: error });
  }
}
