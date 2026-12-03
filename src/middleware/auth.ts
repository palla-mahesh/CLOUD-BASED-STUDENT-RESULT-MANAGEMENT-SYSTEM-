import type { NextFunction, Request, Response } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { adminAuth } from '../lib/firebase-admin.ts';
import { getFullUserProfileByUid, getOrCreateUser } from '../db/users.ts';

export type UserRole = 'admin' | 'faculty' | 'student';

export interface AuthenticatedUserProfile {
  id: number;
  uid: string;
  email: string;
  firstName: string;
  lastName: string;
  role: UserRole;
  avatarUrl: string | null;
  phone: string | null;
  mfaEnabled: boolean;
  isActive: boolean;
  student: {
    id: number;
    srn: string;
    fullName: string;
    departmentId: number;
    courseId: number;
    currentSemester: number;
    section: string;
    batch: string;
    proctorGroup: string;
    isLateralEntry: boolean;
    cgpa: number;
    sem1Sgpa: number;
    sem2Sgpa: number;
    sem3Sgpa: number;
    sem4Sgpa: number;
    creditsCompleted: number;
    percentile: number;
    academicStanding: string;
  } | null;
  faculty: {
    id: number;
    employeeId: string;
    courseCode: string;
    fullName: string;
    departmentId: number;
    designation: string;
    specialization: string | null;
    qualification: string | null;
    isClassAdvisor: boolean;
  } | null;
}

export interface AuthRequest extends Request {
  firebaseUser?: DecodedIdToken;
  dbUser?: AuthenticatedUserProfile;
}

export const requireAuth = async (req: AuthRequest, res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Unauthorized: Missing authentication token' });
    return;
  }

  const token = authHeader.split('Bearer ')[1]?.trim();
  if (!token) {
    res.status(401).json({ error: 'Unauthorized: Empty authentication token' });
    return;
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    req.firebaseUser = decoded;

    const email = decoded.email || `${decoded.uid}@cloudcampus.local`;
    await getOrCreateUser(decoded.uid, email, decoded.name ?? null, decoded.picture ?? null);
    const fullProfile = await getFullUserProfileByUid(decoded.uid);

    if (!fullProfile) {
      res.status(401).json({ error: 'Unauthorized: Unable to resolve user profile' });
      return;
    }

    if (!fullProfile.isActive) {
      res.status(403).json({ error: 'Account is deactivated. Contact administrator.' });
      return;
    }

    req.dbUser = {
      ...fullProfile,
      role: (fullProfile.role as UserRole) || 'student',
    };
    next();
  } catch (error) {
    console.error('Error verifying Firebase ID token:', error);
    res.status(401).json({ error: 'Unauthorized: Invalid or expired authentication token' });
  }
};

export const requireRoles = (...allowedRoles: UserRole[]) => {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.dbUser) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    if (!allowedRoles.includes(req.dbUser.role)) {
      res.status(403).json({
        error: `Forbidden: Requires one of [${allowedRoles.join(', ')}]`,
      });
      return;
    }
    next();
  };
};

// Lightweight in-memory sliding window rate limiter
const rateBuckets = new Map<string, { count: number; resetAt: number }>();

export const rateLimiter = (maxRequests = 240, windowMs = 60_000) => {
  return (req: Request, res: Response, next: NextFunction) => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const now = Date.now();
    const bucket = rateBuckets.get(ip);

    if (!bucket || now > bucket.resetAt) {
      rateBuckets.set(ip, { count: 1, resetAt: now + windowMs });
      next();
      return;
    }

    bucket.count += 1;
    if (bucket.count > maxRequests) {
      res.status(429).json({ error: 'Too many requests. Please slow down.' });
      return;
    }

    next();
  };
};
