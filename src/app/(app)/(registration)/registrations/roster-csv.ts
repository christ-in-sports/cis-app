/**
 * The columns of the CISers CSV export: every field a kid's details panel
 * shows, so the file is a full copy of the season's registrations.
 *
 * The consent date and the payment columns are added only for a Director
 * (docs/decisions.md, 2026-12-29). RLS returns no payments to anyone else, so
 * for them the payment columns would only ever read "owes", which is wrong
 * rather than hidden.
 */

import { PAYMENT_METHOD_LABEL, REGISTRATION_FEE_CENTS, formatCents } from '@/lib/registration/payment';
import { stillOwes } from '@/lib/registration/payment-reminder';
import { formatSunday } from '@/lib/registration/sundays';
import type { RosterEntry } from './registrations-client';

type Cell = string | number;

const yesNo = (v: boolean | null): string => (v === null ? '' : v ? 'Yes' : 'No');

const BASE: ReadonlyArray<[field: string, value: (r: RosterEntry) => Cell]> = [
  ['first_name', (r) => r.kid.first_name],
  ['last_name', (r) => r.kid.last_name],
  ['dob', (r) => r.kid.dob],
  ['gender', (r) => r.kid.gender],
  ['grade', (r) => r.grade],
  ['division', (r) => r.division],
  ['tshirt_size', (r) => r.tshirt_size],
  ['home_address', (r) => r.kid.home_address],
  ['email', (r) => r.kid.email ?? ''],
  ['phone', (r) => r.kid.phone ?? ''],
  ['guardian_name', (r) => r.kid.guardian_name],
  ['guardian_phone', (r) => r.kid.guardian_phone],
  ['guardian_email', (r) => r.kid.guardian_email],
  ['emergency_contact_name', (r) => r.kid.emergency_contact_name],
  ['emergency_contact_phone', (r) => r.kid.emergency_contact_phone],
  ['allergies', (r) => r.kid.allergies ?? ''],
  ['top_sports', (r) => (r.top_sports ?? []).join(', ')],
  ['plays_outside_league', (r) => yesNo(r.plays_outside_league)],
  ['outside_sports', (r) => r.outside_sports ?? ''],
  ['sundays_missed', (r) => r.missed_sundays.map(formatSunday).join(', ')],
];

const DIRECTOR_ONLY: ReadonlyArray<[field: string, value: (r: RosterEntry) => Cell]> = [
  ['consent_received', (r) => r.consent_given_at?.slice(0, 10) ?? ''],
  ['amount_paid', (r) => formatCents(r.payments.reduce((sum, p) => sum + p.amount_cents, 0))],
  [
    'payment_methods',
    (r) => [...new Set(r.payments.map((p) => PAYMENT_METHOD_LABEL[p.method]))].join(', '),
  ],
  ['fee_status', (r) => (stillOwes(r.payments, REGISTRATION_FEE_CENTS) ? 'Owes' : 'Paid')],
];

export function rosterCsvTable(
  rows: readonly RosterEntry[],
  { forDirector }: { forDirector: boolean },
): { fields: string[]; data: Cell[][] } {
  const columns = forDirector ? [...BASE, ...DIRECTOR_ONLY] : BASE;
  return {
    fields: columns.map(([field]) => field),
    data: rows.map((r) => columns.map(([, value]) => value(r))),
  };
}
