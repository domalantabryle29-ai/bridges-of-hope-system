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

export function formatDate(iso?: string): string {
  if (!iso) return '-';
  return parseDate(iso.slice(0, 10)).toLocaleDateString('en-PH', {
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
