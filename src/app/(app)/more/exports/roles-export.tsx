'use client';

import { useState } from 'react';
import Link from 'next/link';
import { PrimaryButton, SecondaryButton } from '@/components/cis/button';
import { TickRow } from '@/components/cis/form';
import { ROLE_LABELS } from '@/lib/auth/app-roles';
import { servantRoleExport, servantRolesCsv, SERVING_ROLES, type ServantProfile, type ServingRole } from '@/lib/registration/servant-profiles';

import { useHydrated } from '@/lib/use-hydrated';

export function RolesExport({ people, season }: { people: readonly ServantProfile[]; season: string }) {
  const ready = useHydrated();
  const [selected, setSelected] = useState<ServingRole[]>([]);
  const rows = servantRoleExport(people, selected);
  function download() {
    const csv = servantRolesCsv(rows, season);
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `cis-servant-roles-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  return <>
    <fieldset className="rounded-cis-chip border border-cis-rule p-3">
      <legend className="px-1 font-bold">Filter by serving role</legend>
      <p className="text-cis-sm text-cis-ink-muted">This export includes servants who marked themselves as serving for {season}. Leave all roles unchecked to include every eligible servant. Each row lists all serving roles they hold.</p>
      <div className="mt-2 grid gap-x-4 sm:grid-cols-2">
        {SERVING_ROLES.map(role => (
          <TickRow key={role} disabled={!ready} checked={selected.includes(role)} onChange={checked => setSelected(previous =>
            checked ? [...previous, role] : previous.filter(item => item !== role)
          )}>{ROLE_LABELS[role]}</TickRow>
        ))}
      </div>
      {selected.length > 0 && <SecondaryButton onClick={() => setSelected([])}>Clear selection</SecondaryButton>}
    </fieldset>
    <p role="status" className="text-cis-sm">{rows.length} servants to export · {season}</p>
    <div className="flex flex-wrap items-center gap-3">
      <PrimaryButton onClick={download} disabled={!ready || !rows.length}>Download CSV</PrimaryButton>
      <Link href="/more/servant-profiles" className="inline-flex min-h-11 items-center font-bold underline">Assign servant divisions</Link>
    </div>
  </>;
}
