/** @jest-environment node */
import { checkRole } from '@/lib/auth/roles';
import { createServantDay, markServant, markRemainingServants, refreshServantRoster, lockServantDay, deleteServantDay } from './actions';
jest.mock('@/lib/auth/roles', () => ({ checkRole: jest.fn() }));
jest.mock('next/cache', () => ({ revalidatePath: jest.fn() }));
const DAY = '11111111-1111-4111-8111-111111111111';
const RECORD = '22222222-2222-4222-8222-222222222222';
function auth(allowed: boolean, db = {}) {
  jest.mocked(checkRole).mockResolvedValue({ userId: 'me', hasRole: allowed, supabase: db } as Awaited<ReturnType<typeof checkRole>>);
}
beforeEach(() => { jest.clearAllMocks(); });
it.each([
  () => createServantDay({ date: '2030-01-06' }),
  () => markServant({ dayId: DAY, recordId: RECORD, status: 'on_time' }),
  () => markRemainingServants(DAY), () => refreshServantRoster(DAY), () => lockServantDay(DAY, true), () => deleteServantDay(DAY),
])('requires Director before accessing attendance', async (call) => {
  const from = jest.fn(), rpc = jest.fn(); auth(false, { from, rpc });
  expect(await call()).toEqual({ ok: false, error: 'Only Directors can manage servant attendance.' });
  expect(checkRole).toHaveBeenCalledWith('director');
  expect(from).not.toHaveBeenCalled(); expect(rpc).not.toHaveBeenCalled();
});
it('refuses an excused mark without a reason before querying the database', async () => {
  const from = jest.fn(); auth(true, { from });
  expect(await markServant({ dayId: DAY, recordId: RECORD, status: 'excused' })).toEqual({ ok: false, error: 'Enter the reason for this excused absence.' });
  expect(from).not.toHaveBeenCalled();
});
it('creates a day through the authenticated roster-snapshot RPC', async () => {
  const rpc = jest.fn().mockResolvedValue({ data: DAY, error: null }); auth(true, { rpc });
  expect(await createServantDay({ date: '2030-01-06' })).toEqual({ ok: true, id: DAY });
  expect(rpc).toHaveBeenCalledWith('create_servant_attendance_day', { p_date: '2030-01-06' });
});
it('bulk marking restricts the update to unmarked records on the requested day', async () => {
  const eq = jest.fn(); const query = { eq, then: (resolve: (value: unknown) => void) => resolve({ error: null }) }; eq.mockReturnValue(query);
  const update = jest.fn().mockReturnValue(query); auth(true, { from: jest.fn().mockReturnValue({ update }) });
  expect((await markRemainingServants(DAY)).ok).toBe(true);
  expect(update).toHaveBeenCalledWith({ status: 'on_time', excuse: null });
  expect(eq).toHaveBeenCalledWith('day_id', DAY);
  expect(eq).toHaveBeenCalledWith('status', 'unmarked');
});

it('deletes only the specified day through the authenticated client', async () => {
  const select = jest.fn().mockResolvedValue({ data: [{ id: DAY }], error: null });
  const eq = jest.fn().mockReturnValue({ select });
  const remove = jest.fn().mockReturnValue({ eq });
  const from = jest.fn().mockReturnValue({ delete: remove }); auth(true, { from });
  expect((await deleteServantDay(DAY)).ok).toBe(true);
  expect(from).toHaveBeenCalledWith('servant_attendance_days');
  expect(eq).toHaveBeenCalledWith('id', DAY);
});
it('rejects malformed day IDs before deleting', async () => {
  const from = jest.fn(); auth(true, { from });
  expect((await deleteServantDay('invalid')).ok).toBe(false);
  expect(from).not.toHaveBeenCalled();
});
it.each([
  { data: [], error: null },
  { data: null, error: { code: '42501' } },
])('does not claim deletion succeeded for missing or inaccessible days', async (result) => {
  const select = jest.fn().mockResolvedValue(result);
  auth(true, { from: jest.fn().mockReturnValue({ delete: () => ({ eq: () => ({ select }) }) }) });
  expect((await deleteServantDay(DAY)).ok).toBe(false);
});
