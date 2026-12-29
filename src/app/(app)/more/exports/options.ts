import type { AppRole } from '@/lib/auth/app-roles';

const attendanceRoles = ['director', 'admin', 'program', 'coach'] as const;

export const EXPORT_GROUPS = ['Kids', 'Servants', 'Schedules'] as const;

export type ExportChoice = { id: string; name: string; group: (typeof EXPORT_GROUPS)[number] };

export const EXPORTS = [
  { id: 'kids', name: 'Kids registration data', group: 'Kids', roles: ['director', 'admin', 'program'] },
  { id: 'attendance', name: 'Kids attendance summary', group: 'Kids', roles: attendanceRoles },
  { id: 'awards', name: 'Kids attendance awards', group: 'Kids', roles: ['director', 'admin', 'program'] },
  { id: 'qr', name: 'Attendance QR cards', group: 'Kids', roles: attendanceRoles },
  { id: 'servants', name: 'Servant registrations', group: 'Servants', roles: ['director'] },
  { id: 'roles', name: 'Servant roles and divisions', group: 'Servants', roles: ['director'] },
  { id: 'servant-attendance', name: 'Servant attendance', group: 'Servants', roles: ['director'] },
  { id: 'schedule', name: 'Season and weekly schedules', group: 'Schedules', roles: ['director', 'admin', 'program', 'coach', 'prayer'] },
] as const satisfies readonly (ExportChoice & { roles: readonly AppRole[] })[];

export function exportOptions(roles: ReadonlySet<AppRole>) {
  return EXPORTS.filter(option => option.roles.some(role => roles.has(role)));
}
