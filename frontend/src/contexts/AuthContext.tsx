import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User as FirebaseUser } from 'firebase/auth';
import api, { setInMemoryAuthToken } from '../lib/api';
import { auth, googleAuthProvider } from '../lib/firebase';

export type UserRole = 'admin' | 'faculty' | 'student';

export interface InstitutionalUser {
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

export interface BindingOptions {
  students: Array<{ id: number; srn: string; fullName: string; section: string; batch: string }>;
  faculty: Array<{
    id: number;
    employeeId: string;
    courseCode: string;
    fullName: string;
    designation: string;
    specialization: string | null;
  }>;
}

interface AuthContextValue {
  firebaseUser: FirebaseUser | null;
  user: InstitutionalUser | null;
  bindingOptions: BindingOptions | null;
  needsProfileBinding: boolean;
  isLoading: boolean;
  authError: string | null;
  signInWithGoogle: () => Promise<InstitutionalUser | null>;
  refreshProfile: () => Promise<InstitutionalUser | null>;
  bindInstitutionalProfile: (payload: {
    role: UserRole;
    srn?: string;
    employeeId?: string;
    courseCode?: string;
  }) => Promise<InstitutionalUser>;
  toggleMfa: (enabled: boolean, codeHint?: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [user, setUser] = useState<InstitutionalUser | null>(null);
  const [bindingOptions, setBindingOptions] = useState<BindingOptions | null>(null);
  const [needsProfileBinding, setNeedsProfileBinding] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);

  const fetchInstitutionalProfile = useCallback(async (fbUser: FirebaseUser): Promise<InstitutionalUser | null> => {
    const token = await fbUser.getIdToken();
    setInMemoryAuthToken(token);
    const { data } = await api.get('/auth/me');
    setUser(data.user);
    setBindingOptions(data.bindingOptions ?? null);
    setNeedsProfileBinding(Boolean(data.needsProfileBinding));
    return data.user;
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      setFirebaseUser(fbUser);
      setAuthError(null);
      if (!fbUser) {
        setInMemoryAuthToken(null);
        setUser(null);
        setBindingOptions(null);
        setNeedsProfileBinding(false);
        setIsLoading(false);
        return;
      }
      try {
        await fetchInstitutionalProfile(fbUser);
      } catch (err) {
        console.error('Failed to synchronize institutional user:', err);
        setAuthError('Unable to load your institutional profile. Please try signing in again.');
      } finally {
        setIsLoading(false);
      }
    });
    return () => unsub();
  }, [fetchInstitutionalProfile]);

  const signInWithGoogle = async () => {
    setAuthError(null);
    setIsLoading(true);
    try {
      const cred = await signInWithPopup(auth, googleAuthProvider);
      setFirebaseUser(cred.user);
      const profile = await fetchInstitutionalProfile(cred.user);
      return profile;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Google sign-in failed.';
      setAuthError(msg);
      throw err;
    } finally {
      setIsLoading(false);
    }
  };

  const refreshProfile = async () => {
    if (!auth.currentUser) return null;
    return fetchInstitutionalProfile(auth.currentUser);
  };

  const bindInstitutionalProfile = async (payload: {
    role: UserRole;
    srn?: string;
    employeeId?: string;
    courseCode?: string;
  }) => {
    const { data } = await api.post('/auth/bind-profile', payload);
    setUser(data.user);
    setNeedsProfileBinding(false);
    return data.user as InstitutionalUser;
  };

  const toggleMfa = async (enabled: boolean, codeHint?: string) => {
    const { data } = await api.post('/auth/mfa', { enabled, codeHint });
    setUser(data.user);
  };

  const logout = async () => {
    await signOut(auth);
    setInMemoryAuthToken(null);
    setUser(null);
    setFirebaseUser(null);
  };

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        user,
        bindingOptions,
        needsProfileBinding,
        isLoading,
        authError,
        signInWithGoogle,
        refreshProfile,
        bindInstitutionalProfile,
        toggleMfa,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
