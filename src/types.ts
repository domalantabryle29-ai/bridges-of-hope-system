export type Role = 'admin' | 'caseholder' | 'nurse' | 'houseStaff';
export type Track = 'substance' | 'nonSubstance' | 'behavioral';

export const ROLE_LABELS: Record<Role, string> = {
  admin: 'Administrator',
  caseholder: 'Caseholder / Counselor',
  nurse: 'Nurse',
  houseStaff: 'House Staff',
};

export const TRACK_LABELS: Record<Track, string> = {
  substance: 'Substance (alcohol, drugs)',
  nonSubstance: 'Non-substance (gaming, gambling)',
  behavioral: 'Behavioral (depression, anxiety)',
};

export interface StaffUser {
  uid: string;
  name: string;
  email: string;
  role: Role;
  active: boolean;
  /** True for a new sign-up that an administrator has not approved yet. */
  pending?: boolean;
}

export interface Milestone {
  id: string;
  title: string;
  dueDate: string; // YYYY-MM-DD
  done: boolean;
  doneAt?: string;
  custom?: boolean;
}

export type Bunk = 'Upper' | 'Middle' | 'Lower' | 'Single';

export interface ContactPerson {
  id: string;
  name: string;
  relationship: string;
  phone: string;
  address: string;
  primary: boolean;
}

export interface Resident {
  id: string;
  fullName: string;
  birthDate: string;
  sex: string;
  /** Main program track. Kept for older screens; `tracks` holds every selected track. */
  track: Track;
  tracks?: Track[];
  /** Specific concerns picked at admission, e.g. Alcohol, Gambling. */
  concerns?: string[];
  addiction: string;
  /** Admission photo: a small JPEG data URL, so it needs no file storage plan. */
  photo?: string | null;
  bunk?: Bunk | '';
  /** Dorm and bed ids from the Dorms page. Older residents only have the text in `room` and `bunk`. */
  dormId?: string;
  bedId?: string;
  bedLabel?: string;
  contactPersons?: ContactPerson[];
  /** Which program the resident is in now (1 = first program). Missing means 1. */
  programNo?: number;
  /** Parent or guardian consent, recorded when the resident was under 18 at admission. */
  guardianConsent?: { name: string; at: string; by: string } | null;
  /** Set when an administrator approved an age outside 16 to 60. */
  ageException?: { approvedBy: string; at: string } | null;
  admissionDate: string;
  status: 'active' | 'discharged';
  room: string;
  caseholderId: string;
  redFlag: boolean;
  redFlagNote: string;
  /** Old place of the legal and medical text. Now in lib/privateDetails.ts; only unmoved older records have these. */
  admin?: { guardian?: string; contact?: string; legal?: string };
  medical?: { illnesses?: string; medicines?: string; labs?: string };
  program: {
    behavior: string;
    incidents: string;
    dayPass: 'none' | 'approved' | 'on_pass';
  };
  milestones: Milestone[];
  createdAt: string;
}

export interface Visitor {
  id: string;
  visitorName: string;
  relationship: string;
  residentId: string;
  residentName: string;
  timeIn: string; // ISO
  timeOut: string | null;
  photo: string | null; // small JPEG data URL
  recordedBy: string;
}

export interface ActivityEntry {
  id: string;
  at: string;
  uid: string;
  name: string;
  role: Role;
  action: string;
  target: string;
}

export interface AlertItem {
  key: string;
  /** Where the row opens. */
  to: string;
  /** Headline: the resident's name, or "Facility stock", "Calendar"... */
  residentName: string;
  kind: 'overdue' | 'dueSoon' | 'redFlag' | 'billing' | 'stock' | 'event';
  severity: 'high' | 'medium';
  /** What needs doing, e.g. the milestone name or the red-flag note */
  title: string;
  /** Short time tag, e.g. "3 days overdue" or "Due tomorrow" */
  when: string;
  /** Program and room, e.g. "Substance · Room 3" */
  detail: string;
  date?: string;
}

/** Every track a resident belongs to (older records only have `track`). */
export const residentTracks = (r: Pick<Resident, 'track' | 'tracks'>): Track[] =>
  r.tracks && r.tracks.length ? r.tracks : [r.track];

