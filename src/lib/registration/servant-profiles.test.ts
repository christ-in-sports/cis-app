import Papa from 'papaparse';
import { servantRoleExport, servantRolesCsv, servingRoles, type ServantProfile } from './servant-profiles';

it('matches any selected role, includes all serving roles, and sorts by roles then division then name', () => {
  const profile = (name: string, division: ServantProfile['division'], roles = servingRoles(['program', 'coach', 'parent'])) => ({
    id: name, name, email: `${name}@local.test`, division, roles,
  });
  const people = [
    profile('Alma', null), profile('Ava', 'ambassadors'),
    profile('Gwen', 'juniors'), profile('Dima', 'juniors'), profile('Una', 'juniors', ['prayer']),
    profile('Lena', 'ambassadors', ['coach']), profile('Eli', 'juniors', ['program']),
  ];
  const rows = servantRoleExport(people, ['coach', 'program']);
  expect(rows.map(row => row.person.name)).toEqual(['Lena', 'Dima', 'Gwen', 'Ava', 'Alma', 'Eli']);
  expect(servantRoleExport(people, [])).toHaveLength(7);
  const { data } = Papa.parse(servantRolesCsv(rows, '2027'), { header: true });
  expect(data[1]).toEqual({
    Season: '2027', Name: 'Dima', Email: 'Dima@local.test', Roles: 'Coach, Program Team', Division: 'Juniors',
  });
  expect(data[4]).toMatchObject({ Division: 'Unassigned' });
});
