import React, { useEffect, useState } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Award,
  Bell,
  BookOpen,
  CalendarDays,
  Check,
  ChevronRight,
  Cloud,
  Database,
  FileSpreadsheet,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Sun,
  Users,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth, type UserRole } from '../../contexts/AuthContext';
import { useTheme } from '../../contexts/ThemeContext';
import api from '../../lib/api';

export interface NotificationItem {
  id: number;
  title: string;
  message: string;
  category: string;
  isRead: boolean;
  createdAt: string;
}

export interface SidebarNavItem {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const ROLE_TABS: Record<UserRole, SidebarNavItem[]> = {
  admin: [
    { id: 'overview', label: 'Analytics Overview', icon: LayoutDashboard },
    { id: 'cloud-db', label: 'Cloud Database', icon: Database },
    { id: 'students', label: '5CSE24 Cohort Roster', icon: Users },
    { id: 'publishing', label: 'Exam & Result Publishing', icon: FileSpreadsheet },
    { id: 'revaluations', label: 'Revaluation Appeals', icon: RefreshCw },
    { id: 'tools', label: 'Leaderboard & Simulator', icon: Award },
    { id: 'cloud-vault', label: 'Cloud Architecture & Vault', icon: Cloud },
    { id: 'academics', label: 'Faculty & Subjects', icon: BookOpen },
    { id: 'timetable', label: 'Semester V Timetable', icon: CalendarDays },
    { id: 'governance', label: 'Audit, Health & Backups', icon: ShieldCheck },
    { id: 'ai', label: 'AI Academic Advisor', icon: Sparkles },
  ],
  faculty: [
    { id: 'overview', label: 'Class Analytics', icon: LayoutDashboard },
    { id: 'cloud-db', label: 'Cloud Database', icon: Database },
    { id: 'students', label: '5CSE24 Student Roster', icon: Users },
    { id: 'faculty-roster', label: 'Faculty Course Codes', icon: BookOpen },
    { id: 'marks', label: 'Marks Entry & CSV/Excel', icon: FileSpreadsheet },
    { id: 'revaluations', label: 'Revaluation Reviews', icon: RefreshCw },
    { id: 'tools', label: 'Leaderboard & Simulator', icon: Award },
    { id: 'cloud-vault', label: 'Cloud Architecture & Vault', icon: Cloud },
    { id: 'timetable', label: 'Semester V Timetable', icon: CalendarDays },
    { id: 'ai', label: 'AI Risk Insights', icon: Sparkles },
  ],
  student: [
    { id: 'results', label: 'Official Results & PDF', icon: GraduationCap },
    { id: 'tools', label: 'Leaderboard & Simulator', icon: Award },
    { id: 'revaluations', label: 'Revaluation Requests', icon: RefreshCw },
    { id: 'analytics', label: 'Performance & AI Forecast', icon: Sparkles },
    { id: 'timetable', label: '5CSE24 Timetable', icon: CalendarDays },
    { id: 'docs', label: 'System Docs & Security', icon: BookOpen },
  ],
};

export interface DashboardOutletContext {
  activeTab: string;
  setActiveTab: (tab: string) => void;
}

export default function DashboardLayout() {
  const { user, bindingOptions, bindInstitutionalProfile, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const location = useLocation();
  const navigate = useNavigate();

  const role: UserRole = user?.role ?? 'student';
  const navItems = ROLE_TABS[role];
  const [activeTab, setActiveTab] = useState<string>(navItems[0].id);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [roleSwitcherOpen, setRoleSwitcherOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);

  // Role Switcher state
  const [switchRole, setSwitchRole] = useState<UserRole>(role);
  const [selectedSrn, setSelectedSrn] = useState<string>(user?.student?.srn || '24SUUBECS1401');
  const [selectedCourseCode, setSelectedCourseCode] = useState<string>(user?.faculty?.courseCode || '24BECSE503');
  const [switching, setSwitching] = useState(false);

  useEffect(() => {
    setActiveTab(ROLE_TABS[role][0].id);
    setSwitchRole(role);
    if (user?.faculty?.courseCode) setSelectedCourseCode(user.faculty.courseCode);
    if (user?.student?.srn) setSelectedSrn(user.student.srn);
  }, [role, location.pathname, user?.faculty?.courseCode, user?.student?.srn]);

  useEffect(() => {
    let active = true;
    const loadNotifications = async () => {
      try {
        const { data } = await api.get('/system/notifications');
        if (active) setNotifications(data.notifications ?? []);
      } catch {
        // Ignore transient fetch errors on mount
      }
    };
    loadNotifications();
    const timer = window.setInterval(loadNotifications, 30_000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [role]);

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  const markNotificationRead = async (id: number) => {
    try {
      await api.patch(`/system/notifications/${id}/read`);
      setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, isRead: true } : n)));
    } catch {
      toast.error('Unable to mark notification as read.');
    }
  };

