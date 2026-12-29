/**
 * Covers the roster row's tap behaviour.
 *
 * The details panel is the only way to reach a kid's guardian, address and
 * emergency contact, and on a phone the control that opens it used to be a
 * three-word name. The whole row is the target now, which puts it next to two
 * things it must not swallow: the consent checkbox, and keyboard access.
 *
 * Also covers recording payments (ENG-9): the "haven't paid" chase mode, the
 * bulk bar, and the per-kid Payments block.
 */

import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import '@testing-library/jest-dom';

import RegistrationsClient, { type RosterEntry } from './registrations-client';
import { attachKidToParent, deletePayment, findParentByEmail, recordPayments } from './actions';
import { PhotoError, preparePhoto } from '@/lib/photo/prepare';
import { uploadKidPhoto } from '@/lib/photo/upload';
import { replaceKidPhoto } from '../kid-photo-actions';

// What `useSearchParams` reads. Next.js re-renders on `history.replaceState`;
// the test double does not, so tests set this before rendering and check the
// calls to `replaceState` instead.
let mockSearch = '';
jest.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: jest.fn(), push: jest.fn() }),
  useSearchParams: () => new URLSearchParams(mockSearch),
  usePathname: () => '/registrations',
}));

// Replaced per test where one needs to drive a write.
let mockSupabase: { from: jest.Mock } = { from: jest.fn() };
jest.mock('@/lib/supabase/client', () => ({
  createClient: () => mockSupabase,
}));

jest.mock('../kid-photo-actions', () => ({ replaceKidPhoto: jest.fn() }));
jest.mock('@/lib/photo/prepare', () => {
  const actual = jest.requireActual('@/lib/photo/prepare');
  return { ...actual, preparePhoto: jest.fn() };
});
jest.mock('@/lib/photo/upload', () => ({ uploadKidPhoto: jest.fn() }));

const toast = jest.fn();
jest.mock('@/components/ui/toast', () => ({
  useToast: () => ({ toast }),
}));

jest.mock('./actions', () => ({
  setRegistrationsConsent: jest.fn(),
  recordPayments: jest.fn(),
  deletePayment: jest.fn(),
  findParentByEmail: jest.fn(),
  attachKidToParent: jest.fn(),
}));

const recordPaymentsMock = recordPayments as jest.MockedFunction<typeof recordPayments>;
const deletePaymentMock = deletePayment as jest.MockedFunction<typeof deletePayment>;

beforeEach(() => {
  jest.clearAllMocks();
  mockSearch = '';
  mockSupabase = { from: jest.fn() };
});

function entry(overrides: Partial<RosterEntry> = {}): RosterEntry {
  return {
    registration_id: 'reg-1',
    grade: 6,
    division: 'juniors',
    tshirt_size: 'YM',
    top_sports: null,
    plays_outside_league: null,
    outside_sports: null,
    missed_sundays: [],
    active: true,
    consent_given_at: null,
    team_id: null,
    payments: [],
    kid: {
      id: 'kid-1',
      first_name: 'Mina',
      last_name: 'Guirguis',
      dob: '2014-03-02',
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
      has_parent: true,
    },
    ...overrides,
  };
}

/** `director` manages the roster, `admin` only views it, `none` is any other role. */
type Viewer = 'director' | 'admin' | 'none';

function renderRoster(opts: { as?: Viewer; rows?: RosterEntry[] } = {}) {
  const as = opts.as ?? 'director';
  return render(
    <RegistrationsClient
      initial={opts.rows ?? [entry()]}
      canView={as !== 'none'}
      isDirector={as === 'director'}
      season={{ id: 'season-1', name: '2026' }}
    />,
  );
}

/** The row carrying the name, as opposed to the panel row beneath it. */
function nameToggle() {
  return screen.getByRole('button', { name: 'Mina Guirguis' });
}

const detailsAreOpen = () => screen.queryByText('Emergency contact') !== null;

