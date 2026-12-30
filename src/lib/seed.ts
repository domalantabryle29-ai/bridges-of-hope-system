import { collection, doc, getDoc, writeBatch, type DocumentData, type DocumentReference } from 'firebase/firestore';
import { db } from '../firebase';
import type { Bill, MedRow, Resident, StaffUser, StockItem, Track, VitalDay } from '../types';
import { DEFAULT_RATES, account, billTotal, nextBill } from './billing';
import { addDays, monthOf, today } from './dates';
import { DEFAULT_DORMS, placeFields } from './dorms';
import { thingsToBring } from './stock';
import { buildMilestones } from './timeline';
import { currentProgramNo, emptyProgram } from './programs';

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
  for (const [n, s] of SAMPLES.entries()) {
    const d = DEFAULT_DORMS.list.find((x) => x.id === (s.sex === 'Female' ? 'dorm1' : 'dorm3'))!;
    const place = placeFields(d, d.beds[n % 6]);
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
      tracks: [s.track],
      programNo: 1,
      concerns: [],
      contactPersons: [{ id: 'c1', name: 'Sample relative', relationship: 'Mother', phone: '0900 000 0000', address: '', primary: true }],
      addiction: s.addiction,
      admissionDate,
      status: 'active',
      ...place,
      caseholderId: user.uid,
      redFlag: !!s.flag,
      redFlagNote: s.flag ?? '',
      program: { behavior: '', incidents: '', dayPass: 'none' },
      milestones,
      createdAt: new Date().toISOString(),
    };
    const ref = doc(collection(db, 'residents'));
    const batch = writeBatch(db);
    batch.set(ref, resident);
    batch.set(doc(db, 'residents', ref.id, 'programs', '1'), emptyProgram(1, admissionDate));
    await batch.commit();
  }
}

/** Collects writes, then saves them 20 at a time. `set` skips anything that already exists, so nobody's work is replaced. */
function addMissing() {
  const jobs: { ref: DocumentReference; data: DocumentData; update?: boolean }[] = [];
  return {
    set: (ref: DocumentReference, data: DocumentData) => void jobs.push({ ref, data }),
    update: (ref: DocumentReference, data: DocumentData) => void jobs.push({ ref, data, update: true }),
    commit: async () => {
      const found = await Promise.all(jobs.map(async (j) => !j.update && (await getDoc(j.ref)).exists()));
      const todo = jobs.filter((_, i) => !found[i]);
      for (let i = 0; i < todo.length; i += 20) {
        const b = writeBatch(db);
        todo.slice(i, i + 20).forEach((j) => (j.update ? b.update(j.ref, j.data) : b.set(j.ref, j.data)));
        await b.commit();
      }
    },
  };
}

const STOCK: [string, string, string, string, number, number][] = [
  ['paracetamol', 'Paracetamol 500 mg', 'medical', 'tablets', 120, 50],
  ['alcohol', 'Isopropyl alcohol 500 ml', 'medical', 'bottles', 3, 5],
  ['gloves', 'Disposable gloves', 'medical', 'boxes', 8, 3],
  ['detergent', 'Laundry detergent', 'supplies', 'kilos', 14, 5],
  ['bleach', 'Bleach', 'supplies', 'bottles', 0, 2],
  ['rice', 'Rice', 'food', 'kilos', 75, 50],
  ['eggs', 'Eggs', 'food', 'trays', 6, 4],
  ['tv', 'Television', 'equipment', 'pcs', 2, 0],
  ['fan', 'Electric fan', 'equipment', 'pcs', 12, 0],
];

/**
 * Demo records for features 3 to 8, for the "(sample)" residents only. Every document has a fixed id
 * and existing ones are skipped, so clicking the button again only adds what is missing.
 */
