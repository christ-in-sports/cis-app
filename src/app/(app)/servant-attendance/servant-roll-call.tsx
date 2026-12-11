'use client';
import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { PrimaryButton, SecondaryButton } from '@/components/cis/button';
import { Field, FieldError, SelectInput, TextArea, TextInput } from '@/components/cis/form';
import { Sheet, SheetHeading } from '@/components/cis/sheet';
import { SERVANT_ATTENDANCE_LABELS, servantAttendanceCounts, type ServantAttendanceRecord, type ServantAttendanceStatus } from '@/lib/servant-attendance';
import { lockServantDay, markRemainingServants, markServant, refreshServantRoster } from './actions';

type Result = { ok: true; id?: string | void } | { ok: false; error: string };

function ServantRow({ dayId, record, locked }: { dayId: string; record: ServantAttendanceRecord; locked: boolean }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [excuse, setExcuse] = useState(record.excuse ?? '');
  const [pending, start] = useTransition();
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const save = (status: ServantAttendanceStatus, reason = '') => {
    setError(''); setSaved(false);
    start(async () => {
      try {
        const result = await markServant({ dayId, recordId: record.id, status, excuse: reason });
        if (!result.ok) setError(result.error);
        else { setSaved(true); setEditing(false); router.refresh(); }
      } catch { setError('Could not reach the server. Your change was not saved. Try again.'); }
    });
  };
  return <li className="space-y-3 border-b border-cis-rule py-4 last:border-0" aria-label={record.full_name}>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <p className="m-0 text-cis-md font-bold">{record.full_name}</p>
      <span className="font-bold">{SERVANT_ATTENDANCE_LABELS[record.status]}</span>
    </div>
    {record.excuse && <p className="whitespace-pre-wrap break-words text-cis-sm">Excuse: {record.excuse}</p>}
    {!locked && <>
      <div className="grid grid-cols-2 gap-2">
        {(['on_time', 'late', 'absent', 'excused'] as const).map((status) => <SecondaryButton key={status} disabled={pending}
          aria-label={`${SERVANT_ATTENDANCE_LABELS[status]} for ${record.full_name}`}
          aria-pressed={record.status === status}
          className={record.status === status ? 'bg-cis-action text-cis-ink-on-action hover:bg-cis-action-hover' : undefined}
          onClick={() => {
            if (status === 'excused') { setExcuse(record.excuse ?? ''); setEditing(true); setError(''); setSaved(false); }
            else save(status);
          }}>{SERVANT_ATTENDANCE_LABELS[status]}</SecondaryButton>)}
      </div>
      {editing && <form className="space-y-3" onSubmit={(event) => { event.preventDefault(); save('excused', excuse); }}>
        <Field label={`Excuse for ${record.full_name}`} hint="A reason is required for an excused absence.">{(props) => <TextArea {...props} autoFocus value={excuse} onChange={(event) => setExcuse(event.target.value)} required maxLength={1000} disabled={pending} />}</Field>
        <div className="flex flex-wrap gap-2">
          <PrimaryButton type="submit" disabled={pending || !excuse.trim()}>Save excuse</PrimaryButton>
          <SecondaryButton type="button" disabled={pending} onClick={() => setEditing(false)}>Cancel</SecondaryButton>
        </div>
      </form>}
      {record.status !== 'unmarked' && <button className="min-h-11 font-bold underline" disabled={pending} onClick={() => save('unmarked')}>Clear mark for {record.full_name}</button>}
    </>}
    {error && <FieldError>{error}</FieldError>}
    <p role="status" className="m-0 text-cis-sm text-cis-ink-muted">{pending ? 'Saving…' : saved ? 'Saved' : ''}</p>
  </li>;
}

export function ServantRollCall({ dayId, records, locked }: { dayId: string; records: ServantAttendanceRecord[]; locked: boolean }) {
  const router = useRouter();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<'all' | ServantAttendanceStatus>('all');
  const [pending, start] = useTransition();
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const counts = servantAttendanceCounts(records);
  const shown = records.filter((row) => (status === 'all' || row.status === status) && row.full_name.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()));
  const run = (work: () => Promise<Result>, success: string) => {
    setError(''); setMessage('');
    start(async () => {
      try {
        const result = await work();
        if (!result.ok) setError(result.error);
        else { setMessage(success); router.refresh(); }
      } catch { setError('Could not reach the server. Try again.'); }
    });
  };
  return <>
    <Sheet className="space-y-3 p-cis-4">
      <SheetHeading>{locked ? 'Attendance closed' : 'Take attendance'}</SheetHeading>
      <p>{counts.on_time} on time · {counts.late} late · {counts.absent} absent · {counts.excused} excused · {counts.unmarked} unmarked</p>
      {locked ? <p>Saved attendance and excuses are read-only. Reopen the day to make corrections.</p> : <>
        <PrimaryButton disabled={pending || counts.unmarked === 0} block onClick={() => run(() => markRemainingServants(dayId), 'All remaining unmarked servants were marked on time.')}>
          Mark all unmarked on time ({counts.unmarked})
        </PrimaryButton>
        <p className="text-cis-sm text-cis-ink-muted">Applies to everyone still unmarked, including names hidden by filters. Existing marks and excuses stay as saved.</p>
        <SecondaryButton disabled={pending} onClick={() => run(() => refreshServantRoster(dayId), 'Roster refreshed. Saved marks were kept.')}>Refresh roster</SecondaryButton>
        <p className="text-cis-sm text-cis-ink-muted">Adds newly registered serving servants without changing saved attendance.</p>
      </>}
      <SecondaryButton disabled={pending} onClick={() => run(() => lockServantDay(dayId, !locked), locked ? 'Attendance reopened.' : 'Attendance closed.')}>
        {locked ? 'Reopen attendance' : 'Close attendance'}
      </SecondaryButton>
      {error && <FieldError>{error}</FieldError>}
      <p role="status" className="text-cis-sm text-cis-ink-muted">{pending ? 'Saving…' : message}</p>
    </Sheet>
    <Sheet className="space-y-3 p-cis-4">
      <Field label="Search servants">{(props) => <TextInput {...props} type="search" value={search} onChange={(event) => setSearch(event.target.value)} />}</Field>
      <Field label="Show attendance">{(props) => <SelectInput {...props} value={status} onChange={(event) => setStatus(event.target.value as typeof status)}>
        <option value="all">Everyone</option>
        {Object.entries(SERVANT_ATTENDANCE_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </SelectInput>}</Field>
      <SheetHeading>Servant roll call</SheetHeading>
      {!records.length && <p>No serving servants are registered for this season yet. After they register, refresh this roster.</p>}
      {!!records.length && !shown.length && <p>No servants match your filters.</p>}
      <ul className="m-0 list-none p-0">{shown.map((record) => <ServantRow key={record.id} dayId={dayId} record={record} locked={locked || pending} />)}</ul>
    </Sheet>
  </>;
}