describe('roster row -- opening a kid\'s details', () => {
  it('opens when a cell other than the name is tapped', () => {
    renderRoster();
    expect(detailsAreOpen()).toBe(false);

    // The division cell: as far from the name link as the row gets.
    fireEvent.click(screen.getByText('Juniors'));

    expect(detailsAreOpen()).toBe(true);
    expect(nameToggle()).toHaveAttribute('aria-expanded', 'true');
  });

  it('opens on the name itself without the click counting twice', () => {
    // The name is inside the clickable row, so a handler on both would toggle
    // open and straight back shut.
    renderRoster();

    fireEvent.click(nameToggle());

    expect(detailsAreOpen()).toBe(true);
  });

  it('closes again on a second tap anywhere in the row', () => {
    renderRoster();

    fireEvent.click(screen.getByText('Juniors'));
    fireEvent.click(screen.getByText('Juniors'));

    expect(detailsAreOpen()).toBe(false);
  });

  it('stays reachable without a pointer', () => {
    // The row is a <tr>, which nothing can focus -- the name button is what
    // keeps the panel operable by keyboard, so it has to stay a real button.
    renderRoster();
    const toggle = nameToggle();

    toggle.focus();
    expect(toggle).toHaveFocus();

    // Enter on a focused button raises a click, which is what the row handles.
    fireEvent.click(toggle);

    expect(detailsAreOpen()).toBe(true);
  });

  it('shows the contact details that are only in the panel', () => {
    renderRoster();

    fireEvent.click(screen.getByText('Juniors'));

    expect(screen.getByText('mariam@example.com')).toBeInTheDocument();
    expect(screen.getByText('1 Church Way, Hayward, CA')).toBeInTheDocument();
  });
});

describe('roster row -- the consent checkbox is not a tap on the row', () => {
  /** Turns on the "still owe a consent form" filter, which reveals the boxes. */
  function enterConsentMode() {
    fireEvent.click(screen.getByRole('button', { name: /still owe a consent form/i }));
  }

  it('ticks the box without springing the panel open', () => {
    renderRoster();
    enterConsentMode();

    const box = screen.getByRole('checkbox', {
      name: 'Consent form received for Mina Guirguis',
    });
    fireEvent.click(box);

    expect(box).toBeChecked();
    expect(detailsAreOpen()).toBe(false);
  });

  it('still opens the panel from the rest of the row while marking consent', () => {
    renderRoster();
    enterConsentMode();

    fireEvent.click(screen.getByText('Juniors'));

    expect(detailsAreOpen()).toBe(true);
  });

  it('leaves the box alone when the row is opened', () => {
    renderRoster();
    enterConsentMode();

    fireEvent.click(screen.getByText('Juniors'));

    expect(
      screen.getByRole('checkbox', { name: 'Consent form received for Mina Guirguis' }),
    ).not.toBeChecked();
  });
});

describe('roster row -- rows are independent', () => {
  it('opening one kid does not open another', () => {
    renderRoster({
      rows: [
        entry(),
        entry({
          registration_id: 'reg-2',
          grade: 9,
          division: 'ambassadors',
          kid: { ...entry().kid, id: 'kid-2', first_name: 'Peter', last_name: 'Sedra' },
        }),
      ],
    });

    fireEvent.click(screen.getByText('Juniors'));

    const panels = screen.getAllByText('Emergency contact');
    expect(panels).toHaveLength(1);
    expect(within(screen.getByRole('table')).getByRole('button', { name: 'Peter Sedra' }))
      .toHaveAttribute('aria-expanded', 'false');
  });
});

describe('roster row -- names', () => {
  it('shows First Last and sorts by first name, then last, as on Servants', () => {
    const kid = (id: string, first_name: string, last_name: string) =>
      entry({ registration_id: `reg-${id}`, kid: { ...entry().kid, id: `kid-${id}`, first_name, last_name } });
    renderRoster({
      rows: [kid('1', 'Mina', 'Guirguis'), kid('2', 'Marina', 'Zaky'), kid('3', 'Mina', 'Abdo')],
    });

    const names = within(screen.getByRole('table'))
      .getAllByRole('button', { expanded: false })
      .map((b) => b.textContent);
    expect(names).toEqual(['Marina Zaky', 'Mina Abdo', 'Mina Guirguis']);
  });
});

