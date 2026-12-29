'use client';

import { useState } from 'react';
import { Dialog } from 'radix-ui';
import Papa from 'papaparse';
import { PrimaryButton, SecondaryButton } from '@/components/cis/button';
import { ChoiceGroup } from '@/components/cis/form';
import { compareText } from '@/lib/table-sort';
import type { Division } from '@/lib/attendance';
import type { RosterEntry } from './registrations-client';
import { rosterCsvTable } from './roster-csv';

type ExportDivision = Division | 'both';

const CHOICES = [
  { value: 'juniors', label: 'Juniors only' },
  { value: 'ambassadors', label: 'Ambassadors only' },
  { value: 'both', label: 'Both' },
] as const;

/**
 * Export the selected divisions from the full season roster, independent of
 * table filters. Columns: `roster-csv.ts`.
 */
export function RosterExport({ rows, isDirector, inline = false }: { inline?: boolean; rows: readonly RosterEntry[]; isDirector: boolean }) {
  const [open, setOpen] = useState(false);
  const [division, setDivision] = useState<ExportDivision>('both');
  const selected = rows
    .filter((row) => division === 'both' || row.division === division)
    .sort((a, b) =>
      Number(a.division === 'ambassadors') - Number(b.division === 'ambassadors') ||
      a.grade - b.grade ||
      compareText(a.kid.first_name, b.kid.first_name) ||
      compareText(a.kid.last_name, b.kid.last_name),
    );

  function download() {
    const csv = Papa.unparse(rosterCsvTable(selected, { forDirector: isDirector }), {
      escapeFormulae: true,
    });
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `cis-registrations-${division}-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    setOpen(false);
  }

  const options = <>
    <ChoiceGroup
      name="export-division"
      legend="Which divisions?"
      choices={CHOICES}
      value={division}
      onChange={setDivision}
    />
    <p className="m-0 text-cis-sm text-cis-ink-muted" role="status">
      {selected.length} {selected.length === 1 ? 'CISer' : 'CISers'} to export.
      {' '}Sorted by division (Juniors first), grade, then first and last name.
    </p>
  </>;
  if (inline) return <>
    {options}
    <PrimaryButton onClick={download} disabled={selected.length === 0}>Download CSV</PrimaryButton>
  </>;

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger asChild>
        <SecondaryButton block className="sm:flex-1" disabled={rows.length === 0}>
          Export CSV
        </SecondaryButton>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/80" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-50 flex max-h-[90dvh] w-[calc(100%_-_2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 flex-col gap-cis-4 overflow-y-auto rounded-cis-sheet bg-cis-paper-light p-cis-5 text-cis-ink shadow-lg">
          <Dialog.Title className="m-0 font-cis-display text-cis-xl">Export CISers</Dialog.Title>
          <Dialog.Description className="m-0 text-cis-base">
            Export all registered CISers in the selected divisions. Page filters do not apply.
          </Dialog.Description>
          {options}
          <div className="flex flex-col gap-cis-2 sm:flex-row">
            <PrimaryButton block onClick={download} disabled={selected.length === 0}>
              Download CSV
            </PrimaryButton>
            <Dialog.Close asChild><SecondaryButton block>Cancel</SecondaryButton></Dialog.Close>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
