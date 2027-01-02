'use server';
import { revalidatePath } from 'next/cache';
import { checkAnyRole } from '@/lib/auth/roles';
import { AMBASSADORS_TEMPLATE_VERSION, saveInput, TEMPLATE_VERSION } from '@/lib/season-template';

export async function saveWeek(input: unknown) {
  const { userId, hasRole, supabase } = await checkAnyRole(['director', 'program']);
  if (!userId || !hasRole) return { error: 'Only Directors and Program can edit templates.' };
  const result = saveInput.safeParse(input);
  if (!result.success) return { error: result.error.issues[0].message };
  const { division, week, plan, revision } = result.data;
  const currentPlan = { ...plan, templateVersion: division === 'ambassadors' ? AMBASSADORS_TEMPLATE_VERSION : TEMPLATE_VERSION };
  const table = supabase.from('season_templates');
  const query = revision
    ? table.update({ plan: currentPlan, revision: crypto.randomUUID() }).eq('division', division).eq('week', week).eq('revision', revision)
    : table.insert({ division, week, plan: currentPlan });
  const { data, error } = await query.select('revision').maybeSingle();
  if (error && error.code !== '23505') return { error: 'Could not save this week. Try again.' };
  if (!data) return { error: 'Someone else saved this week. Copy your edits and reload before saving.' };
  revalidatePath('/sports/templates');
  return { revision: data.revision };
}
