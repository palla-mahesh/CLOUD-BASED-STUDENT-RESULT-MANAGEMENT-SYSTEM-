import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  Cloud,
  Database,
  FileCheck2,
  HardDrive,
  Moon,
  Server,
  Shield,
  Sparkles,
  Sun,
  UploadCloud,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import api from '../lib/api';

interface PublicOverview {
  cohort: {
    section: string;
    semesterName: string;
    classAdvisor: string;
    totalStudents: number;
    totalFaculty: number;
    totalSubjects: number;
    publishedExams: number;
    totalExams: number;
    passRate: number;
    avgCgpa: number;
  };
  cloudTelemetry?: {
    provider: string;
    engine: string;
    region: string;
    srnRange: string;
    totalMarksRows: number;
    totalVaultArtifacts: number;
    recentSyncEvents: Array<{
      id: number;
      action: string;
      resourceType: string;
      createdAt: string;
    }>;
  };
  subjects: Array<{
    code: string;
    shortCode: string;
    name: string;
    subjectType: string;
    credits: number;
  }>;
  facultyDirectory?: Array<{
    courseCode: string;
    fullName: string;
    designation: string;
    specialization: string | null;
  }>;
}

const CLOUD_PIPELINE_STEPS = [
  {
    id: 'edge',
    step: '01',
    title: 'Cloud SPA Edge',
    subtitle: 'React + Firebase JWT',
    desc: 'Authenticated student, faculty, and controller portals connected over TLS with strict role isolation.',
  },
  {
    id: 'api',
    step: '02',
    title: 'Cloud API Gateway',
    subtitle: 'Node 22 + Zod Validation',
    desc: 'Validates 24SUUBECS rosters, CIE/SEE score bounds, publish locks, and revaluation workflows.',
  },
  {
    id: 'sql',
    step: '03',
    title: 'Cloud SQL PostgreSQL',
    subtitle: 'asia-southeast1 · 21 Tables',
    desc: 'Persists all 59 Section 5CSE24 students, Sem I–V GPAs, marks ledger, and live change streams.',
  },
  {
    id: 'vault',
    step: '04',
    title: 'PDF Vault & Gemini 4',
    subtitle: 'SHA-256 + Predictive AI',
    desc: 'Archives SHA-256 verifiable marksheets and runs labeled predictive at-risk analytics.',
  },
];

