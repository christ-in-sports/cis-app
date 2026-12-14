import type { SummaryRow } from '@/lib/attendance';
import { attendanceAccess } from '../data';
import SummaryClient from './summary-client';

export default async function SummaryPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { supabase, canManage } = await attendanceAccess();
  const params = await searchParams;
  const archived = params.view === 'archive';
  const { data, error } = await supabase.rpc('attendance_archive_summary', { p_archived: archived });
  if (error) throw new Error('Could not load the attendance summary.');
  const rows: SummaryRow[] = data ?? [];
  const teamIds = [...new Set(rows.flatMap(row => row.team_id ? [row.team_id] : []))];
  const colors = teamIds.length
    ? await supabase.from('ministry_teams').select('id, color').in('id', teamIds)
    : { data: [] };
  const teamColors = new Map(colors.data?.map(team => [team.id, team.color]));
  return <SummaryClient archived={archived} rows={rows.map(row => ({ ...row, team_color: row.team_id ? teamColors.get(row.team_id) : undefined }))} canManage={canManage} />;
}
