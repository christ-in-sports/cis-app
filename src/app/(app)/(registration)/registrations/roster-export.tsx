'use client';

import { useState } from 'react';
import { Dialog } from 'radix-ui';
import Papa from 'papaparse';
import { PrimaryButton, SecondaryButton } from '@/components/cis/button';
import { ChoiceGroup } from '@/components/cis/form';
import { compareText } from '@/lib/table-sort';
import type { Division } from '@/lib/attendance';
import type { RosterEntry } from './registrations-client';

type ExportDivision = Division | 'both';

const CHOICES = [
  { value: 'juniors', label: 'Juniors only' },
  { value: 'ambassadors', label: 'Ambassadors only' },
  { value: 'both', label: 'Both' },
] as const;

/** Export the selected divisions from the full season roster, independent of table filters. */
export function RosterExport({ rows }: { rows: readonly RosterEntry[] }) {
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
    const csv = Papa.unparse({
      fields: [
        'first_name', 'last_name', 'dob', 'gender', 'grade', 'division', 'tshirt_size',
        'home_address', 'email', 'phone', 'guardian_name', 'guardian_phone',
        'guardian_email', 'emergency_contact_name', 'emergency_contact_phone', 'allergies',
      ],
      data: selected.map((r) => [
        r.kid.first_name, r.kid.last_name, r.kid.dob, r.kid.gender, r.grade, r.division,
        r.tshirt_size, r.kid.home_address, r.kid.email ?? '', r.kid.phone ?? '',
        r.kid.guardian_name, r.kid.guardian_phone, r.kid.guardian_email,
        r.kid.emergency_contact_name, r.kid.emergency_contact_phone, r.kid.allergies ?? '',
      ]),
    }, { escapeFormulae: true });
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `cis-registrations-${division}-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    setOpen(false);
  }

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
