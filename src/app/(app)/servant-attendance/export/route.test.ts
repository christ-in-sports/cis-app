/** @jest-environment node */
import Papa from 'papaparse';
import { checkRole } from '@/lib/auth/roles';
import { GET } from './route';

jest.mock('@/lib/auth/roles', () => ({ checkRole: jest.fn() }));
const range = jest.fn();
const order = jest.fn(() => ({ range }));
const select = jest.fn(() => ({ order }));
const from = jest.fn(() => ({ select }));
function auth(userId: string | null = 'director', hasRole = true) {
  jest.mocked(checkRole).mockResolvedValue({ userId, hasRole, supabase: { from } } as unknown as Awaited<ReturnType<typeof checkRole>>);
}
function row(id: string, name = 'Test Servant', date = '2030-01-06', status = 'on_time', excuse: string | null = null) {
  return { id, full_name: name, status, excuse, day: { date, season: { name: 'Test season' } } };
}
beforeEach(() => { jest.clearAllMocks(); auth(); range.mockResolvedValue({ data: [], error: null }); });
it.each(['admin', 'program', 'coach', 'prayer', 'parent', 'kid', 'roleless'])('refuses exports for %s before querying attendance', async (role) => {
  auth(role, false);
  const response = await GET();
  expect(response.status).toBe(403);
  expect(checkRole).toHaveBeenCalledWith('director');
  expect(from).not.toHaveBeenCalled();
  expect(response.headers.get('Cache-Control')).toContain('no-store');
});
it('refuses unauthenticated callers', async () => {
  auth(null, false);
  expect((await GET()).status).toBe(403);
  expect(from).not.toHaveBeenCalled();
});
it('exports statuses, Unicode names and multiline excuses in date/name order', async () => {
  range.mockResolvedValue({ data: [row('5', 'Zoe', '2030-01-13', 'unmarked'), row('2', 'Mína, "Test"', '2030-01-06', 'excused', 'Sick, resting\nat home'), row('1', 'Anna', '2030-01-06'), row('3', 'Paul', '2030-01-06', 'late'), row('4', 'Sara', '2030-01-06', 'absent')], error: null });
  const response = await GET();
  expect(response.status).toBe(200);
  expect(response.headers.get('Content-Disposition')).toContain('servant-attendance.csv');
  expect(response.headers.get('Content-Type')).toContain('text/csv');
  expect(response.headers.get('Cache-Control')).toBe('private, no-store');
  const csv = Papa.parse<Record<string, string>>(await response.text(), { header: true });
  expect(csv.errors).toEqual([]);
  expect(csv.data.map((r) => r.Name)).toEqual(['Anna', 'Mína, "Test"', 'Paul', 'Sara', 'Zoe']);
  expect(csv.data.map((r) => r.Status)).toEqual(['On time', 'Excused', 'Late', 'Absent', 'Unmarked']);
  expect(csv.data[1]).toMatchObject({ Season: 'Test season', Date: '2030-01-06', Excuse: 'Sick, resting\nat home' });
});
it('exports a header-only file when there are no records', async () => {
  expect(await (await GET()).text()).toBe('Season,Date,Name,Status,Excuse\r\n');
});
it('fetches more than the API row limit without losing records', async () => {
  range.mockImplementation(async (start: number, end: number) => ({ data: Array.from({ length: 1001 }, (_, i) => row(String(i))).slice(start, end + 1), error: null }));
  const csv = Papa.parse(await (await GET()).text(), { header: true });
  expect(csv.data).toHaveLength(1001);
  expect(range.mock.calls).toEqual([[0,499],[500,999],[1000,1499]]);
  expect(order).toHaveBeenCalledWith('id');
});
it('escapes spreadsheet formulae in names, season labels and excuses', async () => {
  const record = row('1', '=1+1', '2030-01-06', 'excused', '@SUM(A1)');
  record.day.season.name = '+Test';
  range.mockResolvedValue({ data: [record], error: null });
  const csv = Papa.parse<Record<string, string>>(await (await GET()).text(), { header: true });
  expect(csv.data[0]).toMatchObject({ Name: "'=1+1", Season: "'+Test", Excuse: "'@SUM(A1)" });
});
it('fails instead of downloading partial results when a later page fails', async () => {
  range.mockResolvedValueOnce({ data: Array.from({ length: 500 }, (_, i) => row(String(i))), error: null })
    .mockResolvedValueOnce({ data: null, error: { message: 'private database detail' } });
  const response = await GET();
  expect(response.status).toBe(500);
  expect(response.headers.get('Content-Disposition')).toBeNull();
  expect(await response.text()).not.toContain('private database detail');
});
