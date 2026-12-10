import { redirect } from 'next/navigation';
import { checkRole } from '@/lib/auth/roles';

export async function servantAttendanceAccess() {
  const auth = await checkRole('director');
  if (!auth.userId) redirect('/login?redirect=/servant-attendance');
  if (!auth.hasRole) redirect('/');
  return auth;
}
