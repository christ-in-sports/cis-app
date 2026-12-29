import { getMyRoles } from '@/lib/auth/roles';
import { redirect } from 'next/navigation';
import RegistrationsClient from './registrations-client';
import { loadRoster } from './roster-data';

export default async function RegistrationsPage() {
  const { supabase, userId, roles } = await getMyRoles();
  if (!userId) redirect('/login?redirect=/registrations');
  // Director and Admin see the roster; only Director manages it (payments,
  // consent, edits, attach, import). RLS enforces the same split.
  const canView = roles.has('director') || roles.has('admin');
  const isDirector = roles.has('director');
  const { entries, season } = await loadRoster(supabase);
  return <RegistrationsClient initial={entries} canView={canView} isDirector={isDirector} season={season} />;
}
