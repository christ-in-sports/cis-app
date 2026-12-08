'use client';

import { Fragment, useMemo, useState } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import Papa from 'papaparse';
import { createClient } from '@/lib/supabase/client';
import { PhotoError } from '@/lib/photo/prepare';
import type { KidPhoto } from '@/lib/photo/types';
import { KidAvatar } from '@/components/cis/kid-avatar';
import { PhotoPicker } from '@/components/cis/photo-field';
import { replaceKidPhoto } from '../kid-photo-actions';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/components/ui/toast';
import { Sheet, SheetHeading, SheetRule } from '@/components/cis/sheet';
import { BoardHeader } from '@/components/cis/board-shell';
import { RegistrationColumn } from '@/components/cis/registration-frame';
import { SortHeader } from '@/components/cis/sort-header';
import { compareText, nextSort, sortRows as sortBy, type SortState } from '@/lib/table-sort';
import {
  attachKidToParent,
  deletePayment,
  findParentByEmail,
  recordPayments,
  setRegistrationsConsent,
} from './actions';
import { AttachParent } from './attach-parent';
import { TextParentLink } from './text-parent';
import { stillOwes } from '@/lib/registration/payment-reminder';
import {
  PaymentFields,
  PaymentsPanel,
  emptyPaymentDraft,
  type PaymentDraft,
  type PaymentEntry,
  type PaymentFieldErrors,
} from './payments';
import { formatCents } from '@/lib/registration/payment';
import { formatSunday } from '@/lib/registration/sundays';
import {
  PrimaryButton,
  SecondaryButton,
  DangerButton,
  secondaryButtonClasses,
} from '@/components/cis/button';
import Link from 'next/link';
import {
  type Division,
  DIVISION_SHORT,
  REGISTRATION_GRADES,
  defaultDivision,
  divisionAllowedForGrade,
} from '@/lib/attendance';

/** Mirrors the registrations_tshirt_size_values CHECK constraint. */
const TSHIRT_SIZES = ['YS', 'YM', 'YL', 'XS', 'S', 'M', 'L', 'XL', 'XXL'] as const;

export interface Kid {
  id: string;
  /** Signed link to the kid's photo; shown by KidAvatar (ENG-24). */
  photo?: KidPhoto | null;
  first_name: string;
  last_name: string;
  dob: string;
  gender: string;
  allergies: string | null;
  home_address: string;
  email: string | null;
  phone: string | null;
  emergency_contact_name: string;
  emergency_contact_phone: string;
  guardian_name: string;
  guardian_phone: string;
  guardian_email: string;
  /**
   * Whether a parent account is attached. A boolean, not the parent's id: the id
   * is not needed here, and Program Team and coaches read this page too.
   */
  has_parent: boolean;
}

/** A kid plus their registration for the active season. */
export interface RosterEntry {
  registration_id: string;
  grade: number;
  division: Division;
  tshirt_size: string;
  top_sports: string[] | null;
  /** Parent form answers; null / empty when never asked. */
  plays_outside_league: boolean | null;
  outside_sports: string | null;
  missed_sundays: string[];
  active: boolean;
  consent_given_at: string | null;
  team_id: string | null;
  /** Empty for anyone but an Admin -- RLS hides payments (ENG-9). */
  payments: PaymentEntry[];
  kid: Kid;
}

/**
 * Which outstanding chore the roster is narrowed to, if any. One at a time:
 * each mode offers tick boxes and a bulk action of its own, and a box ticked
 * for "consent received" must never be read as "paid".
 */
type ChaseMode = 'consent' | 'payment' | null;

interface FormState {
  first_name: string;
  last_name: string;
  dob: string;
  gender: string;
  allergies: string;
  home_address: string;
  email: string;
  phone: string;
  emergency_contact_name: string;
  emergency_contact_phone: string;
  guardian_name: string;
  guardian_phone: string;
  guardian_email: string;
  grade: string;
  division: string;
  tshirt_size: string;
}

const EMPTY: FormState = {
  first_name: '', last_name: '', dob: '', gender: '', allergies: '',
  home_address: '', email: '', phone: '',
  emergency_contact_name: '', emergency_contact_phone: '',
  guardian_name: '', guardian_phone: '', guardian_email: '',
  grade: '', division: '', tshirt_size: '',
};

function fmtDate(iso: string | null) {
  if (!iso) return '—';
  const [y, m, d] = iso.split('-');
  return `${parseInt(m, 10)}/${parseInt(d, 10)}/${y}`;
}

const nullIfBlank = (v: string) => (v.trim() === '' ? null : v.trim());

/**
 * A kid row as a write returns it, as the roster holds it: without the photo
 * columns the database adds (the roster never shows a raw path) and with the
 * photo it already had, which a write to the other columns does not change.
 */
function kidWithPhoto<T extends object>(
  row: T & { photo_path?: unknown; photo_updated_at?: unknown; parent_user_id?: string | null },
  photo: KidPhoto | null
): Kid {
  const { photo_path: _path, photo_updated_at: _at, parent_user_id, ...rest } = row;
  void _path;
  void _at;
  return { ...(rest as unknown as Kid), has_parent: parent_user_id != null, photo };
}

/**
 * Rebuilds a roster entry from the two rows a write returns. The list keeps its
 * own state, so it is updated from the write rather than by re-fetching --
 * `router.refresh()` alone would not help, since `rows` is seeded from a prop
 * and useState ignores later prop changes.
 */
function toEntry(reg: RosterEntry_Row, kid: Kid, payments: PaymentEntry[] = []): RosterEntry {
  return {
    registration_id: reg.id,
    grade: reg.grade,
    division: reg.division,
    tshirt_size: reg.tshirt_size,
    top_sports: reg.top_sports,
    plays_outside_league: reg.plays_outside_league,
    outside_sports: reg.outside_sports,
    missed_sundays: reg.missed_sundays ?? [],
    active: reg.active,
    consent_given_at: reg.consent_given_at,
    team_id: reg.team_id,
    payments,
    kid,
  };
}