describe('texting a parent about payment', () => {
  const smsLink = () => screen.queryByRole('link', { name: 'Text parent' });

  it('offers a text to the guardian, with the reminder filled in, in an unpaid kid\'s details', () => {
    renderRoster();
    fireEvent.click(nameToggle());
    const href = smsLink()!.getAttribute('href')!;
    expect(href.startsWith('sms:+15105550111?&body=')).toBe(true);
    expect(decodeURIComponent(href.split('body=')[1])).toContain('Hi Mariam! 😊');
  });

  it('does not offer it once the fee is paid', () => {
    renderRoster({
      rows: [entry({ payments: [{ id: 'p', amount_cents: 10000, method: 'cash', received_at: '2026-10-01T18:00:00Z' }] })],
    });
    fireEvent.click(nameToggle());
    expect(smsLink()).not.toBeInTheDocument();
  });

  it('is never shown to an Admin, who sees the roster but not payments', () => {
    renderRoster({ as: 'admin' });
    fireEvent.click(nameToggle());
    expect(smsLink()).not.toBeInTheDocument();
  });

  it('puts a text link on each row while chasing payments, without opening the row', () => {
    renderRoster();
    expect(smsLink()).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /haven.t paid/ }));
    const link = screen.getByRole('link', { name: 'Text parent' });
    expect(link.getAttribute('href')).toMatch(/^sms:\+15105550111\?&body=/);
    fireEvent.click(link);
    expect(detailsAreOpen()).toBe(false);
  });

  it('says there is no number to text when the guardian phone is unusable', () => {
    renderRoster({ rows: [entry({ kid: { ...entry().kid, guardian_phone: '555-0111' } })] });
    fireEvent.click(nameToggle());
    expect(smsLink()).not.toBeInTheDocument();
    expect(screen.getByText('No guardian phone to text')).toBeInTheDocument();
  });
});

describe('roster -- sorting by column', () => {
  const kid = (id: string, first_name: string, grade: number, division: 'juniors' | 'ambassadors') =>
    entry({
      registration_id: `reg-${id}`,
      grade,
      division,
      kid: { ...entry().kid, id: `kid-${id}`, first_name, last_name: 'Test' },
    });
  const rows = [kid('1', 'Mina', 6, 'juniors'), kid('2', 'Abanoub', 9, 'ambassadors'), kid('3', 'Peter', 7, 'juniors')];
  const order = () =>
    within(screen.getByRole('table'))
      .getAllByRole('button', { expanded: false })
      .map((b) => b.textContent);

  it('starts by name A to Z, and flips to Z to A on a second press', () => {
    renderRoster({ rows });
    expect(order()).toEqual(['Abanoub Test', 'Mina Test', 'Peter Test']);
    expect(screen.getByRole('columnheader', { name: /Name/ })).toHaveAttribute('aria-sort', 'ascending');
    fireEvent.click(screen.getByRole('button', { name: /^Name/ }));
    expect(order()).toEqual(['Peter Test', 'Mina Test', 'Abanoub Test']);
    expect(screen.getByRole('columnheader', { name: /Name/ })).toHaveAttribute('aria-sort', 'descending');
  });

  it('sorts by grade, lowest first, then highest first', () => {
    renderRoster({ rows });
    const grade = screen.getByRole('button', { name: /^Grade/ });
    fireEvent.click(grade);
    expect(order()).toEqual(['Mina Test', 'Peter Test', 'Abanoub Test']);
    expect(screen.getByRole('columnheader', { name: /Name/ })).not.toHaveAttribute('aria-sort');
    fireEvent.click(grade);
    expect(order()).toEqual(['Abanoub Test', 'Peter Test', 'Mina Test']);
  });

  it('sorts by division, Juniors first, with names in order inside each', () => {
    renderRoster({ rows });
    fireEvent.click(screen.getByRole('button', { name: /^Division/ }));
    expect(order()).toEqual(['Mina Test', 'Peter Test', 'Abanoub Test']);
    fireEvent.click(screen.getByRole('button', { name: /^Division/ }));
    expect(order()).toEqual(['Abanoub Test', 'Mina Test', 'Peter Test']);
  });
});

const peter = () =>
  entry({
    registration_id: 'reg-2',
    grade: 9,
    division: 'ambassadors',
    kid: { ...entry().kid, id: 'kid-2', first_name: 'Peter', last_name: 'Sedra' },
  });

const paid = () =>
  entry({
    registration_id: 'reg-3',
    kid: { ...entry().kid, id: 'kid-3', first_name: 'Marina', last_name: 'Abdo' },
    payments: [{ id: 'pay-1', amount_cents: 4000, method: 'venmo', received_at: '2026-10-01T18:00:00Z' }],
  });

