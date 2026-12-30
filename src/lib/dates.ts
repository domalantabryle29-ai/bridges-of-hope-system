// Dates are stored as plain "YYYY-MM-DD" strings (local time) to avoid timezone bugs.

const pad = (n: number) => String(n).padStart(2, '0');

export function toISODate(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function today(): string {
  return toISODate(new Date());
}

export function parseDate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function addDays(iso: string, days: number): string {
  const d = parseDate(iso);
  d.setDate(d.getDate() + days);
  return toISODate(d);
}

export function daysBetween(fromIso: string, toIso: string): number {
  const ms = parseDate(toIso).getTime() - parseDate(fromIso).getTime();
  return Math.round(ms / 86_400_000);
}

/** The local calendar date (YYYY-MM-DD) of a stored value. A full timestamp ending in Z is UTC, so it is converted. */
export function localDate(value: string): string {
  return /(Z|[+-]\d\d:?\d\d)$/.test(value) && value.length > 10 ? toISODate(new Date(value)) : value.slice(0, 10);
}

export function formatDate(iso?: string): string {
  if (!iso) return '-';
  return parseDate(localDate(iso)).toLocaleDateString('en-PH', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export function formatTime(isoDateTime?: string | null): string {
  if (!isoDateTime) return '-';
  return new Date(isoDateTime).toLocaleTimeString('en-PH', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

/** "YYYY-MM" of a date. */
export const monthOf = (iso: string) => iso.slice(0, 7);

export function addMonths(month: string, n: number): string {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(y!, m! - 1 + n, 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
}

/** Same day of the month, n months later. Jan 31 + 1 month = Feb 28 (or 29). */
export function addMonthsToDate(iso: string, n: number): string {
  const day = Number(iso.slice(8, 10));
  const month = addMonths(monthOf(iso), n);
  return `${month}-${pad(Math.min(day, daysInMonth(month)))}`;
}

export function daysInMonth(month: string): number {
  const [y, m] = month.split('-').map(Number);
  return new Date(y!, m!, 0).getDate();
}

export const monthLabel = (month: string) =>
  parseDate(`${month}-01`).toLocaleDateString('en-PH', { month: 'long', year: 'numeric' });

export const dayInMonth = (month: string, day: number) => `${month}-${pad(day)}`;

/** Local "YYYY-MM-DDTHH:mm", the format of a datetime-local field. */
export function localNow(): string {
  const d = new Date();
  return `${toISODate(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** "13:30" to "1:30 PM". */
export function clock(hhmm?: string): string {
  if (!hhmm) return '';
  const [h, m] = hhmm.split(':').map(Number);
  return `${((h! + 11) % 12) + 1}:${pad(m ?? 0)} ${h! < 12 ? 'AM' : 'PM'}`;
}
