import type { MedMark, MedRow } from '../types';

export const MARKS: { v: MedMark; short: string; label: string }[] = [
  { v: 'G', short: '✓', label: 'Given' },
  { v: 'R', short: 'R', label: 'Refused' },
  { v: 'NS', short: 'NS', label: 'No stock' },
  { v: 'H', short: 'H', label: 'On hold' },
];
export const markShort = (v?: MedMark) => MARKS.find((m) => m.v === v)?.short ?? '';
export const sortedRows = (rows?: Record<string, MedRow>) => Object.values(rows ?? {}).sort((a, b) => a.order - b.order);
