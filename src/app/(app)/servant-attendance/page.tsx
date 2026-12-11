import Link from 'next/link';
import { BoardHeader } from '@/components/cis/board-shell';
import { RegistrationColumn } from '@/components/cis/registration-frame';
import { Sheet, SheetHeading } from '@/components/cis/sheet';
import { secondaryButtonClasses } from '@/components/cis/button';
import { fmtDay, embeddedOne } from '@/lib/attendance';
import { servantAttendanceAccess } from './data';
import { ServantDayCreator } from './servant-day-creator';

export default async function ServantAttendancePage() {
  const { supabase } = await servantAttendanceAccess();
  const { data, error } = await supabase.from('servant_attendance_days')
    .select('id, date, locked, season:seasons(name), records:servant_attendance_records(status)')
    .order('date', { ascending: false });
  if (error) throw new Error('Could not load servant attendance.');
  return <>
    <BoardHeader title="Servant attendance" kicker="Director" />
    <RegistrationColumn>
      <Sheet className="space-y-3 p-cis-4"><ServantDayCreator /></Sheet>
      <Sheet className="space-y-3 p-cis-4">
        <SheetHeading>Export attendance</SheetHeading>
        <p>Download all saved days across seasons, including open and closed days. One row per servant per date, with their attendance status and excuse.</p>
        <a href="/servant-attendance/export" download="servant-attendance.csv" className={secondaryButtonClasses}>Export CSV</a>
      </Sheet>
      <Sheet className="space-y-3 p-cis-4">
        <SheetHeading>Attendance days</SheetHeading>
        {!data?.length && <p>No attendance days yet. Create one to take the roll call.</p>}
        {data?.map((day) => {
          const counts = day.records ?? [];
          return <Link key={day.id} href={`/servant-attendance/${day.id}`} className="block border-b border-cis-rule py-4 last:border-0">
            <span className="block text-cis-md font-bold">{fmtDay(day.date)}{day.locked ? ' · Closed' : ''}</span>
            <span className="block text-cis-sm text-cis-ink-muted">{embeddedOne(day.season)?.name}</span>
            <span className="block font-semibold">{counts.filter((r) => r.status === 'on_time').length} on time · {counts.filter((r) => r.status === 'late').length} late · {counts.filter((r) => r.status === 'absent').length} absent · {counts.filter((r) => r.status === 'excused').length} excused · {counts.filter((r) => r.status === 'unmarked').length} unmarked</span>
          </Link>;
        })}
      </Sheet>
    </RegistrationColumn>
  </>;
}
