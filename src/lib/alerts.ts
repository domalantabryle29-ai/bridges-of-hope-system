import { TRACK_LABELS, type AlertItem, type Resident, type StaffUser } from '../types';
import { daysBetween, today } from './dates';

export const DUE_SOON_DAYS = 7;

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

// Feature 4: alerts are calculated from the data whenever the page loads.
// Admin sees everything, a caseholder sees only their own residents,
// other roles only see red-flag residents.
// (Pushing SMS/e-mail before a deadline needs server code such as Cloud Functions.)
export function buildAlerts(residents: Resident[], user: StaffUser): AlertItem[] {
  const now = today();
  const out: AlertItem[] = [];

  for (const r of residents) {
    if (r.status !== 'active') continue;
    const detail = [TRACK_LABELS[r.track].split(' (')[0], r.room].filter(Boolean).join(' · ');

    if (r.redFlag) {
      out.push({
        key: `${r.id}-flag`,
        residentId: r.id,
        residentName: r.fullName,
        detail,
        kind: 'redFlag',
        severity: 'high',
        title: r.redFlagNote || 'Marked as needing attention',
        when: 'Needs attention',
      });
    }

    const sees = user.role === 'admin' || (user.role === 'caseholder' && r.caseholderId === user.uid);
    if (!sees) continue;

    for (const m of r.milestones ?? []) {
      if (m.done) continue;
      const diff = daysBetween(now, m.dueDate);
      if (diff < 0) {
        out.push({
          key: `${r.id}-${m.id}`,
          residentId: r.id,
          residentName: r.fullName,
          detail,
          kind: 'overdue',
          severity: 'high',
          title: m.title,
          when: `${plural(-diff, 'day')} overdue`,
          date: m.dueDate,
        });
      } else if (diff <= DUE_SOON_DAYS) {
        out.push({
          key: `${r.id}-${m.id}`,
          residentId: r.id,
          residentName: r.fullName,
          detail,
          kind: 'dueSoon',
          severity: 'medium',
          title: m.title,
          when: diff === 0 ? 'Due today' : diff === 1 ? 'Due tomorrow' : `Due in ${diff} days`,
          date: m.dueDate,
        });
      }
    }
  }

  const rank = { high: 0, medium: 1 } as const;
  return out.sort((a, b) => rank[a.severity] - rank[b.severity] || (a.date ?? '').localeCompare(b.date ?? ''));
}
