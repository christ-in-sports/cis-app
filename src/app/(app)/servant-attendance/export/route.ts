import Papa from 'papaparse';
import { checkRole } from '@/lib/auth/roles';
import { embeddedOne } from '@/lib/attendance';
import { SERVANT_ATTENDANCE_LABELS, servantAttendanceStatus } from '@/lib/servant-attendance';

// Page the records themselves: embedding them under days would silently cap
// large rosters, and a single query would truncate accumulated attendance.
const PAGE_SIZE = 500;
const headers = { 'Cache-Control': 'private, no-store' };

export async function GET() {
  const { supabase, userId, hasRole } = await checkRole('director');
  if (!userId || !hasRole) return Response.json({ error: 'Only Directors can export servant attendance.' }, { status: 403, headers });
  try {
    const rows: { id: string; date: string; season: string; name: string; status: string; excuse: string }[] = [];
    for (let offset = 0; ; offset += PAGE_SIZE) {
      const { data, error } = await supabase.from('servant_attendance_records')
        .select('id, full_name, status, excuse, day:servant_attendance_days!inner(date, season:seasons(name))')
        .order('id').range(offset, offset + PAGE_SIZE - 1);
      if (error) throw error;
      for (const record of data ?? []) {
        const day = embeddedOne(record.day);
        if (!day) throw new Error('Missing attendance day.');
        rows.push({ id: record.id, date: day.date, season: embeddedOne(day.season)?.name ?? '', name: record.full_name,
          status: SERVANT_ATTENDANCE_LABELS[servantAttendanceStatus.parse(record.status)], excuse: record.excuse ?? '' });
      }
      if ((data?.length ?? 0) < PAGE_SIZE) break;
    }
    rows.sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name) || a.season.localeCompare(b.season) || a.id.localeCompare(b.id));
    const csv = Papa.unparse({ fields: ['Season', 'Date', 'Name', 'Status', 'Excuse'],
      data: rows.map((row) => [row.season, row.date, row.name, row.status, row.excuse]) }, { escapeFormulae: true });
    return new Response('\uFEFF' + csv, { headers: { ...headers,
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': 'attachment; filename="servant-attendance.csv"',
      'X-Content-Type-Options': 'nosniff',
    } });
  } catch {
    return Response.json({ error: 'Could not export attendance. Please return to servant attendance and try again.' }, { status: 500, headers });
  }
}
