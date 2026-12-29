import type { QueryData } from '@supabase/supabase-js';
import type { MyRoles } from '@/lib/auth/roles';
import { embeddedOne } from '@/lib/attendance';
import { type PaymentMethod } from '@/lib/registration/payment';
import { signedPhotoUrls, toKidPhoto } from '@/lib/photo/signed-urls';
import type { RosterEntry } from './registrations-client';

export async function loadRoster(supabase: MyRoles['supabase'], includePhotos = true) {
  // A roster row is a kid plus their registration for the active season. The
  // season has to be resolved first because registrations are per-season now.
  const { data: season, error: seasonError } = await supabase
    .from('seasons')
    .select('id, name')
    .eq('is_current', true)
    .maybeSingle();

  if (seasonError) throw new Error('Could not load the current season.');
  if (!season) return { entries: [], season: null };

  const query = () => supabase.from('registrations')
    .select(
      `id, kid_id, grade, division, tshirt_size, top_sports, active,
       plays_outside_league, outside_sports, missed_sundays,
       consent_given_at, team_id,
       payments(id, amount_cents, method, received_at),
       kids!inner(
         id, first_name, last_name, dob, gender, allergies, home_address,
         email, phone, emergency_contact_name, emergency_contact_phone,
         guardian_name, guardian_phone, guardian_email, photo_path, parent_user_id
       )`
    )
    .eq('season_id', season.id)
    .order('id');
  const rows: QueryData<ReturnType<typeof query>> = [];
  const limit = 500;
  for (let start = 0; ; start += limit) {
    const { data, error } = await query().range(start, start + limit - 1);
    if (error) throw new Error('Could not load the roster.');
    rows.push(...(data ?? []));
    if ((data?.length ?? 0) < limit) break;
  }

  // `payments` comes back empty for anyone but an Admin: its RLS policy only
  // admits Admin and the kid's linked parent (ENG-9), so there is no need to
  // gate the embed here as well.
  const photoUrls = includePhotos ? await signedPhotoUrls(supabase, rows.map((r) => embeddedOne(r.kids)?.photo_path)) : new Map<string, string>();

  const entries: RosterEntry[] = rows.flatMap((r) => {
    const row = embeddedOne(r.kids);
    if (!row) return [];
    // The parent's id stays on the server: the screen only needs to know there is one.
    const { photo_path, parent_user_id, ...kid } = row;
    return [{
      registration_id: r.id,
      grade: r.grade,
      division: r.division,
      tshirt_size: r.tshirt_size,
      top_sports: r.top_sports,
      plays_outside_league: r.plays_outside_league,
      outside_sports: r.outside_sports,
      missed_sundays: r.missed_sundays ?? [],
      active: r.active,
      consent_given_at: r.consent_given_at,
      team_id: r.team_id,
      payments: (r.payments ?? []).map((p) => ({
        id: p.id,
        amount_cents: p.amount_cents,
        method: p.method as PaymentMethod,
        received_at: p.received_at,
      })),
      kid: { ...kid, has_parent: parent_user_id !== null, photo: includePhotos ? toKidPhoto(photo_path, photoUrls) : null },
    }];
  });

  return { entries, season };
}
