import type { MyRoles } from '@/lib/auth/roles';
import type { ServantListRow } from '@/lib/registration/servant-list';

const COLUMNS =
  'id, full_name, email, phone, evaluation_status, is_serving, sessions, juniors_subteams, ' +
  'ambassadors_subteams, juniors_other, ambassadors_other, notes, dates_missing, gender, dob, ' +
  'home_address, emergency_contact_name, emergency_contact_phone, created_at, updated_at';

export async function loadServantRegistrations(supabase: MyRoles['supabase'], seasonId: string) {
  const rows: ServantListRow[] = [];
  const size = 500;
  for (let start = 0; ; start += size) {
    const { data, error } = await supabase.from('servant_registrations').select(COLUMNS)
      .eq('season_id', seasonId).order('full_name').order('id').range(start, start + size - 1);
    if (error) return { rows: [], loadFailed: true };
    rows.push(...(data ?? []) as unknown as ServantListRow[]);
    if ((data?.length ?? 0) < size) return { rows, loadFailed: false };
  }
}