  const handleRoleSwitch = async (e: React.FormEvent) => {
    e.preventDefault();
    setSwitching(true);
    try {
      const updated = await bindInstitutionalProfile({
        role: switchRole,
        srn: switchRole === 'student' ? selectedSrn : undefined,
        courseCode: switchRole === 'faculty' ? selectedCourseCode : undefined,
      });
      setRoleSwitcherOpen(false);
      toast.success(`Switched workspace to ${updated.role.toUpperCase()} portal`);
      navigate(updated.role === 'admin' ? '/admin' : updated.role === 'faculty' ? '/faculty' : '/student');
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Unable to switch institutional profile.');
    } finally {
      setSwitching(false);
    }
  };

  const handleSignOut = async () => {
    await logout();
    navigate('/');
  };

  const currentTabObj = navItems.find((t) => t.id === activeTab) ?? navItems[0];
  const portalTitle =
    role === 'admin' ? 'Examination Controller' : role === 'faculty' ? 'Faculty Workbench' : 'Student Portal';

  return (
    <div className="min-h-screen flex bg-background text-foreground">
      {/* Sidebar Desktop */}
      <aside className="hidden lg:flex lg:w-[260px] lg:flex-col border-r border-border bg-card shrink-0">
        <div className="h-16 px-5 flex items-center justify-between border-b border-border">
          <Link to="/" className="font-display text-lg font-bold tracking-tight text-foreground">
            CloudCampus
          </Link>
        </div>

        <div className="px-4 py-4 border-b border-border">
          <div className="flex items-center gap-3">
            <img
              src={
                user?.avatarUrl ||
                (role === 'student'
                  ? '/assets/images/avatar_student_profile.jpg'
                  : '/assets/images/avatar_faculty_advisor.jpg')
              }
              alt={`${user?.firstName} ${user?.lastName}`}
              className="h-10 w-10 rounded-md object-cover border border-border shrink-0"
            />
            <div className="min-w-0">
              <p className="text-sm font-semibold truncate">
                {user?.firstName} {user?.lastName}
              </p>
              <p className="text-xs text-muted-foreground font-mono truncate">
                {role === 'student' && user?.student
                  ? `${user.student.srn} · ${user.student.section}`
                  : role === 'faculty' && user?.faculty
                    ? `${user.faculty.courseCode || user.faculty.employeeId} · Faculty`
                    : 'ADMIN · CONTROLLER'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setRoleSwitcherOpen(true)}
            className="mt-3 w-full text-left text-xs font-medium text-primary hover:underline flex items-center justify-between"
          >
            <span>Switch Role / Profile</span>
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = item.id === activeTab;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-md text-sm font-medium transition-colors ${
                  active
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground hover:text-foreground hover:bg-muted/60'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-border">
          <button
            type="button"
            onClick={handleSignOut}
            className="w-full flex items-center gap-3 px-3 py-2 rounded-md text-sm font-medium text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors"
          >
            <LogOut className="h-4 w-4 shrink-0" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/50" onClick={() => setMobileOpen(false)} />
          <div className="relative w-72 max-w-[85vw] bg-card border-r border-border flex flex-col z-10">
            <div className="h-16 px-5 flex items-center justify-between border-b border-border">
              <span className="font-display text-lg font-bold">CloudCampus</span>
              <button type="button" onClick={() => setMobileOpen(false)} className="p-1.5 rounded-md hover:bg-muted">
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = item.id === activeTab;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-md text-sm font-medium ${
                      active ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="p-3 border-t border-border space-y-2">
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  setRoleSwitcherOpen(true);
                }}
                className="w-full px-3 py-2 text-sm font-medium rounded-md border border-border text-left"
              >
                Switch Role / Profile
              </button>
              <button
                type="button"
                onClick={handleSignOut}
                className="w-full px-3 py-2 text-sm font-medium text-destructive rounded-md border border-border text-left"
              >
                Sign Out
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar Contract: Breadcrumb on left, concise utility controls on right */}
        <header className="h-16 px-4 sm:px-6 border-b border-border bg-card flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-md border border-border hover:bg-muted"
              aria-label="Open navigation"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="flex items-center gap-2 text-sm truncate">
              <span className="text-muted-foreground hidden sm:inline">{portalTitle}</span>
              <ChevronRight className="h-4 w-4 text-muted-foreground hidden sm:inline" />
              <span className="font-semibold text-foreground truncate">{currentTabObj.label}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              className="p-2 rounded-md border border-border hover:bg-muted text-foreground"
              aria-label="Toggle color theme"
              title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => setNotificationsOpen((prev) => !prev)}
                className="p-2 rounded-md border border-border hover:bg-muted text-foreground relative whitespace-nowrap shrink-0"
                aria-label="Notifications"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="ml-1.5 text-xs font-mono font-semibold text-primary tabular-nums">
                    {unreadCount}
                  </span>
                )}
              </button>

              {notificationsOpen && (
                <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-md border border-border bg-card shadow-lg z-40">
                  <div className="px-4 py-3 border-b border-border flex items-center justify-between">
                    <span className="text-sm font-semibold">Notifications</span>
                    <button
                      type="button"
                      onClick={() => setNotificationsOpen(false)}
                      className="text-xs text-muted-foreground hover:text-foreground"
                    >
                      Close
                    </button>
                  </div>
                  <div className="max-h-80 overflow-y-auto divide-y divide-border">
                    {notifications.length === 0 ? (
                      <p className="p-4 text-sm text-muted-foreground">No alerts at this time.</p>
                    ) : (
                      notifications.map((n) => (
                        <div key={n.id} className={`p-3.5 text-sm ${n.isRead ? 'opacity-65' : ''}`}>
                          <div className="flex items-start justify-between gap-2">
                            <p className="font-medium text-foreground">{n.title}</p>
                            {!n.isRead && (
                              <button
                                type="button"
                                onClick={() => markNotificationRead(n.id)}
                                className="text-xs text-primary hover:underline shrink-0 flex items-center gap-1"
                              >
                                <Check className="h-3 w-3" /> Read
                              </button>
                            )}
                          </div>
                          <p className="text-xs text-muted-foreground mt-1 leading-relaxed">{n.message}</p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto">
          <Outlet context={{ activeTab, setActiveTab } satisfies DashboardOutletContext} />
        </main>
      </div>

      {/* Institutional Persona / SRN Switcher Modal */}
      {roleSwitcherOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
          <div className="w-full max-w-md rounded-md border border-border bg-card p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-display font-bold">Institutional Persona Binding</h3>
              <button type="button" onClick={() => setRoleSwitcherOpen(false)} className="p-1 hover:bg-muted rounded">
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Bind your authenticated Google session to an institutional role or specific 5CSE24 student/faculty record.
            </p>
            <form onSubmit={handleRoleSwitch} className="space-y-4">
              <div>
                <label className="block text-xs font-medium uppercase tracking-wider text-muted-foreground mb-1.5">
                  Portal Role
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(['student', 'faculty', 'admin'] as UserRole[]).map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setSwitchRole(r)}
                      className={`py-2 px-3 rounded-md border text-sm font-medium capitalize ${
                        switchRole === r
                          ? 'bg-primary text-primary-foreground border-primary'
                          : 'border-border hover:bg-muted'
                      }`}
                    >
                      {r}
                    </button>
                  ))}
                </div>
              </div>

              {switchRole === 'student' && (
                <div>
                  <label className="block text-xs font-medium uppercase tracking-wider text-muted-foreground mb-1.5">
                    5CSE24 Student SRN
                  </label>
                  <select
                    value={selectedSrn}
                    onChange={(e) => setSelectedSrn(e.target.value)}
                    className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm font-mono"
                  >
                    {(bindingOptions?.students ?? []).map((s) => (
                      <option key={s.srn} value={s.srn}>
                        {s.srn} — {s.fullName}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {switchRole === 'faculty' && (
                <div>
                  <label className="block text-xs font-medium uppercase tracking-wider text-muted-foreground mb-1.5">
                    Faculty Subject Course Code
                  </label>
                  <select
                    value={selectedCourseCode}
                    onChange={(e) => setSelectedCourseCode(e.target.value)}
                    className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm font-mono"
                  >
                    {(bindingOptions?.faculty ?? []).map((f) => (
                      <option key={f.courseCode || f.employeeId} value={f.courseCode || f.employeeId}>
                        {f.courseCode} — {f.fullName} ({f.specialization || f.designation})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setRoleSwitcherOpen(false)}
                  className="px-4 py-2 text-sm rounded-md border border-border hover:bg-muted"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={switching}
                  className="px-4 py-2 text-sm font-medium rounded-md bg-primary text-primary-foreground hover:opacity-90 disabled:opacity-50"
                >
                  {switching ? 'Applying...' : 'Activate Workspace'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
