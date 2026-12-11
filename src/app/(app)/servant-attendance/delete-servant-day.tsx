'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { DangerButton } from '@/components/cis/button';
import { FieldError } from '@/components/cis/form';
import { Sheet, SheetHeading } from '@/components/cis/sheet';
import { fmtDay } from '@/lib/attendance';
import { deleteServantDay } from './actions';

export function DeleteServantDay({ dayId, date }: { dayId: string; date: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState('');
  return <Sheet className="space-y-3 p-cis-4">
    <SheetHeading>Delete this day</SheetHeading>
    <p>Permanently removes this day’s attendance marks and excuses. Servant registrations and other attendance days are kept.</p>
    <DangerButton disabled={pending} onClick={() => {
      if (!window.confirm(`Delete servant attendance for ${fmtDay(date)}? All marks and excuses for this day will be permanently deleted. This cannot be undone.`)) return;
      setError('');
      start(async () => {
        try {
          const result = await deleteServantDay(dayId);
          if (!result.ok) setError(result.error);
          else { router.replace('/servant-attendance'); router.refresh(); }
        } catch { setError('Could not reach the server. Refresh and try again.'); }
      });
    }}>Delete attendance day</DangerButton>
    {error && <FieldError>{error}</FieldError>}
    <p role="status" className="text-cis-sm text-cis-ink-muted">{pending ? 'Deleting…' : ''}</p>
  </Sheet>;
}
