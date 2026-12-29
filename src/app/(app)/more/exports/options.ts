import type { AppRole } from '@/lib/auth/app-roles';

const attendanceRoles = ['director', 'admin', 'program', 'coach'] as const;

export const EXPORTS = [
  { id: 'kids', name: 'Kids registration data', roles: ['director', 'admin', 'program'] },
  { id: 'servants', name: 'Servant registrations', roles: ['director'] },
  { id: 'roles', name: 'Servant roles and divisions', roles: ['director'] },
  { id: 'attendance', name: 'Kids attendance summary', roles: attendanceRoles },
  { id: 'awards', name: 'Kids attendance awards', roles: ['director', 'admin', 'program'] },
  { id: 'servant-attendance', name: 'Servant attendance', roles: ['director'] },
  { id: 'schedule', name: 'Season and weekly schedules', roles: ['director', 'admin', 'program', 'coach', 'prayer'] },
  { id: 'qr', name: 'Attendance QR cards', roles: attendanceRoles },
] as const satisfies readonly { id: string; name: string; roles: readonly AppRole[] }[];

export function exportOptions(roles: ReadonlySet<AppRole>) {
  return EXPORTS.filter(option => option.roles.some(role => roles.has(role)));
}
