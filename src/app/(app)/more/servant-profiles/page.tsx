import { redirect } from 'next/navigation';
import { BoardHeader } from '@/components/cis/board-shell';
import { RegistrationColumn } from '@/components/cis/registration-frame';
import { Sheet } from '@/components/cis/sheet';
import { ROLE_LABELS } from '@/lib/auth/app-roles';
import { getMyRoles } from '@/lib/auth/roles';
import { DIVISION_NAME } from '@/lib/competition/labels';
import { servingRoles, type ServantDivision } from '@/lib/registration/servant-profiles';
import { currentServantSeason, loadServantProfiles } from './data';
import { ServantDirectory } from './directory';

export default async function ServantProfilesPage() {
  const { supabase, userId, roles } = await getMyRoles();
  if (!userId) redirect('/login?redirect=/more/servant-profiles');
  const held = servingRoles(roles);
  if (!held.length) redirect('/more');
  const director = roles.has('director');
  const season = await currentServantSeason(supabase);
  const title = director ? 'Servant profiles' : 'My serving profile';

  let details = null;
  if (season && director) {
    details = <ServantDirectory people={await loadServantProfiles(supabase, season.id)} season={season} />;
  } else if (season) {
    const { data, error } = await supabase.from('servant_season_assignments').select('division')
      .eq('season_id', season.id).eq('user_id', userId).maybeSingle();
    if (error) throw new Error('Could not load your serving division.');
    const division = data?.division as ServantDivision | null | undefined;
    details = <Sheet className="p-4">
      <dl className="space-y-3">
        <div><dt className="font-bold">Serving roles</dt><dd>{held.map(role => ROLE_LABELS[role]).join(', ')}</dd></div>
        <div><dt className="font-bold">Assigned division</dt><dd>{division ? DIVISION_NAME[division] : 'Unassigned'}</dd></div>
      </dl>
    </Sheet>;
  }

  return <>
    <BoardHeader title={title} meta={season?.name} />
    <RegistrationColumn>{details ?? <Sheet className="p-4">No current season.</Sheet>}</RegistrationColumn>
  </>;
}
