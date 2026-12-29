import { loadAttendanceSummary } from './export-data';
import { attendanceAccess } from '../data';
import SummaryClient from './summary-client';

export default async function SummaryPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { supabase, canManage } = await attendanceAccess();
  const params = await searchParams;
  const archived = params.view === 'archive';
  return <SummaryClient archived={archived} rows={await loadAttendanceSummary(supabase, archived)} canManage={canManage} />;
}
