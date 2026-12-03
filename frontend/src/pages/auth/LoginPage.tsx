import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, CheckCircle2, Moon, ShieldCheck, Sun } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth, type UserRole } from '../../contexts/AuthContext';
import { useTheme } from '../../contexts/ThemeContext';

export default function LoginPage() {
  const { user, bindingOptions, isLoading, authError, signInWithGoogle, bindInstitutionalProfile, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();

  const [selectedRole, setSelectedRole] = useState<UserRole>('student');
  const [selectedSrn, setSelectedSrn] = useState<string>('24SUUBECS1401');
  const [selectedCourseCode, setSelectedCourseCode] = useState<string>('24BECSE503');
  const [submittingBind, setSubmittingBind] = useState(false);

  useEffect(() => {
    if (user?.student?.srn) setSelectedSrn(user.student.srn);
    if (user?.faculty?.courseCode) setSelectedCourseCode(user.faculty.courseCode);
  }, [user]);

  const handleGoogleLogin = async () => {
    try {
      await signInWithGoogle();
      toast.success('Signed in with Google. Select your institutional portal below.');
    } catch {
      toast.error('Google sign-in cancelled or blocked.');
    }
  };

  const handleEnterPortal = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingBind(true);
    try {
      const updated = await bindInstitutionalProfile({
        role: selectedRole,
        srn: selectedRole === 'student' ? selectedSrn : undefined,
        courseCode: selectedRole === 'faculty' ? selectedCourseCode : undefined,
      });
      toast.success(`Entered ${updated.role.toUpperCase()} portal`);
      navigate(updated.role === 'admin' ? '/admin' : updated.role === 'faculty' ? '/faculty' : '/student');
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Unable to bind institutional account.');
    } finally {
      setSubmittingBind(false);
    }
  };

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      <header className="h-16 px-4 sm:px-8 border-b border-border bg-card flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Link to="/" className="font-display text-lg font-bold tracking-tight">
            CloudCampus
          </Link>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={toggleTheme}
            className="p-2 rounded-md border border-border hover:bg-muted"
            aria-label="Toggle theme"
          >
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
          <Link to="/" className="text-sm text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5">
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Home</span>
          </Link>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-4 sm:p-8">
        <div className="w-full max-w-4xl grid md:grid-cols-12 rounded-md border border-border bg-card overflow-hidden">
          {/* Left Panel */}
          <div className="md:col-span-5 p-6 sm:p-8 border-b md:border-b-0 md:border-r border-border flex flex-col justify-between bg-muted/30">
            <div className="space-y-4">
              <p className="text-xs font-mono uppercase tracking-widest text-primary font-semibold">
                Institutional Access
              </p>
              <h1 className="text-2xl font-display font-bold leading-snug">
                Single Sign-On for Section 5CSE24 &amp; Examination Control
              </h1>
              <p className="text-sm text-muted-foreground leading-relaxed">
                Authenticate securely with Google Sign-In, then link your Student SRN, Faculty Subject Course Code, or
                Controller workspace.
              </p>
            </div>

            <div className="mt-8 space-y-3 text-xs text-muted-foreground">
              <div className="flex items-start gap-2.5">
                <ShieldCheck className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                <span>Server-verified Firebase ID tokens with PostgreSQL RBAC and audit logging.</span>
              </div>
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                <span>59 seeded 5CSE24 students (`24SUUBECS1388`–`24SUUBELCS055`), 14 subjects, and live results.</span>
              </div>
            </div>
          </div>

          {/* Right Panel */}
          <div className="md:col-span-7 p-6 sm:p-8 flex flex-col justify-center">
            {isLoading ? (
              <div className="py-12 flex flex-col items-center gap-3">
                <div className="h-7 w-7 rounded-full border-2 border-primary border-t-transparent animate-spin" />
                <p className="text-sm text-muted-foreground">Checking authentication session...</p>
              </div>
            ) : !user ? (
              <div className="space-y-6">
                <div>
                  <h2 className="text-xl font-display font-bold">Sign in to CloudCampus</h2>
                  <p className="text-sm text-muted-foreground mt-1">
                    Use your Google account to authenticate with the examination server.
                  </p>
                </div>

                {authError && (
                  <div className="p-3 rounded-md border border-destructive/40 bg-destructive/10 text-xs text-destructive">
                    {authError}
                  </div>
                )}

                <button
                  type="button"
                  onClick={handleGoogleLogin}
                  className="w-full py-3 px-4 rounded-md bg-primary text-primary-foreground text-sm font-semibold hover:opacity-95 flex items-center justify-center gap-2.5"
                >
                  <span>Continue with Google</span>
                  <ArrowRight className="h-4 w-4" />
                </button>

                <p className="text-xs text-muted-foreground leading-relaxed">
                  After signing in, select a Student SRN (such as{' '}
                  <span className="font-mono font-medium text-foreground">24SUUBECS1401</span>), Faculty Subject Course
                  Code (<span className="font-mono font-medium text-foreground">24BECSE503</span> · Preetheshnaatha S
                  R), or Admin Controller view.
                </p>
              </div>
            ) : (
              <form onSubmit={handleEnterPortal} className="space-y-5">
                <div className="flex items-center justify-between pb-4 border-b border-border">
                  <div>
                    <p className="text-xs font-mono text-muted-foreground">SIGNED IN AS</p>
                    <p className="text-sm font-semibold">{user.email}</p>
                  </div>
                  <button
                    type="button"
                    onClick={logout}
                    className="text-xs text-muted-foreground hover:text-destructive underline"
                  >
                    Sign out
                  </button>
                </div>

                <div>
                  <label className="block text-xs font-mono uppercase tracking-wider text-muted-foreground mb-2">
                    Select Portal Role
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {(['student', 'faculty', 'admin'] as UserRole[]).map((roleOption) => (
                      <button
                        key={roleOption}
                        type="button"
                        onClick={() => setSelectedRole(roleOption)}
                        className={`py-2.5 px-3 rounded-md border text-sm font-medium capitalize transition-colors ${
                          selectedRole === roleOption
                            ? 'bg-primary text-primary-foreground border-primary'
                            : 'border-border hover:bg-muted'
                        }`}
                      >
                        {roleOption}
                      </button>
                    ))}
                  </div>
                </div>

                {selectedRole === 'student' && (
                  <div>
                    <label className="block text-xs font-mono uppercase tracking-wider text-muted-foreground mb-1.5">
                      Link 5CSE24 Student SRN
                    </label>
                    <select
                      value={selectedSrn}
                      onChange={(e) => setSelectedSrn(e.target.value)}
                      className="w-full rounded-md border border-input bg-background px-3 py-2.5 text-sm font-mono"
                    >
                      {(bindingOptions?.students ?? []).map((stu) => (
                        <option key={stu.srn} value={stu.srn}>
                          {stu.srn} — {stu.fullName} (Batch {stu.batch})
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {selectedRole === 'faculty' && (
                  <div>
                    <label className="block text-xs font-mono uppercase tracking-wider text-muted-foreground mb-1.5">
                      Link Faculty by Subject Course Code
                    </label>
                    <select
                      value={selectedCourseCode}
                      onChange={(e) => setSelectedCourseCode(e.target.value)}
                      className="w-full rounded-md border border-input bg-background px-3 py-2.5 text-sm font-mono"
                    >
                      {(bindingOptions?.faculty ?? []).map((fac) => (
                        <option key={fac.courseCode || fac.employeeId} value={fac.courseCode || fac.employeeId}>
                          {fac.courseCode} — {fac.fullName} ({fac.specialization || fac.designation})
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {selectedRole === 'admin' && (
                  <p className="text-xs text-muted-foreground p-3 rounded-md border border-border bg-muted/40">
                    Controller access enables result approval &amp; publishing, department &amp; faculty allocation,
                    revaluation resolution, audit inspection, and snapshot backups.
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submittingBind}
                  className="w-full py-3 px-4 rounded-md bg-primary text-primary-foreground text-sm font-semibold hover:opacity-95 disabled:opacity-50 inline-flex items-center justify-center gap-2"
                >
                  <span>{submittingBind ? 'Loading Workspace...' : `Open ${selectedRole.toUpperCase()} Portal`}</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </form>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
