import { rosterCsvTable } from './roster-csv';
import type { RosterEntry } from './registrations-client';

function entry(overrides: Partial<RosterEntry> = {}): RosterEntry {
  return {
    registration_id: 'reg-1',
    grade: 8,
    division: 'ambassadors',
    tshirt_size: 'AM',
    top_sports: ['Basketball', 'Soccer'],
    plays_outside_league: true,
    outside_sports: 'Club volleyball',
    missed_sundays: ['2027-01-03', '2027-02-14'],
    active: true,
    consent_given_at: '2026-10-05T18:30:00Z',
    team_id: null,
    payments: [
      { id: 'p1', amount_cents: 5000, method: 'venmo', received_at: '2026-10-01T18:00:00Z' },
      { id: 'p2', amount_cents: 2500, method: 'cash', received_at: '2026-10-08T18:00:00Z' },
    ],
    kid: {
      id: 'kid-1',
      first_name: 'Mina',
      last_name: 'Guirguis',
      dob: '2012-03-02',
      gender: 'male',
      allergies: null,
      home_address: '1 Church Way, Hayward, CA',
      email: null,
      phone: null,
      emergency_contact_name: 'Mariam Guirguis',
      emergency_contact_phone: '(510) 555-0111',
      guardian_name: 'Mariam Guirguis',
      guardian_phone: '(510) 555-0111',
      guardian_email: 'mariam@example.com',
      has_parent: false,
    },
    ...overrides,
  };
}

const asRecord = (fields: string[], row: Array<string | number>) =>
  Object.fromEntries(fields.map((f, i) => [f, row[i]]));

describe('rosterCsvTable', () => {
  it('exports the parent form answers the details panel shows', () => {
    const { fields, data } = rosterCsvTable([entry()], { forDirector: false });
    expect(asRecord(fields, data[0])).toMatchObject({
      first_name: 'Mina',
      guardian_email: 'mariam@example.com',
      top_sports: 'Basketball, Soccer',
      plays_outside_league: 'Yes',
      outside_sports: 'Club volleyball',
      sundays_missed: 'Jan 3, Feb 14',
    });
  });

  it('leaves unanswered questions blank', () => {
    const { fields, data } = rosterCsvTable(
      [entry({ top_sports: null, plays_outside_league: null, outside_sports: null, missed_sundays: [], consent_given_at: null })],
      { forDirector: false },
    );
    expect(asRecord(fields, data[0])).toMatchObject({
      top_sports: '',
      plays_outside_league: '',
      outside_sports: '',
      sundays_missed: '',
    });
  });

  it('leaves consent and payments out for anyone but a Director', () => {
    const { fields } = rosterCsvTable([entry()], { forDirector: false });
    for (const field of ['consent_received', 'amount_paid', 'payment_methods', 'fee_status']) {
      expect(fields).not.toContain(field);
    }
  });

  it('adds the consent date, what was paid, how and whether the fee is still owed, for a Director', () => {

    const { fields, data } = rosterCsvTable(
      [entry(), entry({ payments: [{ id: 'p', amount_cents: 10000, method: 'paypal', received_at: '2026-10-01T18:00:00Z' }] })],
      { forDirector: true },
    );
    expect(asRecord(fields, data[0])).toMatchObject({
      consent_received: '2026-10-05',
      amount_paid: '$75',
      payment_methods: 'Venmo, Cash',
      fee_status: 'Owes',
    });
    expect(asRecord(fields, data[1])).toMatchObject({
      amount_paid: '$100',
      payment_methods: 'PayPal',
      fee_status: 'Paid',
    });
  });
});
