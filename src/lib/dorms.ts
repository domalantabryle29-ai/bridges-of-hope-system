import type { Bed, Bunk, Dorm, Resident } from '../types';
import { useSetting } from './settings';

export const BUNKS: Bunk[] = ['Upper', 'Middle', 'Lower', 'Single'];

/** Beds for a number of bunks, e.g. "Bunk 1 Upper", "Bunk 1 Middle", "Bunk 1 Lower". */
export function makeBeds(bunks: number, levels: Bunk[], startAt = 1): Bed[] {
  const out: Bed[] = [];
  for (let n = startAt; n < startAt + bunks; n++) {
    for (const position of levels) out.push({ id: `b${n}${position[0]!.toLowerCase()}${position === 'Single' ? 's' : ''}`, label: `Bunk ${n}`, position });
  }
  return out;
}

const dorm = (n: number, sex: Dorm['sex'], open = true): Dorm => ({
  id: `dorm${n}`,
  name: `Dorm ${n}`,
  sex,
  open,
  beds: makeBeds(2, ['Upper', 'Middle', 'Lower']),
});

// Dorm 1 and 2 are female, 3 to 6 are male, 7 is still being fixed.
// Two triple bunks per dorm is only a starting point. Edit it on the Dorms page.
export const DEFAULT_DORMS: { list: Dorm[]; seniorAge: number } = {
  list: [dorm(1, 'Female'), dorm(2, 'Female'), dorm(3, 'Male'), dorm(4, 'Male'), dorm(5, 'Male'), dorm(6, 'Male'), dorm(7, 'Any', false)],
  seniorAge: 50,
};

export function useDorms() {
  const { value, loading } = useSetting('dorms', DEFAULT_DORMS);
  return { dorms: value.list, seniorAge: value.seniorAge, loading };
}

export const bedName = (b: Pick<Bed, 'label' | 'position'>) => (b.position === 'Single' ? b.label : `${b.label}, ${b.position.toLowerCase()}`);

type Placed = Pick<Resident, 'room' | 'bunk' | 'dormId' | 'bedId' | 'bedLabel'>;

/** The dorm a resident is in. Older residents are matched by the dorm name that was typed. */
export const dormOf = (r: Placed, dorms: Dorm[]) =>
  dorms.find((d) => (r.dormId ? d.id === r.dormId : !!r.room && d.name.toLowerCase() === r.room.trim().toLowerCase()));

/** "Dorm 3, Bunk 1, upper", or the old free text. */
export function placeText(r: Placed): string {
  const bed = r.bedLabel ? bedName({ label: r.bedLabel, position: r.bunk || 'Single' }) : r.bunk ? `${r.bunk.toLowerCase()} bunk` : '';
  return [r.room, bed].filter(Boolean).join(', ');
}

export const placeFields = (d: Dorm | undefined, b: Bed | undefined) => ({
  room: d?.name ?? '',
  dormId: d?.id ?? '',
  bedId: b?.id ?? '',
  bedLabel: b?.label ?? '',
  bunk: (b?.position ?? '') as Bunk | '',
});

export const occupant = (residents: Resident[], dormId: string, bedId: string) =>
  residents.find((r) => r.status === 'active' && r.dormId === dormId && r.bedId === bedId);

/** Friendly warnings, never blocks: wrong dorm for the resident's sex, or a high bunk for someone who should be low. */
export function bedWarnings(
  who: { sex: string; age: number | null; onMeds: boolean },
  d: Dorm | undefined,
  b: Bed | undefined,
  seniorAge: number,
): string[] {
  const out: string[] = [];
  if (d && d.sex !== 'Any' && (who.sex === 'Male' || who.sex === 'Female') && d.sex !== who.sex) {
    out.push(`${d.name} is a ${d.sex.toLowerCase()} dorm.`);
  }
  if (b && (b.position === 'Upper' || b.position === 'Middle')) {
    if (who.onMeds) out.push(`This resident takes medication and should not be in ${b.position === 'Upper' ? 'an upper' : 'a middle'} bunk.`);
    if (who.age !== null && who.age >= seniorAge) out.push(`This resident is ${who.age}. A lower bunk is safer.`);
  }
  return out;
}
