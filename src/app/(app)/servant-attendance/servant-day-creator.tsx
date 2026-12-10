'use client';
import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { PrimaryButton, SecondaryButton } from '@/components/cis/button';
import { Field, FieldError, TextInput } from '@/components/cis/form';
import { nextSunday } from '@/lib/attendance';
import { createServantDay } from './actions';

export function ServantDayCreator() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const [error, setError] = useState('');
  return <>
    <PrimaryButton onClick={() => setOpen(!open)} aria-expanded={open}>Create attendance day</PrimaryButton>
    {open && <form className="space-y-3" onSubmit={(event) => {
      event.preventDefault();
      const form = new FormData(event.currentTarget);
      setError('');
      start(async () => {
        try {
          const result = await createServantDay({ date: form.get('date') });
          if (!result.ok) setError(result.error);
          else router.push(`/servant-attendance/${result.id}`);
        } catch { setError('Could not reach the server. Try again.'); }
      });
    }}>
      <Field label="Date">{(props) => <TextInput {...props} name="date" type="date" defaultValue={nextSunday()} required disabled={pending} />}</Field>
      <p className="text-cis-sm text-cis-ink-muted">Includes everyone registered as serving for the current season.</p>
      <div className="flex flex-wrap gap-2">
        <PrimaryButton type="submit" disabled={pending}>{pending ? 'Creating…' : 'Create day'}</PrimaryButton>
        <SecondaryButton type="button" disabled={pending} onClick={() => setOpen(false)}>Cancel</SecondaryButton>
      </div>
    </form>}
    {error && <FieldError>{error}</FieldError>}
  </>;
}
