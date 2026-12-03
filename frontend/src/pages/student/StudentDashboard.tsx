import React, { useEffect, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertCircle, FileDown, RefreshCw, ShieldCheck, Sparkles, X } from 'lucide-react';
import { toast } from 'sonner';
import type { DashboardOutletContext } from '../../components/layout/DashboardLayout';
import AIAssistantChat from '../../components/ai-assistant/AIAssistantChat';
import TimetableGrid, { type TimetableSlotItem } from '../../components/timetable/TimetableGrid';
import DocumentationView from '../../components/docs/DocumentationView';
import CohortToolsView from '../../components/academic/CohortToolsView';
import { useAuth } from '../../contexts/AuthContext';
import api from '../../lib/api';

interface StudentResultPayload {
  student: {
    id: number;
    srn: string;
    fullName: string;
    section: string;
    batch: string;
    proctorGroup: string;
    admissionYear?: number;
    creditsCompleted?: number;
    percentile?: number;
    cgpa: number;
    departmentName: string;
    semesterName: string;
    academicYear: string;
    classAdvisor: string;
  };
  summary: {
    sgpa: number;
    cgpa: number;
    percentage: number;
    creditsEarned: number;
    creditsTotal: number;
    backlogCount: number;
    resultStatus: string;
    rankInSection: number | null;
  } | null;
  subjectResults: Array<{
    markId: number;
    code: string;
    shortCode: string;
    name: string;
    credits: number;
    internalMarks: number;
    externalMarks: number;
    totalMarks: number;
    maxTotal: number;
    percentage: number;
    grade: string;
    gradePoints: number;
    isPass: boolean;
    isBacklog: boolean;
    status: string;
  }>;
  backlogs: Array<{ code: string; name: string; totalMarks: number }>;
  semesterHistory: Array<{ semester: string; sgpa: number; percentage: number }>;
  attendance: {
    overallPercentage: number;
    subjects: Array<{ shortCode: string; name: string; present: number; total: number; percentage: number }>;
  };
  timetable: TimetableSlotItem[];
}

interface RevalItem {
  id: number;
  subjectCode: string;
  subjectShortCode: string;
  subjectName: string;
  component: string;
  reason: string;
  originalInternal: number;
  originalExternal: number;
  originalTotal: number;
  proposedTotal: number | null;
  status: string;
  facultyComment: string | null;
  adminComment: string | null;
  createdAt: string;
}

