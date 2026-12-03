export default function DocumentationView() {
  return (
    <div className="space-y-6">
      <div className="rounded-md border border-border bg-card p-6 space-y-2">
        <p className="text-xs font-mono uppercase tracking-widest text-primary font-semibold">
          System Architecture &amp; Technical Documentation
        </p>
        <h2 className="text-xl font-display font-bold">CloudCampus Result Management Engineering Specification</h2>
        <p className="text-sm text-muted-foreground leading-relaxed">
          Reference overview covering relational database normalization, examination publish-lock data flow, API surface,
          role-based access controls, and cloud deployment readiness.
        </p>
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        <div className="rounded-md border border-border bg-card p-5 space-y-3">
          <h3 className="text-base font-display font-bold">01. Data Flow &amp; Examination State Machine</h3>
          <pre className="p-4 rounded border border-border bg-muted/40 text-xs font-mono overflow-x-auto leading-relaxed">
{`[Faculty CSV/Excel Upload]
        │
        ▼ (Bounds & Duplicate SRN Validation)
[Draft Marks in Cloud SQL] ──▶ [Faculty Submit] ──▶ [Controller Approve & Publish]
                                                             │
                                     ┌───────────────────────┴───────────────────────┐
                                     ▼                                               ▼
                          [Marks Locked Immutable]                     [Student PDF + Notifications]
                                     │
                                     ▼ (Optional Appeal)
                        [Student Revaluation Request] ──▶ [Faculty Verify] ──▶ [Admin Correction]`}
          </pre>
        </div>

        <div className="rounded-md border border-border bg-card p-5 space-y-3">
          <h3 className="text-base font-display font-bold">02. Normalized Relational Tables (Cloud SQL PostgreSQL)</h3>
          <div className="grid grid-cols-2 gap-2 text-xs font-mono">
            {[
              'users (Firebase UID)',
              'departments',
              'academic_years',
              'courses',
              'semesters (5CSE24)',
              'students (59 SRNs)',
              'faculty (17 Staff)',
              'subjects (14 Courses)',
              'faculty_allocations',
              'enrollments',
              'timetable_slots',
              'examinations',
              'marks (CIE + SEE)',
              'results (SGPA / CGPA)',
              'revaluation_requests',
              'audit_logs & notifications',
            ].map((tbl) => (
              <div key={tbl} className="px-2.5 py-2 rounded border border-border bg-muted/30">
                {tbl}
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-md border border-border bg-card p-5 space-y-3">
          <h3 className="text-base font-display font-bold">03. Security &amp; Integrity Controls</h3>
          <ul className="space-y-2 text-sm text-muted-foreground list-disc pl-5">
            <li>Firebase Authentication Google Sign-In verified server-side via Firebase Admin SDK on every request.</li>
            <li>Role-Based Access Control (RBAC) separating Admin Controller, Faculty, and Student privileges.</li>
            <li>Unique DB constraints on `(student_id, examination_id)` prevent duplicate marks insertion.</li>
            <li>Published marks reject direct mutations; corrections require an audited Revaluation approval.</li>
            <li>Zod request schema validation and sliding-window rate limiting on API endpoints.</li>
          </ul>
        </div>

        <div className="rounded-md border border-border bg-card p-5 space-y-3">
          <h3 className="text-base font-display font-bold">04. Grading &amp; SGPA/CGPA Formula</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-xs font-mono">
              <thead>
                <tr className="border-b border-border text-left text-muted-foreground">
                  <th className="py-1.5">Grade</th>
                  <th className="py-1.5">Score %</th>
                  <th className="py-1.5">Points</th>
                  <th className="py-1.5">Standing</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                <tr><td className="py-1">O</td><td>90–100</td><td>10</td><td>Outstanding</td></tr>
                <tr><td className="py-1">A+</td><td>80–89.9</td><td>9</td><td>Excellent</td></tr>
                <tr><td className="py-1">A</td><td>70–79.9</td><td>8</td><td>Very Good</td></tr>
                <tr><td className="py-1">B+</td><td>60–69.9</td><td>7</td><td>Good</td></tr>
                <tr><td className="py-1">B / C / P</td><td>40–59.9</td><td>6 / 5 / 4</td><td>Pass (Min SEE 18/50)</td></tr>
                <tr><td className="py-1 text-destructive">F</td><td>&lt; 40 or SEE &lt; 18</td><td>0</td><td>Fail / Backlog</td></tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
