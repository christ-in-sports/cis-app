import { servantAttendanceDayInput, servantAttendanceMarkInput, servantAttendanceCounts } from './servant-attendance';
const base = { dayId: '11111111-1111-4111-8111-111111111111', recordId: '22222222-2222-4222-8222-222222222222' };
it.each(['on_time','late','absent','unmarked'])('accepts %s without an excuse', (status) => {
  expect(servantAttendanceMarkInput.safeParse({ ...base, status }).success).toBe(true);
});
it.each(['', ' ', 'x'.repeat(1001)])('rejects a missing or oversized excuse', (excuse) => {
  expect(servantAttendanceMarkInput.safeParse({ ...base, status: 'excused', excuse }).success).toBe(false);
});
it('requires the reason for excused absences and trims it', () => {
  expect(servantAttendanceMarkInput.parse({ ...base, status: 'excused', excuse: ' Family emergency ' }).excuse).toBe('Family emergency');
  expect(servantAttendanceMarkInput.safeParse({ ...base, status: 'late', excuse: 'Old excuse' }).success).toBe(false);
});
it('rejects invalid dates, ids and statuses', () => {
  expect(servantAttendanceDayInput.safeParse({ date: '2030-02-30' }).success).toBe(false);
  expect(servantAttendanceMarkInput.safeParse({ ...base, recordId: 'fake', status: 'on_time' }).success).toBe(false);
  expect(servantAttendanceMarkInput.safeParse({ ...base, status: 'present' }).success).toBe(false);
});
it('counts unmarked separately from absent and excused', () => {
  expect(servantAttendanceCounts([])).toEqual({ unmarked: 0, on_time: 0, late: 0, absent: 0, excused: 0 });
});