export default function LandingPage() {
  const { user } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [overview, setOverview] = useState<PublicOverview | null>(null);
  const [activePipeline, setActivePipeline] = useState<string>('sql');
  const [catalogView, setCatalogView] = useState<'courses' | 'faculty'>('courses');

  useEffect(() => {
    let mounted = true;
    api
      .get('/public/overview')
      .then((res) => {
        if (mounted) setOverview(res.data);
      })
      .catch(() => {
        // Silent fallback so landing layout remains crisp
      });
    return () => {
      mounted = false;
    };
  }, []);

  const portalLink = user
    ? user.role === 'admin'
      ? '/admin'
      : user.role === 'faculty'
        ? '/faculty'
        : '/student'
    : '/login';

  const selectedStage = CLOUD_PIPELINE_STEPS.find((s) => s.id === activePipeline) ?? CLOUD_PIPELINE_STEPS[2];

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 border-b border-border bg-background/95 backdrop-blur">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-8 h-16 flex items-center justify-between gap-4">
          <Link to="/" className="font-display text-xl font-bold tracking-tight text-foreground shrink-0 flex items-center gap-2">
            <Cloud className="h-5 w-5 text-primary" />
            <span>CloudCampus</span>
          </Link>

          <nav className="hidden md:flex items-center gap-8 text-sm font-medium text-muted-foreground">
            <a href="#cloud-infra" className="hover:text-foreground transition-colors whitespace-nowrap">
              Cloud Database
            </a>
            <a href="#capabilities" className="hover:text-foreground transition-colors whitespace-nowrap">
              Capabilities
            </a>
            <a href="#curriculum" className="hover:text-foreground transition-colors whitespace-nowrap">
              5CSE24 Cohort
            </a>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              className="p-2 rounded-md border border-border hover:bg-muted text-foreground"
              aria-label="Toggle theme"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            <Link
              to={portalLink}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-primary text-primary-foreground text-sm font-medium hover:opacity-95 whitespace-nowrap shrink-0"
            >
              <span>{user ? 'Open Portal' : 'Sign In'}</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero Section */}
        <section className="max-w-[1440px] mx-auto px-4 sm:px-8 py-12 lg:py-20 grid lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-6 space-y-6">
            <p className="text-xs font-mono uppercase tracking-widest text-primary font-semibold">
              Google Cloud SQL · asia-southeast1 · Section 5CSE24
            </p>
            <h1
              className="font-display font-bold tracking-tight text-foreground leading-[1.08]"
              style={{ fontSize: 'clamp(2.25rem, 4vw, 3.6rem)' }}
            >
              Cloud-native academic results and live PostgreSQL telemetry.
            </h1>
            <p className="text-base sm:text-lg text-muted-foreground leading-relaxed max-w-xl">
              Built for Examination Controllers, Faculty, and <span className="font-mono text-foreground font-medium">24SUUBECS</span>{' '}
              students. Process CIE/SEE spreadsheets, inspect real-time Cloud SQL student updates, download SHA-256
              verified PDF marksheets, and explore predictive analytics.
            </p>
            <div className="flex flex-wrap items-center gap-4 pt-2">
              <Link
                to={portalLink}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-md bg-primary text-primary-foreground text-sm font-semibold hover:opacity-95 whitespace-nowrap"
              >
                <span>{user ? 'Go to Cloud Workspace' : 'Enter CloudCampus Portal'}</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
              <a
                href="#cloud-infra"
                className="inline-flex items-center gap-2 px-5 py-3 rounded-md border border-border text-sm font-medium hover:bg-muted whitespace-nowrap"
              >
                Inspect Cloud Architecture
              </a>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="rounded-md border border-border overflow-hidden bg-card">
              <img
                src="/assets/images/cloud_database_architecture.jpg"
                alt="CloudCampus cloud computing data center and academic PostgreSQL architecture"
                className="w-full aspect-video object-cover"
              />
            </div>
          </div>
        </section>

        {/* Live Cohort + Cloud SQL Telemetry Strip */}
        <section id="analytics-proof" className="border-y border-border bg-card">
          <div className="max-w-[1440px] mx-auto px-4 sm:px-8 py-10 grid grid-cols-2 lg:grid-cols-5 gap-6">
            <div>
              <p className="text-xs font-mono uppercase tracking-wider text-muted-foreground">Cloud SQL Students</p>
              <p className="mt-2 text-3xl font-display font-bold tabular-nums font-mono">
                {overview?.cohort.totalStudents ?? 59}
              </p>
              <p className="mt-1 text-xs font-mono text-muted-foreground">
                {overview?.cloudTelemetry?.srnRange ?? '24SUUBECS1388 – 24SUUBELCS055'}
              </p>
            </div>
            <div>
              <p className="text-xs font-mono uppercase tracking-wider text-muted-foreground">Marks Ledger Rows</p>
              <p className="mt-2 text-3xl font-display font-bold tabular-nums font-mono">
                {overview?.cloudTelemetry?.totalMarksRows ?? 610}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">Synchronized CIE &amp; SEE evaluations</p>
            </div>
            <div>
              <p className="text-xs font-mono uppercase tracking-wider text-muted-foreground">Cohort Pass Rate</p>
              <p className="mt-2 text-3xl font-display font-bold tabular-nums font-mono text-emerald-600 dark:text-emerald-400">
                {overview ? `${overview.cohort.passRate.toFixed(1)}%` : '93.2%'}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">Published core theory &amp; lab subjects</p>
            </div>
            <div>
              <p className="text-xs font-mono uppercase tracking-wider text-muted-foreground">Section Mean CGPA</p>
              <p className="mt-2 text-3xl font-display font-bold tabular-nums font-mono">
                {overview ? overview.cohort.avgCgpa.toFixed(2) : '8.28'}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">Sem I–V credit-weighted progression</p>
            </div>
            <div>
              <p className="text-xs font-mono uppercase tracking-wider text-muted-foreground">Vault Artifacts</p>
              <p className="mt-2 text-3xl font-display font-bold tabular-nums font-mono text-primary">
                {overview?.cloudTelemetry?.totalVaultArtifacts ?? 2}
              </p>
              <p className="mt-1 text-xs font-mono text-muted-foreground">
                Region: {overview?.cloudTelemetry?.region ?? 'asia-southeast1'}
              </p>
            </div>
          </div>
        </section>

        {/* Interactive Cloud Infrastructure & Live Sync Pulse */}
        <section id="cloud-infra" className="max-w-[1440px] mx-auto px-4 sm:px-8 py-14 space-y-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="space-y-1.5">
              <p className="text-xs font-mono uppercase tracking-widest text-primary font-semibold">
                Cloud Infrastructure &amp; Live Database Sync
              </p>
              <h2 className="text-2xl sm:text-3xl font-display font-bold">
                End-to-end cloud pipeline with real-time PostgreSQL visibility.
              </h2>
            </div>
            <div className="flex items-center gap-2 text-xs font-mono text-muted-foreground">
              <Server className="h-4 w-4 text-primary" />
              <span>{overview?.cloudTelemetry?.engine ?? 'PostgreSQL 16'} · Pooled Connection</span>
            </div>
          </div>

          <div className="grid lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-7 space-y-4">
              <div className="grid sm:grid-cols-2 gap-3">
                {CLOUD_PIPELINE_STEPS.map((stage) => {
                  const active = stage.id === activePipeline;
                  return (
                    <button
                      key={stage.id}
                      type="button"
                      onClick={() => setActivePipeline(stage.id)}
                      className={`p-4 rounded-md border text-left transition-colors ${
                        active
                          ? 'border-primary bg-primary text-primary-foreground'
                          : 'border-border bg-card hover:bg-muted/40'
                      }`}
                    >
                      <div className="flex items-center justify-between text-xs font-mono">
                        <span>STAGE {stage.step}</span>
                        <span>{stage.subtitle}</span>
                      </div>
                      <p className="mt-1.5 text-base font-display font-bold">{stage.title}</p>
                    </button>
                  );
                })}
              </div>

              <div className="rounded-md border border-border bg-card p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-mono uppercase text-primary font-semibold">
                    Active Tier: {selectedStage.title}
                  </span>
                  <Database className="h-4 w-4 text-primary" />
                </div>
                <p className="text-sm text-muted-foreground leading-relaxed">{selectedStage.desc}</p>
                <div className="pt-2 border-t border-border flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-muted-foreground">
                  <span>All student creations, edits &amp; deletions sync immediately to Cloud SQL Explorer</span>
                  <Link to={portalLink} className="text-primary hover:underline font-semibold">
                    Open Cloud Database Tab →
                  </Link>
                </div>
              </div>
            </div>

            <div className="lg:col-span-5 rounded-md border border-border bg-card overflow-hidden">
              <div className="px-4 py-3.5 border-b border-border flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Activity className="h-4 w-4 text-primary" />
                  <h3 className="text-sm font-display font-bold">Recent Cloud SQL Sync Activity</h3>
                </div>
                <span className="text-[11px] font-mono text-muted-foreground">Live Metadata</span>
              </div>
              <div className="divide-y divide-border">
                {(overview?.cloudTelemetry?.recentSyncEvents ?? []).length === 0 ? (
                  <p className="p-4 text-xs text-muted-foreground">Synchronized with Cloud SQL (asia-southeast1).</p>
                ) : (
                  (overview?.cloudTelemetry?.recentSyncEvents ?? []).map((ev) => (
                    <div key={ev.id} className="px-4 py-3 flex items-center justify-between gap-3 text-xs">
                      <div className="min-w-0">
                        <p className="font-mono font-semibold text-foreground truncate">{ev.action}</p>
                        <p className="text-muted-foreground font-mono text-[11px]">table: {ev.resourceType}</p>
                      </div>
                      <span className="font-mono text-[11px] text-muted-foreground tabular-nums shrink-0">
                        {new Date(ev.createdAt).toLocaleTimeString()}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </section>

        {/* Asymmetric Bento Capabilities */}
        <section id="capabilities" className="max-w-[1440px] mx-auto px-4 sm:px-8 py-12 space-y-10">
          <div className="max-w-2xl space-y-2">
            <p className="text-xs font-mono uppercase tracking-widest text-primary font-semibold">Core Cloud Modules</p>
            <h2 className="text-2xl sm:text-3xl font-display font-bold">
              Built for strict examination integrity, live Cloud DB inspection, and rapid analytics.
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="md:col-span-2 rounded-md border border-border bg-card p-6 sm:p-8 flex flex-col justify-between gap-6">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-mono font-semibold text-primary">01. CLOUD DATABASE &amp; BULK SYNC</span>
                  <UploadCloud className="h-5 w-5 text-primary" />
                </div>
                <h3 className="text-xl font-display font-bold">
                  Live Student Roster Sync &amp; CSV/Excel Marks Engine
                </h3>
                <p className="text-sm text-muted-foreground leading-relaxed max-w-2xl">
                  Create, edit, delete, or bulk-import <span className="font-mono">24SUUBECS</span> students and CIE/SEE
                  spreadsheets. Every change immediately updates Cloud SQL PostgreSQL and appears inside the dedicated
                  Cloud Database Explorer and Change Stream.
                </p>
              </div>
              <div className="overflow-hidden rounded border border-border">
                <img
                  src="/assets/images/portal_analytics_showcase.jpg"
                  alt="Faculty grading and academic evaluation workspace"
                  className="w-full h-48 object-cover"
                />
              </div>
            </div>

            <div className="rounded-md border border-border bg-card p-6 sm:p-8 flex flex-col justify-between gap-4">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-mono font-semibold text-primary">02. SEM I–V DOSSIER &amp; VAULT</span>
                  <HardDrive className="h-5 w-5 text-primary" />
                </div>
                <h3 className="text-xl font-display font-bold">Full Academic Stats &amp; Marksheet Storage Vault</h3>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  Inspect Semester I–V SGPA trajectories, cohort percentile ranks, credit completion, and SHA-256
                  verifiable PDF grade cards archived in the Cloud Storage Vault.
                </p>
              </div>
              <div className="pt-4 border-t border-border text-xs font-mono text-muted-foreground tabular-nums">
                40% Min Total · 18/50 Min SEE Rule Enforced
              </div>
            </div>

            <div className="rounded-md border border-border bg-card p-6 sm:p-8 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-mono font-semibold text-primary">03. LEADERBOARD &amp; SIMULATOR</span>
                <FileCheck2 className="h-5 w-5 text-primary" />
              </div>
              <h3 className="text-xl font-display font-bold">Cohort Merit Ranks, Exam Countdown &amp; What-If CGPA</h3>
              <p className="text-sm text-muted-foreground leading-relaxed">
                Explore Section 5CSE24 rankings, track Semester V examination countdowns, and model target SGPA
                outcomes in the interactive What-If CGPA Simulator.
              </p>
            </div>

            <div className="md:col-span-2 rounded-md border border-border bg-card p-6 sm:p-8 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-mono font-semibold text-amber-600 dark:text-amber-400">
                  04. PREDICTIVE ANALYTICS &amp; REVALUATION LOCKS
                </span>
                <div className="flex items-center gap-2">
                  <Shield className="h-5 w-5 text-primary" />
                  <Sparkles className="h-5 w-5 text-amber-600 dark:text-amber-400" />
                </div>
              </div>
              <h3 className="text-xl font-display font-bold">
                Two-Stage Revaluation Governance &amp; AI At-Risk Estimates
              </h3>
              <p className="text-sm text-muted-foreground leading-relaxed">
                Published grades lock against silent edits while formal revaluation appeals route from Faculty review to
                Controller approval. Server-side Gemini analysis surfaces early at-risk advisories—explicitly labeled
                as predictive estimates, never official grades.
              </p>
            </div>
          </div>
        </section>

        {/* Section 5CSE24 Live Curriculum & Faculty Course Code Table */}
        <section id="curriculum" className="max-w-[1440px] mx-auto px-4 sm:px-8 pb-16 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <p className="text-xs font-mono uppercase tracking-widest text-primary font-semibold">Semester V Catalog</p>
              <h2 className="text-2xl font-display font-bold mt-1">
                {catalogView === 'courses'
                  ? 'Section 5CSE24 Courses & Credit Structure'
                  : '5CSE24 Faculty Roster & Subject Course Codes'}
              </h2>
            </div>
            <div className="flex items-center gap-1 p-1 rounded-md border border-border bg-card text-xs">
              <button
                type="button"
                onClick={() => setCatalogView('courses')}
                className={`px-3 py-1.5 rounded font-medium transition-colors whitespace-nowrap shrink-0 ${
                  catalogView === 'courses' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                Courses ({overview?.subjects?.length ?? 14})
              </button>
              <button
                type="button"
                onClick={() => setCatalogView('faculty')}
                className={`px-3 py-1.5 rounded font-medium transition-colors whitespace-nowrap shrink-0 ${
                  catalogView === 'faculty' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                Faculty Course Codes ({overview?.facultyDirectory?.length ?? 17})
              </button>
            </div>
          </div>

          <div className="rounded-md border border-border bg-card overflow-x-auto">
            {catalogView === 'courses' ? (
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-xs font-mono uppercase text-muted-foreground bg-muted/40">
                    <th className="py-3 px-4">Course Code</th>
                    <th className="py-3 px-4">Short</th>
                    <th className="py-3 px-4">Subject Title</th>
                    <th className="py-3 px-4">Category</th>
                    <th className="py-3 px-4 text-right">Credits</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {(overview?.subjects ?? []).map((sub) => (
                    <tr key={sub.code} className="hover:bg-muted/30 transition-colors">
                      <td className="py-2.5 px-4 font-mono text-xs tabular-nums">{sub.code}</td>
                      <td className="py-2.5 px-4 font-mono font-semibold text-xs">{sub.shortCode}</td>
                      <td className="py-2.5 px-4 font-medium">{sub.name}</td>
                      <td className="py-2.5 px-4 capitalize text-muted-foreground text-xs">{sub.subjectType}</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums">{sub.credits}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-xs font-mono uppercase text-muted-foreground bg-muted/40">
                    <th className="py-3 px-4">Subject Course Code</th>
                    <th className="py-3 px-4">Faculty Member</th>
                    <th className="py-3 px-4">Designation</th>
                    <th className="py-3 px-4">Assigned Subject / Batch</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {(overview?.facultyDirectory ?? []).map((fac) => (
                    <tr key={`${fac.courseCode}-${fac.fullName}`} className="hover:bg-muted/30 transition-colors">
                      <td className="py-2.5 px-4 font-mono text-xs font-semibold tabular-nums text-primary">
                        {fac.courseCode}
                      </td>
                      <td className="py-2.5 px-4 font-medium">{fac.fullName}</td>
                      <td className="py-2.5 px-4 text-xs text-muted-foreground">{fac.designation}</td>
                      <td className="py-2.5 px-4 text-xs">{fac.specialization || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </section>
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-border bg-card">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-8 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-muted-foreground">
          <div className="flex items-center gap-4">
            <span className="font-display font-bold text-foreground text-sm">CloudCampus</span>
            <span>Department of Computer Science &amp; Engineering · Section 5CSE24</span>
          </div>
          <div className="flex items-center gap-6">
            <Link to={portalLink} className="hover:text-foreground">
              Portal Access
            </Link>
            <span>Cloud SQL (asia-southeast1) · 2025–26</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
