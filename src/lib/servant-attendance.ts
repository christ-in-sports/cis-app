import { z } from 'zod';

export const SERVANT_ATTENDANCE_LABELS = {
  unmarked: 'Unmarked', on_time: 'On time', late: 'Late', absent: 'Absent', excused: 'Excused',
} as const;
export const servantAttendanceStatus = z.enum(['unmarked', 'on_time', 'late', 'absent', 'excused']);
export type ServantAttendanceStatus = z.infer<typeof servantAttendanceStatus>;
export const servantAttendanceDayInput = z.object({ date: z.iso.date() });
export const servantAttendanceMarkInput = z.object({
  dayId: z.uuid(), recordId: z.uuid(), status: servantAttendanceStatus,
  excuse: z.string().trim().max(1000).default(''),
}).superRefine((value, ctx) => {
  if (value.status === 'excused' && !value.excuse) ctx.addIssue({ code: 'custom', path: ['excuse'], message: 'Enter the reason for this excused absence.' });
  if (value.status !== 'excused' && value.excuse) ctx.addIssue({ code: 'custom', path: ['excuse'], message: 'An excuse is only saved for an excused absence.' });
});
export const servantAttendanceDayId = z.uuid();
export interface ServantAttendanceRecord {
  id: string; full_name: string; status: ServantAttendanceStatus; excuse: string | null; marked_at: string | null;
}
export function servantAttendanceCounts(records: readonly ServantAttendanceRecord[]) {
  const counts = { unmarked: 0, on_time: 0, late: 0, absent: 0, excused: 0 };
  for (const row of records) counts[row.status]++;
  return counts;
}
