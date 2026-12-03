import React, { useState } from 'react';
import {
  Database,
  Download,
  Edit3,
  Eye,
  FileDown,
  Plus,
  Search,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import api from '../../lib/api';
import StudentProfileModal from './StudentProfileModal';

export interface RosterStudentRow {
  id: number;
  srn: string;
  fullName: string;
  batch: string;
  proctorGroup: string;
  isLateralEntry: boolean;
  guardianName?: string | null;
  guardianPhone?: string | null;
  address?: string | null;
  sem1Sgpa?: number;
  sem2Sgpa?: number;
  sem3Sgpa?: number;
  sem4Sgpa?: number;
  creditsCompleted?: number;
  percentile?: number;
  cgpa: number;
  sgpa: number;
  backlogCount: number;
  resultStatus: string;
  rankInSection: number | null;
  academicStanding: string;
}

export default function StudentRosterManager({
  students,
  departmentId = 1,
  courseId = 1,
  onRefresh,
  onOpenCloudDb,
}: {
  students: RosterStudentRow[];
  departmentId?: number;
  courseId?: number;
  onRefresh: () => void;
  onOpenCloudDb?: () => void;
}) {
  const [studentQuery, setStudentQuery] = useState('');
  const [batchFilter, setBatchFilter] = useState<'ALL' | 'B1' | 'B2'>('ALL');

  const [inspectStudentId, setInspectStudentId] = useState<number | null>(null);
  const [showAddStudent, setShowAddStudent] = useState(false);
  const [editingStudent, setEditingStudent] = useState<RosterStudentRow | null>(null);
  const [deletingStudent, setDeletingStudent] = useState<RosterStudentRow | null>(null);

  const [newStu, setNewStu] = useState({
    srn: '',
    fullName: '',
    batch: 'B1' as 'B1' | 'B2',
    proctorGroup: 'P1' as 'P1' | 'P2',
    isLateralEntry: false,
    guardianName: '',
    guardianPhone: '',
    sem1Sgpa: '8.3',
    sem2Sgpa: '8.4',
    sem3Sgpa: '8.5',
    sem4Sgpa: '8.6',
  });

  const [editForm, setEditForm] = useState({
    fullName: '',
    batch: 'B1' as 'B1' | 'B2',
    proctorGroup: 'P1' as 'P1' | 'P2',
    guardianName: '',
    guardianPhone: '',
    address: '',
    sem1Sgpa: '8.3',
    sem2Sgpa: '8.4',
    sem3Sgpa: '8.5',
    sem4Sgpa: '8.6',
    academicStanding: 'Good Standing',
  });

  const [syncReport, setSyncReport] = useState<{
    createdCount: number;
    updatedCount: number;
    skippedCount: number;
    errors: Array<{ row: number; srn: string; message: string }>;
  } | null>(null);

  const filteredStudents = students.filter((s) => {
    const matchesBatch = batchFilter === 'ALL' || s.batch === batchFilter;
    const q = studentQuery.trim().toLowerCase();
    const matchesQuery = !q || s.srn.toLowerCase().includes(q) || s.fullName.toLowerCase().includes(q);
    return matchesBatch && matchesQuery;
  });

  const handleDownloadPdf = async (studentId: number, srn: string) => {
    try {
      const res = await api.get(`/results/student/${studentId}/pdf`, { responseType: 'blob' });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = `CloudCampus_${srn}_Sem5_Marksheet.pdf`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success(`Downloaded PDF for ${srn}.`);
    } catch {
      toast.error('Failed to download PDF marksheet.');
    }
  };

  const handleAddStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/academic/students', {
        srn: newStu.srn,
        fullName: newStu.fullName,
        batch: newStu.batch,
        proctorGroup: newStu.proctorGroup,
        isLateralEntry: newStu.isLateralEntry,
        guardianName: newStu.guardianName || undefined,
        guardianPhone: newStu.guardianPhone || undefined,
        sem1Sgpa: Number(newStu.sem1Sgpa),
        sem2Sgpa: Number(newStu.sem2Sgpa),
        sem3Sgpa: Number(newStu.sem3Sgpa),
        sem4Sgpa: Number(newStu.sem4Sgpa),
        departmentId,
        courseId,
      });
      toast.success(`Enrolled ${newStu.srn.toUpperCase()} & synced to Cloud SQL!`);
      setShowAddStudent(false);
      setNewStu({
        srn: '',
        fullName: '',
        batch: 'B1',
        proctorGroup: 'P1',
        isLateralEntry: false,
        guardianName: '',
        guardianPhone: '',
        sem1Sgpa: '8.3',
        sem2Sgpa: '8.4',
        sem3Sgpa: '8.5',
        sem4Sgpa: '8.6',
      });
      onRefresh();
    } catch (err: unknown) {
      toast.error((err as { response?: { data?: { error?: string } } })?.response?.data?.error || 'Registration failed.');
    }
  };

  const openEdit = (stu: RosterStudentRow) => {
    setEditingStudent(stu);
    setEditForm({
      fullName: stu.fullName,
      batch: stu.batch === 'B2' ? 'B2' : 'B1',
      proctorGroup: stu.proctorGroup === 'P2' ? 'P2' : 'P1',
      guardianName: stu.guardianName ?? '',
      guardianPhone: stu.guardianPhone ?? '',
      address: stu.address ?? 'Bengaluru, Karnataka',
      sem1Sgpa: String(stu.sem1Sgpa ?? 8.2),
      sem2Sgpa: String(stu.sem2Sgpa ?? 8.3),
      sem3Sgpa: String(stu.sem3Sgpa ?? 8.4),
      sem4Sgpa: String(stu.sem4Sgpa ?? 8.5),
      academicStanding: stu.academicStanding || 'Good Standing',
    });
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingStudent) return;
    try {
      await api.patch(`/academic/students/${editingStudent.id}`, {
        fullName: editForm.fullName,
        batch: editForm.batch,
        proctorGroup: editForm.proctorGroup,
        guardianName: editForm.guardianName || null,
        guardianPhone: editForm.guardianPhone || null,
        address: editForm.address || null,
        sem1Sgpa: Number(editForm.sem1Sgpa),
        sem2Sgpa: Number(editForm.sem2Sgpa),
        sem3Sgpa: Number(editForm.sem3Sgpa),
        sem4Sgpa: Number(editForm.sem4Sgpa),
        academicStanding: editForm.academicStanding,
      });
      toast.success(`Updated ${editingStudent.srn} in Cloud SQL.`);
      setEditingStudent(null);
      onRefresh();
    } catch (err: unknown) {
      toast.error((err as { response?: { data?: { error?: string } } })?.response?.data?.error || 'Update failed.');
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingStudent) return;
    try {
      await api.delete(`/academic/students/${deletingStudent.id}`);
      toast.success(`Deleted ${deletingStudent.srn} from Cloud SQL.`);
      setDeletingStudent(null);
      onRefresh();
    } catch (err: unknown) {
      toast.error((err as { response?: { data?: { error?: string } } })?.response?.data?.error || 'Delete failed.');
    }
  };

  const handleDownloadTemplate = async () => {
    try {
      const res = await api.get('/academic/students/template?format=csv', { responseType: 'blob' });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'CloudCampus_5CSE24_Students_Template.csv';
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      toast.error('Failed to download student CSV template.');
    }
  };

  const handleRosterUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const { data } = await api.post('/academic/students/import', {
          fileBase64: String(reader.result || ''),
        });
        setSyncReport(data);
        toast.success(`Cloud SQL Roster Sync: ${data.createdCount} added, ${data.updatedCount} updated.`);
        onRefresh();
      } catch (err: unknown) {
        toast.error((err as { response?: { data?: { error?: string } } })?.response?.data?.error || 'Roster sync failed.');
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  return (
    <div className="space-y-4">
      <div className="rounded-md border border-border bg-card p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="h-4 w-4 text-muted-foreground absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Search 5CSE24 by SRN (e.g. 24SUUBECS1401) or name..."
            value={studentQuery}
            onChange={(e) => setStudentQuery(e.target.value)}
            className="w-full rounded-md border border-input bg-background pl-9 pr-3 py-2 text-sm"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center rounded-md border border-border p-0.5 text-xs">
            {(['ALL', 'B1', 'B2'] as const).map((b) => (
              <button
                key={b}
                type="button"
                onClick={() => setBatchFilter(b)}
                className={`px-2.5 py-1.5 rounded font-mono ${batchFilter === b ? 'bg-primary text-primary-foreground' : ''}`}
              >
                {b}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleDownloadTemplate}
            className="px-3 py-2 rounded-md border border-border text-xs font-medium hover:bg-muted inline-flex items-center gap-1.5"
          >
            <Download className="h-3.5 w-3.5" />
            <span>CSV Template</span>
          </button>

          <label className="px-3 py-2 rounded-md border border-border text-xs font-medium hover:bg-muted cursor-pointer inline-flex items-center gap-1.5">
            <UploadCloud className="h-3.5 w-3.5" />
            <span>Bulk CSV/XLSX Sync</span>
            <input type="file" accept=".csv,.xlsx,.xls" onChange={handleRosterUpload} className="hidden" />
          </label>

          {onOpenCloudDb && (
            <button
              type="button"
              onClick={onOpenCloudDb}
              className="px-3 py-2 rounded-md border border-primary text-primary text-xs font-semibold hover:bg-primary/10 inline-flex items-center gap-1.5"
            >
              <Database className="h-3.5 w-3.5" />
              <span>View in Cloud DB</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowAddStudent(true)}
            className="px-3.5 py-2 rounded-md bg-primary text-primary-foreground text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Student</span>
          </button>
        </div>
      </div>

      {syncReport && (
        <div className="p-3.5 rounded-md border border-border bg-muted/30 text-xs space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="font-semibold">
              Cloud SQL Roster Sync Result: {syncReport.createdCount} inserted · {syncReport.updatedCount} updated ·{' '}
              {syncReport.skippedCount} skipped
            </span>
            <button type="button" onClick={() => setSyncReport(null)} className="text-muted-foreground hover:text-foreground">
              Dismiss
            </button>
          </div>
          {syncReport.errors.length > 0 && (
            <ul className="list-disc pl-5 text-destructive">
              {syncReport.errors.map((er, idx) => (
                <li key={idx}>
                  Row {er.row} ({er.srn}): {er.message}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <div className="rounded-md border border-border bg-card overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-left text-xs font-mono uppercase text-muted-foreground bg-muted/40">
              <th className="py-3 px-4">SRN</th>
              <th className="py-3 px-4">Student Name</th>
              <th className="py-3 px-4">Batch / Proctor</th>
              <th className="py-3 px-4 text-right">Sem I–IV Avg</th>
              <th className="py-3 px-4 text-right">Sem V SGPA</th>
              <th className="py-3 px-4 text-right">CGPA</th>
              <th className="py-3 px-4 text-right">Percentile</th>
              <th className="py-3 px-4 text-right">Backlogs</th>
              <th className="py-3 px-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {filteredStudents.map((stu) => {
              const priorAvg =
                stu.sem1Sgpa && stu.sem2Sgpa && stu.sem3Sgpa && stu.sem4Sgpa
                  ? ((stu.sem1Sgpa + stu.sem2Sgpa + stu.sem3Sgpa + stu.sem4Sgpa) / 4).toFixed(2)
                  : '—';
              return (
                <tr key={stu.id} className="hover:bg-muted/20">
                  <td className="py-2.5 px-4 font-mono text-xs font-semibold tabular-nums">
                    <button
                      type="button"
                      onClick={() => setInspectStudentId(stu.id)}
                      className="text-primary hover:underline"
                    >
                      {stu.srn}
                    </button>
                  </td>
                  <td className="py-2.5 px-4 font-medium">{stu.fullName}</td>
                  <td className="py-2.5 px-4 font-mono text-xs text-muted-foreground">
                    {stu.batch} · {stu.proctorGroup}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums text-muted-foreground">{priorAvg}</td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums">{stu.sgpa.toFixed(2)}</td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold">
                    {stu.cgpa.toFixed(2)}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums text-xs">
                    {(stu.percentile ?? 0).toFixed(1)}%
                  </td>
                  <td
                    className={`py-2.5 px-4 text-right font-mono tabular-nums font-semibold ${
                      stu.backlogCount > 0 ? 'text-destructive' : 'text-muted-foreground'
                    }`}
                  >
                    {stu.backlogCount}
                  </td>
                  <td className="py-2.5 px-4 text-right">
                    <div className="inline-flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setInspectStudentId(stu.id)}
                        title="Full Sem I-V Profile"
                        className="p-1.5 rounded hover:bg-muted text-foreground"
                      >
                        <Eye className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => openEdit(stu)}
                        title="Edit Student"
                        className="p-1.5 rounded hover:bg-muted text-foreground"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDownloadPdf(stu.id, stu.srn)}
                        title="Download Marksheet PDF"
                        className="p-1.5 rounded hover:bg-muted text-primary"
                      >
                        <FileDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeletingStudent(stu)}
                        title="Delete Student"
                        className="p-1.5 rounded hover:bg-destructive/10 text-destructive"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Add Student Modal */}
      {showAddStudent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
          <div className="w-full max-w-lg rounded-md border border-border bg-card p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h4 className="font-display font-bold">Enroll Student in Cloud SQL (5CSE24)</h4>
              <button type="button" onClick={() => setShowAddStudent(false)}>
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleAddStudent} className="space-y-3">
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-mono text-muted-foreground mb-1">Canonical SRN</label>
                  <input
                    type="text"
                    placeholder="24SUUBECS1450"
                    value={newStu.srn}
                    onChange={(e) => setNewStu((p) => ({ ...p, srn: e.target.value }))}
                    required
                    className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm font-mono uppercase"
                  />
                </div>
                <div>
                  <label className="block text-xs font-mono text-muted-foreground mb-1">Full Name</label>
                  <input
                    type="text"
                    placeholder="AARAV SHARMA"
                    value={newStu.fullName}
                    onChange={(e) => setNewStu((p) => ({ ...p, fullName: e.target.value }))}
                    required
                    className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <select
                  value={newStu.batch}
                  onChange={(e) => setNewStu((p) => ({ ...p, batch: e.target.value as 'B1' | 'B2' }))}
                  className="rounded-md border border-input bg-background px-3 py-2 text-sm font-mono"
                >
                  <option value="B1">Batch B1</option>
                  <option value="B2">Batch B2</option>
                </select>
                <select
                  value={newStu.proctorGroup}
                  onChange={(e) => setNewStu((p) => ({ ...p, proctorGroup: e.target.value as 'P1' | 'P2' }))}
                  className="rounded-md border border-input bg-background px-3 py-2 text-sm font-mono"
                >
                  <option value="P1">Proctor P1</option>
                  <option value="P2">Proctor P2</option>
                </select>
                <label className="flex items-center gap-2 px-3 py-2 rounded-md border border-input text-xs">
                  <input
                    type="checkbox"
                    checked={newStu.isLateralEntry}
                    onChange={(e) => setNewStu((p) => ({ ...p, isLateralEntry: e.target.checked }))}
                  />
                  <span>Lateral Entry</span>
                </label>
              </div>

              <div className="grid grid-cols-4 gap-2">
                {(['sem1Sgpa', 'sem2Sgpa', 'sem3Sgpa', 'sem4Sgpa'] as const).map((field, idx) => (
                  <div key={field}>
                    <label className="block text-[11px] font-mono text-muted-foreground mb-1">Sem {idx + 1} SGPA</label>
                    <input
                      type="number"
                      step="0.01"
                      min={0}
                      max={10}
                      value={newStu[field]}
                      onChange={(e) => setNewStu((p) => ({ ...p, [field]: e.target.value }))}
                      className="w-full rounded border border-input bg-background px-2 py-1.5 text-xs font-mono"
                    />
                  </div>
                ))}
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  placeholder="Guardian Name"
                  value={newStu.guardianName}
                  onChange={(e) => setNewStu((p) => ({ ...p, guardianName: e.target.value }))}
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-xs"
                />
                <input
                  type="text"
                  placeholder="Guardian Phone"
                  value={newStu.guardianPhone}
                  onChange={(e) => setNewStu((p) => ({ ...p, guardianPhone: e.target.value }))}
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-xs font-mono"
                />
              </div>

              <button
                type="submit"
                className="w-full py-2.5 rounded-md bg-primary text-primary-foreground text-sm font-semibold"
              >
                Insert Student into Cloud SQL
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Edit Student Modal */}
      {editingStudent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
          <div className="w-full max-w-lg rounded-md border border-border bg-card p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h4 className="font-display font-bold font-mono">Edit {editingStudent.srn}</h4>
              <button type="button" onClick={() => setEditingStudent(null)}>
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSaveEdit} className="space-y-3">
              <div>
                <label className="block text-xs font-mono text-muted-foreground mb-1">Full Name</label>
                <input
                  type="text"
                  value={editForm.fullName}
                  onChange={(e) => setEditForm((p) => ({ ...p, fullName: e.target.value }))}
                  required
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-3 gap-3">
                <select
                  value={editForm.batch}
                  onChange={(e) => setEditForm((p) => ({ ...p, batch: e.target.value as 'B1' | 'B2' }))}
                  className="rounded-md border border-input bg-background px-3 py-2 text-xs font-mono"
                >
                  <option value="B1">Batch B1</option>
                  <option value="B2">Batch B2</option>
                </select>
                <select
                  value={editForm.proctorGroup}
                  onChange={(e) => setEditForm((p) => ({ ...p, proctorGroup: e.target.value as 'P1' | 'P2' }))}
                  className="rounded-md border border-input bg-background px-3 py-2 text-xs font-mono"
                >
                  <option value="P1">Proctor P1</option>
                  <option value="P2">Proctor P2</option>
                </select>
                <input
                  type="text"
                  value={editForm.academicStanding}
                  onChange={(e) => setEditForm((p) => ({ ...p, academicStanding: e.target.value }))}
                  className="rounded-md border border-input bg-background px-3 py-2 text-xs"
                />
              </div>
              <div className="grid grid-cols-4 gap-2">
                {(['sem1Sgpa', 'sem2Sgpa', 'sem3Sgpa', 'sem4Sgpa'] as const).map((field, idx) => (
                  <div key={field}>
                    <label className="block text-[11px] font-mono text-muted-foreground mb-1">Sem {idx + 1} SGPA</label>
                    <input
                      type="number"
                      step="0.01"
                      min={0}
                      max={10}
                      value={editForm[field]}
                      onChange={(e) => setEditForm((p) => ({ ...p, [field]: e.target.value }))}
                      className="w-full rounded border border-input bg-background px-2 py-1.5 text-xs font-mono"
                    />
                  </div>
                ))}
              </div>
              <div className="grid sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  placeholder="Guardian Name"
                  value={editForm.guardianName}
                  onChange={(e) => setEditForm((p) => ({ ...p, guardianName: e.target.value }))}
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-xs"
                />
                <input
                  type="text"
                  placeholder="Guardian Phone"
                  value={editForm.guardianPhone}
                  onChange={(e) => setEditForm((p) => ({ ...p, guardianPhone: e.target.value }))}
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-xs font-mono"
                />
              </div>
              <button
                type="submit"
                className="w-full py-2.5 rounded-md bg-primary text-primary-foreground text-sm font-semibold"
              >
                Save Changes to Cloud SQL
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deletingStudent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
          <div className="w-full max-w-md rounded-md border border-border bg-card p-6 space-y-4">
            <h4 className="font-display font-bold text-destructive">Confirm Cloud SQL Student Deletion</h4>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Remove <span className="font-mono font-semibold text-foreground">{deletingStudent.srn}</span> (
              {deletingStudent.fullName}) and its dependent marks, results, and enrollments? This action will be
              recorded in the Cloud Database live change stream.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeletingStudent(null)}
                className="px-4 py-2 rounded-md border border-border text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="px-4 py-2 rounded-md bg-destructive text-destructive-foreground text-xs font-semibold"
              >
                Delete Record
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Full Student Academic Profile Modal */}
      {inspectStudentId !== null && (
        <StudentProfileModal studentId={inspectStudentId} onClose={() => setInspectStudentId(null)} />
      )}
    </div>
  );
}
