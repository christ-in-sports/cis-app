import Link from 'next/link';
import { redirect } from 'next/navigation';
import { BoardHeader } from '@/components/cis/board-shell';
import { secondaryButtonClasses } from '@/components/cis/button';
import { RegistrationColumn } from '@/components/cis/registration-frame';
import { Sheet, SheetHeading } from '@/components/cis/sheet';
import { getMyRoles } from '@/lib/auth/roles';
import { formatDay } from '@/lib/competition/labels';
import { cn } from '@/lib/utils';
import { RosterExport } from '../../(registration)/registrations/roster-export';
import { loadRoster } from '../../(registration)/registrations/roster-data';
import { loadServantRegistrations } from '../../(registration)/servants/registration-data';
import ServantsClient from '../../(registration)/servants/servants-client';
import { loadAttendanceAwards } from '../../attendance/awards/export-data';
import AwardsClient from '../../attendance/awards/awards-client';
import { loadAttendanceSummary } from '../../attendance/summary/export-data';
import SummaryClient from '../../attendance/summary/summary-client';
import { loadTemplateWorkbook } from '../../sports/templates/template-data';
import { Workbook } from '../../sports/templates/workbook';
import { currentServantSeason, loadServingServantProfiles } from '../servant-profiles/data';
import { exportOptions } from './options';
import { RolesExport } from './roles-export';

export default async function ExportsPage({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { roles, userId, supabase } = await getMyRoles();
  if (!userId) redirect('/login?redirect=/more/exports');
  const options = exportOptions(roles);
  if (!options.length) redirect('/more');
  const params = await searchParams;
  const selected = options.find(option => option.id === params.kind);
  const archived = params.view === 'archive';

  let controls = null;
  switch (selected?.id) {
    case 'kids': {
      const { entries, season } = await loadRoster(supabase, false);
      controls = season ? <RosterExport rows={entries} isAdmin={roles.has('director') || roles.has('admin')} inline /> : <p>No current season.</p>;
      break;
    }
    case 'servants': {
      const season = await currentServantSeason(supabase);
      controls = season ? <ServantsClient seasonName={season.name} {...await loadServantRegistrations(supabase, season.id)} exportOnly />
        : <p>No current season.</p>;
      break;
    }
    case 'roles': {
      const season = await currentServantSeason(supabase);
      controls = season ? <RolesExport people={await loadServingServantProfiles(supabase, season.id)} season={season.name} />
        : <p>No current season.</p>;
      break;
    }
    case 'attendance':
      controls = <SummaryClient archived={archived} rows={await loadAttendanceSummary(supabase, archived)} canManage={false} exportOnly />;
      break;
    case 'awards':
      controls = <AwardsClient archived={archived} rows={await loadAttendanceAwards(supabase, archived)} exportOnly />;
      break;
    case 'servant-attendance':
      controls = <div className="space-y-3">
        <p>Attendance records from all saved seasons.</p>
        <a href="/servant-attendance/export" download="servant-attendance.csv" className={secondaryButtonClasses}>Download CSV</a>
      </div>;
      break;
    case 'schedule':
      controls = <Workbook {...await loadTemplateWorkbook(supabase)} initial="juniors" edit={false} exportOnly />;
      break;
    case 'qr': {
      const { data, error } = await supabase.rpc('attendance_days_overview', { p_archived: archived });
      if (error) throw new Error('Could not load the QR card rosters.');
      const days = (data ?? []) as { id: string; date: string; total: number }[];
      const printable = days.filter(day => Number(day.total) > 0);
      controls = <>
        <nav aria-label="QR card attendance view" className="flex flex-wrap gap-2">
          <Link href="/more/exports?kind=qr" className={secondaryButtonClasses} aria-current={!archived ? 'page' : undefined}>Current</Link>
          <Link href="/more/exports?kind=qr&view=archive" className={secondaryButtonClasses} aria-current={archived ? 'page' : undefined}>Archived</Link>
        </nav>
        {printable.length ? <ul>{printable.map(day => <li key={day.id}>
          <Link className="inline-flex min-h-11 items-center font-bold underline" href={`/attendance/${day.id}/codes`}>
            Print cards for {formatDay(day.date)}
          </Link>
        </li>)}</ul> : <p>No attendance days with QR cards in this view.</p>}
      </>;
      break;
    }
  }

  return <>
    <BoardHeader title="Exports" />
    <RegistrationColumn>
      <Sheet className="p-4">
        <SheetHeading>Choose an export</SheetHeading>
        <nav aria-label="Export options" className="mt-3">
          <ul className="grid gap-2 sm:grid-cols-2">
            {options.map(option => <li key={option.id}>
              <Link href={`/more/exports?kind=${option.id}`} aria-current={option === selected ? 'page' : undefined}
                className={cn('flex min-h-11 items-center rounded-cis-chip border-2 border-cis-action px-3 py-2 font-bold',
                  option === selected && 'bg-cis-action text-cis-ink-on-action')}>
                {option.name}
              </Link>
            </li>)}
          </ul>
        </nav>
      </Sheet>
      {selected && <Sheet className="space-y-3 p-4">
        <SheetHeading>{selected.name}</SheetHeading>
        {controls}
      </Sheet>}
    </RegistrationColumn>
  </>;
}
