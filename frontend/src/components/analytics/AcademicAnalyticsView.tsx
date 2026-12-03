import { useEffect, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertTriangle, RefreshCw, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import api from '../../lib/api';

interface DashboardAnalytics {
  kpis: {
    totalStudents: number;
    totalFaculty: number;
    totalSubjects: number;
    publishedResults: number;
    totalExams: number;
    passPercentage: number;
    failurePercentage: number;
    avgCgpa: number;
    atRiskCount: number;
  };
  gradeDistribution: Array<{ grade: string; count: number }>;
  subjectStats: Array<{
    subjectId: number;
    code: string;
    shortCode: string;
    name: string;
    subjectType: string;
    avgTotal: number;
    avgInternal: number;
    avgExternal: number;
    passPercentage: number;
    difficulty: string;
    evaluatedCount: number;
  }>;
  topPerformers: Array<{
    studentId: number;
    srn: string;
    fullName: string;
    batch: string;
    sgpa: number;
    cgpa: number;
    percentage: number;
    rank: number | null;
    attendancePct: number;
  }>;
  atRiskStudents: Array<{
    studentId: number;
    srn: string;
    fullName: string;
    batch: string;
    sgpa: number;
    cgpa: number;
    backlogCount: number;
    attendancePct: number;
    riskReason: string;
  }>;
  departmentPerformance: Array<{
    department: string;
    name: string;
    passRate: number;
    avgCgpa: number;
    students: number;
  }>;
  semesterComparison: Array<{
    semester: string;
    avgSgpa: number;
    passRate: number;
    avgPct: number;
  }>;
}

interface AiInsightReport {
  isEstimate: boolean;
  disclaimer: string;
  modelUsed: string;
  insights: {
    predictedNextSgpaRange: string;
    riskLevel: string;
    summaryHeadline: string;
    subjectDifficultyInsights: string[];
    actionRecommendations: string[];
  };
}

const PIE_COLORS = ['#1D4ED8', '#2563EB', '#0EA5E9', '#16A34A', '#65A30D', '#D97706', '#EA580C', '#DC2626'];

export default function AcademicAnalyticsView() {
  const [data, setData] = useState<DashboardAnalytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [batchFilter, setBatchFilter] = useState<'ALL' | 'B1' | 'B2'>('ALL');
  const [aiReport, setAiReport] = useState<AiInsightReport | null>(null);
  const [aiLoading, setAiLoading] = useState(false);

  const loadAnalytics = async () => {
    setLoading(true);
    try {
      const res = await api.get('/analytics/dashboard');
      setData(res.data);
    } catch {
      toast.error('Failed to load analytics data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAnalytics();
  }, []);

  const generateAiInsights = async () => {
    setAiLoading(true);
    try {
      const res = await api.post('/analytics/ai-insights');
      setAiReport(res.data);
      toast.success('AI predictive report generated.');
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { error?: string } } })?.response?.data?.error ||
        'Unable to generate AI predictions right now.';
      toast.error(msg);
    } finally {
      setAiLoading(false);
    }
  };

  if (loading || !data) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="h-24 rounded-md border border-border bg-card animate-pulse" />
          ))}
        </div>
        <div className="grid lg:grid-cols-2 gap-6">
          <div className="h-80 rounded-md border border-border bg-card animate-pulse" />
          <div className="h-80 rounded-md border border-border bg-card animate-pulse" />
        </div>
      </div>
    );
  }

  const filteredToppers = data.topPerformers.filter((t) => batchFilter === 'ALL' || t.batch === batchFilter);
  const filteredAtRisk = data.atRiskStudents.filter((t) => batchFilter === 'ALL' || t.batch === batchFilter);

  return (
    <div className="space-y-6">
      {/* Top KPI Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="rounded-md border border-border bg-card p-4">
          <p className="text-xs font-mono uppercase text-muted-foreground">Total Students</p>
          <p className="mt-1.5 text-2xl font-display font-bold font-mono tabular-nums">{data.kpis.totalStudents}</p>
          <p className="mt-1 text-xs text-muted-foreground">Section 5CSE24</p>
        </div>
        <div className="rounded-md border border-border bg-card p-4">
          <p className="text-xs font-mono uppercase text-muted-foreground">Total Faculty</p>
          <p className="mt-1.5 text-2xl font-display font-bold font-mono tabular-nums">{data.kpis.totalFaculty}</p>
          <p className="mt-1 text-xs text-muted-foreground">Theory, Labs &amp; Proctors</p>
        </div>
        <div className="rounded-md border border-border bg-card p-4">
          <p className="text-xs font-mono uppercase text-muted-foreground">Subjects &amp; Labs</p>
          <p className="mt-1.5 text-2xl font-display font-bold font-mono tabular-nums">{data.kpis.totalSubjects}</p>
          <p className="mt-1 text-xs text-muted-foreground">
            {data.kpis.publishedResults}/{data.kpis.totalExams} Exams Published
          </p>
        </div>
        <div className="rounded-md border border-border bg-card p-4">
          <p className="text-xs font-mono uppercase text-muted-foreground">Overall Pass / Fail</p>
          <p className="mt-1.5 text-2xl font-display font-bold font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
            {data.kpis.passPercentage.toFixed(1)}%
          </p>
          <p className="mt-1 text-xs text-destructive font-mono tabular-nums">
            {data.kpis.failurePercentage.toFixed(1)}% Fail ({data.kpis.atRiskCount} At-Risk)
          </p>
        </div>
      </div>

      {/* Gemini Predictive Academic Insights Panel */}
      <div className="rounded-md border border-border bg-card p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-amber-600 dark:text-amber-400" />
              <h3 className="text-base font-display font-bold">AI Academic Performance Prediction</h3>
            </div>
            <p className="text-xs text-amber-700 dark:text-amber-400 font-medium mt-1">
              AI Estimate — Predictive guidance only, not an official examination result.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={loadAnalytics}
              className="px-3 py-2 rounded-md border border-border text-xs font-medium hover:bg-muted inline-flex items-center gap-1.5"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Refresh Metrics</span>
            </button>
            <button
              type="button"
              onClick={generateAiInsights}
              disabled={aiLoading}
              className="px-4 py-2 rounded-md bg-primary text-primary-foreground text-xs font-semibold hover:opacity-95 disabled:opacity-50 inline-flex items-center gap-1.5"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>{aiLoading ? 'Analyzing...' : 'Run Gemini Forecast'}</span>
            </button>
          </div>
        </div>

        {aiReport && (
          <div className="grid md:grid-cols-3 gap-4 pt-3 border-t border-border text-sm">
            <div className="space-y-2">
              <p className="text-xs font-mono uppercase text-muted-foreground">Forecast SGPA Range (Estimate)</p>
              <p className="text-xl font-display font-bold font-mono tabular-nums">
                {aiReport.insights.predictedNextSgpaRange}
              </p>
              <p className="text-xs font-medium text-amber-600 dark:text-amber-400">
                Advisory Risk: {aiReport.insights.riskLevel}
              </p>
              <p className="text-xs text-muted-foreground leading-relaxed">{aiReport.insights.summaryHeadline}</p>
            </div>
            <div className="space-y-1.5">
              <p className="text-xs font-mono uppercase text-muted-foreground">Subject Difficulty Findings</p>
              <ul className="space-y-1.5 text-xs text-foreground list-disc pl-4">
                {aiReport.insights.subjectDifficultyInsights.map((line, idx) => (
                  <li key={idx}>{line}</li>
                ))}
              </ul>
            </div>
            <div className="space-y-1.5">
              <p className="text-xs font-mono uppercase text-muted-foreground">Recommended Interventions</p>
              <ul className="space-y-1.5 text-xs text-foreground list-disc pl-4">
                {aiReport.insights.actionRecommendations.map((line, idx) => (
                  <li key={idx}>{line}</li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </div>

      {/* Charts Row 1: Subject Averages (Bar) + Grade Distribution (Doughnut) */}
      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 rounded-md border border-border bg-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-base font-display font-bold">Subject-Wise CIE vs SEE Average Marks</h3>
              <p className="text-xs text-muted-foreground">Mean internal and external scores across evaluated subjects</p>
            </div>
          </div>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.subjectStats} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                <XAxis dataKey="shortCode" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} domain={[0, 100]} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="avgInternal" name="Avg CIE (/50)" stackId="a" fill="#1D4ED8" radius={[0, 0, 0, 0]} />
                <Bar dataKey="avgExternal" name="Avg SEE (/50)" stackId="a" fill="#0EA5E9" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 rounded-md border border-border bg-card p-5 space-y-4">
          <div>
            <h3 className="text-base font-display font-bold">Grade Distribution (O – F)</h3>
            <p className="text-xs text-muted-foreground">Evaluated mark entries across Semester V</p>
          </div>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={data.gradeDistribution.filter((g) => g.count > 0)}
                  dataKey="count"
                  nameKey="grade"
                  cx="50%"
                  cy="50%"
                  innerRadius={52}
                  outerRadius={90}
                  paddingAngle={2}
                >
                  {data.gradeDistribution
                    .filter((g) => g.count > 0)
                    .map((entry, idx) => (
                      <Cell key={entry.grade} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                    ))}
                </Pie>
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 12 }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Charts Row 2: Semester Trends (Area/Line) + Department Comparison */}
      <div className="grid lg:grid-cols-2 gap-6">
        <div className="rounded-md border border-border bg-card p-5 space-y-4">
          <div>
            <h3 className="text-base font-display font-bold">Semester-Wise SGPA &amp; Pass Rate Trend</h3>
            <p className="text-xs text-muted-foreground">Progression from Semester I to Semester V</p>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.semesterComparison} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                <XAxis dataKey="semester" tick={{ fontSize: 11 }} />
                <YAxis yAxisId="left" domain={[6, 10]} tick={{ fontSize: 11 }} />
                <YAxis yAxisId="right" orientation="right" domain={[70, 100]} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Area
                  yAxisId="left"
                  type="monotone"
                  dataKey="avgSgpa"
                  name="Mean SGPA"
                  stroke="#1D4ED8"
                  fill="#1D4ED8"
                  fillOpacity={0.18}
                />
                <Line
                  yAxisId="right"
                  type="monotone"
                  dataKey="passRate"
                  name="Pass Rate %"
                  stroke="#16A34A"
                  strokeWidth={2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-md border border-border bg-card p-5 space-y-4">
          <div>
            <h3 className="text-base font-display font-bold">Department-Wise Result Comparison</h3>
            <p className="text-xs text-muted-foreground">Pass percentage and mean CGPA across departments</p>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data.departmentPerformance} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                <XAxis dataKey="department" tick={{ fontSize: 11 }} />
                <YAxis domain={[75, 100]} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Line type="monotone" dataKey="passRate" name="Pass Rate %" stroke="#1D4ED8" strokeWidth={2.5} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Top Performers & At-Risk Students Tables */}
      <div className="flex items-center justify-between">
        <h3 className="text-base font-display font-bold">Cohort Merit &amp; Early Risk Identification</h3>
        <div className="flex items-center gap-1 rounded-md border border-border p-1 bg-card text-xs">
          {(['ALL', 'B1', 'B2'] as const).map((b) => (
            <button
              key={b}
              type="button"
              onClick={() => setBatchFilter(b)}
              className={`px-2.5 py-1 rounded font-mono ${
                batchFilter === b ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {b === 'ALL' ? 'All Batches' : `Batch ${b}`}
            </button>
          ))}
        </div>
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        <div className="rounded-md border border-border bg-card overflow-hidden">
          <div className="px-4 py-3 border-b border-border flex items-center justify-between">
            <span className="text-sm font-semibold">Top Performing Students</span>
            <span className="text-xs font-mono text-muted-foreground">Section 5CSE24</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs font-mono uppercase text-muted-foreground bg-muted/40">
                  <th className="py-2.5 px-3">Rank</th>
                  <th className="py-2.5 px-3">SRN</th>
                  <th className="py-2.5 px-3">Student</th>
                  <th className="py-2.5 px-3 text-right">SGPA</th>
                  <th className="py-2.5 px-3 text-right">CGPA</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filteredToppers.map((stu) => (
                  <tr key={stu.studentId} className="hover:bg-muted/30">
                    <td className="py-2.5 px-3 font-mono tabular-nums font-semibold">#{stu.rank ?? '-'}</td>
                    <td className="py-2.5 px-3 font-mono text-xs tabular-nums">{stu.srn}</td>
                    <td className="py-2.5 px-3 font-medium truncate max-w-[180px]">{stu.fullName}</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">{stu.sgpa.toFixed(2)}</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                      {stu.cgpa.toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="rounded-md border border-border bg-card overflow-hidden">
          <div className="px-4 py-3 border-b border-border flex items-center justify-between">
            <span className="text-sm font-semibold flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-destructive" />
              <span>Academically At-Risk &amp; Backlog Watchlist</span>
            </span>
            <span className="text-xs font-mono text-destructive tabular-nums">{filteredAtRisk.length} Flagged</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs font-mono uppercase text-muted-foreground bg-muted/40">
                  <th className="py-2.5 px-3">SRN</th>
                  <th className="py-2.5 px-3">Student</th>
                  <th className="py-2.5 px-3 text-right">SGPA</th>
                  <th className="py-2.5 px-3 text-right">Backlogs</th>
                  <th className="py-2.5 px-3">Advisory</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filteredAtRisk.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-sm text-muted-foreground">
                      No at-risk students flagged in this batch filter.
                    </td>
                  </tr>
                ) : (
                  filteredAtRisk.map((stu) => (
                    <tr key={stu.studentId} className="hover:bg-muted/30">
                      <td className="py-2.5 px-3 font-mono text-xs tabular-nums">{stu.srn}</td>
                      <td className="py-2.5 px-3 font-medium truncate max-w-[160px]">{stu.fullName}</td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">{stu.sgpa.toFixed(2)}</td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-destructive font-semibold">
                        {stu.backlogCount}
                      </td>
                      <td className="py-2.5 px-3 text-xs text-muted-foreground">{stu.riskReason}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
