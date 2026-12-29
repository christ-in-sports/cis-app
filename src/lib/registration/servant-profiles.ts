import Papa from 'papaparse';
import { ROLE_LABELS, type AppRole } from '@/lib/auth/app-roles';
import { DIVISION_NAME } from '@/lib/competition/labels';

export const SERVING_ROLES = ['admin', 'coach', 'director', 'prayer', 'program'] as const;
export type ServingRole = (typeof SERVING_ROLES)[number];
export type ServantDivision = keyof typeof DIVISION_NAME;

export type ServantProfile = {
  id: string;
  name: string;
  email: string;
  roles: ServingRole[];
  division: ServantDivision | null;
};

export function servingRoles(roles: Iterable<AppRole>) {
  const held = new Set(roles);
  return SERVING_ROLES.filter(role => held.has(role));
}

export function servantRoleExport(profiles: readonly ServantProfile[], selected: readonly ServingRole[]) {
  const ranks = { juniors: 0, ambassadors: 1 };
  return profiles
    .filter(person => !selected.length || person.roles.some(role => selected.includes(role)))
    .map(person => ({ person, roleList: person.roles.map(role => ROLE_LABELS[role]).join(', ') }))
    .sort((a, b) => a.roleList.localeCompare(b.roleList) ||
      (a.person.division ? ranks[a.person.division] : 2) - (b.person.division ? ranks[b.person.division] : 2) ||
      a.person.name.localeCompare(b.person.name) || a.person.email.localeCompare(b.person.email));
}

export function servantRolesCsv(rows: ReturnType<typeof servantRoleExport>, season: string) {
  return Papa.unparse({
    fields: ['Season', 'Name', 'Email', 'Roles', 'Division'],
    data: rows.map(({ person, roleList }) => [
      season, person.name, person.email, roleList, person.division ? DIVISION_NAME[person.division] : 'Unassigned',
    ]),
  }, { escapeFormulae: true });
}
