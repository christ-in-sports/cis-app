'use client';

import { useRouter } from 'next/navigation';
import { useTransition } from 'react';
import { Field, SelectInput } from '@/components/cis/form';
import { useHydrated } from '@/lib/use-hydrated';
import { EXPORT_GROUPS, type ExportChoice } from './options';

export function ExportPicker({ options, selected }: { options: readonly ExportChoice[]; selected: string }) {
  const router = useRouter();
  const ready = useHydrated();
  const [pending, start] = useTransition();

  return <Field label="Export type">{props => (
    <SelectInput {...props} value={selected} disabled={!ready || pending} onChange={event => {
      const kind = event.target.value;
      start(() => router.push(kind ? `/more/exports?kind=${encodeURIComponent(kind)}` : '/more/exports', { scroll: false }));
    }}>
      <option value="">Choose an export</option>
      {EXPORT_GROUPS.map(group => {
        const choices = options.filter(option => option.group === group);
        return choices.length > 0 && <optgroup key={group} label={group}>
          {choices.map(option => <option key={option.id} value={option.id}>{option.name}</option>)}
        </optgroup>;
      })}
    </SelectInput>
  )}</Field>;
}
