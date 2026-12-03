import { useEffect, useMemo, useState } from 'react';
import { Award, Calculator, CalendarClock, Search } from 'lucide-react';
import { toast } from 'sonner';
import api from '../../lib/api';

interface CohortEntry {
  studentId: number;
  srn: string;
  fullName: string;
  batch: string;
  proctorGroup: string;
  sgpa: number;
  cgpa: number;
  percentage: number;
  percentile: number;
  creditsCompleted: number;
  backlogCount: number;
  rankInSection: number | null;
  academicStanding: string;
}

interface ExamItem {
  id: number;
  subjectCode: string;
  subjectShortCode: string;
  subjectName: string;
  examDate: string;
  startTime: string;
  roomCode: string;
  publishStatus: string;
}

const SIMULATOR_SUBJECTS = [
  { code: '24BECSE501', short: 'CCT', name: 'Cloud Computing Technology', credits: 4, defaultScore: 86 },
  { code: '24BECSE502', short: 'BDT', name: 'Big Data Tools & Techniques', credits: 4, defaultScore: 84 },
  { code: '24BECSE503', short: 'ML', name: 'Machine Learning', credits: 4, defaultScore: 88 },
  { code: '24BECSE504', short: 'FLAT', name: 'Formal Languages & Automata', credits: 3, defaultScore: 79 },
  { code: '24BECSE505', short: 'DM', name: 'Digital Marketing', credits: 3, defaultScore: 85 },
  { code: '24BECSE506', short: 'PEHV', name: 'Professional Ethics & Values', credits: 2, defaultScore: 90 },
  { code: '24BECSE521', short: 'DWM', name: 'Data Mining & Wrangling', credits: 3, defaultScore: 82 },
  { code: '25BECSE533', short: 'FOD', name: 'Foundations of DevOps', credits: 3, defaultScore: 87 },
];

function scoreToGradePoints(total: number): { gp: number; letter: string } {
  if (total >= 90) return { gp: 10, letter: 'O' };
  if (total >= 80) return { gp: 9, letter: 'A+' };
  if (total >= 70) return { gp: 8, letter: 'A' };
  if (total >= 60) return { gp: 7, letter: 'B+' };
  if (total >= 55) return { gp: 6, letter: 'B' };
  if (total >= 50) return { gp: 5, letter: 'C' };
  if (total >= 40) return { gp: 4, letter: 'P' };
  return { gp: 0, letter: 'F' };
}

