import { act, fireEvent, render, screen, within } from '@testing-library/react';
import '@testing-library/jest-dom';
import { ServantRollCall } from './servant-roll-call';
import { markServant, markRemainingServants, lockServantDay, refreshServantRoster } from './actions';
import type { ServantAttendanceRecord } from '@/lib/servant-attendance';
const refresh = jest.fn();
jest.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }));
jest.mock('./actions', () => ({ markServant: jest.fn(), markRemainingServants: jest.fn(), lockServantDay: jest.fn(), refreshServantRoster: jest.fn() }));
const records: ServantAttendanceRecord[] = [
  { id: 'first', full_name: 'Mina Hanna', status: 'unmarked', excuse: null, marked_at: null },
  { id: 'second', full_name: 'Sara Hanna', status: 'excused', excuse: 'Out of town', marked_at: null },
];
beforeEach(() => {
  jest.clearAllMocks();
  for (const fn of [markServant, markRemainingServants, lockServantDay, refreshServantRoster]) jest.mocked(fn).mockResolvedValue({ ok: true, id: undefined });
});
function rollCall(locked = false) { return render(<ServantRollCall dayId="day" records={records} locked={locked} />); }
it.each(['On time','Late','Absent'])('marks %s with a single tap', async (label) => {
  rollCall();
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: `${label} for Mina Hanna` })); });
  expect(markServant).toHaveBeenCalledWith({ dayId: 'day', recordId: 'first', status: label.toLowerCase().replace(' ', '_'), excuse: '' });
  expect(refresh).toHaveBeenCalled();
  expect(within(screen.getByRole('listitem', { name: 'Mina Hanna' })).getByRole('status')).toHaveTextContent('Saved');
});
it('requires and saves an excuse together with the Excused status', async () => {
  rollCall();
  fireEvent.click(screen.getByRole('button', { name: 'Excused for Mina Hanna' }));
  expect(markServant).not.toHaveBeenCalled();
  expect(screen.getByRole('button', { name: 'Save excuse' })).toBeDisabled();
  fireEvent.change(screen.getByLabelText('Excuse for Mina Hanna'), { target: { value: 'Family emergency' } });
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Save excuse' })); });
  expect(markServant).toHaveBeenCalledWith({ dayId: 'day', recordId: 'first', status: 'excused', excuse: 'Family emergency' });
});
it('allows editing an existing excuse or cancelling without saving', () => {
  rollCall();
  fireEvent.click(screen.getByRole('button', { name: 'Excused for Sara Hanna' }));
  expect(screen.getByLabelText('Excuse for Sara Hanna')).toHaveValue('Out of town');
  fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
  expect(markServant).not.toHaveBeenCalled();
});
it('shows a failed save and leaves the saved attendance visible', async () => {
  jest.mocked(markServant).mockResolvedValue({ ok: false, error: 'Day was closed by another Director.' });
  rollCall();
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Late for Mina Hanna' })); });
  expect(screen.getByRole('alert')).toHaveTextContent('Day was closed');
  expect(refresh).not.toHaveBeenCalled();
  expect(within(screen.getByRole('listitem', { name: 'Mina Hanna' })).getByText('Unmarked')).toBeVisible();
});
it('handles a network failure without claiming success', async () => {
  jest.mocked(markServant).mockRejectedValue(new Error('offline'));
  rollCall();
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'On time for Mina Hanna' })); });
  expect(screen.getByRole('alert')).toHaveTextContent('not saved');
});
it('filters names and status while the bulk action still targets every unmarked servant', async () => {
  rollCall();
  fireEvent.change(screen.getByLabelText('Search servants'), { target: { value: 'Sara' } });
  expect(screen.queryByRole('listitem', { name: 'Mina Hanna' })).not.toBeInTheDocument();
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Mark all unmarked on time (1)' })); });
  expect(markRemainingServants).toHaveBeenCalledWith('day');
  fireEvent.change(screen.getByLabelText('Show attendance'), { target: { value: 'late' } });
  expect(screen.getByText('No servants match your filters.')).toBeVisible();
});
it('closed days expose saved excuses and a reopen action but no marking controls', async () => {
  rollCall(true);
  expect(screen.getByText('Excuse: Out of town')).toBeVisible();
  expect(screen.queryByRole('button', { name: 'On time for Mina Hanna' })).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Refresh roster' })).not.toBeInTheDocument();
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Reopen attendance' })); });
  expect(lockServantDay).toHaveBeenCalledWith('day', false);
});
