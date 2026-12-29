import { loadAttendanceAwards } from './export-data';
import { attendanceAccess } from '../data';
import AwardsClient from './awards-client';

export default async function AwardsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { supabase } = await attendanceAccess(true);
  const archived = (await searchParams).view === 'archive';
  return <AwardsClient archived={archived} rows={await loadAttendanceAwards(supabase, archived)} />;
}
