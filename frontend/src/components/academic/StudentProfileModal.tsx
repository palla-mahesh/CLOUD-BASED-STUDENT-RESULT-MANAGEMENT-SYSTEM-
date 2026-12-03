import { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { FileDown, GraduationCap, X } from 'lucide-react';
import { toast } from 'sonner';
import api from '../../lib/api';

interface StudentProfilePayload {
  student: {
    id: number;
    srn: string;
    fullName: string;
    email: string;
    departmentName: string;
    section: string;
    batch: string;
    proctorGroup: string;
    isLateralEntry: boolean;
    admissionYear: number;
    guardianName: string | null;
    guardianPhone: string | null;
    address: string | null;
    creditsCompleted: number;
    percentile: number;
    cgpa: number;
    academicStanding: string;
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
  semesterProgression: Array<{ semester: string; sgpa: number; credits: number }>;
  subjectMarks: Array<{
    markId: number;
    code: string;
    shortCode: string;
    name: string;
    credits: number;
    internalMarks: number;
    externalMarks: number;
    totalMarks: number;
    grade: string;
    isPass: boolean;
  }>;
  attendanceOverallPct: number;
}

export default function StudentProfileModal({
  studentId,
  onClose,
}: {
  studentId: number;
  onClose: () => void;
}) {
  const [data, setData] = useState<StudentProfilePayload | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .get(`/academic/students/${studentId}/profile`)
      .then((res) => {
        if (active) setData(res.data);
      })
      .catch(() => {
        toast.error('Failed to load student academic profile.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [studentId]);

  const handleDownloadPdf = async () => {
    if (!data) return;
    try {
      const res = await api.get(`/results/student/${data.student.id}/pdf`, { responseType: 'blob' });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = `CloudCampus_${data.student.srn}_Sem5_Marksheet.pdf`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success(`Downloaded PDF for ${data.student.srn}.`);
    } catch {
      toast.error('Unable to download marksheet PDF.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60">
      <div className="w-full max-w-4xl max-h-[90vh] overflow-y-auto rounded-md border border-border bg-card">
        <div className="sticky top-0 z-10 px-6 py-4 border-b border-border bg-card flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <GraduationCap className="h-5 w-5 text-primary shrink-0" />
            <div className="min-w-0">
              <h3 className="font-display font-bold text-base truncate">
                {data ? `${data.student.srn} — ${data.student.fullName}` : 'Loading Student Dossier...'}
              </h3>
              {data && (
                <p className="text-xs font-mono text-muted-foreground truncate">
                  {data.student.section} · Batch {data.student.batch} · Proctor {data.student.proctorGroup} · Batch{' '}
                  {data.student.admissionYear} {data.student.isLateralEntry ? '(Lateral Entry)' : ''}
                </p>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {data && (
              <button
                type="button"
                onClick={handleDownloadPdf}
                className="px-3 py-1.5 rounded-md bg-primary text-primary-foreground text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <FileDown className="h-3.5 w-3.5" />
                <span>Marksheet PDF</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-md border border-border hover:bg-muted"
              aria-label="Close student profile"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {loading || !data ? (
          <div className="p-10 text-center text-sm text-muted-foreground">
            Loading Semester I–V stats from Cloud SQL...
          </div>
        ) : (
          <div className="p-6 space-y-6">
            {/* Key Academic Metrics */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              <div className="p-3.5 rounded-md border border-border bg-muted/20">
                <p className="text-[11px] font-mono uppercase text-muted-foreground">Sem V SGPA</p>
                <p className="mt-1 text-xl font-display font-bold font-mono tabular-nums">
                  {(data.summary?.sgpa ?? 0).toFixed(2)}
                </p>
              </div>
              <div className="p-3.5 rounded-md border border-border bg-muted/20">
                <p className="text-[11px] font-mono uppercase text-muted-foreground">Cumulative CGPA</p>
                <p className="mt-1 text-xl font-display font-bold font-mono tabular-nums text-primary">
                  {data.student.cgpa.toFixed(2)}
                </p>
              </div>
              <div className="p-3.5 rounded-md border border-border bg-muted/20">
                <p className="text-[11px] font-mono uppercase text-muted-foreground">Cohort Percentile</p>
                <p className="mt-1 text-xl font-display font-bold font-mono tabular-nums">
                  {data.student.percentile.toFixed(1)}%
                </p>
              </div>
              <div className="p-3.5 rounded-md border border-border bg-muted/20">
                <p className="text-[11px] font-mono uppercase text-muted-foreground">Credits Earned</p>
                <p className="mt-1 text-xl font-display font-bold font-mono tabular-nums">
                  {data.student.creditsCompleted}
                </p>
              </div>
              <div className="p-3.5 rounded-md border border-border bg-muted/20">
                <p className="text-[11px] font-mono uppercase text-muted-foreground">Attendance</p>
                <p className="mt-1 text-xl font-display font-bold font-mono tabular-nums">
                  {data.attendanceOverallPct.toFixed(1)}%
                </p>
              </div>
            </div>

            {/* Metadata + Sem 1-5 Trajectory Chart */}
            <div className="grid md:grid-cols-12 gap-5">
              <div className="md:col-span-5 rounded-md border border-border p-4 space-y-2.5 text-xs">
                <h4 className="font-display font-bold text-sm">Institutional Record Details</h4>
                <div className="space-y-1.5 text-muted-foreground">
                  <p>
                    <span className="font-mono text-foreground">Email:</span> {data.student.email}
                  </p>
                  <p>
                    <span className="font-mono text-foreground">Standing:</span> {data.student.academicStanding}
                  </p>
                  <p>
                    <span className="font-mono text-foreground">Section Rank:</span> #
                    {data.summary?.rankInSection ?? '—'}
                  </p>
                  <p>
                    <span className="font-mono text-foreground">Class Advisor:</span> {data.student.classAdvisor}
                  </p>
                  <p>
                    <span className="font-mono text-foreground">Guardian:</span> {data.student.guardianName || '—'} (
                    {data.student.guardianPhone || '—'})
                  </p>
                  <p>
                    <span className="font-mono text-foreground">Location:</span> {data.student.address || 'Bengaluru'}
                  </p>
                </div>
              </div>

              <div className="md:col-span-7 rounded-md border border-border p-4 space-y-3">
                <h4 className="font-display font-bold text-sm">Semester I – V SGPA Progression</h4>
                <div className="h-44">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.semesterProgression} margin={{ top: 6, right: 12, left: -16, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                      <XAxis dataKey="semester" tick={{ fontSize: 11 }} />
                      <YAxis domain={[0, 10]} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Bar dataKey="sgpa" name="SGPA" fill="#1D4ED8" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>

            {/* Subject Marks Breakdown */}
            <div className="rounded-md border border-border overflow-x-auto">
              <div className="px-4 py-3 border-b border-border bg-muted/30 flex items-center justify-between">
                <h4 className="font-display font-bold text-sm">Semester V Subject Performance</h4>
                <span className="text-xs font-mono text-muted-foreground">
                  {data.subjectMarks.length} Evaluated Courses
                </span>
              </div>
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-border text-left font-mono uppercase text-muted-foreground bg-muted/20">
                    <th className="py-2.5 px-3">Code</th>
                    <th className="py-2.5 px-3">Subject</th>
                    <th className="py-2.5 px-3 text-right">CIE</th>
                    <th className="py-2.5 px-3 text-right">SEE</th>
                    <th className="py-2.5 px-3 text-right">Total</th>
                    <th className="py-2.5 px-3 text-center">Grade</th>
                    <th className="py-2.5 px-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {data.subjectMarks.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-6 text-center text-muted-foreground">
                        No Semester V marks entered yet for this student.
                      </td>
                    </tr>
                  ) : (
                    data.subjectMarks.map((m) => (
                      <tr key={m.markId}>
                        <td className="py-2 px-3 font-mono tabular-nums">{m.code}</td>
                        <td className="py-2 px-3 font-medium">{m.name}</td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums">{m.internalMarks}</td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums">{m.externalMarks}</td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums font-semibold">{m.totalMarks}</td>
                        <td className="py-2 px-3 text-center font-mono font-bold">{m.grade}</td>
                        <td
                          className={`py-2 px-3 font-mono font-semibold ${
                            m.isPass ? 'text-emerald-600 dark:text-emerald-400' : 'text-destructive'
                          }`}
                        >
                          {m.isPass ? 'PASS' : 'BACKLOG'}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
