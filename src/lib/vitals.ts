import type { VitalDay } from '../types';

/** Lowest and highest value still counted as normal. */
export interface VitalLimits {
  tempLow: number;
  tempHigh: number;
  rrLow: number;
  rrHigh: number;
  prLow: number;
  prHigh: number;
  sysLow: number;
  sysHigh: number;
  diaLow: number;
  diaHigh: number;
  spo2Low: number;
  bsLow: number;
  bsHigh: number;
  bmiLow: number;
  bmiHigh: number;
  /** Set when a nurse or administrator confirmed the numbers. */
  confirmedBy: string;
}

// Common adult reference values, used only until the center's nurse confirms its own limits.
export const DEFAULT_LIMITS: VitalLimits = {
  tempLow: 36,
  tempHigh: 37.5,
  rrLow: 12,
  rrHigh: 20,
  prLow: 60,
  prHigh: 100,
  sysLow: 90,
  sysHigh: 139,
  diaLow: 60,
  diaHigh: 89,
  spo2Low: 95,
  bsLow: 70,
  bsHigh: 140,
  bmiLow: 18.5,
  bmiHigh: 30,
  confirmedBy: '',
};

export type Flag = 'high' | 'low' | 'bad' | '';
export type VitalField = Exclude<keyof VitalDay, 'by' | 'at'>;

/** Rows in the order of the paper monitoring sheet. */
export const VITAL_ROWS: { key: VitalField; group: string; slot?: string; unit: string; hint: string }[] = [
  { key: 'temp', group: 'Temperature', unit: '°C', hint: '36.5' },
  { key: 'rr', group: 'Respiratory rate', unit: '/min', hint: '18' },
  { key: 'pr', group: 'Pulse rate', unit: '/min', hint: '80' },
  { key: 'bpAm', group: 'Blood pressure', slot: 'AM', unit: 'mmHg', hint: '120/80' },
  { key: 'bpHs', group: 'Blood pressure', slot: 'HS', unit: 'mmHg', hint: '120/80' },
  { key: 'spo2', group: 'Oxygen (SpO2)', unit: '%', hint: '98' },
  { key: 'weight', group: 'Weight', unit: 'kg', hint: '65' },
  { key: 'bsAm', group: 'Blood sugar', slot: 'AM', unit: 'mg/dL', hint: '95' },
  { key: 'bsPm', group: 'Blood sugar', slot: 'PM', unit: 'mg/dL', hint: '110' },
  { key: 'bsHs', group: 'Blood sugar', slot: 'HS', unit: 'mg/dL', hint: '110' },
];

export const rowLabel = (r: { group: string; slot?: string }) => (r.slot ? `${r.group} ${r.slot}` : r.group);

const num = (v: string) => (/^\d+(\.\d+)?$/.test(v.trim()) ? Number(v) : null);
const range = (v: number | null, low: number, high: number): Flag => (v === null ? 'bad' : v < low ? 'low' : v > high ? 'high' : '');

/** Is a value high, low, unreadable ("bad") or fine ("")? Weight alone is never flagged. */
export function flagOf(key: VitalField | 'bp' | 'bs' | 'bmi', value: string | undefined, l: VitalLimits): Flag {
  const v = (value ?? '').trim();
  if (!v) return '';
  switch (key) {
    case 'temp':
      return range(num(v), l.tempLow, l.tempHigh);
    case 'rr':
      return range(num(v), l.rrLow, l.rrHigh);
    case 'pr':
      return range(num(v), l.prLow, l.prHigh);
    case 'spo2':
      return range(num(v), l.spo2Low, 100);
    case 'bmi':
      return range(num(v), l.bmiLow, l.bmiHigh);
    case 'bs':
    case 'bsAm':
    case 'bsPm':
    case 'bsHs':
      return range(num(v), l.bsLow, l.bsHigh);
    case 'bp':
    case 'bpAm':
    case 'bpHs': {
      const m = v.match(/^(\d{2,3})\s*\/\s*(\d{2,3})$/);
      if (!m) return 'bad';
      const sys = range(Number(m[1]), l.sysLow, l.sysHigh);
      const dia = range(Number(m[2]), l.diaLow, l.diaHigh);
      return sys === 'high' || dia === 'high' ? 'high' : sys || dia;
    }
    case 'weight':
      return num(v) === null ? 'bad' : '';
    default:
      return '';
  }
}

/** Catches typing slips such as 365 for 36.5. Returns a message, or an empty string. */
export function impossible(key: VitalField, value: string | undefined): string {
  const v = (value ?? '').trim();
  if (!v) return '';
  const n = num(v);
  if (key === 'bpAm' || key === 'bpHs') {
    const m = v.match(/^(\d{2,3})\s*\/\s*(\d{2,3})$/);
    if (!m) return 'Write it as 120/80';
    return Number(m[1]) > Number(m[2]) && Number(m[1]) <= 300 ? '' : 'Check the two numbers';
  }
  if (n === null) return 'Numbers only';
  const bounds: Partial<Record<VitalField, [number, number]>> = {
    temp: [30, 45],
    rr: [4, 80],
    pr: [20, 250],
    spo2: [40, 100],
    weight: [20, 350],
    bsAm: [20, 800],
    bsPm: [20, 800],
    bsHs: [20, 800],
  };
  const b = bounds[key];
  return b && (n < b[0] || n > b[1]) ? `Check this value (${b[0]} to ${b[1]})` : '';
}

export const FLAG_WORD: Record<Flag, string> = { high: 'High', low: 'Low', bad: 'Check', '': '' };
