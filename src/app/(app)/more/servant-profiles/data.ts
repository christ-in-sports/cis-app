import type { MyRoles } from '@/lib/auth/roles';
import { servingRoles, SERVING_ROLES, type ServantProfile } from '@/lib/registration/servant-profiles';

export async function currentServantSeason(supabase: MyRoles['supabase']) {
  const { data, error } = await supabase.from('seasons').select('id, name').eq('is_current', true).maybeSingle();
  if (error) throw new Error('Could not load the current season.');
  return data as { id: string; name: string } | null;
}

export async function loadServantProfiles(supabase: MyRoles['supabase'], seasonId: string) {
  const people = new Map<string, ServantProfile>();
  const limit = 500;
  for (let start = 0; ; start += limit) {
    const { data, error } = await supabase.from('user_roles')
      .select('user_id, role, profiles!user_roles_user_id_fkey!inner(display_name, email)')
      .in('role', [...SERVING_ROLES]).order('user_id').order('role').range(start, start + limit - 1);
    if (error) throw new Error('Could not load servant roles.');
    for (const grant of data ?? []) {
      const profile = Array.isArray(grant.profiles) ? grant.profiles[0] : grant.profiles;
      const person = people.get(grant.user_id) ?? {
        id: grant.user_id, name: profile?.display_name ?? profile?.email ?? 'Unnamed',
        email: profile?.email ?? '', roles: [], division: null,
      };
      person.roles = servingRoles([...person.roles, grant.role]);
      people.set(person.id, person);
    }
    if ((data?.length ?? 0) < limit) break;
  }
  for (let start = 0; ; start += limit) {
    const { data, error } = await supabase.from('servant_season_assignments').select('user_id, division')
      .eq('season_id', seasonId).order('user_id').range(start, start + limit - 1);
    if (error) throw new Error('Could not load servant divisions.');
    for (const assignment of data ?? []) {
      const person = people.get(assignment.user_id);
      if (person) person.division = assignment.division;
    }
    if ((data?.length ?? 0) < limit) break;
  }
  return [...people.values()].sort((a, b) => a.name.localeCompare(b.name) || a.email.localeCompare(b.email));
}