describe('filtering by division', () => {
  const rows = [
    entry(),
    entry({
      registration_id: 'reg-2',
      grade: 9,
      division: 'ambassadors',
      kid: { ...entry().kid, id: 'kid-2', first_name: 'Marina', last_name: 'Hanna' },
    }),
    entry({
      registration_id: 'reg-3',
      grade: 7,
      division: 'ambassadors',
      kid: { ...entry().kid, id: 'kid-3', first_name: 'Peter', last_name: 'Sorial' },
    }),
  ];

  it('offers Juniors and Ambassadors with their counts, not grades', () => {
    renderRoster({ rows });
    const select = screen.getByRole('combobox', { name: 'Division' });
    expect(within(select).getAllByRole('option').map((o) => o.textContent)).toEqual([
      'All divisions',
      'Juniors (1)',
      'Ambassadors (2)',
    ]);
  });

  it('narrows the roster to the chosen division, including a grade 7 in either', () => {
    renderRoster({ rows });
    fireEvent.change(screen.getByRole('combobox', { name: 'Division' }), {
      target: { value: 'ambassadors' },
    });
    expect(screen.queryByText('Mina Guirguis')).not.toBeInTheDocument();
    expect(screen.getByText('Marina Hanna')).toBeInTheDocument();
    expect(screen.getByText('Peter Sorial')).toBeInTheDocument();
    expect(screen.getByText(/3 registered · 2 shown/)).toBeInTheDocument();

    fireEvent.change(screen.getByRole('combobox', { name: 'Division' }), {
      target: { value: 'juniors' },
    });
    expect(screen.getByText('Mina Guirguis')).toBeInTheDocument();
    expect(screen.queryByText('Marina Hanna')).not.toBeInTheDocument();
  });
});

describe('payments -- the "haven\'t paid" chase mode', () => {
  const enterPaymentMode = () =>
    fireEvent.click(screen.getByRole('button', { name: /haven't paid/i }));

  it('counts only kids with no payment at all, and narrows the roster to them', () => {
    renderRoster({ rows: [entry(), peter(), paid()] });

    enterPaymentMode();

    expect(screen.getByRole('button', { name: "2 haven't paid" })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByRole('button', { name: 'Marina Abdo' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Mina Guirguis' })).toBeInTheDocument();
  });

  // Only Director and Admin see the roster, so anyone else gets the gate.
  it('shows the Staff only gate, not the roster, to anyone who is not Director or Admin', () => {
    renderRoster({ as: 'none' });

    expect(screen.getByRole('heading', { name: 'Staff only' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Mina Guirguis' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /haven't paid/i })).not.toBeInTheDocument();
  });

  it('records one payment for every ticked kid in a single call', async () => {
    recordPaymentsMock.mockResolvedValue({
      ok: true,
      payments: [
        { id: 'p-a', registrationId: 'reg-1', amountCents: 8500, method: 'cash', receivedAt: '2026-10-05T18:00:00Z' },
        { id: 'p-b', registrationId: 'reg-2', amountCents: 8500, method: 'cash', receivedAt: '2026-10-05T18:00:00Z' },
      ],
    });
    renderRoster({ rows: [entry(), peter()] });
    enterPaymentMode();

    fireEvent.click(screen.getByRole('checkbox', { name: 'Record payment for Mina Guirguis' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Record payment for Peter Sedra' }));
    fireEvent.change(screen.getByLabelText("Each kid's amount ($)"), { target: { value: '85' } });
    fireEvent.change(screen.getByLabelText("Each kid's method"), { target: { value: 'cash' } });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Record for 2' }));
    });

    expect(recordPaymentsMock).toHaveBeenCalledTimes(1);
    expect(recordPaymentsMock).toHaveBeenCalledWith(['reg-1', 'reg-2'], { amount: '85', method: 'cash' });
    expect(toast).toHaveBeenCalledWith({ title: '$85 recorded for 2 kids' });
    // Both are paid now, so the chase ends rather than leaving an empty roster.
    expect(screen.getByRole('button', { name: 'Mina Guirguis' })).toBeInTheDocument();
  });

  it('shows the action\'s field errors under the bulk fields and keeps the selection', async () => {
    recordPaymentsMock.mockResolvedValue({
      ok: false,
      error: 'Check the payment details.',
      fieldErrors: { amount: 'The amount must be more than $0' },
    });
    renderRoster();
    enterPaymentMode();

    fireEvent.click(screen.getByRole('checkbox', { name: 'Record payment for Mina Guirguis' }));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Record for 1' }));
    });

    expect(screen.getByRole('alert')).toHaveTextContent('The amount must be more than $0');
    expect(screen.getByRole('checkbox', { name: 'Record payment for Mina Guirguis' })).toBeChecked();
    expect(toast).not.toHaveBeenCalled();
  });

  it('drops the selection when switching to the consent chase', () => {
    renderRoster();
    enterPaymentMode();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Record payment for Mina Guirguis' }));

    fireEvent.click(screen.getByRole('button', { name: /still owe a consent form/i }));

    expect(screen.getByRole('checkbox', { name: 'Consent form received for Mina Guirguis' })).not.toBeChecked();
    expect(screen.queryByText('1 selected')).not.toBeInTheDocument();
  });
});

describe('parent form answers in the kid details', () => {
  it('shows the outside league answer and the Sundays the kid may miss', () => {
    renderRoster({
      rows: [
        entry({
          plays_outside_league: true,
          outside_sports: 'Club soccer',
          missed_sundays: ['2027-01-03', '2027-02-14'],
        }),
      ],
    });
    fireEvent.click(screen.getByRole('button', { name: 'Mina Guirguis' }));

    expect(screen.getByText('Yes: Club soccer')).toBeInTheDocument();
    expect(screen.getByText('Jan 3, Feb 14')).toBeInTheDocument();
  });

  it('shows nothing for a registration that was never asked', () => {
    renderRoster();
    fireEvent.click(screen.getByRole('button', { name: 'Mina Guirguis' }));

    expect(screen.queryByText('Outside league')).not.toBeInTheDocument();
    expect(screen.queryByText('May miss')).not.toBeInTheDocument();
  });
});

describe('payments -- the per-kid Payments block', () => {
  const open = (name = 'Mina Guirguis') => fireEvent.click(screen.getByRole('button', { name }));

  it('lists recorded payments with their total', () => {
    renderRoster({ rows: [paid()] });
    open('Marina Abdo');

    expect(screen.getByText('$40 of $100')).toBeInTheDocument();
    const list = screen.getByRole('list', { name: 'Payments for Marina Abdo' });
    expect(within(list).getByText('Venmo')).toBeInTheDocument();
    expect(within(list).getByText('$40')).toBeInTheDocument();
  });

  it('records a payment for just this kid', async () => {
    recordPaymentsMock.mockResolvedValue({
      ok: true,
      payments: [{ id: 'p-new', registrationId: 'reg-1', amountCents: 4250, method: 'paypal', receivedAt: '2026-10-05T18:00:00Z' }],
    });
    renderRoster();
    open();

    fireEvent.click(screen.getByRole('button', { name: 'Record payment' }));
    fireEvent.change(screen.getByLabelText('Amount ($)'), { target: { value: '42.50' } });
    fireEvent.change(screen.getByLabelText('Method'), { target: { value: 'paypal' } });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Record' }));
    });

    expect(recordPaymentsMock).toHaveBeenCalledWith(['reg-1'], { amount: '42.50', method: 'paypal' });
    expect(screen.getByText('$42.50 of $100')).toBeInTheDocument();
  });

  it('removes a payment after confirming', async () => {
    deletePaymentMock.mockResolvedValue({ ok: true });
    jest.spyOn(window, 'confirm').mockReturnValue(true);
    renderRoster({ rows: [paid()] });
    open('Marina Abdo');

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Remove $40 Venmo payment for Marina Abdo' }));
    });

    expect(deletePaymentMock).toHaveBeenCalledWith('pay-1');
    expect(screen.getByText('None recorded')).toBeInTheDocument();
  });

});

describe('the Add / Edit registration form', () => {
  it('sets its own text colour, since the board behind it sets a pale one', () => {
    // The form sits inside the Registration board, whose text is pale cream. With no
    // colour of its own, its labels, headings and select values inherited that and were
    // pale on the form's cream ground.
    renderRoster();
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));

    const panel = screen.getByRole('heading', { name: 'New registration' }).closest('div[class*="bg-background"]');
    expect(panel).toHaveClass('text-cis-ink');
  });
});

