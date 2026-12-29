'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { checkRole } from '@/lib/auth/roles';

const assignment = z.object({
  seasonId: z.uuid(),
  userId: z.uuid(),
  division: z.enum(['juniors', 'ambassadors']).nullable(),
});

export async function assignServantDivision(input: unknown) {
  const parsed = assignment.safeParse(input);
  if (!parsed.success) return { error: 'Choose a valid servant and division.' };
  const { hasRole, supabase } = await checkRole('director');
  if (!hasRole) return { error: 'Only Directors can assign servant divisions.' };

  const { seasonId, userId, division } = parsed.data;
  const table = supabase.from('servant_season_assignments');
  const inserted = await table.insert({ season_id: seasonId, user_id: userId, division });
  if (inserted.error?.code === '23505') {
    const { data, error } = await table.update({ division })
      .eq('season_id', seasonId).eq('user_id', userId).select('user_id').maybeSingle();
    if (error || !data) return { error: 'Could not save the division. Check that this is the current season and the servant still has a serving role.' };
  } else if (inserted.error) {
    return { error: 'Could not save the division. Check that this is the current season and the servant still has a serving role.' };
  }

  revalidatePath('/more/servant-profiles');
  revalidatePath('/more/exports');
  return { error: null };
}
