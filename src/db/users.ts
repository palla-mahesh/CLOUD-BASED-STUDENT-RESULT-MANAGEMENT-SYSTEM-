import { eq } from 'drizzle-orm';
import { db } from './index.ts';
import { faculty, students, users } from './schema.ts';

export async function getOrCreateUser(uid: string, email: string, displayName?: string | null, avatarUrl?: string | null) {
  const normalizedEmail = email.toLowerCase().trim();
  const nameParts = (displayName || normalizedEmail.split('@')[0] || 'Campus User').trim().split(/\s+/);
  const firstName = nameParts[0] || 'Campus';
  const lastName = nameParts.slice(1).join(' ') || 'User';

  try {
    // Check if an institutional account with this email already exists (e.g., seeded faculty or student)
    const existingByEmail = await db.select().from(users).where(eq(users.email, normalizedEmail)).limit(1);
    if (existingByEmail.length > 0) {
      const updated = await db
        .update(users)
        .set({
          uid,
          avatarUrl: avatarUrl || existingByEmail[0].avatarUrl,
          lastLogin: new Date(),
        })
        .where(eq(users.id, existingByEmail[0].id))
        .returning();
      return updated[0];
    }

    const result = await db
      .insert(users)
      .values({
        uid,
        email: normalizedEmail,
        firstName,
        lastName,
        role: 'student',
        avatarUrl: avatarUrl ?? '/assets/images/avatar_student_profile.jpg',
        lastLogin: new Date(),
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email: normalizedEmail,
          lastLogin: new Date(),
        },
      })
      .returning();

    return result[0];
  } catch (error) {
    console.error('Database query failed in getOrCreateUser:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function getFullUserProfileByUid(uid: string) {
  try {
    const rows = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
    const user = rows[0];
    if (!user) return null;

    const studentRows = await db.select().from(students).where(eq(students.userId, user.id)).limit(1);
    const facultyRows = await db.select().from(faculty).where(eq(faculty.userId, user.id)).limit(1);

    return {
      ...user,
      student: studentRows[0] ?? null,
      faculty: facultyRows[0] ?? null,
    };
  } catch (error) {
    console.error('Database query failed in getFullUserProfileByUid:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}
