import type { MyRoles } from '@/lib/auth/roles';
import { storedSheet } from '@/lib/season-template';
import { templateDraw } from '@/lib/competition/template-sync';
import { getSportsData } from '../data';

export async function loadTemplateWorkbook(supabase: MyRoles['supabase']) {
  const { data, error } = await supabase.from('season_templates').select('*');
  if (error) throw new Error('Could not load the season templates.');
  const saved = data.map(row => ({ ...row, plan: storedSheet.parse(row.plan) }));
  const { data: sports } = await getSportsData();
  const draws = sports.blocks.flatMap(block => {
    const draw = templateDraw(block, sports.games.filter(game => game.sport_block_id === block.id));
    return draw ? [draw] : [];
  });
  return { teams: sports.teams, draws, saved };
}
