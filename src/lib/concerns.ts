import type { Track } from '../types';

// Concerns picked at admission. Choosing one also ticks its program track (staff can still untick it).
export const CONCERNS: { label: string; track: Track }[] = [
  { label: 'Alcohol', track: 'substance' },
  { label: 'Methamphetamine (MET)', track: 'substance' },
  { label: 'Marijuana (THC)', track: 'substance' },
  { label: 'MDMA', track: 'substance' },
  { label: 'Cocaine', track: 'substance' },
  { label: 'Opioids', track: 'substance' },
  { label: 'Smoking / vaping', track: 'substance' },
  { label: 'Gambling', track: 'nonSubstance' },
  { label: 'Online gaming', track: 'nonSubstance' },
  { label: 'Depression', track: 'behavioral' },
  { label: 'Anxiety', track: 'behavioral' },
];

export const concernTrack = (label: string): Track | undefined => CONCERNS.find((c) => c.label === label)?.track;

/** The text shown in lists: picked concerns plus anything typed in "other". */
export const concernsText = (concerns: string[], other: string) =>
  [...concerns, ...(other.trim() ? [other.trim()] : [])].join(', ');
