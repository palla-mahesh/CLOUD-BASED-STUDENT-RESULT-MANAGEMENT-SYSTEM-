import { useState } from 'react';

export interface TimetableSlotItem {
  id: number;
  dayOfWeek: string;
  periodNumber: number;
  timeRange: string;
  shortLabel: string;
  facultyName: string | null;
  roomCode: string | null;
  batchGroup: string;
  slotType: string;
}

const DAYS = ['MON', 'TUE', 'WED', 'THUR', 'FRI'] as const;
const PERIODS = [
  { num: 1, label: 'P1 · 9:00–10:00' },
  { num: 2, label: 'P2 · 10:00–11:00' },
  { num: 3, label: 'P3 · 11:15–12:15' },
  { num: 4, label: 'P4 · 12:15–1:15' },
  { num: 5, label: 'P5 · 1:15–2:15' },
  { num: 6, label: 'P6 · 2:15–3:10' },
  { num: 7, label: 'P7 · 3:10–4:05' },
  { num: 8, label: 'P8 · 4:05–5:00' },
];

export default function TimetableGrid({
  slots,
  classAdvisor = 'Preetheshnaatha S R',
}: {
  slots: TimetableSlotItem[];
  classAdvisor?: string;
}) {
  const [batchFilter, setBatchFilter] = useState<'ALL' | 'B1' | 'B2'>('ALL');

  const getSlot = (day: string, period: number) =>
    slots.find((s) => s.dayOfWeek === day && s.periodNumber === period);

  return (
    <div className="space-y-4">
      <div className="rounded-md border border-border bg-card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-display font-bold">Section 5CSE24 · Semester V Weekly Timetable</h3>
          <p className="text-xs text-muted-foreground mt-0.5">
            Class Advisor: <span className="font-medium text-foreground">{classAdvisor}</span> · Tea Break: 11:00–11:15 ·
            Lunch Break: 1:15–2:15
          </p>
        </div>
        <div className="flex items-center gap-1 rounded-md border border-border p-1 bg-background text-xs shrink-0">
          {(['ALL', 'B1', 'B2'] as const).map((b) => (
            <button
              key={b}
              type="button"
              onClick={() => setBatchFilter(b)}
              className={`px-2.5 py-1 rounded font-mono ${
                batchFilter === b ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {b === 'ALL' ? 'Full Section' : `Batch ${b}`}
            </button>
          ))}
        </div>
      </div>

      <div className="rounded-md border border-border bg-card overflow-x-auto">
        <table className="w-full text-xs border-collapse min-w-[920px]">
          <thead>
            <tr className="border-b border-border bg-muted/40 text-left font-mono uppercase text-muted-foreground">
              <th className="py-3 px-3 border-r border-border w-20">Day</th>
              {PERIODS.map((p) => (
                <th key={p.num} className="py-3 px-2.5 border-r border-border last:border-r-0">
                  {p.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {DAYS.map((day) => (
              <tr key={day} className="hover:bg-muted/20">
                <td className="py-3 px-3 font-mono font-bold border-r border-border bg-muted/20">{day}</td>
                {PERIODS.map((p) => {
                  const slot = getSlot(day, p.num);
                  if (!slot) {
                    return (
                      <td key={p.num} className="py-3 px-2.5 border-r border-border last:border-r-0 text-muted-foreground/50">
                        —
                      </td>
                    );
                  }
                  if (slot.slotType === 'break') {
                    return (
                      <td
                        key={p.num}
                        className="py-3 px-2.5 border-r border-border last:border-r-0 bg-muted/30 text-center font-medium text-muted-foreground"
                      >
                        Lunch
                      </td>
                    );
                  }
                  const dimmed =
                    batchFilter !== 'ALL' &&
                    slot.batchGroup !== 'ALL' &&
                    !slot.batchGroup.includes(batchFilter);
                  return (
                    <td
                      key={p.num}
                      className={`py-2.5 px-2.5 border-r border-border last:border-r-0 align-top ${
                        dimmed ? 'opacity-35' : ''
                      }`}
                    >
                      <p className="font-mono font-semibold text-foreground">{slot.shortLabel}</p>
                      {slot.roomCode && (
                        <p className="text-[11px] font-mono text-primary mt-0.5">{slot.roomCode}</p>
                      )}
                      {slot.facultyName && (
                        <p className="text-[11px] text-muted-foreground mt-0.5 leading-snug">{slot.facultyName}</p>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
