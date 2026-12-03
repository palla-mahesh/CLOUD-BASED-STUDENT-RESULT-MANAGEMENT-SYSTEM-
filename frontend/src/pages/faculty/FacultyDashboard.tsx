import React, { useEffect, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { BookOpen, Check, Download, FileSpreadsheet, Lock, Save, Search, Send, UploadCloud } from 'lucide-react';
import { toast } from 'sonner';
import type { DashboardOutletContext } from '../../components/layout/DashboardLayout';
import AcademicAnalyticsView from '../../components/analytics/AcademicAnalyticsView';
import AIAssistantChat from '../../components/ai-assistant/AIAssistantChat';
import TimetableGrid, { type TimetableSlotItem } from '../../components/timetable/TimetableGrid';
import CloudDatabaseView from '../../components/cloud/CloudDatabaseView';
import CloudArchitectureVaultView from '../../components/cloud/CloudArchitectureVaultView';
import CohortToolsView from '../../components/academic/CohortToolsView';
import StudentRosterManager, { type RosterStudentRow } from '../../components/academic/StudentRosterManager';
import StudentProfileModal from '../../components/academic/StudentProfileModal';
import { useAuth } from '../../contexts/AuthContext';
import api from '../../lib/api';

interface ExamSummary {
  id: number;
  subjectId: number;
  name: string;
  examDate: string;
  maxInternal: number;
  maxExternal: number;
  maxTotal: number;
  publishStatus: string;
  subjectCode: string;
  subjectShortCode: string;
  subjectName: string;
  enteredCount: number;
  totalStudents: number;
  assignedToMe: boolean;
}

interface MarkGridRow {
  studentId: number;
  srn: string;
  fullName: string;
  batch: string;
  internalMarks: number | null;
  externalMarks: number | null;
  totalMarks: number | null;
  percentage: number | null;
  grade: string | null;
  isPass: boolean | null;
  status: string;
}

interface RevaluationRow {
  id: number;
  srn: string;
  studentName: string;
  subjectShortCode: string;
  subjectName: string;
  component: string;
  reason: string;
  originalInternal: number;
  originalExternal: number;
  originalTotal: number;
  status: string;
  facultyComment: string | null;
}

interface FacultyDirectoryRow {
  id: number;
  courseCode: string;
  fullName: string;
  designation: string;
  specialization: string | null;
  departmentCode: string;
  isClassAdvisor: boolean;
  assignedSubjects: Array<{ code: string; shortCode: string; name: string; batchGroup: string; roomCode: string | null }>;
}

export default function FacultyDashboard() {
  const { user } = useAuth();
  const { activeTab, setActiveTab } = useOutletContext<DashboardOutletContext>();

  const [exams, setExams] = useState<ExamSummary[]>([]);
  const [selectedExamId, setSelectedExamId] = useState<number | null>(null);
  const [markRows, setMarkRows] = useState<MarkGridRow[]>([]);
  const [edits, setEdits] = useState<Record<number, { internal: string; external: string }>>({});
  const [importResult, setImportResult] = useState<{
    importedCount: number;
    skippedCount: number;
    errors: Array<{ row: number; srn: string; message: string }>;
  } | null>(null);

  const [students, setStudents] = useState<RosterStudentRow[]>([]);
  const [facultyList, setFacultyList] = useState<FacultyDirectoryRow[]>([]);
  const [facultySearch, setFacultySearch] = useState('');
  const [revaluations, setRevaluations] = useState<RevaluationRow[]>([]);
  const [timetable, setTimetable] = useState<TimetableSlotItem[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [inspectStudentId, setInspectStudentId] = useState<number | null>(null);

  const [reviewingId, setReviewingId] = useState<number | null>(null);
  const [reviewForm, setReviewForm] = useState({ proposedInternal: 0, proposedExternal: 0, comment: '' });

  const loadFacultyWorkspace = async () => {
    try {
      const [examsRes, stuRes, revRes, strRes, facRes] = await Promise.all([
        api.get('/exams'),
        api.get('/academic/students'),
        api.get('/results/revaluations'),
        api.get('/academic/structure'),
        api.get('/academic/faculty'),
      ]);
      const list: ExamSummary[] = examsRes.data.examinations ?? [];
      setExams(list);
      if (!selectedExamId && list.length > 0) {
        // Default to draft/submitted or assigned exam so faculty can edit immediately
        const editable = list.find((e) => e.publishStatus !== 'published') ?? list[0];
        setSelectedExamId(editable.id);
      }
      setStudents(stuRes.data.students ?? []);
      setRevaluations(revRes.data.revaluations ?? []);
      setTimetable(strRes.data.timetableSlots ?? []);
      setFacultyList(facRes.data.faculty ?? []);
    } catch {
      toast.error('Failed to load faculty workbench.');
    }
  };

  useEffect(() => {
    loadFacultyWorkspace();
  }, []);

  const loadExamMarks = async (examId: number) => {
    try {
      const { data } = await api.get(`/exams/${examId}/marks`);
      const rows: MarkGridRow[] = data.rows ?? [];
      setMarkRows(rows);
      const nextEdits: Record<number, { internal: string; external: string }> = {};
      for (const r of rows) {
        nextEdits[r.studentId] = {
          internal: r.internalMarks !== null ? String(r.internalMarks) : '',
          external: r.externalMarks !== null ? String(r.externalMarks) : '',
        };
      }
      setEdits(nextEdits);
    } catch {
      toast.error('Failed to load subject marks.');
    }
  };

  useEffect(() => {
    if (selectedExamId) {
      setImportResult(null);
      loadExamMarks(selectedExamId);
    }
  }, [selectedExamId]);

  const currentExam = exams.find((e) => e.id === selectedExamId) ?? null;
  const isLocked = currentExam?.publishStatus === 'published';

  const handleSaveRow = async (studentId: number) => {
    if (!selectedExamId || isLocked) return;
    const val = edits[studentId];
    if (!val || val.internal === '' || val.external === '') {
      toast.error('Enter both Internal (CIE) and External (SEE) marks.');
      return;
    }
    try {
      await api.post(`/exams/${selectedExamId}/marks`, {
        studentId,
        internalMarks: Number(val.internal),
        externalMarks: Number(val.external),
      });
      toast.success('Student marks saved and GPA recalculated.');
      loadExamMarks(selectedExamId);
      loadFacultyWorkspace();
    } catch (err: unknown) {
      toast.error((err as { response?: { data?: { error?: string } } })?.response?.data?.error || 'Failed to save marks.');
    }
  };

  const handleDownloadTemplate = async (format: 'csv' | 'xlsx') => {
    if (!selectedExamId) return;
    try {
      const res = await api.get(`/exams/${selectedExamId}/template?format=${format}`, { responseType: 'blob' });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${currentExam?.subjectCode || 'marks'}_5CSE24.${format}`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      toast.error('Failed to download template.');
    }
  };

  const handleBulkUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !selectedExamId) return;

    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const result = String(reader.result || '');
        const { data } = await api.post(`/exams/${selectedExamId}/import`, {
          fileBase64: result,
        });
        setImportResult(data);
        toast.success(`Imported ${data.importedCount} student scores (${data.skippedCount} skipped).`);
        loadExamMarks(selectedExamId);
        loadFacultyWorkspace();
      } catch (err: unknown) {
        const errData = (err as { response?: { data?: { error?: string; errors?: Array<{ row: number; srn: string; message: string }> } } })?.response?.data;
        if (errData?.errors) {
          setImportResult({ importedCount: 0, skippedCount: errData.errors.length, errors: errData.errors });
        }
        toast.error(errData?.error || 'Bulk import failed.');
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleSubmitForApproval = async () => {
    if (!selectedExamId) return;
    try {
      await api.post(`/exams/${selectedExamId}/submit`);
      toast.success('Marks submitted to Examination Controller for approval & publication.');
      loadFacultyWorkspace();
      loadExamMarks(selectedExamId);
    } catch (err: unknown) {
      toast.error((err as { response?: { data?: { error?: string } } })?.response?.data?.error || 'Submission failed.');
    }
  };

  const handleRecommendReval = async (revId: number) => {
    try {
      await api.patch(`/results/revaluations/${revId}/review`, {
        decision: 'faculty_recommend',
        proposedInternal: reviewForm.proposedInternal,
        proposedExternal: reviewForm.proposedExternal,
        comment: reviewForm.comment || 'Answer script verified by subject faculty.',
      });
      toast.success('Verification sent to Controller for final approval.');
      setReviewingId(null);
      loadFacultyWorkspace();
    } catch {
      toast.error('Unable to submit faculty verification.');
    }
  };

  if (activeTab === 'overview') return <AcademicAnalyticsView />;
  if (activeTab === 'ai') return <AIAssistantChat />;
  if (activeTab === 'timetable') return <TimetableGrid slots={timetable} />;
  if (activeTab === 'cloud-db') {
    return (
      <>
        <CloudDatabaseView onInspectStudent={(id) => setInspectStudentId(id)} />
        {inspectStudentId !== null && (
          <StudentProfileModal studentId={inspectStudentId} onClose={() => setInspectStudentId(null)} />
        )}
      </>
    );
  }
  if (activeTab === 'cloud-vault') return <CloudArchitectureVaultView />;
  if (activeTab === 'tools') {
    return (
      <>
        <CohortToolsView onSelectStudent={(id) => setInspectStudentId(id)} />
        {inspectStudentId !== null && (
          <StudentProfileModal studentId={inspectStudentId} onClose={() => setInspectStudentId(null)} />
        )}
      </>
    );
  }

  if (activeTab === 'faculty-roster') {
    const filteredFaculty = facultyList.filter(
      (f) =>
        !facultySearch.trim() ||
        f.courseCode.toLowerCase().includes(facultySearch.toLowerCase()) ||
        f.fullName.toLowerCase().includes(facultySearch.toLowerCase()) ||
        (f.specialization ?? '').toLowerCase().includes(facultySearch.toLowerCase())
    );
    return (
      <div className="space-y-5">
        <div className="rounded-md border border-border bg-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <BookOpen className="h-5 w-5 text-primary" />
              <h2 className="text-lg font-display font-bold">5CSE24 Faculty &amp; Subject Course Code Directory</h2>
            </div>
            <p className="text-xs text-muted-foreground">
              All faculty profiles are keyed by their assigned Semester V Subject Course Code in Cloud SQL (no SRN assigned to faculty).
            </p>
          </div>
          <div className="relative w-full sm:w-72">
            <Search className="h-4 w-4 text-muted-foreground absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Search Course Code (24BECSE...) or name"
              value={facultySearch}
              onChange={(e) => setFacultySearch(e.target.value)}
              className="w-full rounded-md border border-input bg-background pl-9 pr-3 py-2 text-xs"
            />
          </div>
        </div>

        <div className="rounded-md border border-border bg-card overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs font-mono uppercase text-muted-foreground bg-muted/40">
                <th className="py-3 px-4">Course Code</th>
                <th className="py-3 px-4">Faculty Name</th>
                <th className="py-3 px-4">Designation</th>
                <th className="py-3 px-4">Subject / Lab Batch</th>
                <th className="py-3 px-4">Allocated Courses</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filteredFaculty.map((f) => (
                <tr key={f.id} className="hover:bg-muted/20">
                  <td className="py-3 px-4 font-mono text-xs font-semibold tabular-nums text-primary">
                    {f.courseCode}
                  </td>
                  <td className="py-3 px-4 font-medium">
                    {f.fullName}
                    {f.isClassAdvisor && (
                      <span className="ml-2 text-[11px] font-mono text-emerald-600 dark:text-emerald-400">
                        · Class Advisor
                      </span>
                    )}
                  </td>
                  <td className="py-3 px-4 text-xs text-muted-foreground">{f.designation}</td>
                  <td className="py-3 px-4 text-xs">{f.specialization || '—'}</td>
                  <td className="py-3 px-4 font-mono text-xs text-muted-foreground">
                    {f.assignedSubjects?.length > 0
                      ? f.assignedSubjects.map((s) => `${s.code} (${s.shortCode})`).join(' · ')
                      : f.courseCode}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  if (activeTab === 'marks') {
    const filteredRows = markRows.filter(
      (r) =>
        !searchQuery.trim() ||
        r.srn.toLowerCase().includes(searchQuery.toLowerCase()) ||
        r.fullName.toLowerCase().includes(searchQuery.toLowerCase())
    );

    return (
      <div className="space-y-5">
        {user?.faculty && (
          <div className="rounded-md border border-border bg-card px-5 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2">
              <span className="font-mono font-semibold text-primary tabular-nums">
                Course Code: {user.faculty.courseCode}
              </span>
              <span className="text-muted-foreground">·</span>
              <span className="font-medium">{user.faculty.fullName}</span>
            </div>
            <span className="text-muted-foreground">
              {user.faculty.specialization || user.faculty.designation}
            </span>
          </div>
        )}
        <div className="rounded-md border border-border bg-card p-5 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1">
              <label className="block text-xs font-mono uppercase text-muted-foreground">
                Select Examination Subject
              </label>
              <select
                value={selectedExamId ?? ''}
                onChange={(e) => setSelectedExamId(Number(e.target.value))}
                className="rounded-md border border-input bg-background px-3 py-2 text-sm min-w-[300px]"
              >
                {exams.map((ex) => (
                  <option key={ex.id} value={ex.id}>
                    {ex.subjectCode} ({ex.subjectShortCode}) — {ex.subjectName} [{ex.publishStatus.toUpperCase()}]
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => handleDownloadTemplate('csv')}
                className="px-3 py-2 rounded-md border border-border text-xs font-medium hover:bg-muted inline-flex items-center gap-1.5"
              >
                <Download className="h-3.5 w-3.5" />
                <span>CSV Template</span>
              </button>
              <button
                type="button"
                onClick={() => handleDownloadTemplate('xlsx')}
                className="px-3 py-2 rounded-md border border-border text-xs font-medium hover:bg-muted inline-flex items-center gap-1.5"
              >
                <FileSpreadsheet className="h-3.5 w-3.5" />
                <span>Excel Template</span>
              </button>

              {!isLocked && (
                <>
                  <label className="px-3 py-2 rounded-md border border-primary text-primary text-xs font-semibold hover:bg-primary/10 cursor-pointer inline-flex items-center gap-1.5">
                    <UploadCloud className="h-3.5 w-3.5" />
                    <span>Upload CSV / Excel</span>
                    <input type="file" accept=".csv,.xlsx,.xls" onChange={handleBulkUpload} className="hidden" />
                  </label>
                  <button
                    type="button"
                    onClick={handleSubmitForApproval}
                    className="px-4 py-2 rounded-md bg-primary text-primary-foreground text-xs font-semibold hover:opacity-95 inline-flex items-center gap-1.5"
                  >
                    <Send className="h-3.5 w-3.5" />
                    <span>Submit for Approval</span>
                  </button>
                </>
              )}
            </div>
          </div>

          {isLocked && (
            <div className="p-3 rounded border border-border bg-muted/40 text-xs flex items-center gap-2 text-muted-foreground">
              <Lock className="h-4 w-4 text-primary shrink-0" />
              <span>
                This examination is <strong>PUBLISHED</strong>. Direct marks edits are locked; post-publication changes
                must route through the Revaluation Review tab. (Switch to <span className="font-mono">25BECSE533 FOD</span>{' '}
                or <span className="font-mono">24BECSE521 DWM</span> to test draft/submitted bulk uploads.)
              </span>
            </div>
          )}

          {importResult && (
            <div className="p-3 rounded border border-border bg-muted/30 text-xs space-y-2">
              <p className="font-semibold">
                Bulk Import Summary: {importResult.importedCount} imported · {importResult.skippedCount} skipped
              </p>
              {importResult.errors.length > 0 && (
                <ul className="list-disc pl-5 text-destructive space-y-0.5 max-h-28 overflow-y-auto">
                  {importResult.errors.map((er, i) => (
                    <li key={i}>
                      Row {er.row} ({er.srn}): {er.message}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>

        <div className="rounded-md border border-border bg-card overflow-hidden">
          <div className="px-4 py-3 border-b border-border flex items-center justify-between gap-3">
            <div className="relative max-w-sm flex-1">
              <Search className="h-4 w-4 text-muted-foreground absolute left-3 top-2.5" />
              <input
                type="text"
                placeholder="Filter by SRN or name..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full rounded-md border border-input bg-background pl-9 pr-3 py-1.5 text-sm"
              />
            </div>
            <span className="text-xs font-mono text-muted-foreground tabular-nums">
              {filteredRows.length} Students
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs font-mono uppercase text-muted-foreground bg-muted/40">
                  <th className="py-2.5 px-3">SRN</th>
                  <th className="py-2.5 px-3">Student</th>
                  <th className="py-2.5 px-3">CIE (/50)</th>
                  <th className="py-2.5 px-3">SEE (/50)</th>
                  <th className="py-2.5 px-3 text-right">Total</th>
                  <th className="py-2.5 px-3 text-center">Grade</th>
                  <th className="py-2.5 px-3 text-right">Save</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filteredRows.map((row) => {
                  const edit = edits[row.studentId] ?? { internal: '', external: '' };
                  const cieNum = Number(edit.internal || 0);
                  const seeNum = Number(edit.external || 0);
                  const previewTotal = edit.internal !== '' && edit.external !== '' ? cieNum + seeNum : null;
                  return (
                    <tr key={row.studentId} className="hover:bg-muted/20">
                      <td className="py-2 px-3 font-mono text-xs tabular-nums">{row.srn}</td>
                      <td className="py-2 px-3 font-medium">{row.fullName}</td>
                      <td className="py-2 px-3">
                        <input
                          type="number"
                          min={0}
                          max={currentExam?.maxInternal ?? 50}
                          disabled={isLocked}
                          value={edit.internal}
                          onChange={(e) =>
                            setEdits((p) => ({
                              ...p,
                              [row.studentId]: { ...edit, internal: e.target.value },
                            }))
                          }
                          className="w-20 rounded border border-input bg-background px-2 py-1 text-xs font-mono tabular-nums disabled:opacity-60"
                        />
                      </td>
                      <td className="py-2 px-3">
                        <input
                          type="number"
                          min={0}
                          max={currentExam?.maxExternal ?? 50}
                          disabled={isLocked}
                          value={edit.external}
                          onChange={(e) =>
                            setEdits((p) => ({
                              ...p,
                              [row.studentId]: { ...edit, external: e.target.value },
                            }))
                          }
                          className="w-20 rounded border border-input bg-background px-2 py-1 text-xs font-mono tabular-nums disabled:opacity-60"
                        />
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums">
                        {previewTotal !== null ? previewTotal : '—'}
                      </td>
                      <td
                        className={`py-2 px-3 text-center font-mono font-semibold ${
                          row.grade === 'F' ? 'text-destructive' : ''
                        }`}
                      >
                        {row.grade ?? '—'}
                      </td>
                      <td className="py-2 px-3 text-right">
                        {!isLocked ? (
                          <button
                            type="button"
                            onClick={() => handleSaveRow(row.studentId)}
                            className="px-2.5 py-1 rounded border border-border hover:bg-muted text-xs inline-flex items-center gap-1"
                          >
                            <Save className="h-3 w-3" />
                            <span>Save</span>
                          </button>
                        ) : (
                          <span className="text-xs text-muted-foreground font-mono">Locked</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  if (activeTab === 'revaluations') {
    return (
      <div className="rounded-md border border-border bg-card overflow-x-auto">
        <div className="px-5 py-4 border-b border-border">
          <h3 className="text-base font-display font-bold">Student Revaluation Verification Desk</h3>
          <p className="text-xs text-muted-foreground mt-0.5">
            Verify answer scripts and forward recommended CIE/SEE adjustments to the Examination Controller.
          </p>
        </div>
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-left text-xs font-mono uppercase text-muted-foreground bg-muted/40">
              <th className="py-3 px-4">Student</th>
              <th className="py-3 px-4">Subject</th>
              <th className="py-3 px-4">Reason</th>
              <th className="py-3 px-4">Original CIE/SEE</th>
              <th className="py-3 px-4">Status</th>
              <th className="py-3 px-4 text-right">Review</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {revaluations.map((r) => (
              <React.Fragment key={r.id}>
                <tr className="hover:bg-muted/20">
                  <td className="py-3 px-4 font-mono text-xs">{r.srn}</td>
                  <td className="py-3 px-4 font-medium">{r.subjectShortCode}</td>
                  <td className="py-3 px-4 text-xs max-w-xs">{r.reason}</td>
                  <td className="py-3 px-4 font-mono text-xs tabular-nums">
                    {r.originalInternal} + {r.originalExternal} = {r.originalTotal}
                  </td>
                  <td className="py-3 px-4 font-mono text-xs uppercase">{r.status}</td>
                  <td className="py-3 px-4 text-right">
                    {r.status === 'pending' ? (
                      <button
                        type="button"
                        onClick={() => {
                          setReviewingId(r.id);
                          setReviewForm({
                            proposedInternal: r.originalInternal,
                            proposedExternal: r.originalExternal,
                            comment: '',
                          });
                        }}
                        className="px-3 py-1.5 rounded-md bg-primary text-primary-foreground text-xs font-medium"
                      >
                        Verify Script
                      </button>
                    ) : (
                      <span className="text-xs text-muted-foreground">{r.facultyComment || 'Reviewed'}</span>
                    )}
                  </td>
                </tr>
                {reviewingId === r.id && (
                  <tr className="bg-muted/30">
                    <td colSpan={6} className="p-4">
                      <div className="flex flex-wrap items-end gap-3">
                        <div>
                          <label className="block text-xs font-mono mb-1">Proposed CIE</label>
                          <input
                            type="number"
                            min={0}
                            max={50}
                            value={reviewForm.proposedInternal}
                            onChange={(e) => setReviewForm((p) => ({ ...p, proposedInternal: Number(e.target.value) }))}
                            className="w-24 rounded border border-input bg-background px-2.5 py-1.5 text-xs font-mono"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-mono mb-1">Proposed SEE</label>
                          <input
                            type="number"
                            min={0}
                            max={50}
                            value={reviewForm.proposedExternal}
                            onChange={(e) => setReviewForm((p) => ({ ...p, proposedExternal: Number(e.target.value) }))}
                            className="w-24 rounded border border-input bg-background px-2.5 py-1.5 text-xs font-mono"
                          />
                        </div>
                        <div className="flex-1 min-w-[200px]">
                          <label className="block text-xs font-mono mb-1">Verification Remarks</label>
                          <input
                            type="text"
                            placeholder="Script verification notes..."
                            value={reviewForm.comment}
                            onChange={(e) => setReviewForm((p) => ({ ...p, comment: e.target.value }))}
                            className="w-full rounded border border-input bg-background px-3 py-1.5 text-xs"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRecommendReval(r.id)}
                          className="px-3.5 py-1.5 rounded-md bg-primary text-primary-foreground text-xs font-semibold inline-flex items-center gap-1"
                        >
                          <Check className="h-3.5 w-3.5" />
                          <span>Forward to Controller</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                )}
              </React.Fragment>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  // Roster tab
  return (
    <StudentRosterManager
      students={students}
      onRefresh={loadFacultyWorkspace}
      onOpenCloudDb={() => setActiveTab('cloud-db')}
    />
  );
}