export default function StudentDashboard() {
  const { activeTab } = useOutletContext<DashboardOutletContext>();
  const { user, toggleMfa } = useAuth();

  const [payload, setPayload] = useState<StudentResultPayload | null>(null);
  const [revals, setRevals] = useState<RevalItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [appealTarget, setAppealTarget] = useState<{ markId: number; code: string; name: string } | null>(null);
  const [appealComponent, setAppealComponent] = useState<'external' | 'internal' | 'totaling'>('external');
  const [appealReason, setAppealReason] = useState('');

  const [aiForecast, setAiForecast] = useState<{
    disclaimer: string;
    insights: {
      predictedNextSgpaRange: string;
      riskLevel: string;
      summaryHeadline: string;
      subjectDifficultyInsights: string[];
      actionRecommendations: string[];
    };
  } | null>(null);
  const [aiLoading, setAiLoading] = useState(false);

  const loadStudentData = async () => {
    setLoading(true);
    try {
      const [resData, revData] = await Promise.all([api.get('/results/my'), api.get('/results/revaluations')]);
      setPayload(resData.data);
      setRevals(revData.data.revaluations ?? []);
    } catch {
      toast.error('Unable to load your student academic records.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadStudentData();
  }, [user?.student?.srn]);

  const handleDownloadPdf = async () => {
    if (!payload) return;
    try {
      const res = await api.get(`/results/student/${payload.student.id}/pdf`, { responseType: 'blob' });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = `CloudCampus_${payload.student.srn}_Sem5_Marksheet.pdf`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success('Official marksheet PDF downloaded.');
    } catch {
      toast.error('Unable to download marksheet PDF.');
    }
  };

  const handleSubmitAppeal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!appealTarget) return;
    try {
      await api.post('/results/revaluations', {
        markId: appealTarget.markId,
        component: appealComponent,
        reason: appealReason,
      });
      toast.success('Revaluation appeal submitted to faculty.');
      setAppealTarget(null);
      setAppealReason('');
      loadStudentData();
    } catch (err: unknown) {
      toast.error((err as { response?: { data?: { error?: string } } })?.response?.data?.error || 'Appeal submission failed.');
    }
  };

  const handleGeneratePersonalForecast = async () => {
    setAiLoading(true);
    try {
      const { data } = await api.post('/analytics/ai-insights');
      setAiForecast(data);
    } catch (err: unknown) {
      toast.error((err as { response?: { data?: { error?: string } } })?.response?.data?.error || 'AI forecast unavailable.');
    } finally {
      setAiLoading(false);
    }
  };

  if (loading || !payload) {
    return (
      <div className="space-y-4">
        <div className="h-28 rounded-md border border-border bg-card animate-pulse" />
        <div className="h-72 rounded-md border border-border bg-card animate-pulse" />
      </div>
    );
  }

  if (activeTab === 'tools') {
    return <CohortToolsView baselinePriorCgpa={payload.student.cgpa} />;
  }

  if (activeTab === 'timetable') {
    return <TimetableGrid slots={payload.timetable} classAdvisor={payload.student.classAdvisor} />;
  }

  if (activeTab === 'docs') {
    return (
      <div className="space-y-6">
        <div className="rounded-md border border-border bg-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-primary" />
              <h3 className="text-base font-display font-bold">Account Security &amp; Optional Multi-Factor Authentication</h3>
            </div>
            <p className="text-xs text-muted-foreground">
              Enhance your portal login with optional two-factor security verification status.
            </p>
          </div>
          <button
            type="button"
            onClick={async () => {
              await toggleMfa(!user?.mfaEnabled, 'Authenticator App');
              toast.success(!user?.mfaEnabled ? 'MFA enabled on account.' : 'MFA disabled.');
            }}
            className="px-4 py-2 rounded-md border border-border hover:bg-muted text-xs font-semibold shrink-0"
          >
            {user?.mfaEnabled ? 'Disable 2FA Security' : 'Enable Optional 2FA'}
          </button>
        </div>
        <DocumentationView />
      </div>
    );
  }

  if (activeTab === 'analytics') {
    return (
      <div className="space-y-6">
        <div className="rounded-md border border-border bg-card p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                <h3 className="text-base font-display font-bold">Personal AI Academic Forecast</h3>
              </div>
              <p className="text-xs text-amber-700 dark:text-amber-400 font-medium mt-1">
                AI Estimate — Predictive guidance only, not an official examination result.
              </p>
            </div>
            <button
              type="button"
              onClick={handleGeneratePersonalForecast}
              disabled={aiLoading}
              className="px-4 py-2 rounded-md bg-primary text-primary-foreground text-xs font-semibold hover:opacity-95 disabled:opacity-50"
            >
              {aiLoading ? 'Analyzing...' : 'Generate My AI Study Forecast'}
            </button>
          </div>

          {aiForecast && (
            <div className="grid md:grid-cols-3 gap-4 pt-3 border-t border-border text-sm">
              <div>
                <p className="text-xs font-mono uppercase text-muted-foreground">Projected Next SGPA (Estimate)</p>
                <p className="mt-1 text-xl font-display font-bold font-mono tabular-nums">
                  {aiForecast.insights.predictedNextSgpaRange}
                </p>
                <p className="text-xs text-amber-600 dark:text-amber-400 mt-1">{aiForecast.insights.riskLevel}</p>
                <p className="text-xs text-muted-foreground mt-2">{aiForecast.insights.summaryHeadline}</p>
              </div>
              <div>
                <p className="text-xs font-mono uppercase text-muted-foreground mb-1.5">Subject Observations</p>
                <ul className="list-disc pl-4 space-y-1 text-xs">
                  {aiForecast.insights.subjectDifficultyInsights.map((s, i) => (
                    <li key={i}>{s}</li>
                  ))}
                </ul>
              </div>
              <div>
                <p className="text-xs font-mono uppercase text-muted-foreground mb-1.5">Improvement Plan</p>
                <ul className="list-disc pl-4 space-y-1 text-xs">
                  {aiForecast.insights.actionRecommendations.map((s, i) => (
                    <li key={i}>{s}</li>
                  ))}
                </ul>
              </div>
            </div>
          )}
        </div>

        <div className="rounded-md border border-border bg-card p-5 space-y-4">
          <h3 className="text-base font-display font-bold">Semester I–V SGPA Progression</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={payload.semesterHistory} margin={{ top: 8, right: 16, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                <XAxis dataKey="semester" tick={{ fontSize: 12 }} />
                <YAxis domain={[5, 10]} tick={{ fontSize: 12 }} />
                <Tooltip />
                <Line type="monotone" dataKey="sgpa" name="SGPA" stroke="#1D4ED8" strokeWidth={2.5} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <AIAssistantChat />
      </div>
    );
  }

  if (activeTab === 'revaluations') {
    return (
      <div className="rounded-md border border-border bg-card overflow-x-auto">
        <div className="px-5 py-4 border-b border-border flex items-center justify-between">
          <div>
            <h3 className="text-base font-display font-bold">My Revaluation Requests</h3>
            <p className="text-xs text-muted-foreground mt-0.5">
              Track verification status or open a new appeal from your Official Results tab.
            </p>
          </div>
          <button
            type="button"
            onClick={loadStudentData}
            className="px-3 py-1.5 rounded-md border border-border text-xs inline-flex items-center gap-1"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Refresh</span>
          </button>
        </div>
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-left text-xs font-mono uppercase text-muted-foreground bg-muted/40">
              <th className="py-3 px-4">Subject</th>
              <th className="py-3 px-4">Component</th>
              <th className="py-3 px-4">Reason</th>
              <th className="py-3 px-4">Original Total</th>
              <th className="py-3 px-4">Updated Total</th>
              <th className="py-3 px-4">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {revals.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-10 text-center text-muted-foreground">
                  No revaluation appeals submitted yet.
                </td>
              </tr>
            ) : (
              revals.map((r) => (
                <tr key={r.id}>
                  <td className="py-3 px-4 font-medium">{r.subjectShortCode} — {r.subjectName}</td>
                  <td className="py-3 px-4 font-mono text-xs uppercase">{r.component}</td>
                  <td className="py-3 px-4 text-xs text-muted-foreground max-w-xs">{r.reason}</td>
                  <td className="py-3 px-4 font-mono tabular-nums">{r.originalTotal}</td>
                  <td className="py-3 px-4 font-mono tabular-nums">{r.proposedTotal ?? '—'}</td>
                  <td className="py-3 px-4 font-mono text-xs uppercase font-semibold">{r.status}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    );
  }

  // Default tab: Official Results & PDF
  return (
    <div className="space-y-6">
      <div className="rounded-md border border-border bg-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-mono text-primary font-semibold">
            {payload.student.srn} · {payload.student.section} · Batch {payload.student.batch}
          </p>
          <h2 className="text-xl font-display font-bold mt-1">{payload.student.fullName}</h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            {payload.student.departmentName} · {payload.student.semesterName} ({payload.student.academicYear})
          </p>
        </div>
        <button
          type="button"
          onClick={handleDownloadPdf}
          className="px-4 py-2.5 rounded-md bg-primary text-primary-foreground text-sm font-semibold hover:opacity-95 inline-flex items-center gap-2 shrink-0"
        >
          <FileDown className="h-4 w-4" />
          <span>Download Marksheet PDF</span>
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-6 gap-4">
        <div className="rounded-md border border-border bg-card p-4">
          <p className="text-xs font-mono uppercase text-muted-foreground">Sem V SGPA</p>
          <p className="mt-1 text-2xl font-display font-bold font-mono tabular-nums">
            {(payload.summary?.sgpa ?? 0).toFixed(2)}
          </p>
        </div>
        <div className="rounded-md border border-border bg-card p-4">
          <p className="text-xs font-mono uppercase text-muted-foreground">Cumulative CGPA</p>
          <p className="mt-1 text-2xl font-display font-bold font-mono tabular-nums">
            {(payload.summary?.cgpa ?? payload.student.cgpa).toFixed(2)}
          </p>
        </div>
        <div className="rounded-md border border-border bg-card p-4">
          <p className="text-xs font-mono uppercase text-muted-foreground">Section Rank</p>
          <p className="mt-1 text-2xl font-display font-bold font-mono tabular-nums">
            #{payload.summary?.rankInSection ?? '—'}
          </p>
        </div>
        <div className="rounded-md border border-border bg-card p-4">
          <p className="text-xs font-mono uppercase text-muted-foreground">Percentile</p>
          <p className="mt-1 text-2xl font-display font-bold font-mono tabular-nums text-primary">
            {(payload.student.percentile ?? 50).toFixed(1)}%
          </p>
        </div>
        <div className="rounded-md border border-border bg-card p-4">
          <p className="text-xs font-mono uppercase text-muted-foreground">Attendance</p>
          <p className="mt-1 text-2xl font-display font-bold font-mono tabular-nums">
            {payload.attendance.overallPercentage.toFixed(1)}%
          </p>
        </div>
        <div className="rounded-md border border-border bg-card p-4">
          <p className="text-xs font-mono uppercase text-muted-foreground">Backlogs</p>
          <p
            className={`mt-1 text-2xl font-display font-bold font-mono tabular-nums ${
              (payload.summary?.backlogCount ?? 0) > 0 ? 'text-destructive' : 'text-emerald-600 dark:text-emerald-400'
            }`}
          >
            {payload.summary?.backlogCount ?? 0}
          </p>
        </div>
      </div>

      {/* Semester I-V Progression Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        {payload.semesterHistory.map((sem) => (
          <div key={sem.semester} className="rounded-md border border-border bg-card px-4 py-3 flex items-center justify-between">
            <span className="text-xs font-mono text-muted-foreground">{sem.semester}</span>
            <span className="text-sm font-mono font-bold tabular-nums">{sem.sgpa.toFixed(2)}</span>
          </div>
        ))}
      </div>

      {payload.backlogs.length > 0 && (
        <div className="p-4 rounded-md border border-destructive/40 bg-destructive/10 flex items-start gap-3 text-sm">
          <AlertCircle className="h-5 w-5 text-destructive shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold text-destructive">Active Backlog Notice</p>
            <p className="text-xs text-muted-foreground mt-0.5">
              Subjects requiring supplementary clearance:{' '}
              {payload.backlogs.map((b) => `${b.code} (${b.name})`).join(', ')}.
            </p>
          </div>
        </div>
      )}

      {/* Official Subject Results Table */}
      <div className="rounded-md border border-border bg-card overflow-x-auto">
        <div className="px-5 py-3.5 border-b border-border flex items-center justify-between">
          <h3 className="text-base font-display font-bold">Published Subject-Wise Statement of Marks</h3>
          <span className="text-xs font-mono text-muted-foreground">
            Credits Earned: {payload.summary?.creditsEarned ?? 0}/{payload.summary?.creditsTotal ?? 0}
          </span>
        </div>
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-left text-xs font-mono uppercase text-muted-foreground bg-muted/40">
              <th className="py-3 px-4">Code</th>
              <th className="py-3 px-4">Subject Title</th>
              <th className="py-3 px-4 text-right">Credits</th>
              <th className="py-3 px-4 text-right">CIE (/50)</th>
              <th className="py-3 px-4 text-right">SEE (/50)</th>
              <th className="py-3 px-4 text-right">Total (/100)</th>
              <th className="py-3 px-4 text-center">Grade</th>
              <th className="py-3 px-4">Result</th>
              <th className="py-3 px-4 text-right">Appeal</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {payload.subjectResults.map((sub) => (
              <tr key={sub.markId} className="hover:bg-muted/20">
                <td className="py-2.5 px-4 font-mono text-xs tabular-nums">{sub.code}</td>
                <td className="py-2.5 px-4 font-medium">{sub.name}</td>
                <td className="py-2.5 px-4 text-right font-mono tabular-nums">{sub.credits}</td>
                <td className="py-2.5 px-4 text-right font-mono tabular-nums">{sub.internalMarks}</td>
                <td className="py-2.5 px-4 text-right font-mono tabular-nums">{sub.externalMarks}</td>
                <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold">{sub.totalMarks}</td>
                <td className="py-2.5 px-4 text-center font-mono font-bold">{sub.grade}</td>
                <td
                  className={`py-2.5 px-4 font-mono text-xs font-semibold ${
                    sub.isPass ? 'text-emerald-600 dark:text-emerald-400' : 'text-destructive'
                  }`}
                >
                  {sub.isPass ? 'PASS' : 'FAIL / BACKLOG'}
                </td>
                <td className="py-2.5 px-4 text-right">
                  <button
                    type="button"
                    onClick={() => setAppealTarget({ markId: sub.markId, code: sub.code, name: sub.name })}
                    className="text-xs text-primary hover:underline font-medium"
                  >
                    Revaluation
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Revaluation Request Modal */}
      {appealTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
          <div className="w-full max-w-md rounded-md border border-border bg-card p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h4 className="font-display font-bold">Request Revaluation ({appealTarget.code})</h4>
              <button type="button" onClick={() => setAppealTarget(null)}>
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-xs text-muted-foreground">{appealTarget.name}</p>
            <form onSubmit={handleSubmitAppeal} className="space-y-3">
              <div>
                <label className="block text-xs font-mono uppercase text-muted-foreground mb-1">
                  Evaluation Component
                </label>
                <select
                  value={appealComponent}
                  onChange={(e) => setAppealComponent(e.target.value as 'external' | 'internal' | 'totaling')}
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                >
                  <option value="external">External (SEE) Re-evaluation</option>
                  <option value="internal">Internal (CIE) Verification</option>
                  <option value="totaling">Answer Script Totaling Recount</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-mono uppercase text-muted-foreground mb-1">
                  Reason &amp; Question Details
                </label>
                <textarea
                  rows={3}
                  required
                  minLength={10}
                  placeholder="Specify question numbers or marks discrepancy..."
                  value={appealReason}
                  onChange={(e) => setAppealReason(e.target.value)}
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAppealTarget(null)}
                  className="px-4 py-2 rounded-md border border-border text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-md bg-primary text-primary-foreground text-xs font-semibold"
                >
                  Submit Appeal
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
