import { useEffect, useState } from 'react';
import { Activity, Database, Eye, RefreshCw, Search, Server } from 'lucide-react';
import { toast } from 'sonner';
import api from '../../lib/api';

interface CloudDbPayload {
  instance: {
    provider: string;
    engine: string;
    region: string;
    orm: string;
    syncStatus: string;
    serverTime: string;
  };
  activeTable: string;
  tableCounts: Record<string, number>;
  columns: string[];
  rows: Array<Record<string, unknown>>;
  changeStream: Array<{
    id: number;
    actorEmail: string | null;
    actorRole: string | null;
    action: string;
    resourceType: string;
    resourceId: string | null;
    details: string | null;
    createdAt: string;
  }>;
}

const TABLE_LABELS: Array<{ id: string; label: string }> = [
  { id: 'students', label: 'students' },
  { id: 'faculty', label: 'faculty' },
  { id: 'marks', label: 'marks' },
  { id: 'results', label: 'results' },
  { id: 'examinations', label: 'examinations' },
  { id: 'revaluation_requests', label: 'revaluation_requests' },
  { id: 'marksheet_files', label: 'marksheet_files' },
  { id: 'audit_logs', label: 'audit_logs' },
];

export default function CloudDatabaseView({
  onInspectStudent,
}: {
  onInspectStudent?: (studentId: number) => void;
}) {
  const [activeTable, setActiveTable] = useState<string>('students');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [autoRefresh, setAutoRefresh] = useState<boolean>(true);
  const [loading, setLoading] = useState<boolean>(true);
  const [payload, setPayload] = useState<CloudDbPayload | null>(null);

  const fetchCloudDb = async (table = activeTable, q = searchQuery) => {
    try {
      const { data } = await api.get('/system/cloud-db', {
        params: { table, q, limit: 75 },
      });
      setPayload(data);
    } catch {
      toast.error('Failed to query live Cloud SQL database view.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCloudDb(activeTable, searchQuery);
  }, [activeTable]);

  useEffect(() => {
    if (!autoRefresh) return;
    const id = window.setInterval(() => {
      fetchCloudDb(activeTable, searchQuery);
    }, 5000);
    return () => window.clearInterval(id);
  }, [autoRefresh, activeTable, searchQuery]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fetchCloudDb(activeTable, searchQuery);
  };

  return (
    <div className="space-y-6">
      {/* Live Cloud SQL Instance Bar */}
      <div className="rounded-md border border-border bg-card p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Database className="h-5 w-5 text-primary" />
            <h2 className="text-lg font-display font-bold">Cloud SQL PostgreSQL Live Explorer &amp; Sync Feed</h2>
          </div>
          <p className="text-xs text-muted-foreground">
            Live read-only view of persisted Cloud SQL tables. Every student insertion, profile edit, deletion, bulk
            CSV/Excel sync, and marks update appears here immediately.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs font-mono">
          <div className="px-3 py-1.5 rounded border border-border bg-muted/40 flex items-center gap-2">
            <Server className="h-3.5 w-3.5 text-primary" />
            <span>
              {payload?.instance.provider ?? 'Google Cloud SQL'} · {payload?.instance.region ?? 'asia-southeast1'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setAutoRefresh((v) => !v)}
            className={`px-3 py-1.5 rounded border text-xs font-mono transition-colors ${
              autoRefresh
                ? 'border-emerald-500/50 text-emerald-600 dark:text-emerald-400 bg-emerald-500/10'
                : 'border-border text-muted-foreground hover:bg-muted'
            }`}
          >
            Auto-Sync (5s): {autoRefresh ? 'ON' : 'OFF'}
          </button>
          <button
            type="button"
            onClick={() => fetchCloudDb(activeTable, searchQuery)}
            className="px-3 py-1.5 rounded bg-primary text-primary-foreground font-semibold inline-flex items-center gap-1.5 hover:opacity-95"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Sync Now</span>
          </button>
        </div>
      </div>

      {/* Table Selector Strip with Live Row Counts */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
        {TABLE_LABELS.map((tbl) => {
          const isSelected = activeTable === tbl.id;
          const cnt = payload?.tableCounts?.[tbl.id] ?? 0;
          return (
            <button
              key={tbl.id}
              type="button"
              onClick={() => setActiveTable(tbl.id)}
              className={`p-3 rounded-md border text-left transition-colors ${
                isSelected
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-border bg-card hover:bg-muted/40'
              }`}
            >
              <p className={`text-[11px] font-mono truncate ${isSelected ? 'text-primary-foreground/80' : 'text-muted-foreground'}`}>
                {tbl.label}
              </p>
              <p className="mt-1 text-lg font-display font-bold font-mono tabular-nums">{cnt}</p>
            </button>
          );
        })}
      </div>

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Live Table Browser */}
        <div className="lg:col-span-8 rounded-md border border-border bg-card overflow-hidden">
          <div className="px-4 py-3.5 border-b border-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-display font-bold font-mono">
                public.{activeTable}
              </h3>
              <p className="text-xs text-muted-foreground tabular-nums">
                Showing {payload?.rows.length ?? 0} synchronized records
                {payload?.instance.serverTime
                  ? ` · Queried ${new Date(payload.instance.serverTime).toLocaleTimeString()}`
                  : ''}
              </p>
            </div>

            <form onSubmit={handleSearchSubmit} className="flex items-center gap-2">
              <div className="relative">
                <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-2.5 top-2.5" />
                <input
                  type="text"
                  placeholder={
                    activeTable === 'faculty'
                      ? 'Filter course code (24BECSE...) or name'
                      : 'Filter SRN (24SUUBECS...) or name'
                  }
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="rounded border border-input bg-background pl-8 pr-3 py-1.5 text-xs w-56"
                />
              </div>
              <button
                type="submit"
                className="px-3 py-1.5 rounded border border-border hover:bg-muted text-xs font-medium"
              >
                Filter
              </button>
            </form>
          </div>

          <div className="overflow-x-auto max-h-[560px]">
            {loading && !payload ? (
              <div className="p-8 text-center text-sm text-muted-foreground">Querying Cloud SQL tables...</div>
            ) : (payload?.rows.length ?? 0) === 0 ? (
              <div className="p-10 text-center text-sm text-muted-foreground">
                No Cloud SQL records match the current filter.
              </div>
            ) : (
              <table className="w-full text-xs">
                <thead className="sticky top-0 z-10 bg-muted/90 backdrop-blur border-b border-border">
                  <tr className="text-left font-mono uppercase text-muted-foreground">
                    {(payload?.columns ?? []).map((col) => (
                      <th key={col} className="py-2.5 px-3 whitespace-nowrap">
                        {col}
                      </th>
                    ))}
                    {activeTable === 'students' && onInspectStudent && (
                      <th className="py-2.5 px-3 text-right">Profile</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {(payload?.rows ?? []).map((row, rIdx) => (
                    <tr key={String(row.id ?? rIdx)} className="hover:bg-muted/25">
                      {(payload?.columns ?? []).map((col) => {
                        const raw = row[col];
                        const formatted =
                          raw === null || raw === undefined
                            ? '—'
                            : typeof raw === 'number'
                              ? Number.isInteger(raw)
                                ? String(raw)
                                : raw.toFixed(2)
                              : col.toLowerCase().includes('at')
                                ? new Date(String(raw)).toLocaleString()
                                : String(raw);
                        return (
                          <td
                            key={col}
                            className={`py-2 px-3 whitespace-nowrap ${
                              col === 'srn' ||
                              col === 'courseCode' ||
                              col === 'id' ||
                              col === 'cgpa' ||
                              col === 'sgpa' ||
                              col.includes('Sgpa')
                                ? 'font-mono tabular-nums font-medium'
                                : 'max-w-[220px] truncate'
                            }`}
                            title={formatted}
                          >
                            {formatted}
                          </td>
                        );
                      })}
                      {activeTable === 'students' && onInspectStudent && (
                        <td className="py-2 px-3 text-right">
                          <button
                            type="button"
                            onClick={() => onInspectStudent(Number(row.id))}
                            className="inline-flex items-center gap-1 text-primary hover:underline font-medium"
                          >
                            <Eye className="h-3 w-3" />
                            <span>Stats</span>
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>

        {/* Live Student & Data Mutation Change Feed */}
        <div className="lg:col-span-4 rounded-md border border-border bg-card overflow-hidden">
          <div className="px-4 py-3.5 border-b border-border flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-primary" />
              <h3 className="text-sm font-display font-bold">Live Cloud Change Stream</h3>
            </div>
            <span className="text-[11px] font-mono text-muted-foreground tabular-nums">
              {payload?.changeStream.length ?? 0} events
            </span>
          </div>

          <div className="divide-y divide-border max-h-[560px] overflow-y-auto">
            {(payload?.changeStream ?? []).map((ev) => {
              const isStudentMutation =
                ev.action.includes('STUDENT') || ev.action.includes('ROSTER') || ev.action.includes('FACULTY');
              return (
                <div key={ev.id} className="p-3.5 space-y-1 hover:bg-muted/20">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`text-[11px] font-mono font-semibold ${
                        isStudentMutation ? 'text-primary' : 'text-foreground'
                      }`}
                    >
                      {ev.action}
                    </span>
                    <span className="text-[11px] font-mono text-muted-foreground tabular-nums">
                      {new Date(ev.createdAt).toLocaleTimeString()}
                    </span>
                  </div>
                  {ev.resourceId && (
                    <p className="text-[11px] font-mono text-muted-foreground">
                      Target: <span className="text-foreground font-semibold">{ev.resourceId}</span>
                    </p>
                  )}
                  <p className="text-xs text-muted-foreground leading-relaxed">{ev.details}</p>
                  <p className="text-[11px] font-mono text-muted-foreground/80 truncate">
                    Actor: {ev.actorEmail || 'system'} ({ev.actorRole || 'sys'})
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
