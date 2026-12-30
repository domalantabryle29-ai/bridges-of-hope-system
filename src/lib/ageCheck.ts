import { parseDate, today } from './dates';

export const MIN_AGE = 16;
export const MAX_AGE = 60;
export const ADULT_AGE = 18;

/** Age in whole years on a given date (YYYY-MM-DD). Null when the birth date is missing or in the future. */
export function ageOn(birthDate: string | undefined, on: string = today()): number | null {
  if (!birthDate) return null;
  const b = parseDate(birthDate);
  const d = parseDate(on);
  if (Number.isNaN(b.getTime()) || b > d) return null;
  let age = d.getFullYear() - b.getFullYear();
  if (d.getMonth() < b.getMonth() || (d.getMonth() === b.getMonth() && d.getDate() < b.getDate())) age -= 1;
  return age;
}

export interface AgeInfo {
  age: number | null;
  outOfRange: boolean;
  needsConsent: boolean;
}

export function ageInfo(birthDate: string | undefined, admissionDate: string): AgeInfo {
  const age = ageOn(birthDate, admissionDate);
  return {
    age,
    outOfRange: age !== null && (age < MIN_AGE || age > MAX_AGE),
    needsConsent: age !== null && age < ADULT_AGE,
  };
}

export interface AgeFields {
  birthDate: string;
  admissionDate: string;
  consent?: { name: string; confirmed: boolean };
  exception?: boolean;
}

/** Returns a message when the admission cannot be saved yet, or an empty string. */
export function validateAge(v: AgeFields, opts: { isAdmin: boolean; requireBirth: boolean }): string {
  if (!v.birthDate) return opts.requireBirth ? 'Enter the birth date. The admission age must be checked (16 to 60).' : '';
  const info = ageInfo(v.birthDate, v.admissionDate);
  if (info.age === null) return 'The birth date looks wrong. Please check it.';
  if (info.outOfRange) {
    if (!opts.isAdmin) {
      return `The age (${info.age}) is outside the allowed range of ${MIN_AGE} to ${MAX_AGE}. Only an administrator can approve an exception.`;
    }
    if (!v.exception) return `The age (${info.age}) is outside ${MIN_AGE} to ${MAX_AGE}. Tick the box to approve this exception, or fix the birth date.`;
  }
  if (info.needsConsent) {
    if (!(v.consent?.name ?? '').trim()) return 'The resident is under 18. Enter the name of the parent or guardian who gave consent.';
    if (!v.consent?.confirmed) return 'The resident is under 18. Confirm that the parent or guardian gave written consent.';
  }
  return '';
}
