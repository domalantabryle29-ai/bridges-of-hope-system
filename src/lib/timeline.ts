import type { Milestone, Track } from '../types';
import { addDays } from './dates';

// PLACEHOLDER template (feature 3). The client said treatment plans are "very dynamic",
// so these day offsets are only a starting point. Replace them with the center's real
// milestones after the client confirms them.
interface Template {
  title: string;
  day: number;
}

const COMMON: Template[] = [
  { title: 'Intake interview completed', day: 3 },
  { title: 'Psychiatric evaluation', day: 14 },
  { title: 'Psychological tests', day: 21 },
  { title: 'Social case study', day: 30 },
  { title: 'Behavioral / program assessment', day: 45 },
  { title: 'Treatment plan drafted', day: 60 },
  { title: '3-month evaluation', day: 90 },
];

const BY_TRACK: Record<Track, Template[]> = {
  substance: [{ title: 'Medical clearance / detox review', day: 7 }],
  nonSubstance: [{ title: 'Behavior baseline (gaming / gambling habits)', day: 10 }],
  behavioral: [{ title: 'Mental health screening', day: 10 }],
};

export function buildMilestones(track: Track, admissionDate: string): Milestone[] {
  return [...COMMON, ...BY_TRACK[track]]
    .sort((a, b) => a.day - b.day)
    .map((t, i) => ({
      id: `m${i + 1}`,
      title: t.title,
      dueDate: addDays(admissionDate, t.day),
      done: false,
    }));
}
