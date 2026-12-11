import { act, fireEvent, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { DeleteServantDay } from './delete-servant-day';
import { deleteServantDay } from './actions';
import { fmtDay } from '@/lib/attendance';

const replace = jest.fn(), refresh = jest.fn();
jest.mock('next/navigation', () => ({ useRouter: () => ({ replace, refresh }) }));
jest.mock('./actions', () => ({ deleteServantDay: jest.fn() }));
beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(window, 'confirm').mockReturnValue(true);
  jest.mocked(deleteServantDay).mockResolvedValue({ ok: true, id: undefined });
});
afterEach(() => jest.restoreAllMocks());
function show() { render(<DeleteServantDay dayId="day" date="2030-01-06" />); }
it('names the date and permanent consequences and allows cancellation', () => {
  jest.mocked(window.confirm).mockReturnValue(false);
  show(); fireEvent.click(screen.getByRole('button', { name: 'Delete attendance day' }));
  expect(window.confirm).toHaveBeenCalledWith(`Delete servant attendance for ${fmtDay('2030-01-06')}? All marks and excuses for this day will be permanently deleted. This cannot be undone.`);
  expect(deleteServantDay).not.toHaveBeenCalled();
  expect(replace).not.toHaveBeenCalled();
});
it('returns to the day list only after confirmed deletion succeeds', async () => {
  show();
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Delete attendance day' })); });
  expect(deleteServantDay).toHaveBeenCalledWith('day');
  expect(replace).toHaveBeenCalledWith('/servant-attendance');
  expect(refresh).toHaveBeenCalled();
});
it('shows a failed deletion without navigating away', async () => {
  jest.mocked(deleteServantDay).mockResolvedValue({ ok: false, error: 'This attendance day no longer exists.' });
  show();
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Delete attendance day' })); });
  expect(screen.getByRole('alert')).toHaveTextContent('no longer exists');
  expect(replace).not.toHaveBeenCalled();
});
it('handles network errors without navigating away', async () => {
  jest.mocked(deleteServantDay).mockRejectedValue(new Error('offline'));
  show();
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Delete attendance day' })); });
  expect(screen.getByRole('alert')).toHaveTextContent('Could not reach the server');
  expect(replace).not.toHaveBeenCalled();
});
