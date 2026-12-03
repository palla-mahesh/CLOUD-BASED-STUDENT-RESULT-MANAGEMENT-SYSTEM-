import { useEffect, useState } from 'react';
import { Cloud, Cpu, Database, FileDown, HardDrive, Lock, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import api from '../../lib/api';

interface VaultArtifact {
  id: number;
  studentId: number;
  srn: string;
  studentName: string;
  semesterName: string;
  fileName: string;
  storagePath: string;
  checksumSha256: string;
  fileSizeBytes: number;
  generatedAt: string;
}

interface TopologyNode {
  id: string;
  label: string;
  tier: string;
  region: string;
  icon: typeof Cloud;
  summary: string;
  metrics: Array<{ label: string; value: string }>;
  controls: string[];
}

const TOPOLOGY_NODES: TopologyNode[] = [
  {
    id: 'spa',
    label: 'Cloud CDN & React Client SPA',
    tier: 'Edge Presentation Layer',
    region: 'Global HTTPS Edge',
    icon: Cloud,
    summary:
      'Delivers role-isolated Admin, Faculty, and Student interfaces over TLS with client-side Firebase Authentication tokens.',
    metrics: [
      { label: 'Transport', value: 'HTTPS / TLS 1.3' },
      { label: 'Theme Modes', value: 'Light & Dark Synced' },
      { label: 'Auth Flow', value: 'Bearer Firebase JWT' },
    ],
    controls: [
      'Token attached dynamically via Axios request interceptor',
      'Protected route guards enforce institutional role boundaries',
      'Zero database credentials or secrets shipped to browser bundle',
    ],
  },
  {
    id: 'api',
    label: 'Express Cloud API Gateway',
    tier: 'Stateless Compute Tier',
    region: 'asia-east1 / Cloud Run',
    icon: Cpu,
    summary:
      'Validates Firebase ID tokens, enforces Zod schema bounds on bulk CSV/Excel uploads, and runs credit-weighted GPA computation.',
    metrics: [
      { label: 'Runtime', value: 'Node.js 22 LTS' },
      { label: 'Validation', value: 'Zod Strict Schemas' },
      { label: 'Rate Limit', value: 'Sliding Window Guard' },
    ],
    controls: [
      'Server-side RBAC restricts roster/marks mutations to Admin & Faculty',
      'Published examination results lock against direct score overwrites',
      'Every mutation appends an immutable audit trail event',
    ],
  },
  {
    id: 'cloudsql',
    label: 'Cloud SQL PostgreSQL Cluster',
    tier: 'Relational Persistence Tier',
    region: 'asia-southeast1',
    icon: Database,
    summary:
      'Normalized 21-table PostgreSQL database storing 5CSE24 24SUUBECS student records, Sem I–V academic stats, marks, results, and revaluations.',
    metrics: [
      { label: 'Engine', value: 'PostgreSQL 16' },
      { label: 'ORM Layer', value: 'Drizzle Pooled' },
      { label: 'Schema Tables', value: '21 Normalized Tables' },
    ],
    controls: [
      'Parameterized Drizzle queries prevent SQL injection',
      'Unique composite keys prevent duplicate student marks',
      'One-click JSON institutional disaster recovery snapshots',
    ],
  },
  {
    id: 'vault',
    label: 'Cloud Marksheet Storage Vault',
    tier: 'Artifact Integrity Layer',
    region: 'asia-southeast1 Object Store',
    icon: HardDrive,
    summary:
      'Persists official Semester V PDF grade card metadata with SHA-256 verification digests for instant re-download and tamper checks.',
    metrics: [
      { label: 'Format', value: 'PDF-1.4 Grade Card' },
      { label: 'Digest', value: 'SHA-256 Checksum' },
      { label: 'Retention', value: 'Semester Archive' },
    ],
    controls: [
      'SHA-256 fingerprint generated on every PDF build',
      'Students may only download their own official marksheet PDFs',
      'Download events logged in immutable examination audit stream',
    ],
  },
  {
    id: 'gemini',
    label: 'Gemini 4 Predictive Analytics Engine',
    tier: 'AI Decision Support Tier',
    region: 'Server-Side GenAI API',
    icon: ShieldCheck,
    summary:
      'Analyzes aggregated CIE/SEE performance and attendance gaps server-side to flag at-risk students and recommend study interventions.',
    metrics: [
      { label: 'Model', value: 'gemini-4-hydrogen' },
      { label: 'API Key Scope', value: 'Server-Only Env Secret' },
      { label: 'Output Policy', value: 'Labeled AI Estimates' },
    ],
    controls: [
      'All predictive forecasts explicitly labeled as estimates, never official grades',
      'Prompt and structured JSON responses stored in ai_conversations',
    ],
  },
];

export default function CloudArchitectureVaultView() {
  const [selectedNodeId, setSelectedNodeId] = useState<string>('cloudsql');
  const [artifacts, setArtifacts] = useState<VaultArtifact[]>([]);
  const [loadingVault, setLoadingVault] = useState<boolean>(true);

  const loadVault = async () => {
    setLoadingVault(true);
    try {
      const { data } = await api.get('/system/vault');
      setArtifacts(data.artifacts ?? []);
    } catch {
      toast.error('Failed to load Cloud Marksheet Storage Vault.');
    } finally {
      setLoadingVault(false);
    }
  };

  useEffect(() => {
    loadVault();
  }, []);

  const handleDownloadPdf = async (studentId: number, srn: string) => {
    try {
      const res = await api.get(`/results/student/${studentId}/pdf`, { responseType: 'blob' });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = `CloudCampus_${srn}_Sem5_Marksheet.pdf`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success(`Downloaded verified PDF for ${srn} and archived checksum in Vault.`);
      loadVault();
    } catch {
      toast.error('Failed to generate marksheet PDF.');
    }
  };

  const activeNode = TOPOLOGY_NODES.find((n) => n.id === selectedNodeId) ?? TOPOLOGY_NODES[2];
  const ActiveIcon = activeNode.icon;

  return (
    <div className="space-y-6">
      {/* Interactive Cloud Architecture Topology */}
      <div className="rounded-md border border-border bg-card overflow-hidden">
        <div className="px-5 py-4 border-b border-border flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <p className="text-xs font-mono uppercase tracking-widest text-primary font-semibold">
              Multi-Tier Cloud Architecture
            </p>
            <h2 className="text-lg font-display font-bold mt-0.5">
              Interactive Cloud Infrastructure &amp; Security Topology
            </h2>
          </div>
          <span className="text-xs font-mono text-muted-foreground">
            Click any cloud service node to inspect controls
          </span>
        </div>

        <div className="p-5 grid lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5 space-y-2.5">
            {TOPOLOGY_NODES.map((node, index) => {
              const Icon = node.icon;
              const selected = node.id === selectedNodeId;
              return (
                <button
                  key={node.id}
                  type="button"
                  onClick={() => setSelectedNodeId(node.id)}
                  className={`w-full p-3.5 rounded-md border text-left transition-colors flex items-center justify-between gap-3 ${
                    selected
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'border-border bg-background hover:bg-muted/40'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="text-xs font-mono opacity-75">0{index + 1}</span>
                    <Icon className="h-4 w-4 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold truncate">{node.label}</p>
                      <p className={`text-xs truncate ${selected ? 'text-primary-foreground/80' : 'text-muted-foreground'}`}>
                        {node.tier}
                      </p>
                    </div>
                  </div>
                  <span className="text-[11px] font-mono shrink-0">{node.region}</span>
                </button>
              );
            })}
          </div>

          <div className="lg:col-span-7 space-y-5">
            <div className="rounded-md border border-border overflow-hidden">
              <img
                src="/assets/images/cloud_database_architecture.jpg"
                alt="CloudCampus multi-tier cloud computing infrastructure"
                className="w-full h-48 object-cover"
              />
            </div>

            <div className="p-5 rounded-md border border-border bg-muted/20 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <ActiveIcon className="h-5 w-5 text-primary" />
                  <div>
                    <h3 className="text-base font-display font-bold">{activeNode.label}</h3>
                    <p className="text-xs font-mono text-muted-foreground">
                      {activeNode.tier} · {activeNode.region}
                    </p>
                  </div>
                </div>
                <Lock className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              </div>

              <p className="text-sm text-muted-foreground leading-relaxed">{activeNode.summary}</p>

              <div className="grid sm:grid-cols-3 gap-3">
                {activeNode.metrics.map((m) => (
                  <div key={m.label} className="p-3 rounded border border-border bg-card">
                    <p className="text-[11px] font-mono uppercase text-muted-foreground">{m.label}</p>
                    <p className="mt-1 text-xs font-mono font-semibold">{m.value}</p>
                  </div>
                ))}
              </div>

              <ul className="space-y-1.5 text-xs text-muted-foreground list-disc pl-4">
                {activeNode.controls.map((c) => (
                  <li key={c}>{c}</li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </div>

      {/* Cloud Marksheet Storage Vault */}
      <div className="rounded-md border border-border bg-card overflow-hidden">
        <div className="px-5 py-4 border-b border-border flex items-center justify-between">
          <div>
            <h3 className="text-base font-display font-bold">Cloud Marksheet Storage Vault</h3>
            <p className="text-xs text-muted-foreground mt-0.5">
              SHA-256 verified official grade card PDFs archived in Cloud SQL object metadata.
            </p>
          </div>
          <span className="text-xs font-mono text-muted-foreground tabular-nums">
            {artifacts.length} Stored PDFs
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs font-mono uppercase text-muted-foreground bg-muted/40">
                <th className="py-3 px-4">SRN</th>
                <th className="py-3 px-4">Student</th>
                <th className="py-3 px-4">Artifact File</th>
                <th className="py-3 px-4">SHA-256 Digest</th>
                <th className="py-3 px-4 text-right">Size</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {loadingVault ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-xs text-muted-foreground">
                    Loading Cloud Marksheet Vault...
                  </td>
                </tr>
              ) : artifacts.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-xs text-muted-foreground">
                    No marksheet PDFs archived yet. Generate a PDF from the Cohort Roster to archive it here.
                  </td>
                </tr>
              ) : (
                artifacts.map((art) => (
                  <tr key={art.id} className="hover:bg-muted/20">
                    <td className="py-2.5 px-4 font-mono text-xs font-semibold tabular-nums">{art.srn}</td>
                    <td className="py-2.5 px-4 font-medium text-xs">{art.studentName}</td>
                    <td className="py-2.5 px-4 font-mono text-xs text-muted-foreground">{art.fileName}</td>
                    <td className="py-2.5 px-4 font-mono text-xs tabular-nums text-muted-foreground">
                      {art.checksumSha256.slice(0, 18)}...
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-xs tabular-nums">
                      {(art.fileSizeBytes / 1024).toFixed(1)} KB
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => handleDownloadPdf(art.studentId, art.srn)}
                        className="inline-flex items-center gap-1 text-xs text-primary hover:underline font-medium"
                      >
                        <FileDown className="h-3.5 w-3.5" />
                        <span>Download</span>
                      </button>
                    </td>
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
