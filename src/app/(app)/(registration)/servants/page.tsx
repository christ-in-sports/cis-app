/**
 * `/servants` -- the current season's servant registrations.
 *
 * Director-only. A registration holds a DOB, a home address and emergency contacts,
 * so only a Director reads other servants' rows. RLS is the boundary
 * (`servant_registrations` is readable by its owner and by `has_role('director')`);
 * this redirect only spares anyone else an empty screen.
 */

import { redirect } from 'next/navigation';

import { BoardHeader } from '@/components/cis/board-shell';
import { RegistrationColumn } from '@/components/cis/registration-frame';
import { Sheet, SheetHeading } from '@/components/cis/sheet';
import { checkRole } from '@/lib/auth/roles';
import { loadServantRegistrations } from './registration-data';
import ServantsClient from './servants-client';

export const dynamic = 'force-dynamic';

export default async function ServantsPage() {
  const { supabase, userId, hasRole } = await checkRole('director');

  if (userId === null) redirect('/login?redirect=/servants');
  if (!hasRole) redirect('/');

  const { data: season } = await supabase
    .from('seasons')
    .select('id, name')
    .eq('is_current', true)
    .maybeSingle();

  if (!season) {
    return (
      <>
        <BoardHeader kicker="Director" title="Servants" />
        <RegistrationColumn>
          <Sheet tone="paper" className="flex flex-col gap-cis-2 px-cis-5 pb-cis-6 pt-cis-6">
            <SheetHeading>No active season</SheetHeading>
            <p className="m-0 text-cis-base leading-[1.5]">
              Servants register for the current season, and there is not one right now. Start the
              new season first.
            </p>
          </Sheet>
        </RegistrationColumn>
      </>
    );
  }

  const registrations = await loadServantRegistrations(supabase, season.id);
  return <ServantsClient seasonName={season.name} {...registrations} />;
}
