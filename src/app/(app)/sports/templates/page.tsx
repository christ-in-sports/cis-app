import { redirect } from 'next/navigation';
import { getMyRoles } from '@/lib/auth/roles';
import { BoardHeader } from '@/components/cis/board-shell';
import { division, storedSheet } from '@/lib/season-template';
import { templateDraw } from '@/lib/competition/template-sync';
import { getSportsData } from '../data';
import { Workbook } from './workbook';

export default async function Templates({ searchParams }: { searchParams: Promise<{ division?: string }> }) {
  const { roles, supabase } = await getMyRoles();
  const edit = roles.has('director') || roles.has('program');
  if (!(edit || roles.has('admin') || roles.has('coach') || roles.has('prayer'))) redirect('/');
  const { data, error } = await supabase.from('season_templates').select('*');
  if (error) throw new Error('Could not load the season templates.');
  const saved = data.map(row => ({ ...row, plan: storedSheet.parse(row.plan) }));
  const { data: sports } = await getSportsData();
  const draws = sports.blocks.flatMap(block => {
    const draw = templateDraw(block, sports.games.filter(game => game.sport_block_id === block.id));
    return draw ? [draw] : [];
  });
  return <>
    <BoardHeader sport title="Season templates" />
    <Workbook teams={sports.teams} draws={draws} saved={saved} edit={edit} initial={division.catch('juniors').parse((await searchParams).division)} />
  </>;
}
