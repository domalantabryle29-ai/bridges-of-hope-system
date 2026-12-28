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

export interface Resident {
  id: string;
  fullName: string;
  birthDate: string;
  sex: string;
  track: Track;
  addiction: string;
  admissionDate: string;
  status: 'active' | 'discharged';
  room: string;
  caseholderId: string;
  redFlag: boolean;
  redFlagNote: string;
  admin: { guardian: string; contact: string; legal: string };
  medical: { illnesses: string; medicines: string; labs: string };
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
  residentId: string;
  residentName: string;
  kind: 'overdue' | 'dueSoon' | 'redFlag';
  severity: 'high' | 'medium';
  /** What needs doing, e.g. the milestone name or the red-flag note */
  title: string;
  /** Short time tag, e.g. "3 days overdue" or "Due tomorrow" */
  when: string;
  /** Program and room, e.g. "Substance · Room 3" */
  detail: string;
  date?: string;
}
