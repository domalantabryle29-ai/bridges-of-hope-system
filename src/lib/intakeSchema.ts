// Fields of the facility's "Intake Interview Form".

export interface ConditionDef {
  key: string;
  label: string;
  /** Ask "on medication?" (hypertension, diabetes, asthma). */
  meds?: boolean;
  /** Ask for details (cancer, mental disorder). */
  specify?: boolean;
}

// Same order as the paper, column by column.
const CONDITIONS: ConditionDef[] = [
  { key: 'noseThroat', label: 'Nose / throat problem' },
  { key: 'hypertension', label: 'Hypertension', meds: true },
  { key: 'cardio', label: 'Cardiovascular condition/s' },
  { key: 'rheumaticFever', label: 'Rheumatic fever' },
  { key: 'diabetes', label: 'Diabetes mellitus', meds: true },
  { key: 'thyroid', label: 'Hyper / hypo thyroidism' },
  { key: 'cancer', label: 'Cancer or tumor', specify: true },
  { key: 'mental', label: 'Mental disorder', specify: true },
  { key: 'jointBack', label: 'Joint(s) or back pain' },
  { key: 'typhoid', label: 'Typhoid fever' },
  { key: 'eye', label: 'Eye disorder' },
  { key: 'gastro', label: 'Gastrointestinal diseases' },
  { key: 'kidneyBladder', label: 'Kidney or bladder disorder' },
  { key: 'std', label: 'Sexually transmitted disease' },
  { key: 'genetic', label: 'Genetic or familial diseases' },
  { key: 'tropical', label: 'Tropical / infectious diseases' },
  { key: 'measles', label: 'Measles' },
  { key: 'mumps', label: 'Mumps' },
  { key: 'chickenpox', label: 'Chickenpox' },
  { key: 'epilepsy', label: 'Epilepsy' },
  { key: 'tbi', label: 'Traumatic brain injury' },
  { key: 'stroke', label: 'Stroke' },
  { key: 'primaryComplex', label: 'Primary complex' },
  { key: 'pneumonia', label: 'Pneumonia' },
  { key: 'ptb', label: 'PTB' },
  { key: 'blood', label: 'Blood disorders' },
  { key: 'varicose', label: 'Varicose veins' },
  { key: 'seizures', label: 'Seizure/s' },
  { key: 'balance', label: 'Balance problem' },
  { key: 'skin', label: 'Skin conditions' },
  { key: 'mobility', label: 'Restricted mobility' },
  { key: 'genital', label: 'Genital disorders' },
  { key: 'malaria', label: 'Malaria' },
  { key: 'hernia', label: 'Hernia' },
  { key: 'asthma', label: 'Asthma', meds: true },
  { key: 'rheumatism', label: 'Rheumatism' },
  { key: 'headNeck', label: 'Head or neck injury' },
  { key: 'stomach', label: 'Stomach pain / ulcer' },
];

export const PATIENT_CONDITIONS = CONDITIONS;
// The family-history list is the same, but the paper does not ask "on medication?" there.
export const FAMILY_CONDITIONS: ConditionDef[] = CONDITIONS.map((c) => ({ ...c, meds: false }));

export const CIVIL_STATUS = ['Single', 'Married', 'Live-in', 'Separated', 'Widowed'];

export const DRUG_TESTS = ['MET', 'THC', 'MDMA', 'COC', 'OPI', 'Alcohol test', 'Antigen test'];

export const LEGAL_FLAGS = ['With court order', 'On watch list', 'On probation'];

export const MENTAL_STATUS = [
  'Agitation',
  'A/V hallucinations',
  'Paranoia',
  'Suicidal thoughts and ideations',
  'Delusions',
];

export const PHYSICAL = ['Wounds', 'Rashes', 'Abrasions', 'Bruises', 'Lacerations', 'Cuts'];

export const INTAKE_STEPS = [
  { key: 'personal', label: 'Personal' },
  { key: 'medical', label: 'Medical' },
  { key: 'family', label: 'Family history' },
  { key: 'legalDrug', label: 'Legal & drugs' },
  { key: 'mentalPhysical', label: 'Mental & physical' },
  { key: 'review', label: 'Review & sign' },
] as const;

/** Body mass index from centimetres and kilograms, or '' when it cannot be worked out. */
export function bmi(heightCm?: string, weightKg?: string): string {
  const h = parseFloat(heightCm ?? '');
  const w = parseFloat(weightKg ?? '');
  if (!h || !w || h < 50 || h > 250) return '';
  const m = h / 100;
  return (w / (m * m)).toFixed(1);
}

export function ageFrom(birthDate?: string, on = new Date()): string {
  if (!birthDate) return '';
  const [y, m, d] = birthDate.split('-').map(Number);
  if (!y) return '';
  let age = on.getFullYear() - y;
  if (on.getMonth() + 1 < (m || 1) || (on.getMonth() + 1 === (m || 1) && on.getDate() < (d || 1))) age -= 1;
  return age >= 0 ? String(age) : '';
}