/* ---------- Admission requirements (1B) ---------- */
export interface UploadedFile {
  name: string;
  path: string;
  size: number;
  type: string;
  uploadedAt: string;
  uploadedBy: string;
}

export interface RequirementEntry {
  received: boolean;
  receivedAt?: string;
  receivedBy?: string;
  note?: string;
  files: UploadedFile[];
}

/* ---------- Intake interview (1C) ---------- */
export interface ConditionEntry {
  /** "On medication" for hypertension, diabetes, asthma; or the details for cancer / mental disorder. */
  note?: string;
  meds?: boolean;
}

/** Started / frequency / last intake / type / amount spent... Keys depend on the substance. */
export type SubstanceHistory = Record<string, string | undefined>;

export interface IntakeData {
  psychiatrist?: string;
  nurseOnDuty?: string;
  admittedAt?: string;
  // personal information
  nickname?: string;
  address?: string;
  birthplace?: string;
  birthOrder?: string;
  civilStatus?: string;
  numChildren?: string;
  occupation?: string;
  religion?: string;
  education?: string;
  nationality?: string;
  vaccine?: string;
  // medical history
  allergies?: string;
  bp?: string;
  pr?: string;
  rr?: string;
  temp?: string;
  spo2?: string;
  height?: string;
  weight?: string;
  rbs?: string;
  hospitalization?: string;
  fracture?: string;
  surgery?: string;
  accidents?: string;
  maintenance?: string;
  conditions?: Record<string, ConditionEntry>;
  conditionsOther?: string;
  familyConditions?: Record<string, ConditionEntry>;
  familyOther?: string;
  // legal history
  jailHistory?: string;
  legalFlags?: string[];
  legalDetails?: string;
  // drug history
  previousRehab?: string;
  drugTests?: string[];
  drugTestOther?: string;
  pregnancyTest?: string;
  lmp?: string;
  gpm?: string;
  met?: SubstanceHistory;
  thc?: SubstanceHistory;
  otherDrug?: SubstanceHistory;
  smoking?: SubstanceHistory;
  alcohol?: SubstanceHistory;
  gambling?: SubstanceHistory;
  familyIncome?: string;
  // mental status
  mentalStatus?: string[];
  mentalRemarks?: string;
  // physical assessment
  physical?: string[];
  physicalNote?: string;
  otherInfo?: string;
  // sign-off
  nurseSignature?: string;
  signedAt?: string;
}

export interface ProgramSnapshot {
  /** Only in snapshots made before the private details were split off. */
  admin?: Resident['admin'];
  medical?: Resident['medical'];
  program: Resident['program'];
  milestones: Milestone[];
  admissionDate: string;
  room: string;
  bunk: Bunk | '';
  bedLabel?: string;
  caseholderId: string;
  track: Track;
  tracks: Track[];
  concerns: string[];
  addiction: string;
}

export interface ProgramRecord {
  no: number;
  startDate: string;
  endDate?: string;
  outcome?: string;
  requirementSet: string;
  requirements: Record<string, RequirementEntry>;
  intakeStatus: 'none' | 'draft' | 'complete';
  intake: IntakeData;
  intakeUpdatedAt?: string;
  intakeUpdatedBy?: string;
  /** Saved copy of the resident's Admin / Medical / Program details when this program ended. */
  snapshot?: ProgramSnapshot;
}

/** Medical and Program records (feature 2). Each area has its own list of record types. */
export type RecordArea = 'medical' | 'program';

export interface RecordType {
  id: string;
  name: string;
  /** Hidden types cannot be chosen for new records. Old records keep showing. */
  hidden?: boolean;
}

export interface RecordEntry {
  id: string;
  programNo: number;
  typeId: string;
  /** The type's name when the record was saved, so the record still reads well if the type is renamed or removed. */
  typeName: string;
  date: string; // YYYY-MM-DD
  note: string;
  files: UploadedFile[];
  createdAt: string;
  createdBy: string;
  updatedAt?: string;
  updatedBy?: string;
}

