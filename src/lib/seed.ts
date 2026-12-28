import { addDoc, collection } from 'firebase/firestore';
import { db } from '../firebase';
import type { Resident, StaffUser, Track } from '../types';
import { addDays, today } from './dates';
import { buildMilestones } from './timeline';

// Fictional sample residents for demos. The client cannot share real files.
const SAMPLES: { name: string; track: Track; addiction: string; daysAgo: number; sex: string; flag?: string }[] = [
  { name: 'Juan Dela Cruz (sample)', track: 'substance', addiction: 'Alcohol', daysAgo: 100, sex: 'Male' },
  { name: 'Mario Santos (sample)', track: 'substance', addiction: 'Methamphetamine', daysAgo: 40, sex: 'Male', flag: 'Missed two group sessions' },
  { name: 'Paolo Reyes (sample)', track: 'nonSubstance', addiction: 'Online gaming', daysAgo: 25, sex: 'Male' },
  { name: 'Ana Villanueva (sample)', track: 'nonSubstance', addiction: 'Gambling', daysAgo: 12, sex: 'Female' },
  { name: 'Liza Ramos (sample)', track: 'behavioral', addiction: 'Anxiety and alcohol use', daysAgo: 60, sex: 'Female' },
  { name: 'Carlo Mendoza (sample)', track: 'behavioral', addiction: 'Depression', daysAgo: 5, sex: 'Male' },
];

export async function seedResidents(user: StaffUser): Promise<void> {
  const now = today();
  for (const s of SAMPLES) {
    const admissionDate = addDays(now, -s.daysAgo);
    const milestones = buildMilestones(s.track, admissionDate).map((m) =>
      // pretend the earliest milestones were already done
      m.dueDate < addDays(now, -20) ? { ...m, done: true, doneAt: m.dueDate } : m,
    );
    const resident: Omit<Resident, 'id'> = {
      fullName: s.name,
      birthDate: '1995-01-01',
      sex: s.sex,
      track: s.track,
      addiction: s.addiction,
      admissionDate,
      status: 'active',
      room: `Room ${1 + Math.floor(Math.random() * 6)}`,
      caseholderId: user.uid,
      redFlag: !!s.flag,
      redFlagNote: s.flag ?? '',
      admin: { guardian: 'Sample guardian', contact: '0900 000 0000', legal: '' },
      medical: { illnesses: '', medicines: '', labs: '' },
      program: { behavior: '', incidents: '', dayPass: 'none' },
      milestones,
      createdAt: new Date().toISOString(),
    };
    await addDoc(collection(db, 'residents'), resident);
  }
}