/** The `registrations` columns a write returns, before the kid is attached. */
interface RosterEntry_Row {
  id: string;
  grade: number;
  division: Division;
  tshirt_size: string;
  top_sports: string[] | null;
  /** Parent form answers; null / empty when never asked. */
  plays_outside_league: boolean | null;
  outside_sports: string | null;
  missed_sundays: string[];
  active: boolean;
  consent_given_at: string | null;
  team_id: string | null;
}

// First name, then last: the order the names are shown in, as on Servants.
const byName = (a: RosterEntry, b: RosterEntry) =>
  compareText(a.kid.first_name, b.kid.first_name) || compareText(a.kid.last_name, b.kid.last_name);

const sortRows = (rows: RosterEntry[]) => [...rows].sort(byName);

type SortKey = 'name' | 'grade' | 'division';

const DIVISION_ORDER: Division[] = ['juniors', 'ambassadors'];

const COMPARE: Record<SortKey, (a: RosterEntry, b: RosterEntry) => number> = {
  name: byName,
  grade: (a, b) => a.grade - b.grade,
  // Juniors before Ambassadors, the age order, rather than alphabetical.
  division: (a, b) => DIVISION_ORDER.indexOf(a.division) - DIVISION_ORDER.indexOf(b.division),
};

export default function RegistrationsClient({
  initial,
  isAdmin,
  season,
}: {
  initial: RosterEntry[];
  /** Holds Director or Admin: roster, payments and CSV import. */
  isAdmin: boolean;
  season: { id: string; name: string } | null;
}) {
  const supabase = createClient();
  const { toast } = useToast();

  // Sorted here, not by the query. page.tsx orders by `last_name` on the
  // embedded `kids`, which sorts *within* each embed rather than ordering the
  // registrations -- so the roster arrives in no particular order, and only
  // looked sorted once an edit ran it through sortRows. At 300 kids an
  // unalphabetised roster is unscannable.
  const [rows, setRows] = useState<RosterEntry[]>(() => sortRows(initial));
  const [search, setSearch] = useState('');
  const [divisionFilter, setDivisionFilter] = useState<'all' | Division>('all');
  const [sort, setSort] = useState<SortState<SortKey>>({ key: 'name', dir: 'asc' });
  const onSort = (key: SortKey) => setSort((s) => nextSort(s, key));
  const [saving, setSaving] = useState(false);

  const [editing, setEditing] = useState<RosterEntry | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY);
  const [showForm, setShowForm] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [chase, setChase] = useState<ChaseMode>(null);

  // Narrowing to kids with no photo is a view someone may want to share or come
  // back to, so it lives in the address (`?photo=missing`), not in state. It has
  // no bulk action, which is why it is not a `ChaseMode`.
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const missingPhotoOnly = searchParams.get('photo') === 'missing';
  const togglePhotoFilter = () => {
    const next = new URLSearchParams(searchParams.toString());
    if (missingPhotoOnly) next.delete('photo');
    else next.set('photo', 'missing');
    const query = next.toString();
    // Next.js ties this to `useSearchParams` without a server round trip.
    window.history.replaceState(null, '', query ? `${pathname}?${query}` : pathname);
  };
  const [consentBusy, setConsentBusy] = useState(false);
  const [paymentBusy, setPaymentBusy] = useState(false);
  const [bulkPayment, setBulkPayment] = useState<PaymentDraft>(emptyPaymentDraft);
  const [bulkPaymentErrors, setBulkPaymentErrors] = useState<PaymentFieldErrors>({});
  const [selected, setSelected] = useState<Set<string>>(new Set());

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const matching = rows.filter((r) => {
      if (divisionFilter !== 'all' && r.division !== divisionFilter) return false;
      if (chase === 'consent' && r.consent_given_at !== null) return false;
      if (chase === 'payment' && r.payments.length > 0) return false;
      if (missingPhotoOnly && r.kid.photo) return false;
      if (!q) return true;
      return [
        r.kid.first_name, r.kid.last_name, r.kid.guardian_name,
        r.kid.guardian_phone, r.kid.guardian_email, r.kid.phone,
      ].some((v) => v?.toLowerCase().includes(q));
    });
    return sortBy(matching, COMPARE[sort.key], sort.dir, byName);
  }, [rows, search, divisionFilter, chase, missingPhotoOnly, sort]);

  /** Every kid needs a photo; these are the ones still without. */
  const missingPhoto = useMemo(() => rows.filter((r) => !r.kid.photo).length, [rows]);

  const missingConsent = useMemo(
    () => rows.filter((r) => r.consent_given_at === null).length,
    [rows],
  );

  /** No payment recorded at all. A partial payment counts as started, not owed. */
  const unpaid = useMemo(
    () => rows.filter((r) => r.payments.length === 0).length,
    [rows],
  );

  const divisionCounts = useMemo(() => {
    const counts: Record<Division, number> = { juniors: 0, ambassadors: 0 };
    rows.forEach((r) => {
      counts[r.division] += 1;
    });
    return counts;
  }, [rows]);

  const openNew = () => {
    setEditing(null);
    setForm(EMPTY);
    setShowForm(true);
  };

  const openEdit = (r: RosterEntry) => {
    setEditing(r);
    setForm({
      first_name: r.kid.first_name,
      last_name: r.kid.last_name,
      dob: r.kid.dob,
      gender: r.kid.gender,
      allergies: r.kid.allergies ?? '',
      home_address: r.kid.home_address,
      email: r.kid.email ?? '',
      phone: r.kid.phone ?? '',
      emergency_contact_name: r.kid.emergency_contact_name,
      emergency_contact_phone: r.kid.emergency_contact_phone,
      guardian_name: r.kid.guardian_name,
      guardian_phone: r.kid.guardian_phone,
      guardian_email: r.kid.guardian_email,
      grade: String(r.grade),
      division: r.division,
      tshirt_size: r.tshirt_size,
    });
    setShowForm(true);
  };

  const set = (k: keyof FormState, v: string) => {
    setForm((p) => {
      const next = { ...p, [k]: v };
      // Grade determines division for every grade except 7, which may choose.
      // Keeping them in step here means the database CHECK constraint never
      // has to reject what the form allowed.
      if (k === 'grade') {
        const implied = defaultDivision(parseInt(v, 10) || null);
        if (implied) next.division = implied;
        else if (p.division && !divisionAllowedForGrade(parseInt(v, 10), p.division as Division)) {
          next.division = '';
        }
      }
      return next;
    });
  };

  const kidPayload = () => ({
    first_name: form.first_name.trim(),
    last_name: form.last_name.trim(),
    dob: form.dob,
    gender: form.gender,
    allergies: nullIfBlank(form.allergies),
    home_address: form.home_address.trim(),
    email: nullIfBlank(form.email),
    phone: nullIfBlank(form.phone),
    emergency_contact_name: form.emergency_contact_name.trim(),
    emergency_contact_phone: form.emergency_contact_phone.trim(),
    guardian_name: form.guardian_name.trim(),
    guardian_phone: form.guardian_phone.trim(),
    guardian_email: form.guardian_email.trim(),
  });

  const registrationPayload = () => ({
    grade: parseInt(form.grade, 10),
    division: form.division,
    tshirt_size: form.tshirt_size,
  });

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!season) {
      toast({ title: 'No active season', variant: 'destructive' });
      return;
    }
    setSaving(true);

    if (editing) {
      const { data: kid, error: kidErr } = await supabase
        .from('kids').update(kidPayload()).eq('id', editing.kid.id).select().single();
      if (kidErr) {
        toast({ title: 'Update failed', description: kidErr.message, variant: 'destructive' });
        setSaving(false);
        return;
      }
      const { data: reg, error: regErr } = await supabase
        .from('registrations').update(registrationPayload())
        .eq('id', editing.registration_id).select().single();
      if (regErr) {
        toast({ title: 'Update failed', description: regErr.message, variant: 'destructive' });
        setSaving(false);
        return;
      }
      setRows((p) => sortRows(
        p.map((r) => (r.registration_id === editing.registration_id
          ? { ...r, ...toEntry(reg, kidWithPhoto(kid, editing.kid.photo ?? null), r.payments) }
          : r))
      ));
      toast({ title: 'Saved' });
      setShowForm(false);
      setSaving(false);
      return;
    }

    // A new roster entry spans two tables and the Supabase client has no
    // transaction, so on a failed registration insert the just-created kid is
    // removed again rather than left orphaned with no season registration.
    const { data: kid, error: kidErr } = await supabase
      .from('kids').insert(kidPayload()).select().single();
    if (kidErr) {
      toast({ title: 'Could not add', description: kidErr.message, variant: 'destructive' });
      setSaving(false);
      return;
    }

    const { data: reg, error: regErr } = await supabase.from('registrations').insert({
      ...registrationPayload(),
      kid_id: kid.id,
      season_id: season.id,
      source: 'manual',
    }).select().single();

    if (regErr) {
      await supabase.from('kids').delete().eq('id', kid.id);
      const dup = regErr.code === '23505';
      toast({
        title: dup ? 'Already registered' : 'Could not add',
        description: dup
          ? 'This kid already has a registration for the current season.'
          : regErr.message,
        variant: 'destructive',
      });
      setSaving(false);
      return;
    }

    setRows((p) => sortRows([...p, toEntry(reg, kidWithPhoto(kid, null))]));
    toast({ title: 'Registration added' });
    setShowForm(false);
    setSaving(false);
  };

  /**
   * Records or withdraws consent for one or more registrations.
   *
   * The timestamp and the attributed user are both set inside the database
   * function -- nothing here supplies them. One call covers the whole batch, so
   * a half-applied selection is not a state the Admin can end up in.
   */
  const applyConsent = async (ids: string[], received: boolean) => {
    if (ids.length === 0) return;

    setConsentBusy(true);
    const result = await setRegistrationsConsent(ids, received);
    setConsentBusy(false);

    if (!result.ok) {
      toast({
        title: 'Could not update consent',
        description: result.error,
        variant: 'destructive',
      });
      return;
    }

    const byId = new Map((result.rows ?? []).map((row) => [row.registrationId, row.consentGivenAt]));
    const next = rows.map((x) =>
      byId.has(x.registration_id)
        ? { ...x, consent_given_at: byId.get(x.registration_id) ?? null }
        : x
    );
    setRows(next);
    setSelected(new Set());

    // Clearing the last outstanding form ends the chase -- staying in the mode
    // would leave an empty roster and, since the chip only renders while there
    // is something to chase, no control left to switch the filter back off.
    if (received && next.every((x) => x.consent_given_at !== null)) {
      setChase(null);
    }

    toast({
      title: received
        ? `Consent recorded for ${ids.length} ${ids.length === 1 ? 'kid' : 'kids'}`
        : 'Consent cleared',
    });
  };

  /**
   * Records the same payment against one or more registrations. As with
   * consent, when it was recorded and by whom are set inside the database.
   * Returns the result so the per-kid form can show its own field errors.
   */
  const applyPayment = async (ids: string[], draft: PaymentDraft) => {
    setPaymentBusy(true);
    const result = await recordPayments(ids, draft);
    setPaymentBusy(false);

    if (!result.ok) {
      // Field problems are shown under the fields; only the rest needs a toast.
      if (!result.fieldErrors || Object.keys(result.fieldErrors).length === 0) {
        toast({ title: 'Could not record payment', description: result.error, variant: 'destructive' });
      }
      return result;
    }

    const added = new Map<string, PaymentEntry[]>();
    for (const p of result.payments ?? []) {
      const list = added.get(p.registrationId) ?? [];
      list.push({ id: p.id, amount_cents: p.amountCents, method: p.method, received_at: p.receivedAt });
      added.set(p.registrationId, list);
    }
    const next = rows.map((x) =>
      added.has(x.registration_id)
        ? { ...x, payments: [...x.payments, ...(added.get(x.registration_id) ?? [])] }
        : x
    );
    setRows(next);
    setSelected(new Set());

    // Same reasoning as consent: an empty chase leaves no chip to turn it off.
    if (chase === 'payment' && next.every((x) => x.payments.length > 0)) {
      setChase(null);
    }

    const amount = result.payments?.[0] ? formatCents(result.payments[0].amountCents) : '';
    toast({
      title: `${amount} recorded for ${ids.length} ${ids.length === 1 ? 'kid' : 'kids'}`,
    });
    return result;
  };

  const removePayment = async (registrationId: string, payment: PaymentEntry, kidName: string) => {
    if (!window.confirm(`Remove the ${formatCents(payment.amount_cents)} payment for ${kidName}?`)) return;

    setPaymentBusy(true);
    const result = await deletePayment(payment.id);
    setPaymentBusy(false);

    if (!result.ok) {
      toast({ title: 'Could not remove payment', description: result.error, variant: 'destructive' });
      return;
    }

    setRows((prev) =>
      prev.map((x) =>
        x.registration_id === registrationId
          ? { ...x, payments: x.payments.filter((p) => p.id !== payment.id) }
          : x
      )
    );
    toast({ title: 'Payment removed' });
  };

  const submitBulkPayment = async () => {
    const result = await applyPayment([...selected], bulkPayment);
    if (result.ok) {
      setBulkPayment(emptyPaymentDraft());
      setBulkPaymentErrors({});
    } else {
      setBulkPaymentErrors(result.fieldErrors ?? {});
    }
  };

  const toggleSelected = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  /**
   * The rows a tick box is offered on: visible, and still owing whatever the
   * current mode is chasing -- which the filter already guarantees.
   */
  const selectableIds = useMemo(
    () => (chase === null ? [] : filtered.map((r) => r.registration_id)),
    [filtered, chase],
  );

  const allSelected =
    selectableIds.length > 0 && selectableIds.every((id) => selected.has(id));

  /**
   * Whether to offer tick boxes.
   *
   * Only while a chase chip ("still owe a consent form", "haven't paid") is
   * on. Both are once-a-season chores, so a permanent column would tax every
   * other reading of the roster -- instead the chip is the way in: tap it and
   * the roster narrows to exactly the kids you are chasing, with a box against
   * each. Every visible row is missing that thing by definition, so ticking can
   * never overwrite a consent date that is already recorded.
   */
  const canSelect = isAdmin && chase !== null && selectableIds.length > 0;

  /** Switching or leaving a mode drops the selection with it. */
  const toggleChase = (mode: Exclude<ChaseMode, null>) => {
    setChase((current) => (current === mode ? null : mode));
    setSelected(new Set());
    setBulkPaymentErrors({});
  };

  const remove = async (r: RosterEntry) => {
    if (!window.confirm(
      `Remove ${r.kid.first_name} ${r.kid.last_name} from ${season?.name ?? 'this season'}? ` +
      `Their record is kept for other seasons.`
    )) return;

    const { error } = await supabase
      .from('registrations').delete().eq('id', r.registration_id);
    if (error) {
      toast({ title: 'Delete failed', description: error.message, variant: 'destructive' });
    } else {
      setRows((p) => p.filter((x) => x.registration_id !== r.registration_id));
      toast({ title: 'Removed from season' });
    }
  };

  const exportCsv = () => {
    const csv = Papa.unparse({
      fields: [
        'first_name', 'last_name', 'dob', 'gender', 'grade', 'division', 'tshirt_size',
        'home_address', 'email', 'phone', 'guardian_name', 'guardian_phone',
        'guardian_email', 'emergency_contact_name', 'emergency_contact_phone', 'allergies',
      ],
      data: filtered.map((r) => [
        r.kid.first_name, r.kid.last_name, r.kid.dob, r.kid.gender, r.grade, r.division,
        r.tshirt_size, r.kid.home_address, r.kid.email ?? '', r.kid.phone ?? '',
        r.kid.guardian_name, r.kid.guardian_phone, r.kid.guardian_email,
        r.kid.emergency_contact_name, r.kid.emergency_contact_phone, r.kid.allergies ?? '',
      ]),
    });
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `cis-registrations-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!isAdmin) {
    return (
      <>
        <BoardHeader kicker="Registration" title="CISers" />
        <RegistrationColumn>
          <Sheet tone="paper" className="flex flex-col gap-cis-3 px-cis-5 pb-cis-6 pt-cis-6">
            <SheetHeading className="text-cis-xl">Staff only</SheetHeading>
          </Sheet>
        </RegistrationColumn>
      </>
    );
  }

  // Grade 7 is the only grade that may pick; every other grade is implied by the
  // grade itself, so the select is locked to the one legal value.
  const gradeNumber = parseInt(form.grade, 10);
  const divisionLocked = !!form.grade && gradeNumber !== 7;

  return (
    <>
      {/* The Add button takes the header's right-hand slot, so the season and
          counts that used to sit under the title live in the filters sheet. */}
      <BoardHeader
        kicker="Registration"
        title="CISers"
        action={
          <PrimaryButton className="px-5" onClick={openNew} disabled={!season}>
            Add
          </PrimaryButton>
        }
      />
      <RegistrationColumn>

      {!season && (
        <Sheet tone="paper" className="px-cis-5 py-cis-5">
          <p className="m-0 text-cis-base leading-[1.5]">
            No season is marked current, so nobody can be registered yet.
          </p>
        </Sheet>
      )}

      {/* Everything that narrows the roster sits in one sheet. These controls
          would otherwise be loose on the page, where ink text and orange
          links are unreadable. */}
      <Sheet className="flex flex-col gap-cis-3 px-cis-4 pb-cis-4 pt-cis-4">
        <p className="m-0 text-cis-sm font-semibold text-cis-ink-muted">
          {season ? season.name : 'No active season'} · {rows.length} registered
          {filtered.length !== rows.length && ` · ${filtered.length} shown`}
        </p>
        <div className="flex gap-cis-2">
          <Input
            placeholder="Search name, guardian, phone…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-12 rounded-cis-chip border-2 border-cis-ink bg-cis-paper-light text-cis-base text-cis-ink placeholder:text-cis-ink-muted"
          />
          {/* By division rather than grade: Juniors and Ambassadors are how the
              program is run (teams, sports, attendance), and grade 7 can be in
              either, so a grade filter could not answer "who are the Juniors". */}
          <select
            aria-label="Division"
            value={divisionFilter}
            onChange={(e) => setDivisionFilter(e.target.value as 'all' | Division)}
            className="h-12 rounded-cis-chip border-2 border-cis-ink bg-cis-paper-light px-3 text-cis-base font-bold text-cis-ink"
          >
            <option value="all">All divisions</option>
            {(Object.keys(DIVISION_SHORT) as Division[]).map((d) => (
              <option key={d} value={d}>
                {DIVISION_SHORT[d]} ({divisionCounts[d]})
              </option>
            ))}
          </select>
        </div>

        {/* Chasing ~300 paper forms is only practical if the roster can be
            narrowed to who still owes one. Same toggle-chip pattern as the
            import screen's "Show only problems". */}
        {(missingConsent > 0 ||
          chase === 'consent' ||
          missingPhoto > 0 ||
          missingPhotoOnly ||
          (isAdmin && (unpaid > 0 || chase === 'payment'))) && (
          <div className="flex flex-wrap items-center gap-cis-2">
            {(missingConsent > 0 || chase === 'consent') && (
              <ChaseChip pressed={chase === 'consent'} onClick={() => toggleChase('consent')}>
                {missingConsent === 0
                  ? 'Everyone has a consent form'
                  : `${missingConsent} still owe a consent form`}
              </ChaseChip>
            )}
            {(missingPhoto > 0 || missingPhotoOnly) && (
              <ChaseChip pressed={missingPhotoOnly} onClick={togglePhotoFilter}>
                {missingPhoto === 0
                  ? 'Everyone has a photo'
                  : `${missingPhoto} still need a photo`}
              </ChaseChip>
            )}
            {/* Admin only: payments are invisible to every other staff role,
                so for them every kid would read as unpaid. */}
            {isAdmin && (unpaid > 0 || chase === 'payment') && (
              <ChaseChip pressed={chase === 'payment'} onClick={() => toggleChase('payment')}>
                {unpaid === 0 ? 'Everyone has paid something' : `${unpaid} haven't paid`}
              </ChaseChip>
            )}
            {canSelect && (
              <button
                type="button"
                onClick={() => setSelected(allSelected ? new Set() : new Set(selectableIds))}
                className="text-cis-sm font-bold text-cis-action underline underline-offset-2 hover:text-cis-action-hover"
              >
                {allSelected ? 'Clear selection' : `Tick all ${selectableIds.length} shown`}
              </button>
            )}
          </div>
        )}

      </Sheet>

      {selected.size > 0 && (
        <div className="sticky top-2 z-20 flex flex-wrap items-center gap-cis-3 rounded-cis-sheet bg-cis-ink px-cis-4 py-cis-3 text-cis-paper-light shadow-cis-sheet">
          <span className="text-cis-base font-bold">
            {selected.size} selected
          </span>
          <button
            type="button"
            onClick={() => setSelected(new Set())}
            className="text-cis-sm font-bold underline underline-offset-2"
          >
            Clear
          </button>
          {chase === 'payment' ? (
            <>
              <div className="w-full rounded-cis-chip bg-cis-paper-light p-cis-3 text-cis-ink">
                <PaymentFields
                  draft={bulkPayment}
                  onChange={setBulkPayment}
                  errors={bulkPaymentErrors}
                  idPrefix="Each kid's"
                />
              </div>
              <PrimaryButton
                className="ml-auto min-h-cis-tap-min px-5 text-cis-base"
                disabled={paymentBusy}
                onClick={submitBulkPayment}
              >
                {paymentBusy ? 'Saving…' : `Record for ${selected.size}`}
              </PrimaryButton>
            </>
          ) : (
            <PrimaryButton
              className="ml-auto min-h-cis-tap-min px-5 text-cis-base"
              disabled={consentBusy}
              onClick={() => applyConsent([...selected], true)}
            >
              {consentBusy ? 'Saving…' : `Mark ${selected.size} received`}
            </PrimaryButton>
          )}
        </div>
      )}

      {filtered.length === 0 ? (
        <Sheet className="flex flex-col gap-cis-2 px-cis-5 pb-cis-6 pt-cis-6 text-center">
          <SheetHeading className="text-cis-xl">
            {rows.length === 0
              ? 'No registrations yet'
              : chase !== null || missingPhotoOnly
                ? 'Nobody left to chase'
                : 'No matches'}
          </SheetHeading>
          <p className="m-0 text-cis-base leading-[1.5] text-cis-ink-muted">
            {rows.length === 0
              ? 'Tap Add to register a kid.'
              : chase === 'consent'
                ? 'Every kid matching these filters has a consent form recorded.'
                : chase === 'payment'
                  ? 'Every kid matching these filters has a payment recorded.'
                  : missingPhotoOnly
                    ? 'Every kid matching these filters has a photo.'
                    : 'Try a different search.'}
          </p>
          {/* The roster is empty at the start of a season, which is exactly
              when the once-a-year import matters. Saying so here is what makes
              the feature findable without anyone having to remember it. */}
          {rows.length === 0 && isAdmin && (
            <p className="m-0 text-cis-base leading-[1.5]">
              Registering a whole season?{' '}
              <Link
                href="/admin/imports"
                className="font-bold text-cis-action underline underline-offset-2 hover:text-cis-action-hover"
              >
                Import this year&apos;s roster from a CSV
              </Link>
              .
            </p>
          )}
        </Sheet>
      ) : (
        <Sheet className="flex flex-col gap-cis-3 px-cis-4 pb-cis-4 pt-cis-5">
          {/* A real table, per DESIGN_SYSTEM.md §3 -- a roster is tabular data,
              so it is not a grid of cards. Details expand into a row beneath
              rather than opening a second screen, which keeps the whole record
              reachable in one tap on a phone. */}
          <table className="w-full table-fixed border-collapse">
            <colgroup>
              {canSelect && <col className="w-[72px]" />}
              <col />
              <col className="w-[52px]" />
              <col className="w-[112px]" />
            </colgroup>
            <thead>
              <tr className="border-b-4 border-cis-ink-dark">
                {canSelect && (
                  <th scope="col" className="pb-2 pr-2 text-left text-cis-sm font-bold text-cis-ink-muted">
                    {chase === 'payment' ? 'Select' : 'Received'}
                  </th>
                )}
                <SortHeader label="Name" sortKey="name" sort={sort} onSort={onSort} />
                <SortHeader label="Grade" sortKey="grade" sort={sort} onSort={onSort} align="right" />
                <SortHeader label="Division" sortKey="division" sort={sort} onSort={onSort} className="pl-3" />
              </tr>
            </thead>
            <tbody>
              {filtered.map((r) => {
                const open = expanded === r.registration_id;
                const panelId = `roster-${r.registration_id}`;

                return (
                  <Fragment key={r.registration_id}>
                    {/* The whole row is the tap target, not just the name. On a
                        phone a 3-word link is a small thing to hit accurately, and
                        every cell in the row describes the same kid, so there is
                        nothing else a tap here could reasonably mean. */}
                    <tr
                      onClick={() => setExpanded(open ? null : r.registration_id)}
                      className={[
                        'group cursor-pointer align-top',
                        'hover:bg-[var(--cis-hover-wash)] active:bg-[var(--cis-press-wash)]',
                        open ? '' : 'border-b border-cis-rule',
                      ].join(' ')}
                    >
                      {canSelect && (
                        /* Swallows the click so ticking a box never also expands the
                           row -- while marking consent the checkbox is the point, and
                           a panel springing open under every tick would be in the way.
                           The label widens the target to the whole cell. */
                        <td className="py-[10px] pr-2" onClick={(e) => e.stopPropagation()}>
                          <label className="flex min-h-cis-tap-min cursor-pointer items-center">
                            <input
                              type="checkbox"
                              aria-label={
                                chase === 'payment'
                                  ? `Record payment for ${r.kid.first_name} ${r.kid.last_name}`
                                  : `Consent form received for ${r.kid.first_name} ${r.kid.last_name}`
                              }
                              checked={selected.has(r.registration_id)}
                              onChange={() => toggleSelected(r.registration_id)}
                              className="h-5 w-5 accent-[color:var(--cis-action)]"
                            />
                          </label>
                        </td>
                      )}
                      <td className="py-[10px] pr-[6px]">
                        <div className="flex items-center gap-cis-2">
                          <KidAvatar
                            size="sm"
                            firstName={r.kid.first_name}
                            lastName={r.kid.last_name}
                            photo={r.kid.photo}
                          />
                          <div className="min-w-0">
                            {/* Deliberately carries no onClick: the row above handles the
                                toggle, and both a pointer click and a keyboard Enter or
                                Space on this button raise a click that bubbles up to it.
                                The real <button> stays because it is what makes the row
                                focusable and announces its expanded state -- an onClick on
                                the <tr> alone would be unreachable without a mouse. */}
                            <button
                              type="button"
                              aria-expanded={open}
                              aria-controls={panelId}
                              className="text-left text-cis-base font-bold leading-[1.3] group-hover:underline"
                            >
                              {r.kid.first_name} {r.kid.last_name}
                            </button>
                            <div className="text-cis-xs font-semibold text-cis-ink-muted">
                              {fmtDate(r.kid.dob)}
                            </div>
                          </div>
                        </div>
                        {/* While chasing payments, text from the list without opening each
                            kid. Under the photo and name, so it has the cell's full width. */}
                        {chase === 'payment' && (
                          <TextParentLink
                            variant="link"
                            guardianName={r.kid.guardian_name}
                            guardianPhone={r.kid.guardian_phone}
                          />
                        )}
                      </td>
                      <td className="py-[10px] text-right text-cis-base font-extrabold tabular-nums">
                        {r.grade}
                      </td>
                      <td className="py-[10px] pl-3 text-cis-sm font-semibold leading-[1.35]">
                        {DIVISION_SHORT[r.division]}
                      </td>
                    </tr>

                    {open && (
                      <tr id={panelId} className="border-b border-cis-rule">
                        <td colSpan={canSelect ? 4 : 3} className="pb-cis-4">
                          <SheetRule className="mb-cis-3 h-[2px] rounded-none" />

                          <div className="mb-cis-3 flex flex-col gap-cis-2 text-cis-sm">
                            <span className="font-bold">
                              {r.kid.photo ? 'Photo on file' : 'No photo yet'}
                            </span>
                            {/* Only an Admin or the kid's parent may change a photo
                                (the role matrix, `project_spec.md` 1.5). */}
                            {isAdmin ? (
                                <PhotoPicker
                                  firstName={r.kid.first_name}
                                  lastName={r.kid.last_name}
                                  photo={r.kid.photo ?? null}
                                  onUploaded={async (uploaded) => {
                                    const result = await replaceKidPhoto({
                                      kid_id: r.kid.id,
                                      photo_path: uploaded.path,
                                    });
                                    URL.revokeObjectURL(uploaded.previewUrl);
                                    if (!result.ok) {
                                      throw new PhotoError('save-failed', result.error ?? 'Could not save the photo.');
                                    }
                                    // The roster keeps its rows in state, so the new link goes in here.
                                    setRows((p) =>
                                      p.map((x) =>
                                        x.kid.id === r.kid.id
                                          ? { ...x, kid: { ...x.kid, photo: result.photo ?? null } }
                                          : x
                                      )
                                    );
                                    toast({ title: 'Photo saved' });
                                  }}
                                />
                            ) : (
                              <KidAvatar
                                size="lg"
                                firstName={r.kid.first_name}
                                lastName={r.kid.last_name}
                                photo={r.kid.photo}
                              />
                            )}
                          </div>

                          <div className="mb-cis-3 flex flex-wrap items-center gap-cis-2 text-cis-sm">
                            <span className="font-semibold text-cis-ink-muted">Consent</span>
                            <span className="font-bold">
                              {r.consent_given_at
                                ? `Recorded ${fmtDate(r.consent_given_at.slice(0, 10))}`
                                : 'Not recorded'}
                            </span>
                            {isAdmin && (
                              <button
                                type="button"
                                onClick={() =>
                                  applyConsent([r.registration_id], r.consent_given_at === null)
                                }
                                disabled={consentBusy}
                                className="rounded-cis-chip border-2 border-cis-ink px-3 py-[5px] text-cis-sm font-bold hover:bg-[var(--cis-hover-wash)] disabled:opacity-50"
                              >
                                {consentBusy ? 'Saving…' : r.consent_given_at ? 'Clear' : 'Mark received'}
                              </button>
                            )}
                          </div>

                          {isAdmin && (
                            <AttachParent
                              kidName={`${r.kid.first_name} ${r.kid.last_name}`}
                              hasParent={r.kid.has_parent}
                              suggestedEmail={r.kid.guardian_email}
                              onFind={findParentByEmail}
                              onAttach={async (email) => {
                                const result = await attachKidToParent({ kidId: r.kid.id, email });
                                if (result.ok) {
                                  // The roster keeps its rows in state, so the row is marked here.
                                  setRows((p) =>
                                    p.map((x) =>
                                      x.kid.id === r.kid.id ? { ...x, kid: { ...x.kid, has_parent: true } } : x
                                    )
                                  );
                                  toast({
                                    title: 'Kid attached',
                                    description: `${r.kid.first_name} is now on ${result.parent?.name ?? 'the parent'}'s account.`,
                                  });
                                }
                                return result;
                              }}
                            />
                          )}

                          {isAdmin && stillOwes(r.payments) && (
                            <div className="mb-cis-3">
                              <TextParentLink
                                guardianName={r.kid.guardian_name}
                                guardianPhone={r.kid.guardian_phone}
                              />
                            </div>
                          )}

                          {isAdmin && (
                            <PaymentsPanel
                              kidName={`${r.kid.first_name} ${r.kid.last_name}`}
                              payments={r.payments}
                              busy={paymentBusy}
                              onRecord={(draft) => applyPayment([r.registration_id], draft)}
                              onRemove={(p) =>
                                removePayment(r.registration_id, p, `${r.kid.first_name} ${r.kid.last_name}`)
                              }
                            />
                          )}

                          <dl className="m-0 grid grid-cols-1 gap-[6px] text-cis-sm">
                            {(
                              [
                                ['T-shirt', r.tshirt_size],
                                ['Kid email', r.kid.email],
                                ['Kid phone', r.kid.phone],
                                ['Gender', r.kid.gender],
                                ['Guardian', r.kid.guardian_name],
                                ['Guardian phone', r.kid.guardian_phone],
                                ['Guardian email', r.kid.guardian_email],
                                ['Address', r.kid.home_address],
                                ['Emergency contact', r.kid.emergency_contact_name],
                                ['Emergency phone', r.kid.emergency_contact_phone],
                                ['Allergies', r.kid.allergies],
                                [
                                  'Outside league',
                                  r.plays_outside_league === null
                                    ? null
                                    : r.plays_outside_league
                                      ? `Yes: ${r.outside_sports ?? ''}`
                                      : 'No',
                                ],
                                [
                                  'May miss',
                                  r.missed_sundays.length > 0
                                    ? r.missed_sundays.map(formatSunday).join(', ')
                                    : null,
                                ],
                              ] as Array<[string, string | null]>
                            )
                              .filter(([, v]) => v)
                              .map(([k, v]) => (
                                <div key={k} className="flex gap-cis-2">
                                  <dt className="w-36 flex-shrink-0 font-semibold text-cis-ink-muted">
                                    {k}
                                  </dt>
                                  <dd className="m-0 min-w-0 break-words">{v}</dd>
                                </div>
                              ))}
                          </dl>

                          <div className="mt-cis-3 flex gap-cis-2">
                            <SecondaryButton
                              className="min-h-cis-tap-min flex-1 px-4 text-cis-base"
                              onClick={() => openEdit(r)}
                            >
                              Edit
                            </SecondaryButton>
                            <DangerButton
                              className="min-h-cis-tap-min px-4 text-cis-base"
                              onClick={() => remove(r)}
                            >
                              Remove
                            </DangerButton>
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </Sheet>
      )}

      {/* Import sits beside Export because they are the same idea in opposite
          directions, and an Admin looking for "get the roster in" looks where
          "get the roster out" already is. Admin-only, matching the import
          page's own gate. */}
      <div className="flex flex-col gap-cis-2 sm:flex-row">
        <SecondaryButton
          block
          className="sm:flex-1"
          onClick={exportCsv}
          disabled={filtered.length === 0}
        >
          Export CSV
        </SecondaryButton>
        {isAdmin && (
          <Link href="/admin/imports" className={`${secondaryButtonClasses} w-full sm:flex-1`}>
            Import from CSV
          </Link>
        )}
      </div>
      </RegistrationColumn>

      {showForm && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center">
          <div className="fixed inset-0 bg-black/80" onClick={() => setShowForm(false)} />
          <div className="relative z-50 w-full max-w-md max-h-[88vh] overflow-auto rounded-t-2xl sm:rounded-2xl border bg-background p-6 pb-32 shadow-lg text-cis-ink">
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-lg font-bold">
                {editing ? 'Edit registration' : 'New registration'}
              </h2>
              <button onClick={() => setShowForm(false)} className="text-2xl p-2">✕</button>
            </div>

            <form onSubmit={save} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-2">
                  <Label htmlFor="first_name">First name *</Label>
                  <Input id="first_name" value={form.first_name} required className="h-12 text-base"
                         onChange={(e) => set('first_name', e.target.value)} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="last_name">Last name *</Label>
                  <Input id="last_name" value={form.last_name} required className="h-12 text-base"
                         onChange={(e) => set('last_name', e.target.value)} />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-2">
                  <Label htmlFor="dob">Date of birth *</Label>
                  <Input id="dob" type="date" value={form.dob} required className="h-12 text-base"
                         onChange={(e) => set('dob', e.target.value)} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="gender">Gender *</Label>
                  <select
                    id="gender" value={form.gender} required
                    onChange={(e) => set('gender', e.target.value)}
                    className="w-full h-12 rounded-lg border border-input bg-background px-3 text-base"
                  >
                    <option value="">—</option>
                    <option value="male">Male</option>
                    <option value="female">Female</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-2">
                  <Label htmlFor="grade">Grade *</Label>
                  <select
                    id="grade" value={form.grade} required
                    onChange={(e) => set('grade', e.target.value)}
                    className="w-full h-12 rounded-lg border border-input bg-background px-3 text-base"
                  >
                    <option value="">—</option>
                    {REGISTRATION_GRADES.map((g) => (
                      <option key={g} value={String(g)}>{g}</option>
                    ))}
                  </select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="tshirt_size">T-shirt size *</Label>
                  <select
                    id="tshirt_size" value={form.tshirt_size} required
                    onChange={(e) => set('tshirt_size', e.target.value)}
                    className="w-full h-12 rounded-lg border border-input bg-background px-3 text-base"
                  >
                    <option value="">—</option>
                    {TSHIRT_SIZES.map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="division">Division *</Label>
                <select
                  id="division" value={form.division} required disabled={divisionLocked}
                  onChange={(e) => set('division', e.target.value)}
                  className="w-full h-12 rounded-lg border border-input bg-background px-3 text-base disabled:opacity-70"
                >
                  <option value="">—</option>
                  <option value="juniors">Juniors</option>
                  <option value="ambassadors">Ambassadors</option>
                </select>
                <p className="text-xs text-muted-foreground">
                  {gradeNumber === 7
                    ? 'Grade 7 may choose either division.'
                    : 'Set automatically from the grade.'}
                </p>
              </div>

              <div className="pt-2 border-t border-muted">
                <p className="text-xs font-medium text-muted-foreground mb-3">Kid contact (optional)</p>
                <div className="space-y-3">
                  <Input placeholder="Kid email" aria-label="Kid email" type="email" value={form.email}
                         className="h-12 text-base"
                         onChange={(e) => set('email', e.target.value)} />
                  <Input placeholder="Kid phone" aria-label="Kid phone" value={form.phone} className="h-12 text-base"
                         onChange={(e) => set('phone', e.target.value)} />
                </div>
              </div>

              <div className="pt-2 border-t border-muted">
                <p className="text-xs font-medium text-muted-foreground mb-3">Parent / guardian *</p>
                <div className="space-y-3">
                  <Input placeholder="Guardian name" aria-label="Guardian name" value={form.guardian_name} required
                         className="h-12 text-base"
                         onChange={(e) => set('guardian_name', e.target.value)} />
                  <Input placeholder="Guardian phone" aria-label="Guardian phone" value={form.guardian_phone} required
                         className="h-12 text-base"
                         onChange={(e) => set('guardian_phone', e.target.value)} />
                  <Input placeholder="Guardian email" aria-label="Guardian email" type="email" value={form.guardian_email}
                         required className="h-12 text-base"
                         onChange={(e) => set('guardian_email', e.target.value)} />
                </div>
              </div>

              <div className="pt-2 border-t border-muted">
                <p className="text-xs font-medium text-muted-foreground mb-3">Emergency contact *</p>
                <div className="space-y-3">
                  <Input placeholder="Emergency contact name" aria-label="Emergency contact name" required
                         value={form.emergency_contact_name} className="h-12 text-base"
                         onChange={(e) => set('emergency_contact_name', e.target.value)} />
                  <Input placeholder="Emergency contact number" aria-label="Emergency contact number" required
                         value={form.emergency_contact_phone} className="h-12 text-base"
                         onChange={(e) => set('emergency_contact_phone', e.target.value)} />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="home_address">Home address *</Label>
                <Input id="home_address" value={form.home_address} required className="h-12 text-base"
                       onChange={(e) => set('home_address', e.target.value)} />
              </div>

              <div className="space-y-2">
                <Label htmlFor="allergies">Allergies and medical notes</Label>
                <Input id="allergies" placeholder="Allergies, medication…" value={form.allergies}
                       className="h-12 text-base"
                       onChange={(e) => set('allergies', e.target.value)} />
              </div>

              <Button type="submit" className="w-full h-14 text-base" disabled={saving}>
                {saving ? 'Saving…' : editing ? 'Save changes' : 'Add registration'}
              </Button>
            </form>
          </div>
        </div>
      )}
    </>
  );
}

/** A toggle chip that narrows the roster to one outstanding chore. */
function ChaseChip({
  pressed,
  onClick,
  children,
}: {
  pressed: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={`rounded-cis-chip border-2 border-cis-ink px-3 py-[7px] text-cis-sm font-bold ${
        pressed ? 'bg-cis-ink text-cis-paper-light' : 'bg-transparent text-cis-ink'
      }`}
    >
      {children}
    </button>
  );
}
