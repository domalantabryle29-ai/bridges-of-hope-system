import type { Role } from '../types';

export type Section = 'admin' | 'medical' | 'program';

// Who can see / edit each part of a resident record.
// NOTE: these must match firestore.rules. Adjust after the client confirms its roles.
const VIEW: Record<Role, Section[]> = {
  admin: ['admin', 'medical', 'program'],
  caseholder: ['admin', 'medical', 'program'],
  nurse: ['medical', 'program'],
  houseStaff: ['program'],
};

const EDIT: Record<Role, Section[]> = {
  admin: ['admin', 'medical', 'program'],
  caseholder: ['admin', 'program'],
  nurse: ['medical'],
  houseStaff: ['program'],
};

export const canViewSection = (role: Role, s: Section) => VIEW[role].includes(s);
export const canEditSection = (role: Role, s: Section) => EDIT[role].includes(s);

export const canCreateResident = (role: Role) => role === 'admin' || role === 'caseholder';
export const canEditResident = canCreateResident; // basic info + timeline
export const canViewReports = (role: Role) => role === 'admin' || role === 'caseholder';
export const canViewActivity = (role: Role) => role === 'admin';
export const canManageStaff = (role: Role) => role === 'admin';

const has = (...roles: Role[]) => (role: Role) => roles.includes(role);

// Features 3 to 8. Billing is for the admin only, facility stock is for the admin,
// and residents' belongings are handled by the program and common staff.
export const canViewCharts = has('admin', 'caseholder', 'nurse'); // vital signs, medication, nurse's notes
export const canEditCharts = has('admin', 'nurse');
export const canViewDorms = has('admin', 'caseholder', 'nurse', 'houseStaff');
export const canMoveBeds = has('admin', 'caseholder');
export const canBill = has('admin');
export const canViewStock = has('admin', 'nurse');
export const canEditStock = has('admin');
export const canEditBelongings = has('admin', 'caseholder', 'houseStaff');
export const canAddEvents = has('admin', 'caseholder', 'nurse');

export type Level = 'edit' | 'view' | 'none';
/** The table shown on Staff & access. Every row must match firestore.rules. */
export const ACCESS_TABLE: { area: string; note?: string; levels: Record<Role, Level> }[] = [
  { area: 'Resident list and basic details', levels: { admin: 'edit', caseholder: 'edit', nurse: 'view', houseStaff: 'view' } },
  { area: 'Admission requirements and legal', levels: { admin: 'edit', caseholder: 'edit', nurse: 'none', houseStaff: 'none' } },
  { area: 'Intake interview', levels: { admin: 'edit', caseholder: 'view', nurse: 'edit', houseStaff: 'none' } },
  { area: "Vital signs, medication, nurse's notes", levels: { admin: 'edit', caseholder: 'view', nurse: 'edit', houseStaff: 'none' } },
  { area: 'Medical records (lab results)', levels: { admin: 'edit', caseholder: 'view', nurse: 'edit', houseStaff: 'none' } },
  { area: 'Program steps', levels: { admin: 'edit', caseholder: 'edit', nurse: 'view', houseStaff: 'view' } },
  { area: 'Program records (interviews, tests)', levels: { admin: 'edit', caseholder: 'edit', nurse: 'view', houseStaff: 'view' } },
  { area: 'Behavior and incident notes', levels: { admin: 'edit', caseholder: 'edit', nurse: 'view', houseStaff: 'edit' } },
  { area: 'Resident belongings', levels: { admin: 'edit', caseholder: 'edit', nurse: 'view', houseStaff: 'edit' } },
  { area: 'Dorms and beds', note: 'Only an administrator adds or changes dorms', levels: { admin: 'edit', caseholder: 'edit', nurse: 'view', houseStaff: 'view' } },
  { area: 'Billing and payments', levels: { admin: 'edit', caseholder: 'none', nurse: 'none', houseStaff: 'none' } },
  { area: 'Facility stock', levels: { admin: 'edit', caseholder: 'none', nurse: 'view', houseStaff: 'none' } },
  { area: 'Calendar', levels: { admin: 'edit', caseholder: 'edit', nurse: 'edit', houseStaff: 'view' } },
  { area: 'Visitors', levels: { admin: 'edit', caseholder: 'edit', nurse: 'edit', houseStaff: 'edit' } },
  { area: 'Reports', levels: { admin: 'view', caseholder: 'view', nurse: 'none', houseStaff: 'none' } },
  { area: 'Activity log', levels: { admin: 'view', caseholder: 'none', nurse: 'none', houseStaff: 'none' } },
  { area: 'Staff accounts and settings', levels: { admin: 'edit', caseholder: 'none', nurse: 'none', houseStaff: 'none' } },
];