describe('roster row -- photos', () => {
  const PHOTO = { photoPath: 'mina.webp', signedUrl: 'https://signed/mina' };
  const NEW_PATH = '4f3c1d52-9c7e-4d52-8a35-0b1f2f6c7a11.webp';
  const withPhoto = (over: Partial<RosterEntry> = {}) =>
    entry({ kid: { ...entry().kid, photo: PHOTO }, ...over });
  const marina = () =>
    entry({
      registration_id: 'reg-2',
      kid: { ...entry().kid, id: 'kid-2', first_name: 'Marina', last_name: 'Zaky' },
    });

  const replaceState = jest.spyOn(window.history, 'replaceState');
  const photoInput = () => document.querySelector('input[type="file"]') as HTMLInputElement;
  const choose = (name = 'IMG_1.jpg') =>
    fireEvent.change(photoInput(), { target: { files: [new File(['x'], name, { type: 'image/jpeg' })] } });

  beforeEach(() => {
    replaceState.mockClear();
    URL.createObjectURL = jest.fn(() => 'blob:preview');
    URL.revokeObjectURL = jest.fn();
    jest.mocked(preparePhoto).mockResolvedValue({ blob: new Blob(['x']) } as never);
    jest.mocked(uploadKidPhoto).mockResolvedValue(NEW_PATH);
  });

  it('shows the photo beside the name, or the initials when there is none', () => {
    const { container } = renderRoster({ rows: [withPhoto(), marina()] });

    expect(container.querySelectorAll('tbody img')).toHaveLength(1);
    expect(container.querySelector('tbody img')).toHaveAttribute('src', 'https://signed/mina');
    expect(screen.getByText('MZ')).toBeInTheDocument();
  });

  it('says in the details whether a photo is on file', () => {
    renderRoster({ rows: [withPhoto()] });
    fireEvent.click(screen.getByText('Juniors'));

    expect(screen.getByText('Photo on file')).toBeInTheDocument();
  });

  describe('replacing a photo', () => {
    it('lets an Admin add one, and shows it at once', async () => {
      jest.mocked(replaceKidPhoto).mockResolvedValue({
        ok: true,
        photo: { photoPath: NEW_PATH, signedUrl: 'https://signed/new' },
      });
      const { container } = renderRoster({ rows: [entry()] });
      fireEvent.click(screen.getByText('Juniors'));
      expect(screen.getByText('No photo yet')).toBeInTheDocument();

      choose();

      await waitFor(() => expect(replaceKidPhoto).toHaveBeenCalledWith({ kid_id: 'kid-1', photo_path: NEW_PATH }));
      await waitFor(() => expect(container.querySelector('tbody img')).toHaveAttribute('src', 'https://signed/new'));
      expect(screen.getByText('Photo on file')).toBeInTheDocument();
      expect(toast).toHaveBeenCalledWith({ title: 'Photo saved' });
      expect(screen.getByRole('button', { name: 'Replace photo' })).toBeInTheDocument();
    });

    it('shows why it failed, and leaves the photo as it was', async () => {
      jest.mocked(replaceKidPhoto).mockResolvedValue({ ok: false, error: 'Could not save the photo.' });
      const { container } = renderRoster({ rows: [withPhoto()] });
      fireEvent.click(screen.getByText('Juniors'));

      choose();

      expect(await screen.findByRole('alert')).toHaveTextContent('Could not save the photo.');
      expect(container.querySelector('tbody img')).toHaveAttribute('src', 'https://signed/mina');
      expect(toast).not.toHaveBeenCalled();
    });

    it('shows a problem with the file itself', async () => {
      jest.mocked(preparePhoto).mockRejectedValue(new PhotoError('unreadable', 'That file could not be read as a photo.'));
      renderRoster({ rows: [entry()] });
      fireEvent.click(screen.getByText('Juniors'));

      choose('notes.pdf');

      expect(await screen.findByRole('alert')).toHaveTextContent('could not be read');
      expect(replaceKidPhoto).not.toHaveBeenCalled();
    });

    it('keeps the photo when an Admin edits the kid', async () => {
      const kidRow = {
        ...entry().kid,
        photo_path: 'mina.webp',
        photo_updated_at: '2026-10-22T00:00:00Z',
      };
      const regRow = {
        id: 'reg-1', grade: 6, division: 'juniors', tshirt_size: 'YM', top_sports: null,
        active: true, consent_given_at: null, team_id: null,
      };
      const one = (data: unknown) => ({ eq: () => ({ select: () => ({ single: async () => ({ data, error: null }) }) }) });
      mockSupabase = {
        from: jest.fn((table: string) => ({ update: () => one(table === 'kids' ? kidRow : regRow) })),
      };
      const { container } = renderRoster({ rows: [withPhoto()] });
      fireEvent.click(screen.getByText('Juniors'));
      fireEvent.click(screen.getByRole('button', { name: 'Edit' }));

      fireEvent.click(await screen.findByRole('button', { name: 'Save changes' }));

      await waitFor(() => expect(toast).toHaveBeenCalledWith({ title: 'Saved' }));
      expect(container.querySelector('tbody img')).toHaveAttribute('src', 'https://signed/mina');
    });
  });

  describe('the missing-photo filter', () => {
    it('counts the kids who still need a photo', () => {
      renderRoster({ rows: [withPhoto(), marina()] });

      expect(screen.getByRole('button', { name: '1 still need a photo' })).toHaveAttribute('aria-pressed', 'false');
    });

    it('is not there when everybody has one', () => {
      renderRoster({ rows: [withPhoto()] });

      expect(screen.queryByRole('button', { name: /need a photo/ })).not.toBeInTheDocument();
    });

    it('is kept in the address, so the view can be shared', () => {
      renderRoster({ rows: [withPhoto(), marina()] });

      fireEvent.click(screen.getByRole('button', { name: '1 still need a photo' }));

      expect(replaceState).toHaveBeenCalledWith(null, '', '/registrations?photo=missing');
    });

    it('narrows the roster to kids without a photo when the address says so', () => {
      mockSearch = 'photo=missing';
      renderRoster({ rows: [withPhoto(), marina()] });

      expect(screen.getByRole('button', { name: '1 still need a photo' })).toHaveAttribute('aria-pressed', 'true');
      expect(screen.getByRole('button', { name: 'Marina Zaky' })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Mina Guirguis' })).not.toBeInTheDocument();
      expect(screen.getByText(/1 shown/)).toBeInTheDocument();
    });

    it('turns off by taking itself out of the address, and keeps other filters', () => {
      mockSearch = 'photo=missing&q=x';
      renderRoster({ rows: [withPhoto(), marina()] });

      fireEvent.click(screen.getByRole('button', { name: '1 still need a photo' }));

      expect(replaceState).toHaveBeenCalledWith(null, '', '/registrations?q=x');
    });

    it('can be switched off from an address that no longer has anyone missing', () => {
      mockSearch = 'photo=missing';
      renderRoster({ rows: [withPhoto()] });

      expect(screen.getByRole('heading', { name: 'Nobody left to chase' })).toBeInTheDocument();
      expect(screen.getByText('Every kid matching these filters has a photo.')).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Everyone has a photo' }));
      expect(replaceState).toHaveBeenCalledWith(null, '', '/registrations');
    });

    it('works alongside the consent filter', () => {
      mockSearch = 'photo=missing';
      renderRoster({ rows: [marina()] });

      fireEvent.click(screen.getByRole('button', { name: /still owe a consent form/ }));

      expect(screen.getByRole('button', { name: 'Marina Zaky' })).toBeInTheDocument();
    });
  });
});


describe('roster row -- attaching a kid to a parent account (ENG-30)', () => {
  const findMock = findParentByEmail as jest.MockedFunction<typeof findParentByEmail>;
  const attachMock = attachKidToParent as jest.MockedFunction<typeof attachKidToParent>;

  const unattached = () => entry({ kid: { ...entry().kid, has_parent: false } });

  it('offers it to an Admin on a kid with no parent', () => {
    renderRoster({ rows: [unattached()] });
    fireEvent.click(nameToggle());

    expect(screen.getByText('Not attached')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Attach to parent' })).toBeInTheDocument();
  });

  it('shows a kid who has a parent as attached, with nothing to do', () => {
    renderRoster();
    fireEvent.click(nameToggle());

    expect(screen.getByText('Attached')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Attach to parent' })).not.toBeInTheDocument();
  });

  it('is not offered to an Admin, who can view the kid but not attach them', () => {
    renderRoster({ as: 'admin', rows: [unattached()] });
    fireEvent.click(screen.getByRole('button', { name: 'Mina Guirguis' }));

    expect(screen.getByText('Emergency contact')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Attach to parent' })).not.toBeInTheDocument();
  });

  it('is not reachable by anyone else: the roster is staff-only', () => {
    renderRoster({ as: 'none', rows: [unattached()] });

    expect(screen.getByText('Staff only')).toBeInTheDocument();
    expect(screen.queryByText('Parent account')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Attach to parent' })).not.toBeInTheDocument();
  });

  it('marks the row attached once the parent is confirmed, and says who', async () => {
    findMock.mockResolvedValue({ ok: true, parent: { name: 'Mariam Guirguis', email: 'mariam@example.com' } });
    attachMock.mockResolvedValue({ ok: true, parent: { name: 'Mariam Guirguis', email: 'mariam@example.com' } });
    renderRoster({ rows: [unattached()] });
    fireEvent.click(nameToggle());

    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Attach to parent' })));
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Find parent' })));
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Attach' })));

    expect(attachMock).toHaveBeenCalledWith({ kidId: 'kid-1', email: 'mariam@example.com' });
    expect(screen.getByText('Attached')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Attach' })).not.toBeInTheDocument();
    expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Kid attached' }));
  });
});

/** Exercise the actual downloaded CSV, including its choice, contents and fixed order. */
describe('CSV export', () => {
  let downloaded: Blob | undefined;
  const csvRows = [
    ['a10', 'Aaron', 'Older', 10, 'ambassadors'],
    ['j7', 'Beth', 'Junior', 7, 'juniors'],
    ['a7', 'Zoe', 'Ambassador', 7, 'ambassadors'],
    ['j6z', 'Adam', 'Zed', 6, 'juniors'],
    ['j4', 'Zoe', 'Young', 4, 'juniors'],
    ['a9', 'Mina', 'Middle', 9, 'ambassadors'],
    ['j6a', 'adam', 'Able', 6, 'juniors'],
  ].map(([id, first, last, grade, division]) => entry({
    registration_id: String(id),
    grade: Number(grade),
    division: division as RosterEntry['division'],
    kid: { ...entry().kid, id: String(id), first_name: String(first), last_name: String(last) },
  }));

  beforeEach(() => {
    downloaded = undefined;
    URL.createObjectURL = jest.fn((blob: Blob) => { downloaded = blob; return 'blob:roster'; });
    URL.revokeObjectURL = jest.fn();
    jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  });
  afterEach(() => { jest.restoreAllMocks(); });

  async function exportedNames() {
    expect(downloaded).toBeDefined();
    const csv = await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.readAsText(downloaded!);
    });
    const Papa = await import('papaparse');
    const parsed = Papa.parse<Record<string, string>>(csv, { header: true });
    expect(parsed.errors).toEqual([]);
    expect(parsed.meta.fields).toContain('guardian_email');
    return parsed.data.map((row) => `${row.first_name} ${row.last_name}`);
  }

  it.each([
    ['Both', ['Zoe Young', 'adam Able', 'Adam Zed', 'Beth Junior', 'Zoe Ambassador', 'Mina Middle', 'Aaron Older']],
    ['Juniors only', ['Zoe Young', 'adam Able', 'Adam Zed', 'Beth Junior']],
    ['Ambassadors only', ['Zoe Ambassador', 'Mina Middle', 'Aaron Older']],
  ])('exports %s sorted by division, numeric grade, first name and last name', async (choice, names) => {
    renderRoster({ rows: csvRows });
    // Export must have its own fixed sort, even when the table is descending.
    fireEvent.click(screen.getByRole('button', { name: 'Grade' }));
    fireEvent.click(screen.getByRole('button', { name: 'Grade' }));
    fireEvent.click(screen.getByRole('button', { name: 'Export CSV' }));
    expect(URL.createObjectURL).not.toHaveBeenCalled();
    const dialog = screen.getByRole('dialog', { name: 'Export CISers' });
    fireEvent.click(within(dialog).getByRole('radio', { name: choice }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Download CSV' }));
    expect(await exportedNames()).toEqual(names);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('exports from the whole season roster despite a search with no matches', async () => {
    renderRoster({ rows: csvRows });
    fireEvent.change(screen.getByPlaceholderText('Search name, guardian, phone…'), { target: { value: 'Nobody matches this' } });
    fireEvent.click(screen.getByRole('button', { name: 'Export CSV' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Both' }));
    fireEvent.click(screen.getByRole('button', { name: 'Download CSV' }));
    expect(await exportedNames()).toHaveLength(7);
  });

  it('does not download when cancelled', () => {
    renderRoster();
    fireEvent.click(screen.getByRole('button', { name: 'Export CSV' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(URL.createObjectURL).not.toHaveBeenCalled();
  });

  it('disables download when the chosen division is empty', () => {
    renderRoster();
    fireEvent.click(screen.getByRole('button', { name: 'Export CSV' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Ambassadors only' }));
    expect(screen.getByRole('button', { name: 'Download CSV' })).toBeDisabled();
    expect(screen.getByRole('status')).toHaveTextContent('0 CISers to export');
  });

  it('disables export when the season roster is empty', () => {
    renderRoster({ rows: [] });
    expect(screen.getByRole('button', { name: 'Export CSV' })).toBeDisabled();
  });
});

describe('an Admin views the roster without managing it', () => {
  it('shows every kid and their details, but no payments, consent or edits', () => {
    renderRoster({ as: 'admin' });
    fireEvent.click(nameToggle());

    // What an Admin keeps: the roster and each kid's details.
    expect(screen.getByText('Emergency contact')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /export csv/i })).toBeInTheDocument();

    // What only a Director gets.
    expect(screen.queryByRole('button', { name: 'Add' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Remove' })).not.toBeInTheDocument();
    expect(screen.queryByText('Consent')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Mark received' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /consent form/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /haven.t paid/i })).not.toBeInTheDocument();
    expect(screen.queryByText('Payments')).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Import from CSV' })).not.toBeInTheDocument();
  });

  it('gives a Director the same controls', () => {
    renderRoster({ as: 'director' });
    fireEvent.click(nameToggle());

    expect(screen.getByRole('button', { name: 'Add' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Edit' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Mark received' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /haven.t paid/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Import from CSV' })).toBeInTheDocument();
  });
});
