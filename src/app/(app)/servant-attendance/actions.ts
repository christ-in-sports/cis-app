'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { checkRole } from '@/lib/auth/roles';
import { servantAttendanceDayId, servantAttendanceDayInput, servantAttendanceMarkInput } from '@/lib/servant-attendance';

type Db = Awaited<ReturnType<typeof checkRole>>['supabase'];
async function mutate(work: (db: Db) => Promise<string | void>) {
  const { supabase, userId, hasRole } = await checkRole('director');
  if (!userId || !hasRole) return { ok: false as const, error: 'Only Directors can manage servant attendance.' };
  try {
    const id = await work(supabase);
    revalidatePath('/servant-attendance', 'layout');
    return { ok: true as const, id };
  } catch (error) {
    if (error instanceof z.ZodError) return { ok: false as const, error: error.issues[0].message };
    const code = (error as { code?: string }).code;
    const message = code === '42501' ? 'Only Directors can manage servant attendance.'
      : code === '55000' ? 'This day is locked or there is no current season. Reopen the day or check season setup.'
      : code === 'P0002' ? 'This attendance day no longer exists.'
      : code === '23514' ? 'Excused absences need a reason of up to 1,000 characters.'
      : error instanceof Error ? error.message : 'Could not save attendance. Refresh and try again.';
    return { ok: false as const, error: message };
  }
}

export async function createServantDay(input: unknown) {
  return mutate(async (db) => {
    const value = servantAttendanceDayInput.parse(input);
    const { data, error } = await db.rpc('create_servant_attendance_day', { p_date: value.date });
    if (error) throw error;
    return data;
  });
}
export async function markServant(input: unknown) {
  return mutate(async (db) => {
    const value = servantAttendanceMarkInput.parse(input);
    const { data, error } = await db.from('servant_attendance_records').update({ status: value.status, excuse: value.excuse || null })
      .eq('day_id', value.dayId).eq('id', value.recordId).select('id');
    if (error) throw error;
    if (!data?.length) throw new Error('Nothing saved. Refresh the attendance roster and try again.');
  });
}
export async function markRemainingServants(dayId: string) {
  return mutate(async (db) => {
    const { error } = await db.from('servant_attendance_records').update({ status: 'on_time', excuse: null })
      .eq('day_id', servantAttendanceDayId.parse(dayId)).eq('status', 'unmarked');
    if (error) throw error;
  });
}
export async function refreshServantRoster(dayId: string) {
  return mutate(async (db) => {
    const { error } = await db.rpc('refresh_servant_attendance_roster', { p_day: servantAttendanceDayId.parse(dayId) });
    if (error) throw error;
  });
}
export async function lockServantDay(dayId: string, locked: boolean) {
  return mutate(async (db) => {
    const { data, error } = await db.from('servant_attendance_days').update({ locked: z.boolean().parse(locked) })
      .eq('id', servantAttendanceDayId.parse(dayId)).select('id');
    if (error) throw error;
    if (!data?.length) throw new Error('This attendance day no longer exists.');
  });
}

export async function deleteServantDay(dayId: string) {
  return mutate(async (db) => {
    const id = servantAttendanceDayId.parse(dayId);
    const { data, error } = await db.from('servant_attendance_days').delete()
      .eq('id', id).select('id');
    if (error) throw error;
    if (!data?.length) throw new Error('This attendance day no longer exists.');
  });
}
