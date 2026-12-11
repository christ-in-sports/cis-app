import { notFound } from 'next/navigation';
import Link from 'next/link';
import { BoardHeader } from '@/components/cis/board-shell';
import { RegistrationColumn } from '@/components/cis/registration-frame';
import { fmtDay } from '@/lib/attendance';
import { servantAttendanceDayId, type ServantAttendanceRecord } from '@/lib/servant-attendance';
import { servantAttendanceAccess } from '../data';
import { ServantRollCall } from '../servant-roll-call';
import { DeleteServantDay } from '../delete-servant-day';
import { LiveAttendance } from '../../attendance/live';

export default async function ServantAttendanceDay({ params }: { params: Promise<{ id: string }> }) {
  const { supabase } = await servantAttendanceAccess();
  const { id } = await params;
  if (!servantAttendanceDayId.safeParse(id).success) notFound();
  const { data: day, error } = await supabase.from('servant_attendance_days').select('id, date, locked').eq('id', id).maybeSingle();
  if (error) throw new Error('Could not load this attendance day.');
  if (!day) notFound();
  const { data: records, error: recordError } = await supabase.from('servant_attendance_records')
    .select('id, full_name, status, excuse, marked_at').eq('day_id', id).order('full_name');
  if (recordError) throw new Error('Could not load the servant roll call.');
  return <>
    <LiveAttendance />
    <BoardHeader title="Servant attendance" kicker={fmtDay(day.date)} />
    <RegistrationColumn>
      <Link href="/servant-attendance" className="inline-flex min-h-11 items-center font-bold underline">All attendance days</Link>
      <ServantRollCall dayId={day.id} locked={day.locked} records={(records ?? []) as ServantAttendanceRecord[]} />
      <DeleteServantDay dayId={day.id} date={day.date} />
    </RegistrationColumn>
  </>;
}