export default function CohortToolsView({
  onSelectStudent,
  baselinePriorCgpa = 8.4,
}: {
  onSelectStudent?: (studentId: number) => void;
  baselinePriorCgpa?: number;
}) {
  const [cohort, setCohort] = useState<CohortEntry[]>([]);
  const [exams, setExams] = useState<ExamItem[]>([]);
  const [query, setQuery] = useState('');
  const [batchFilter, setBatchFilter] = useState<'ALL' | 'B1' | 'B2'>('ALL');
  const [loading, setLoading] = useState(true);

  const [priorCgpa, setPriorCgpa] = useState<number>(baselinePriorCgpa);
  const [simScores, setSimScores] = useState<Record<string, number>>(() =>
    Object.fromEntries(SIMULATOR_SUBJECTS.map((s) => [s.short, s.defaultScore]))
  );

  useEffect(() => {
    let active = true;
    Promise.all([api.get('/results/cohort'), api.get('/exams')])
      .then(([cohortRes, examsRes]) => {
        if (!active) return;
        setCohort(cohortRes.data.cohortResults ?? []);
        setExams(examsRes.data.examinations ?? []);
      })
      .catch(() => {
        toast.error('Failed to load cohort leaderboard & exam schedule.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const filteredCohort = useMemo(() => {
    const q = query.trim().toLowerCase();
    return cohort.filter((row) => {
      const matchBatch = batchFilter === 'ALL' || row.batch === batchFilter;
      const matchQuery = !q || row.srn.toLowerCase().includes(q) || row.fullName.toLowerCase().includes(q);
      return matchBatch && matchQuery;
    });
  }, [cohort, query, batchFilter]);

  const simulation = useMemo(() => {
    let weighted = 0;
    let totalCredits = 0;
    for (const sub of SIMULATOR_SUBJECTS) {
      const score = simScores[sub.short] ?? sub.defaultScore;
      const { gp } = scoreToGradePoints(score);
      weighted += gp * sub.credits;
      totalCredits += sub.credits;
    }
    const simSgpa = totalCredits > 0 ? Math.round((weighted / totalCredits) * 100) / 100 : 0;
    const simCgpa = Math.round(((priorCgpa * 4 + simSgpa) / 5) * 100) / 100;
    return { simSgpa, simCgpa };
  }, [simScores, priorCgpa]);

  const nowTs = Date.now();

  return (
    <div className="space-y-6">
      {/* Semester V Exam Countdown */}
      <div className="rounded-md border border-border bg-card p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CalendarClock className="h-5 w-5 text-primary" />
            <h2 className="text-base font-display font-bold">Semester V Examination Countdown</h2>
          </div>
          <span className="text-xs font-mono text-muted-foreground">Section 5CSE24 · Rooms &amp; Publish State</span>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {exams.slice(0, 8).map((ex) => {
            const examTs = new Date(`${ex.examDate}T${ex.startTime || '09:30'}:00`).getTime();
            const diffDays = Math.ceil((examTs - nowTs) / (1000 * 60 * 60 * 24));
            const statusText =
              ex.publishStatus === 'published'
                ? 'Published'
                : diffDays > 0
                  ? `T-${diffDays} days`
                  : ex.publishStatus.toUpperCase();
            return (
              <div key={ex.id} className="p-3.5 rounded-md border border-border bg-muted/20 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-bold text-primary">{ex.subjectShortCode}</span>
                  <span className="font-mono text-[11px] text-muted-foreground tabular-nums">{ex.roomCode}</span>
                </div>
                <p className="text-xs font-medium truncate" title={ex.subjectName}>
                  {ex.subjectName}
                </p>
                <div className="flex items-center justify-between pt-1 border-t border-border/60 text-[11px] font-mono tabular-nums">
                  <span className="text-muted-foreground">{ex.examDate}</span>
                  <span
                    className={
                      ex.publishStatus === 'published'
                        ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                        : 'text-amber-600 dark:text-amber-400 font-semibold'
                    }
                  >
                    {statusText}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Interactive What-If CGPA Simulator */}
      <div className="rounded-md border border-border bg-card p-5 space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Calculator className="h-5 w-5 text-amber-600 dark:text-amber-400" />
              <h3 className="text-base font-display font-bold">Interactive What-If SGPA &amp; CGPA Simulator</h3>
            </div>
            <p className="text-xs text-amber-700 dark:text-amber-400 font-medium mt-0.5">
              Simulation Estimate — Planning tool only, not official examination results.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <div className="px-3.5 py-2 rounded border border-border bg-muted/30">
              <span className="text-[11px] font-mono uppercase text-muted-foreground block">Simulated Sem V SGPA</span>
              <span className="text-lg font-display font-bold font-mono tabular-nums text-primary">
                {simulation.simSgpa.toFixed(2)}
              </span>
            </div>
            <div className="px-3.5 py-2 rounded border border-border bg-muted/30">
              <span className="text-[11px] font-mono uppercase text-muted-foreground block">Projected CGPA</span>
              <span className="text-lg font-display font-bold font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                {simulation.simCgpa.toFixed(2)}
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-4 pb-3 border-b border-border text-xs">
          <label className="font-mono text-muted-foreground">Sem I–IV Baseline Average CGPA:</label>
          <input
            type="range"
            min={5}
            max={10}
            step={0.05}
            value={priorCgpa}
            onChange={(e) => setPriorCgpa(Number(e.target.value))}
            className="w-56 accent-primary"
          />
          <span className="font-mono font-semibold tabular-nums">{priorCgpa.toFixed(2)}</span>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {SIMULATOR_SUBJECTS.map((sub) => {
            const val = simScores[sub.short] ?? sub.defaultScore;
            const { letter } = scoreToGradePoints(val);
            return (
              <div key={sub.short} className="p-3 rounded border border-border bg-background space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-mono font-semibold">{sub.short}</span>
                  <span className="font-mono tabular-nums">
                    {val}/100 ({letter})
                  </span>
                </div>
                <input
                  type="range"
                  min={25}
                  max={100}
                  value={val}
                  onChange={(e) => setSimScores((p) => ({ ...p, [sub.short]: Number(e.target.value) }))}
                  className="w-full accent-primary"
                />
                <p className="text-[11px] text-muted-foreground truncate">{sub.name}</p>
              </div>
            );
          })}
        </div>
      </div>

      {/* 5CSE24 Cohort Leaderboard */}
      <div className="rounded-md border border-border bg-card overflow-hidden">
        <div className="px-5 py-4 border-b border-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Award className="h-5 w-5 text-primary" />
            <div>
              <h3 className="text-base font-display font-bold">Section 5CSE24 Cohort Merit Leaderboard</h3>
              <p className="text-xs text-muted-foreground">
                Ranked across all {cohort.length} students by Sem V SGPA, cumulative CGPA, and percentile.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-2.5 top-2.5" />
              <input
                type="text"
                placeholder="Search 24SUUBECS or name..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="rounded border border-input bg-background pl-8 pr-3 py-1.5 text-xs w-56"
              />
            </div>
            <div className="flex items-center rounded border border-border p-0.5 text-xs">
              {(['ALL', 'B1', 'B2'] as const).map((b) => (
                <button
                  key={b}
                  type="button"
                  onClick={() => setBatchFilter(b)}
                  className={`px-2.5 py-1 rounded font-mono ${batchFilter === b ? 'bg-primary text-primary-foreground' : ''}`}
                >
                  {b}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs font-mono uppercase text-muted-foreground bg-muted/40">
                <th className="py-3 px-4">Rank</th>
                <th className="py-3 px-4">SRN</th>
                <th className="py-3 px-4">Student Name</th>
                <th className="py-3 px-4">Batch</th>
                <th className="py-3 px-4 text-right">Sem V SGPA</th>
                <th className="py-3 px-4 text-right">CGPA</th>
                <th className="py-3 px-4 text-right">Percentile</th>
                <th className="py-3 px-4 text-right">Credits</th>
                <th className="py-3 px-4">Standing</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {loading ? (
                <tr>
                  <td colSpan={9} className="py-8 text-center text-xs text-muted-foreground">
                    Loading Cohort Leaderboard...
                  </td>
                </tr>
              ) : filteredCohort.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-8 text-center text-xs text-muted-foreground">
                    No matching cohort records found.
                  </td>
                </tr>
              ) : (
                filteredCohort.map((row) => (
                  <tr
                    key={row.studentId}
                    onClick={() => onSelectStudent?.(row.studentId)}
                    className={`hover:bg-muted/25 ${onSelectStudent ? 'cursor-pointer' : ''}`}
                  >
                    <td className="py-2.5 px-4 font-mono text-xs font-bold tabular-nums">
                      #{row.rankInSection ?? '—'}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-xs font-semibold tabular-nums text-primary">
                      {row.srn}
                    </td>
                    <td className="py-2.5 px-4 font-medium">{row.fullName}</td>
                    <td className="py-2.5 px-4 font-mono text-xs">{row.batch}</td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold">
                      {row.sgpa.toFixed(2)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums">{row.cgpa.toFixed(2)}</td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                      {row.percentile.toFixed(1)}%
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums">{row.creditsCompleted}</td>
                    <td className="py-2.5 px-4 text-xs">{row.academicStanding}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