/* ---------- Feature 3: vital signs, medication sheet, nurse's notes ---------- */
export interface VitalDay {
  temp?: string;
  rr?: string;
  pr?: string;
  bpAm?: string;
  bpHs?: string;
  spo2?: string;
  weight?: string;
  bsAm?: string;
  bsPm?: string;
  bsHs?: string;
  by?: string;
  at?: string;
}
/** One document per month: id "{programNo}_{YYYY-MM}". `days` is keyed by day number ("1" to "31"). */
export interface VitalMonth {
  id: string;
  programNo: number;
  month: string;
  days?: Record<string, VitalDay>;
}

export type MedMark = 'G' | 'R' | 'NS' | 'H';
export interface MedRow {
  id: string;
  medicine: string;
  dose: string;
  time: string;
  order: number;
  /** Date the medicine was stopped. Marks before it are kept. */
  stopped?: string | null;
  marks?: Record<string, { v: MedMark; by: string; at: string }>;
}
export interface MedMonth {
  id: string;
  programNo: number;
  month: string;
  rows?: Record<string, MedRow>;
}

export interface NurseNote {
  id: string;
  programNo: number;
  /** Local date and time, "YYYY-MM-DDTHH:mm". */
  at: string;
  note: string;
  by: string;
  uid: string;
  createdAt: string;
}

/* ---------- Feature 4: dorms and bunks ---------- */
export interface Bed {
  id: string;
  label: string;
  position: Bunk;
}
export interface Dorm {
  id: string;
  name: string;
  sex: 'Male' | 'Female' | 'Any';
  open: boolean;
  beds: Bed[];
}
export interface BedMove {
  id: string;
  residentId: string;
  residentName: string;
  from: string;
  to: string;
  date: string;
  reason: string;
  by: string;
  at: string;
}

/* ---------- Feature 5: billing ---------- */
export type ChargeCategory = 'checkup' | 'clinic' | 'laundry' | 'services' | 'assertion';
export interface BillLine {
  amount: number;
  discount: number;
  remarks: string;
}
export interface Charge {
  id: string;
  date: string;
  category: ChargeCategory;
  item: string;
  qty: number;
  unitPrice: number;
}
export interface Bill {
  id: string;
  residentId: string;
  residentName: string;
  programNo: number;
  /** 1 = first month of the program, 2 = second month... */
  monthNo: number;
  periodStart: string;
  periodEnd: string;
  dueDate: string;
  treatment: BillLine;
  medical: BillLine;
  pickup: BillLine;
  charges: Charge[];
  preparedBy: string;
  approvedBy?: string | null;
  approvedAt?: string | null;
  createdAt: string;
}
export interface Payment {
  id: string;
  residentId: string;
  residentName: string;
  date: string;
  amount: number;
  method: string;
  reference: string;
  note: string;
  receivedBy: string;
  createdAt: string;
  voided?: { by: string; at: string; reason: string } | null;
}

/* ---------- Feature 6: inventory ---------- */
export type StockCategory = 'medical' | 'supplies' | 'food' | 'equipment';
/** Shared shape of a resident's belonging and a facility stock item. */
export interface StockItem {
  id: string;
  name: string;
  category: string;
  unit: string;
  qty: number;
  /** Facility: warn at or below this. Belongings: how many the resident should bring. */
  min: number;
  note: string;
  lastIn?: { qty: number; date: string } | null;
  lastOut?: { qty: number; date: string } | null;
  programNo?: number;
  order?: number;
  hidden?: boolean;
}
export interface StockMove {
  id: string;
  itemId: string;
  itemName: string;
  type: 'in' | 'out' | 'count';
  /** Positive for in, negative for out, either for a recount. */
  change: number;
  balance: number;
  date: string;
  reason: string;
  by: string;
  at: string;
}

/* ---------- Feature 8: calendar ---------- */
export interface CalendarEvent {
  id: string;
  title: string;
  type: string;
  date: string;
  start: string;
  end: string;
  place: string;
  notes: string;
  residentId: string;
  residentName: string;
  /** Staff member responsible. Empty = everyone. */
  assignedTo: string;
  assignedName: string;
  createdBy: string;
  createdByUid: string;
  createdAt: string;
}
