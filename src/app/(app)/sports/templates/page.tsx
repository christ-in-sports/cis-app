import { redirect } from 'next/navigation';
import { getMyRoles } from '@/lib/auth/roles';
import { BoardHeader } from '@/components/cis/board-shell';
import { division, storedSheet } from '@/lib/season-template';
import { Workbook } from './workbook';

export default async function Templates({ searchParams }: { searchParams: Promise<{ division?: string }> }) {
  const { roles, supabase } = await getMyRoles();
  const edit = roles.has('director') || roles.has('program');
  if (!(edit || roles.has('admin') || roles.has('coach') || roles.has('prayer'))) redirect('/');
  const { data, error } = await supabase.from('season_templates').select('*');
  if (error) throw new Error('Could not load the season templates.');
  const saved = data.map(row => ({ ...row, plan: storedSheet.parse(row.plan) }));
  const { data: teams } = await supabase.from('ministry_teams')
    .select('name, color, division, seasons!inner(is_current)').eq('active', true).eq('seasons.is_current', true);
  return <>
    <BoardHeader sport title="Season templates" />
    <Workbook teams={teams ?? []} saved={saved} edit={edit} initial={division.catch('juniors').parse((await searchParams).division)} />
  </>;
}
