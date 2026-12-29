'use client';

import { useId, useState, useTransition } from 'react';
import Link from 'next/link';
import { Field, FieldError, SelectInput, TextInput } from '@/components/cis/form';
import { Sheet } from '@/components/cis/sheet';
import { ROLE_LABELS } from '@/lib/auth/app-roles';
import { DIVISION_NAME } from '@/lib/competition/labels';
import type { ServantDivision, ServantProfile } from '@/lib/registration/servant-profiles';
import { useHydrated } from '@/lib/use-hydrated';
import { assignServantDivision } from './actions';

function AssignmentRow({ person, seasonId, ready }: { person: ServantProfile; seasonId: string; ready: boolean }) {
  const id = useId();
  const [pending, start] = useTransition();
  const [status, setStatus] = useState<{ error: string | null }>();
  const [division, setDivision] = useState(person.division);
  return (
    <li className="grid gap-2 border-t border-cis-rule py-3 sm:grid-cols-[1fr_10rem]">
      <div>
        <p className="font-bold">{person.name}</p>
        <p className="break-all text-cis-sm text-cis-ink-muted">{person.email}</p>
        <p className="text-cis-sm">{person.roles.map(role => ROLE_LABELS[role]).join(', ')}</p>
      </div>
      <div>
        <label htmlFor={id} className="sr-only">Division for {person.name}</label>
        <SelectInput id={id} disabled={!ready || pending} value={division ?? ''} onChange={event => {
          const next = (event.target.value || null) as ServantDivision | null;
          start(async () => {
            setStatus(undefined);
            try {
              const result = await assignServantDivision({ seasonId, userId: person.id, division: next });
              if (!result.error) setDivision(next);
              setStatus(result);
            } catch {
              setStatus({ error: 'Could not save the division. Try again.' });
            }
          });
        }}>
          <option value="">Unassigned</option>
          <option value="juniors">{DIVISION_NAME.juniors}</option>
          <option value="ambassadors">{DIVISION_NAME.ambassadors}</option>
        </SelectInput>
        {status?.error ? <FieldError>{status.error}</FieldError> :
          <p role="status" className="text-cis-xs text-cis-ink-muted">{pending ? 'Saving…' : status ? 'Saved' : ''}</p>}
      </div>
    </li>
  );
}

export function ServantDirectory({ people, season }: { people: ServantProfile[]; season: { id: string; name: string } }) {
  const ready = useHydrated();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const query = search.trim().toLowerCase();
  const shown = people.filter(person => (filter === 'all' || (person.division ?? '') === filter) &&
    `${person.name} ${person.email}`.toLowerCase().includes(query));
  return (
    <Sheet className="space-y-3 p-4">
      <div className="grid gap-2 sm:grid-cols-2">
        <Field label="Search servants">{props => <TextInput {...props} type="search" value={search} onChange={event => setSearch(event.target.value)} />}</Field>
        <Field label="Show division">{props => <SelectInput {...props} value={filter} onChange={event => setFilter(event.target.value)}>
          <option value="all">All divisions</option><option value="">Unassigned</option>
          <option value="juniors">Juniors</option><option value="ambassadors">Ambassadors</option>
        </SelectInput>}</Field>
      </div>
      <Link href="/admin/roles" className="inline-flex min-h-11 items-center font-bold underline">Manage serving roles</Link>
      {shown.length ? <ul>{shown.map(person => <AssignmentRow key={person.id} person={person} seasonId={season.id} ready={ready} />)}</ul>
        : <p>No servants match these filters.</p>}
    </Sheet>
  );
}
