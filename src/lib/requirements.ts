// Admission requirement sets, from the facility's Viber list (Requirements A to E).
// The lowercase "d (married)" set was renamed F so no two sets share a letter.
// The plain-language titles are our wording and can be changed once the facility confirms them.
// Later this will move into an admin settings page; for now it lives here.

export type ItemKind =
  | 'birthCert'
  | 'marriageCert'
  | 'validId'
  | 'recentPhoto'
  | 'testimony'
  | 'guardianTestimony'
  | 'spa'
  | 'waiverContract'
  | 'waiver'
  | 'noObjection';

export const ITEM_LABELS: Record<ItemKind, string> = {
  birthCert: 'Birth certificate',
  marriageCert: 'Marriage certificate',
  validId: 'Valid ID',
  recentPhoto: 'Recent photo',
  testimony: 'Written testimony: why the patient needs rehab',
  guardianTestimony: 'Written testimony: why they are the guardian, and where the patient\u2019s family is',
  spa: 'Signed SPA (special power of attorney)',
  waiverContract: 'Signed admission waiver and contract',
  waiver: 'Signed admission waiver',
  noObjection: 'Letter of no objection',
};

/** Extra hint shown under an item. */
export const ITEM_HINTS: Partial<Record<ItemKind, string>> = {
  spa: 'The form comes from the facility.',
  waiverContract: 'Signed upon admission.',
  waiver: 'The form comes from the facility.',
  testimony: 'Must be signed.',
};

export interface RequirementPerson {
  id: string;
  label: string;
  items: ItemKind[];
}

export interface RequirementSet {
  key: string;
  title: string;
  people: RequirementPerson[];
}

export const REQUIREMENT_SETS: RequirementSet[] = [
  {
    key: 'A',
    title: 'Patient admitted by a parent',
    people: [
      { id: 'patient', label: 'Patient', items: ['birthCert', 'validId', 'recentPhoto'] },
      { id: 'parent', label: 'Parent (mother or father)', items: ['validId', 'testimony', 'waiverContract'] },
    ],
  },
  {
    key: 'B',
    title: 'Parent signs an SPA, sibling is the guardian',
    people: [
      { id: 'patient', label: 'Patient', items: ['birthCert', 'validId', 'recentPhoto'] },
      { id: 'parent', label: 'Mother or father', items: ['validId', 'testimony', 'spa'] },
      { id: 'guardian', label: 'Guardian (sibling of the patient)', items: ['birthCert', 'validId', 'spa', 'waiverContract'] },
    ],
  },
  {
    key: 'C',
    title: 'Married patient: wife signs an SPA, sibling is the guardian',
    people: [
      { id: 'patient', label: 'Patient', items: ['birthCert', 'marriageCert', 'validId', 'recentPhoto'] },
      { id: 'wife', label: 'Wife', items: ['validId', 'testimony', 'spa'] },
      { id: 'guardian', label: 'Guardian (sibling of the patient)', items: ['birthCert', 'validId', 'spa', 'waiver'] },
    ],
  },
  {
    key: 'D',
    title: 'Patient is a father or mother, admitted by a son or daughter',
    people: [
      { id: 'patient', label: 'Patient', items: ['birthCert', 'validId', 'recentPhoto'] },
      {
        id: 'child',
        label: 'Daughter or son',
        items: ['birthCert', 'validId', 'testimony', 'guardianTestimony', 'waiverContract'],
      },
      { id: 'others', label: 'Siblings and other children of the patient', items: ['birthCert', 'validId', 'noObjection'] },
    ],
  },
  {
    key: 'E',
    title: 'Patient admitted by a sibling',
    people: [
      { id: 'patient', label: 'Patient', items: ['birthCert', 'validId', 'recentPhoto'] },
      { id: 'sibling', label: 'Sibling', items: ['birthCert', 'validId', 'testimony', 'guardianTestimony', 'waiver'] },
      { id: 'others', label: 'Other siblings of the patient', items: ['noObjection', 'validId', 'birthCert'] },
    ],
  },
  {
    key: 'F',
    title: 'Married patient admitted by his or her spouse',
    people: [
      { id: 'patient', label: 'Patient', items: ['marriageCert', 'validId', 'recentPhoto'] },
      { id: 'wife', label: 'Wife', items: ['validId', 'testimony', 'waiver'] },
    ],
  },
];

/** Key used to store one checklist item: no dots, because Firestore treats dots as paths. */
export const itemId = (personId: string, kind: ItemKind) => `${personId}_${kind}`;

export const getSet = (key: string) => REQUIREMENT_SETS.find((s) => s.key === key);

export const countItems = (set: RequirementSet) => set.people.reduce((n, p) => n + p.items.length, 0);