export async function seedDemoRecords(user: StaffUser, all: Resident[]): Promise<number> {
  const people = all.filter((r) => r.status === 'active' && r.fullName.endsWith('(sample)'));
  const now = today();
  const at = new Date().toISOString();
  const d = DEFAULT_DORMS.list;

  const taken = new Set(all.filter((r) => r.status === 'active' && r.bedId).map((r) => `${r.dormId}/${r.bedId}`));

  for (const [n, r] of people.entries()) {
    const no = currentProgramNo(r);
    const batch = addMissing();
    const own = (name: string, id: string) => doc(db, 'residents', r.id, name, id);

    // A bed, for samples loaded before dorms existed
    if (!r.bedId) {
      const dorm = d.find((x) => x.id === (r.sex === 'Female' ? 'dorm1' : 'dorm3'))!;
      const bed = dorm.beds.find((b) => !taken.has(`${dorm.id}/${b.id}`));
      if (bed) {
        taken.add(`${dorm.id}/${bed.id}`);
        batch.update(doc(db, 'residents', r.id), placeFields(dorm, bed));
      }
    }

    // Ten days of vital signs. One resident has a fever and high blood pressure today.
    const months = new Map<string, Record<string, VitalDay>>();
    for (let i = 9; i >= 0; i--) {
      const date = addDays(now, -i);
      if (date < r.admissionDate) continue;
      const sick = n === 0 && i === 0;
      const m = months.get(monthOf(date)) ?? {};
      m[String(Number(date.slice(8)))] = {
        temp: sick ? '38.4' : (36.4 + ((i + n) % 5) / 10).toFixed(1),
        rr: String(16 + ((i + n) % 4)),
        pr: String(72 + ((i * 3 + n) % 14)),
        bpAm: sick ? '150/95' : `${112 + ((i * 2 + n) % 12)}/${72 + ((i + n) % 9)}`,
        bpHs: `${114 + ((i + n) % 10)}/${74 + (i % 7)}`,
        spo2: String(97 + ((i + n) % 3)),
        ...(i === 9 || i === 2 ? { weight: String(58 + n * 3) } : {}),
        by: user.name,
        at,
      };
      months.set(monthOf(date), m);
    }
    months.forEach((days, month) => batch.set(own('vitals', `${no}_${month}`), { id: `${no}_${month}`, programNo: no, month, days }));

    if (n < 3) {
      const month = monthOf(now);
      const day = Number(now.slice(8));
      const row = (id: string, medicine: string, dose: string, time: string, order: number): MedRow => {
        const marks: NonNullable<MedRow['marks']> = {};
        for (let x = Math.max(1, day - 8); x < day; x++) {
          if (`${month}-${String(x).padStart(2, '0')}` < r.admissionDate) continue;
          marks[x] = { v: x % 7 === 3 ? 'R' : x % 11 === 5 ? 'NS' : 'G', by: user.name, at };
        }
        return { id, medicine, dose, time, order, stopped: null, marks };
      };
      batch.set(own('medSheets', `${no}_${month}`), {
        id: `${no}_${month}`,
        programNo: no,
        month,
        rows: {
          demo1: row('demo1', 'Vitamin B-complex', '1 tablet', '8:00 AM', 0),
          demo2: row('demo2', 'Losartan', '50 mg', '8:00 AM', 1),
          demo3: row('demo3', 'Losartan', '50 mg', '8:00 PM', 2),
        },
      });
    }

    batch.set(own('nurseNotes', 'demo1'), {
      programNo: no,
      at: `${addDays(now, -1)}T08:15`,
      note: 'Resident ate full breakfast. No complaints. Joined the morning meeting.',
      by: user.name,
      uid: user.uid,
      createdAt: at,
    });

    // Belongings
    thingsToBring(r.sex).forEach((t, order) => {
      const qty = order % 6 === 4 ? 0 : Math.max(1, t.bring - (order % 3));
      const id = `${no}_${t.key}`;
      batch.set(own('belongings', id), {
        name: t.name, category: t.category, unit: t.unit, qty, min: t.bring, note: t.note ?? '',
        lastIn: qty ? { qty, date: r.admissionDate } : null, lastOut: null, programNo: no, order, hidden: false,
      } satisfies Omit<StockItem, 'id'>);
      if (qty) {
        batch.set(own('belongingMoves', `demo-${id}`), {
          itemId: id, itemName: t.name, type: 'in', change: qty, balance: qty, date: r.admissionDate, reason: 'Brought on admission', by: user.name, at,
        });
      }
    });
    await batch.commit();

    // Bills up to the current month, with one resident late and one partly paid
    const bills: Bill[] = [];
    const money = addMissing();
    for (let i = 0; i < 12; i++) {
      const b = nextBill(r, bills, DEFAULT_RATES, user.name);
      if (b.periodStart > now) break;
      if (b.monthNo > 1) b.charges = [{ id: 'demo', date: b.periodStart, category: 'laundry', item: 'Laundry (per kilo)', qty: 8, unitPrice: 55 }];
      bills.push(b);
      money.set(doc(db, 'bills', b.id), b);
    }
    const owed = account(bills, []).billed;
    const last = bills.length ? billTotal(bills[bills.length - 1]!) : 0;
    const paid = n === 1 ? 30000 : n === 2 ? 20000 : owed - (n % 2 ? last : 0);
    if (paid > 0) {
      money.set(doc(db, 'payments', `demo_${r.id}`), {
        residentId: r.id, residentName: r.fullName, date: r.admissionDate, amount: paid, method: 'Cash', reference: '', note: n === 2 ? 'Down payment' : '',
        receivedBy: user.name, createdAt: at, voided: null,
      });
    }
    await money.commit();
  }

  const batch = addMissing();
  STOCK.forEach(([key, name, category, unit, qty, min]) => {
    batch.set(doc(db, 'stockItems', `demo-${key}`), { name, category, unit, qty, min, note: '', lastIn: { qty: qty || 5, date: addDays(now, -7) }, lastOut: null, hidden: false });
  });
  const event = (id: string, title: string, type: string, days: number, start: string, end: string, place: string, r?: Resident) =>
    batch.set(doc(db, 'events', id), {
      title, type, date: addDays(now, days), start, end, place, notes: '', residentId: r?.id ?? '', residentName: r?.fullName ?? '',
      assignedTo: '', assignedName: '', createdBy: user.name, createdByUid: user.uid, createdAt: at,
    });
  event('demo-1', 'Case conference', 'Meeting', 0, '14:00', '15:30', 'Conference room');
  event('demo-2', 'Family dialogue', 'Family dialogue', 2, '10:00', '11:00', 'Counseling room', people[0]);
  event('demo-3', 'Relapse prevention seminar', 'Seminar', 6, '09:00', '12:00', 'Main hall');
  await batch.commit();
  return people.length;
}
