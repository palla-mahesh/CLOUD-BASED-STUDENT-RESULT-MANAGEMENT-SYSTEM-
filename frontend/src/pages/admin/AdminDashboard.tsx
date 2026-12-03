import React, { useEffect, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { CheckCircle2, Download, Plus, RefreshCw, ShieldCheck, X } from 'lucide-react';
import { toast } from 'sonner';
import type { DashboardOutletContext } from '../../components/layout/DashboardLayout';
import AcademicAnalyticsView from '../../components/analytics/AcademicAnalyticsView';
import AIAssistantChat from '../../components/ai-assistant/AIAssistantChat';
import TimetableGrid, { type TimetableSlotItem } from '../../components/timetable/TimetableGrid';
import DocumentationView from '../../components/docs/DocumentationView';
import CloudDatabaseView from '../../components/cloud/CloudDatabaseView';
import CloudArchitectureVaultView from '../../components/cloud/CloudArchitectureVaultView';
import CohortToolsView from '../../components/academic/CohortToolsView';
import StudentRosterManager, { type RosterStudentRow } from '../../components/academic/StudentRosterManager';
import StudentProfileModal from '../../components/academic/StudentProfileModal';
import api from '../../lib/api';

interface ExamItem {
  id: number;
  semesterId: number;
  subjectId: number;
  name: string;
  examType: string;
  examDate: string;
  startTime: string;
  roomCode: string;
  maxInternal: number;
  maxExternal: number;
  maxTotal: number;
  publishStatus: string;
  subjectCode: string;
  subjectShortCode: string;
  subjectName: string;
  enteredCount: number;
  totalStudents: number;
  passedCount: number;
  averageMarks: number;
}

interface RevaluationRow {
  id: number;
  srn: string;
  studentName: string;
  subjectCode: string;
  subjectShortCode: string;
  subjectName: string;
  component: string;
  reason: string;
  originalInternal: number;
  originalExternal: number;
  originalTotal: number;
  proposedInternal: number | null;
  proposedExternal: number | null;
  proposedTotal: number | null;
  status: string;
  facultyComment: string | null;
  adminComment: string | null;
}

export default function AdminDashboard() {
  const { activeTab, setActiveTab } = useOutletContext<DashboardOutletContext>();

  const [exams, setExams] = useState<ExamItem[]>([]);
  const [students, setStudents] = useState<RosterStudentRow[]>([]);
  const [revaluations, setRevaluations] = useState<RevaluationRow[]>([]);
  const [structure, setStructure] = useState<{
    departments: Array<{ id: number; code: string; name: string; headName: string }>;
    courses: Array<{ id: number; code: string; name: string }>;
    semesters: Array<{ id: number; name: string; section: string; classAdvisor: string }>;
    subjects: Array<{ id: number; code: string; shortCode: string; name: string; subjectType: string; credits: number }>;
    allocations: Array<{
      id: number;
      facultyName: string;
      facultyCourseCode: string;
      subjectCode: string;
      subjectShortCode: string;
      subjectName: string;
      batchGroup: string;
      roomCode: string | null;
    }>;
    timetableSlots: TimetableSlotItem[];
  } | null>(null);
  const [facultyList, setFacultyList] = useState<
    Array<{
      id: number;
      employeeId: string;
      courseCode: string;
      fullName: string;
      designation: string;
      specialization: string | null;
      isClassAdvisor: boolean;
      assignedSubjects: Array<{ code: string; shortCode: string; name: string; batchGroup: string }>;
    }>
  >([]);
  const [usersList, setUsersList] = useState<Array<{ id: number; email: string; firstName: string; lastName: string; role: string; isActive: boolean }>>([]);
  const [auditLogs, setAuditLogs] = useState<Array<{ id: number; actorEmail: string | null; actorRole: string | null; action: string; resourceType: string; details: string | null; createdAt: string }>>([]);
  const [monitoring, setMonitoring] = useState<{
    serviceHealth: { status: string; uptimeSeconds: number; memoryUsedMb: number; totalApiRequests: number; errorRatePercent: number };
    recordTotals: { students: number; faculty: number; examinations: number; marksEntries: number; revaluationAppeals: number };
  } | null>(null);

  const [inspectStudentId, setInspectStudentId] = useState<number | null>(null);
  const [editingFacultyId, setEditingFacultyId] = useState<number | null>(null);
  const [editFacultyCode, setEditFacultyCode] = useState('');
  const [newExam, setNewExam] = useState({ subjectId: '', name: '', examDate: '2025-12-23', roomCode: 'A409' });
  const [newDept, setNewDept] = useState({ code: '', name: '', headName: '' });
  const [newAlloc, setNewAlloc] = useState({ facultyId: '', subjectId: '', batchGroup: 'ALL', roomCode: 'A409' });

  const [resolvingReval, setResolvingReval] = useState<RevaluationRow | null>(null);
  const [resolveForm, setResolveForm] = useState({ proposedInternal: 0, proposedExternal: 0, comment: '' });

  const loadAllAdminData = async () => {
    try {
      const [examsRes, stuRes, revRes, strRes, facRes, usersRes, auditRes, monRes] = await Promise.all([
        api.get('/exams'),
        api.get('/academic/students'),
        api.get('/results/revaluations'),
        api.get('/academic/structure'),
        api.get('/academic/faculty'),
        api.get('/academic/users'),
        api.get('/system/audit-logs'),
        api.get('/system/monitoring'),
      ]);
      setExams(examsRes.data.examinations ?? []);
      setStudents(stuRes.data.students ?? []);
      setRevaluations(revRes.data.revaluations ?? []);
      setStructure(strRes.data);
      setFacultyList(facRes.data.faculty ?? []);
      setUsersList(usersRes.data.users ?? []);
      setAuditLogs(auditRes.data.auditLogs ?? []);
      setMonitoring(monRes.data);
    } catch {
      toast.error('Failed to synchronize controller workspace.');
    }
  };

  useEffect(() => {
    loadAllAdminData();
  }, []);

  const handlePublishExam = async (examId: number) => {
    try {
      await api.post(`/exams/${examId}/publish`);
      toast.success('Results approved, locked, and published to students.');
      loadAllAdminData();
    } catch (err: unknown) {
      toast.error((err as { response?: { data?: { error?: string } } })?.response?.data?.error || 'Publish failed.');
    }
  };

  const handleScheduleExam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newExam.subjectId || !newExam.name) return;
    try {
      await api.post('/exams', {
        semesterId: structure?.semesters[0]?.id ?? 1,
        subjectId: Number(newExam.subjectId),
        name: newExam.name,
        examDate: newExam.examDate,
        roomCode: newExam.roomCode,
      });
      toast.success('Examination scheduled.');
      setNewExam({ subjectId: '', name: '', examDate: '2025-12-23', roomCode: 'A409' });
      loadAllAdminData();
    } catch {
      toast.error('Unable to schedule examination.');
    }
  };

  const handleResolveReval = async (decision: 'approve' | 'reject') => {
    if (!resolvingReval) return;
    try {
      await api.patch(`/results/revaluations/${resolvingReval.id}/review`, {
        decision,
        proposedInternal: resolveForm.proposedInternal,
        proposedExternal: resolveForm.proposedExternal,
        comment: resolveForm.comment.trim() || (decision === 'approve' ? 'Verified and approved by Controller.' : 'Original evaluation stands.'),
      });
      toast.success(
        decision === 'approve'
          ? `Revaluation approved for ${resolvingReval.srn}. Marks and GPA recalculated.`
          : `Revaluation appeal closed for ${resolvingReval.srn}.`
      );
      setResolvingReval(null);
      loadAllAdminData();
    } catch (err: unknown) {
      toast.error((err as { response?: { data?: { error?: string } } })?.response?.data?.error || 'Failed to resolve revaluation appeal.');
    }
  };

  const handleBackupDownload = async () => {
    try {
      const response = await api.get('/system/backup', { responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([response.data], { type: 'application/json' }));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `CloudCampus_Backup_${new Date().toISOString().slice(0, 10)}.json`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      toast.success('Institutional backup snapshot downloaded.');
    } catch {
      toast.error('Failed to export institutional backup snapshot.');
    }
  };

  const handleUpdateFacultyCourseCode = async (facultyId: number) => {
    const code = editFacultyCode.trim().toUpperCase();
    if (!code) return;
    try {
      await api.patch(`/academic/faculty/${facultyId}`, { courseCode: code });
      toast.success(`Updated faculty Subject Course Code to ${code} in Cloud SQL.`);
      setEditingFacultyId(null);
      loadAllAdminData();
    } catch (err: unknown) {
      toast.error(
        (err as { response?: { data?: { error?: string } } })?.response?.data?.error ||
          'Failed to update faculty course code.'
      );
    }
  };

  if (activeTab === 'overview') return <AcademicAnalyticsView />;
  if (activeTab === 'ai') return <AIAssistantChat />;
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
  if (activeTab === 'timetable') {
    return (
      <TimetableGrid
        slots={structure?.timetableSlots ?? []}
        classAdvisor={structure?.semesters[0]?.classAdvisor ?? 'Preetheshnaatha S R'}
      />
    );
  }

  if (activeTab === 'publishing') {
    return (
      <div className="space-y-6">
        <div className="rounded-md border border-border bg-card p-5 space-y-4">
          <h3 className="text-base font-display font-bold">Schedule Semester V Examination</h3>
          <form onSubmit={handleScheduleExam} className="grid sm:grid-cols-5 gap-3">
            <select
              value={newExam.subjectId}
              onChange={(e) => setNewExam((p) => ({ ...p, subjectId: e.target.value }))}
              required
              className="sm:col-span-2 rounded-md border border-input bg-background px-3 py-2 text-sm"
            >
              <option value="">Select Subject...</option>
              {(structure?.subjects ?? []).map((s) => (
                <option key={s.id} value={s.id}>
                  {s.code} — {s.shortCode} ({s.name})
                </option>
              ))}
            </select>
            <input
              type="text"
              placeholder="Exam Title (e.g. Sem V Final)"
              value={newExam.name}
              onChange={(e) => setNewExam((p) => ({ ...p, name: e.target.value }))}
              required
              className="rounded-md border border-input bg-background px-3 py-2 text-sm"
            />
            <input
              type="date"
              value={newExam.examDate}
              onChange={(e) => setNewExam((p) => ({ ...p, examDate: e.target.value }))}
              required
              className="rounded-md border border-input bg-background px-3 py-2 text-sm font-mono"
            />
            <button
              type="submit"
              className="px-4 py-2 rounded-md bg-primary text-primary-foreground text-sm font-medium hover:opacity-95 inline-flex items-center justify-center gap-1.5"
            >
              <Plus className="h-4 w-4" />
              <span>Schedule</span>
            </button>
          </form>
        </div>

        <div className="rounded-md border border-border bg-card overflow-hidden">
          <div className="px-5 py-4 border-b border-border flex items-center justify-between">
            <div>
              <h3 className="text-base font-display font-bold">Examination Result Approval &amp; Publishing Queue</h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                Publishing locks subject marks against direct edits and dispatches student result alerts.
              </p>
            </div>
            <button
              type="button"
              onClick={loadAllAdminData}
              className="px-3 py-1.5 rounded-md border border-border text-xs hover:bg-muted inline-flex items-center gap-1.5"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Refresh</span>
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs font-mono uppercase text-muted-foreground bg-muted/40">
                  <th className="py-3 px-4">Code</th>
                  <th className="py-3 px-4">Subject</th>
                  <th className="py-3 px-4">Date &amp; Room</th>
                  <th className="py-3 px-4 text-right">Evaluated</th>
                  <th className="py-3 px-4 text-right">Mean Score</th>
                  <th className="py-3 px-4">Workflow State</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {exams.map((ex) => (
                  <tr key={ex.id} className="hover:bg-muted/20">
                    <td className="py-3 px-4 font-mono text-xs tabular-nums">{ex.subjectCode}</td>
                    <td className="py-3 px-4">
                      <p className="font-medium">{ex.subjectName}</p>
                      <p className="text-xs text-muted-foreground">{ex.name}</p>
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-muted-foreground">
                      {ex.examDate} · {ex.roomCode}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">
                      {ex.enteredCount} / {ex.totalStudents}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{ex.averageMarks.toFixed(1)}%</td>
                    <td className="py-3 px-4 font-mono text-xs uppercase font-semibold">
                      <span
                        className={
                          ex.publishStatus === 'published'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : ex.publishStatus === 'submitted'
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-muted-foreground'
                        }
                      >
                        {ex.publishStatus}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      {ex.publishStatus !== 'published' ? (
                        <button
                          type="button"
                          onClick={() => handlePublishExam(ex.id)}
                          disabled={ex.enteredCount === 0}
                          className="px-3 py-1.5 rounded-md bg-primary text-primary-foreground text-xs font-medium hover:opacity-95 disabled:opacity-40 inline-flex items-center gap-1"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>Approve &amp; Publish</span>
                        </button>
                      ) : (
                        <span className="text-xs text-muted-foreground font-mono">Locked</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  if (activeTab === 'revaluations') {
    return (
      <div className="space-y-6">
        <div className="rounded-md border border-border bg-card overflow-hidden">
          <div className="px-5 py-4 border-b border-border">
            <h3 className="text-base font-display font-bold">Revaluation &amp; Marks Correction Queue</h3>
            <p className="text-xs text-muted-foreground mt-0.5">
              Approve verified adjustments to update published marks, recalculate SGPA/CGPA, and notify students.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs font-mono uppercase text-muted-foreground bg-muted/40">
                  <th className="py-3 px-4">Student</th>
                  <th className="py-3 px-4">Subject</th>
                  <th className="py-3 px-4">Original CIE / SEE</th>
                  <th className="py-3 px-4">Proposed</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Controller Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {revaluations.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-muted-foreground">
                      No revaluation appeals in queue.
                    </td>
                  </tr>
                ) : (
                  revaluations.map((r) => (
                    <tr key={r.id} className="hover:bg-muted/20">
                      <td className="py-3 px-4">
                        <p className="font-mono text-xs font-semibold">{r.srn}</p>
                        <p className="text-xs text-muted-foreground">{r.studentName}</p>
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-medium">{r.subjectShortCode} — {r.subjectName}</p>
                        <p className="text-xs text-muted-foreground truncate max-w-xs">{r.reason}</p>
                      </td>
                      <td className="py-3 px-4 font-mono text-xs tabular-nums">
                        {r.originalInternal} + {r.originalExternal} = {r.originalTotal}
                      </td>
                      <td className="py-3 px-4 font-mono text-xs tabular-nums">
                        {r.proposedTotal !== null ? `${r.proposedInternal} + ${r.proposedExternal} = ${r.proposedTotal}` : '—'}
                      </td>
                      <td className="py-3 px-4 font-mono text-xs uppercase font-semibold">{r.status}</td>
                      <td className="py-3 px-4 text-right">
                        {r.status === 'pending' || r.status === 'faculty_reviewed' ? (
                          <button
                            type="button"
                            onClick={() => {
                              setResolvingReval(r);
                              setResolveForm({
                                proposedInternal: r.proposedInternal ?? r.originalInternal,
                                proposedExternal: r.proposedExternal ?? r.originalExternal,
                                comment: r.facultyComment || '',
                              });
                            }}
                            className="px-3 py-1.5 rounded-md bg-primary text-primary-foreground text-xs font-medium"
                          >
                            Resolve Appeal
                          </button>
                        ) : (
                          <span className="text-xs text-muted-foreground">{r.adminComment || 'Resolved'}</span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {resolvingReval && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
            <div className="w-full max-w-md rounded-md border border-border bg-card p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h4 className="font-display font-bold">Finalize Revaluation ({resolvingReval.srn})</h4>
                <button type="button" onClick={() => setResolvingReval(null)}>
                  <X className="h-4 w-4" />
                </button>
              </div>
              <p className="text-xs text-muted-foreground">{resolvingReval.reason}</p>
              {resolvingReval.facultyComment && (
                <div className="p-3 rounded border border-border bg-muted/40 text-xs">
                  <span className="font-semibold">Faculty Note:</span> {resolvingReval.facultyComment}
                </div>
              )}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-mono text-muted-foreground mb-1">Verified Internal (/50)</label>
                  <input
                    type="number"
                    min={0}
                    max={50}
                    value={resolveForm.proposedInternal}
                    onChange={(e) => setResolveForm((p) => ({ ...p, proposedInternal: Number(e.target.value) }))}
                    className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-mono text-muted-foreground mb-1">Verified External (/50)</label>
                  <input
                    type="number"
                    min={0}
                    max={50}
                    value={resolveForm.proposedExternal}
                    onChange={(e) => setResolveForm((p) => ({ ...p, proposedExternal: Number(e.target.value) }))}
                    className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-mono text-muted-foreground mb-1">Controller Resolution Note</label>
                <textarea
                  rows={2}
                  value={resolveForm.comment}
                  onChange={(e) => setResolveForm((p) => ({ ...p, comment: e.target.value }))}
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                />
              </div>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => handleResolveReval('reject')}
                  className="px-3 py-2 rounded-md border border-destructive text-destructive text-xs font-medium"
                >
                  Reject Appeal
                </button>
                <button
                  type="button"
                  onClick={() => handleResolveReval('approve')}
                  className="px-4 py-2 rounded-md bg-primary text-primary-foreground text-xs font-semibold"
                >
                  Approve &amp; Update Result
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  if (activeTab === 'students') {
    return (
      <StudentRosterManager
        students={students}
        departmentId={structure?.departments[0]?.id ?? 1}
        courseId={structure?.courses[0]?.id ?? 1}
        onRefresh={loadAllAdminData}
        onOpenCloudDb={() => setActiveTab('cloud-db')}
      />
    );
  }

  if (activeTab === 'academics') {
    return (
      <div className="space-y-6">
        <div className="grid lg:grid-cols-2 gap-6">
          <div className="rounded-md border border-border bg-card p-5 space-y-4">
            <h3 className="text-base font-display font-bold">Departments</h3>
            <div className="space-y-2 text-sm">
              {(structure?.departments ?? []).map((d) => (
                <div key={d.id} className="p-3 rounded border border-border flex items-center justify-between">
                  <div>
                    <p className="font-semibold">{d.name}</p>
                    <p className="text-xs text-muted-foreground">HOD: {d.headName}</p>
                  </div>
                  <span className="font-mono text-xs font-semibold">{d.code}</span>
                </div>
              ))}
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                try {
                  await api.post('/academic/departments', newDept);
                  toast.success('Department created.');
                  setNewDept({ code: '', name: '', headName: '' });
                  loadAllAdminData();
                } catch {
                  toast.error('Failed to add department.');
                }
              }}
              className="grid grid-cols-3 gap-2 pt-2 border-t border-border"
            >
              <input
                type="text"
                placeholder="Code"
                value={newDept.code}
                onChange={(e) => setNewDept((p) => ({ ...p, code: e.target.value }))}
                required
                className="rounded border border-input bg-background px-2.5 py-1.5 text-xs font-mono"
              />
              <input
                type="text"
                placeholder="Department Name"
                value={newDept.name}
                onChange={(e) => setNewDept((p) => ({ ...p, name: e.target.value }))}
                required
                className="rounded border border-input bg-background px-2.5 py-1.5 text-xs"
              />
              <input
                type="text"
                placeholder="HOD Name"
                value={newDept.headName}
                onChange={(e) => setNewDept((p) => ({ ...p, headName: e.target.value }))}
                required
                className="rounded border border-input bg-background px-2.5 py-1.5 text-xs"
              />
              <button
                type="submit"
                className="col-span-3 py-2 rounded-md bg-primary text-primary-foreground text-xs font-medium"
              >
                Add Department
              </button>
            </form>
          </div>

          <div className="rounded-md border border-border bg-card p-5 space-y-4">
            <h3 className="text-base font-display font-bold">Assign Subject to Faculty (Section 5CSE24)</h3>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                try {
                  await api.post('/academic/allocations', {
                    facultyId: Number(newAlloc.facultyId),
                    subjectId: Number(newAlloc.subjectId),
                    semesterId: structure?.semesters[0]?.id ?? 1,
                    batchGroup: newAlloc.batchGroup,
                    roomCode: newAlloc.roomCode,
                  });
                  toast.success('Subject assigned to faculty.');
                  loadAllAdminData();
                } catch {
                  toast.error('Unable to assign subject.');
                }
              }}
              className="grid sm:grid-cols-2 gap-3"
            >
              <select
                value={newAlloc.facultyId}
                onChange={(e) => setNewAlloc((p) => ({ ...p, facultyId: e.target.value }))}
                required
                className="rounded-md border border-input bg-background px-3 py-2 text-xs font-mono"
              >
                <option value="">Select Faculty by Course Code...</option>
                {facultyList.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.courseCode} — {f.fullName}
                  </option>
                ))}
              </select>
              <select
                value={newAlloc.subjectId}
                onChange={(e) => setNewAlloc((p) => ({ ...p, subjectId: e.target.value }))}
                required
                className="rounded-md border border-input bg-background px-3 py-2 text-xs"
              >
                <option value="">Select Subject...</option>
                {(structure?.subjects ?? []).map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.code} — {s.shortCode}
                  </option>
                ))}
              </select>
              <input
                type="text"
                placeholder="Batch (ALL / B1 / B2)"
                value={newAlloc.batchGroup}
                onChange={(e) => setNewAlloc((p) => ({ ...p, batchGroup: e.target.value }))}
                className="rounded-md border border-input bg-background px-3 py-2 text-xs font-mono"
              />
              <input
                type="text"
                placeholder="Room Code (e.g. A409)"
                value={newAlloc.roomCode}
                onChange={(e) => setNewAlloc((p) => ({ ...p, roomCode: e.target.value }))}
                className="rounded-md border border-input bg-background px-3 py-2 text-xs font-mono"
              />
              <button
                type="submit"
                className="sm:col-span-2 py-2 rounded-md bg-primary text-primary-foreground text-xs font-semibold"
              >
                Assign Subject Allocation
              </button>
            </form>

            <div className="max-h-56 overflow-y-auto divide-y divide-border border-t border-border text-xs">
              {(structure?.allocations ?? []).map((a) => (
                <div key={a.id} className="py-2 flex items-center justify-between gap-2">
                  <span className="font-medium">
                    <span className="font-mono text-primary">{a.subjectCode}</span> ({a.subjectShortCode}) ·{' '}
                    {a.facultyName}{' '}
                    <span className="font-mono text-muted-foreground">[{a.facultyCourseCode}]</span>
                  </span>
                  <span className="font-mono text-muted-foreground">
                    {a.batchGroup} · {a.roomCode || 'TBA'}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* 5CSE24 Faculty Roster — Subject Course Codes (No SRN) */}
        <div className="rounded-md border border-border bg-card overflow-x-auto">
          <div className="px-5 py-3.5 border-b border-border flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-display font-bold">
                5CSE24 Faculty Directory &amp; Subject Course Codes
              </h3>
              <p className="text-xs text-muted-foreground">
                Every faculty member is indexed strictly by their Subject Course Code in Cloud SQL (SRNs apply only to students).
              </p>
            </div>
            <span className="text-xs font-mono text-muted-foreground tabular-nums">
              {facultyList.length} Faculty Records
            </span>
          </div>
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs font-mono uppercase text-muted-foreground bg-muted/40">
                <th className="py-2.5 px-4">Course Code</th>
                <th className="py-2.5 px-4">Faculty Name</th>
                <th className="py-2.5 px-4">Designation</th>
                <th className="py-2.5 px-4">Primary Subject / Batch</th>
                <th className="py-2.5 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {facultyList.map((f) => (
                <tr key={f.id} className="hover:bg-muted/20">
                  <td className="py-2.5 px-4 font-mono text-xs font-semibold tabular-nums text-primary">
                    {editingFacultyId === f.id ? (
                      <input
                        type="text"
                        value={editFacultyCode}
                        onChange={(e) => setEditFacultyCode(e.target.value.toUpperCase())}
                        className="w-36 rounded border border-input bg-background px-2 py-1 text-xs font-mono text-foreground"
                      />
                    ) : (
                      f.courseCode
                    )}
                  </td>
                  <td className="py-2.5 px-4 font-medium">
                    {f.fullName}
                    {f.isClassAdvisor && (
                      <span className="ml-2 text-[11px] font-mono text-emerald-600 dark:text-emerald-400">
                        · Class Advisor
                      </span>
                    )}
                  </td>
                  <td className="py-2.5 px-4 text-xs text-muted-foreground">{f.designation}</td>
                  <td className="py-2.5 px-4 text-xs">
                    {f.specialization || '—'}
                    {f.assignedSubjects?.length > 0 && (
                      <span className="block font-mono text-[11px] text-muted-foreground mt-0.5">
                        {f.assignedSubjects.map((s) => `${s.code} (${s.shortCode})`).join(' · ')}
                      </span>
                    )}
                  </td>
                  <td className="py-2.5 px-4 text-right text-xs">
                    {editingFacultyId === f.id ? (
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleUpdateFacultyCourseCode(f.id)}
                          className="px-2.5 py-1 rounded bg-primary text-primary-foreground font-medium"
                        >
                          Save
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingFacultyId(null)}
                          className="px-2 py-1 rounded border border-border hover:bg-muted"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingFacultyId(f.id);
                          setEditFacultyCode(f.courseCode);
                        }}
                        className="text-primary hover:underline font-medium"
                      >
                        Edit Code
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* User RBAC Permissions Table */}
        <div className="rounded-md border border-border bg-card overflow-x-auto">
          <div className="px-5 py-3.5 border-b border-border">
            <h3 className="text-base font-display font-bold">User Accounts &amp; Role Permissions</h3>
          </div>
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs font-mono uppercase text-muted-foreground bg-muted/40">
                <th className="py-2.5 px-4">User</th>
                <th className="py-2.5 px-4">Email</th>
                <th className="py-2.5 px-4">Role</th>
                <th className="py-2.5 px-4 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {usersList.slice(0, 20).map((u) => (
                <tr key={u.id}>
                  <td className="py-2.5 px-4 font-medium">{u.firstName} {u.lastName}</td>
                  <td className="py-2.5 px-4 font-mono text-xs text-muted-foreground">{u.email}</td>
                  <td className="py-2.5 px-4">
                    <select
                      value={u.role}
                      onChange={async (e) => {
                        try {
                          await api.patch(`/academic/users/${u.id}`, { role: e.target.value });
                          toast.success('Updated user role.');
                          loadAllAdminData();
                        } catch {
                          toast.error('Failed to update role.');
                        }
                      }}
                      className="rounded border border-input bg-background px-2 py-1 text-xs font-mono"
                    >
                      <option value="student">student</option>
                      <option value="faculty">faculty</option>
                      <option value="admin">admin</option>
                    </select>
                  </td>
                  <td className="py-2.5 px-4 text-right">
                    <button
                      type="button"
                      onClick={async () => {
                        await api.patch(`/academic/users/${u.id}`, { isActive: !u.isActive });
                        loadAllAdminData();
                      }}
                      className={`text-xs font-mono underline ${
                        u.isActive ? 'text-emerald-600 dark:text-emerald-400' : 'text-destructive'
                      }`}
                    >
                      {u.isActive ? 'Active' : 'Deactivated'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  // Governance: Service Health, Backup Snapshot, Audit Logs & Docs
  return (
    <div className="space-y-6">
      <div className="rounded-md border border-border bg-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
            <h3 className="text-base font-display font-bold">Cloud Application Health &amp; Disaster Recovery</h3>
          </div>
          <p className="text-xs text-muted-foreground">
            Export full institutional snapshots (students, examinations, marks, results, revaluations) for disaster
            recovery archival.
          </p>
        </div>
        <button
          type="button"
          onClick={handleBackupDownload}
          className="px-4 py-2.5 rounded-md bg-primary text-primary-foreground text-xs font-semibold inline-flex items-center gap-2 shrink-0"
        >
          <Download className="h-4 w-4" />
          <span>Export Backup Snapshot (.json)</span>
        </button>
      </div>

      {monitoring && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div className="rounded-md border border-border bg-card p-4">
            <p className="text-xs font-mono uppercase text-muted-foreground">Service Status</p>
            <p className="mt-1 text-lg font-display font-bold text-emerald-600 dark:text-emerald-400">
              {monitoring.serviceHealth.status}
            </p>
            <p className="text-xs text-muted-foreground font-mono tabular-nums">
              Uptime: {monitoring.serviceHealth.uptimeSeconds}s
            </p>
          </div>
          <div className="rounded-md border border-border bg-card p-4">
            <p className="text-xs font-mono uppercase text-muted-foreground">API Throughput</p>
            <p className="mt-1 text-lg font-display font-bold font-mono tabular-nums">
              {monitoring.serviceHealth.totalApiRequests}
            </p>
            <p className="text-xs text-muted-foreground font-mono tabular-nums">
              Error Rate: {monitoring.serviceHealth.errorRatePercent}%
            </p>
          </div>
          <div className="rounded-md border border-border bg-card p-4">
            <p className="text-xs font-mono uppercase text-muted-foreground">Marks Ledger Rows</p>
            <p className="mt-1 text-lg font-display font-bold font-mono tabular-nums">
              {monitoring.recordTotals.marksEntries}
            </p>
            <p className="text-xs text-muted-foreground font-mono">
              {monitoring.recordTotals.examinations} Exams Tracked
            </p>
          </div>
          <div className="rounded-md border border-border bg-card p-4">
            <p className="text-xs font-mono uppercase text-muted-foreground">Memory Footprint</p>
            <p className="mt-1 text-lg font-display font-bold font-mono tabular-nums">
              {monitoring.serviceHealth.memoryUsedMb} MB
            </p>
            <p className="text-xs text-muted-foreground font-mono">Node Process RSS</p>
          </div>
        </div>
      )}

      <div className="rounded-md border border-border bg-card overflow-x-auto">
        <div className="px-5 py-3.5 border-b border-border">
          <h3 className="text-base font-display font-bold">Immutable Security &amp; Examination Audit Log</h3>
        </div>
        <table className="w-full text-xs">
          <thead>
            <tr className="border-b border-border text-left font-mono uppercase text-muted-foreground bg-muted/40">
              <th className="py-2.5 px-4">Timestamp</th>
              <th className="py-2.5 px-4">Actor</th>
              <th className="py-2.5 px-4">Action</th>
              <th className="py-2.5 px-4">Details</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {auditLogs.slice(0, 25).map((log) => (
              <tr key={log.id} className="hover:bg-muted/20">
                <td className="py-2.5 px-4 font-mono tabular-nums whitespace-nowrap text-muted-foreground">
                  {new Date(log.createdAt).toLocaleString()}
                </td>
                <td className="py-2.5 px-4 font-mono">
                  {log.actorEmail || 'system'} ({log.actorRole || 'sys'})
                </td>
                <td className="py-2.5 px-4 font-mono font-semibold">{log.action}</td>
                <td className="py-2.5 px-4 text-muted-foreground">{log.details}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <DocumentationView />
    </div>
  );
}
