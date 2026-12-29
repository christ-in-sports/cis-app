import { getMyRoles } from '@/lib/auth/roles';
import { redirect } from 'next/navigation';
import RegistrationsClient from './registrations-client';
import { loadRoster } from './roster-data';

export default async function RegistrationsPage() {
  const { supabase, userId, roles } = await getMyRoles();
  if (!userId) redirect('/login?redirect=/registrations');
  const isAdmin = roles.has('director') || roles.has('admin');
  const { entries, season } = await loadRoster(supabase);
  return <RegistrationsClient initial={entries} isAdmin={isAdmin} season={season} />;
}
