import { Router, type Response } from 'express';
import { asc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db/index.ts';
import { auditLogs, faculty, students, users } from '../db/schema.ts';
import { ensureDatabaseSeeded } from '../db/seed.ts';
import { getFullUserProfileByUid } from '../db/users.ts';
import { requireAuth, type AuthRequest } from '../middleware/auth.ts';

export const authRouter = Router();

const bindProfileSchema = z.object({
  role: z.enum(['student', 'faculty', 'admin']),
  srn: z.string().trim().optional(),
  employeeId: z.string().trim().optional(),
  courseCode: z.string().trim().optional(),
});

const mfaToggleSchema = z.object({
  enabled: z.boolean(),
  codeHint: z.string().trim().max(32).optional(),
});

authRouter.get('/me', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    await ensureDatabaseSeeded();
    const profile = await getFullUserProfileByUid(req.dbUser!.uid);
    const allStudents = await db
      .select({ id: students.id, srn: students.srn, fullName: students.fullName, section: students.section, batch: students.batch })
      .from(students)
      .orderBy(asc(students.srn));
    const allFaculty = await db
      .select({
        id: faculty.id,
        employeeId: faculty.employeeId,
        courseCode: faculty.courseCode,
        fullName: faculty.fullName,
        designation: faculty.designation,
        specialization: faculty.specialization,
      })
      .from(faculty)
      .orderBy(asc(faculty.courseCode));

    res.json({
      user: profile,
      needsProfileBinding: profile?.role === 'student' && !profile.student,
      bindingOptions: {
        students: allStudents,
        faculty: allFaculty,
      },
    });
  } catch (error) {
    console.error('Error in GET /auth/me:', error);
    res.status(500).json({ error: 'Failed to load authenticated profile.' });
  }
});

authRouter.post('/bind-profile', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    await ensureDatabaseSeeded();
    const parsed = bindProfileSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid profile binding payload', details: parsed.error.flatten() });
      return;
    }

    const currentUser = req.dbUser!;
    const { role, srn, employeeId } = parsed.data;

    if (role === 'student') {
      const targetSrn = (srn || '24SUUBECS1401').toUpperCase().trim();
      const [stu] = await db.select().from(students).where(eq(students.srn, targetSrn)).limit(1);
      if (!stu) {
        res.status(404).json({ error: `Student with SRN ${targetSrn} not found in 5CSE24 cohort.` });
        return;
      }

      // Restore any previously linked student owned by this user back to its seed user if different
      const prevStudent = await db.select().from(students).where(eq(students.userId, currentUser.id)).limit(1);
      if (prevStudent[0] && prevStudent[0].id !== stu.id) {
        const [seedUser] = await db
          .select()
          .from(users)
          .where(eq(users.uid, `seed-student-${prevStudent[0].srn}`))
          .limit(1);
        if (seedUser) {
          await db.update(students).set({ userId: seedUser.id }).where(eq(students.id, prevStudent[0].id));
        }
      }

      await db.update(students).set({ userId: currentUser.id }).where(eq(students.id, stu.id));
      await db
        .update(users)
        .set({
          role: 'student',
          firstName: stu.fullName.split(' ')[0] || currentUser.firstName,
          lastName: stu.fullName.split(' ').slice(1).join(' ') || currentUser.lastName,
        })
        .where(eq(users.id, currentUser.id));

      await db.insert(auditLogs).values({
        userId: currentUser.id,
        actorEmail: currentUser.email,
        actorRole: 'student',
        action: 'BIND_STUDENT_PROFILE',
        resourceType: 'student',
        resourceId: stu.srn,
        details: `Linked authenticated account to Student ${stu.fullName} (${stu.srn}).`,
        ipAddress: req.ip || '127.0.0.1',
      });
    } else if (role === 'faculty') {
      const targetCourseCode = parsed.data.courseCode?.toUpperCase().trim();
      const targetEmp = (employeeId || 'FAC-PREETHESH').toUpperCase().trim();
      const [fac] = targetCourseCode
        ? await db.select().from(faculty).where(eq(faculty.courseCode, targetCourseCode)).limit(1)
        : await db.select().from(faculty).where(eq(faculty.employeeId, targetEmp)).limit(1);
      if (!fac) {
        res.status(404).json({ error: `Faculty with Course Code ${targetCourseCode || targetEmp} not found.` });
        return;
      }

      const prevFac = await db.select().from(faculty).where(eq(faculty.userId, currentUser.id)).limit(1);
      if (prevFac[0] && prevFac[0].id !== fac.id) {
        const [seedUser] = await db
          .select()
          .from(users)
          .where(eq(users.uid, `seed-faculty-${prevFac[0].employeeId}`))
          .limit(1);
        if (seedUser) {
          await db.update(faculty).set({ userId: seedUser.id }).where(eq(faculty.id, prevFac[0].id));
        }
      }

      await db.update(faculty).set({ userId: currentUser.id }).where(eq(faculty.id, fac.id));
      await db
        .update(users)
        .set({
          role: 'faculty',
          firstName: fac.fullName.split(' ')[0] || currentUser.firstName,
          lastName: fac.fullName.split(' ').slice(1).join(' ') || currentUser.lastName,
        })
        .where(eq(users.id, currentUser.id));

      await db.insert(auditLogs).values({
        userId: currentUser.id,
        actorEmail: currentUser.email,
        actorRole: 'faculty',
        action: 'BIND_FACULTY_PROFILE',
        resourceType: 'faculty',
        resourceId: fac.courseCode || fac.employeeId,
        details: `Linked authenticated account to Faculty ${fac.fullName} (Course Code: ${fac.courseCode || fac.employeeId}).`,
        ipAddress: req.ip || '127.0.0.1',
      });
    } else {
      await db
        .update(users)
        .set({
          role: 'admin',
        })
        .where(eq(users.id, currentUser.id));

      await db.insert(auditLogs).values({
        userId: currentUser.id,
        actorEmail: currentUser.email,
        actorRole: 'admin',
        action: 'SWITCH_ADMIN_ROLE',
        resourceType: 'user',
        resourceId: String(currentUser.id),
        details: 'Activated Examination Controller / Admin workspace access.',
        ipAddress: req.ip || '127.0.0.1',
      });
    }

    const updated = await getFullUserProfileByUid(currentUser.uid);
    res.json({ user: updated });
  } catch (error) {
    console.error('Error in POST /auth/bind-profile:', error);
    res.status(500).json({ error: 'Failed to update institutional role binding.' });
  }
});

authRouter.post('/mfa', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const parsed = mfaToggleSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid MFA configuration request' });
      return;
    }

    await db
      .update(users)
      .set({
        mfaEnabled: parsed.data.enabled,
        mfaCodeHint: parsed.data.enabled ? parsed.data.codeHint || 'Google Authenticator / 2FA' : null,
      })
      .where(eq(users.id, req.dbUser!.id));

    await db.insert(auditLogs).values({
      userId: req.dbUser!.id,
      actorEmail: req.dbUser!.email,
      actorRole: req.dbUser!.role,
      action: parsed.data.enabled ? 'ENABLE_MFA' : 'DISABLE_MFA',
      resourceType: 'user',
      resourceId: String(req.dbUser!.id),
      details: `Updated optional multi-factor verification to ${parsed.data.enabled}.`,
      ipAddress: req.ip || '127.0.0.1',
    });

    const updated = await getFullUserProfileByUid(req.dbUser!.uid);
    res.json({ user: updated });
  } catch (error) {
    console.error('Error updating MFA setting:', error);
    res.status(500).json({ error: 'Failed to update MFA configuration.' });
  }
});
