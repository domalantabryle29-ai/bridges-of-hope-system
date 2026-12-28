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
