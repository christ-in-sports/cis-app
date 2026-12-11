import { randomUUID } from 'crypto';
import type { Pool, PoolClient } from 'pg';
import { asUser, createProfile, grantRole, makePool, withTx } from './helpers';

let pool: Pool;
beforeAll(() => { pool = makePool(); });
afterAll(async () => { await pool.end(); });

async function servant(client: PoolClient, season: string, name = 'Test Servant', serving = true) {
  const user = await createProfile(client, { email: `${randomUUID()}@servant.test` });
  const row = await client.query(`insert into servant_registrations
    (user_id,season_id,full_name,evaluation_status,is_serving,sessions,juniors_subteams,email,phone,emergency_contact_name,emergency_contact_phone,gender,dob,home_address)
    values ($1,$2,$3,'completed',$4,$5,$6,$7,'555','Contact','555','male','1990-01-01','1 Test St') returning id`,
    [user, season, name, serving, serving ? ['juniors'] : [], serving ? ['coaches'] : [], `${user}@servant.test`]);
  return { user, registration: row.rows[0].id as string };
}
async function seed(client: PoolClient) {
  await client.query('update seasons set is_current=false where is_current');
  const season = (await client.query("insert into seasons(name,is_current) values ($1,true) returning id", [randomUUID()])).rows[0].id;
  const director = await createProfile(client, { email: `${randomUUID()}@director.test` });
  await grantRole(client, director, 'director');
  const person = await servant(client, season);
  const day = (await asUser(client, director, () => client.query("select create_servant_attendance_day('2030-01-06') id"))).rows[0].id;
  const record = (await client.query('select id from servant_attendance_records where day_id=$1', [day])).rows[0].id;
  return { season, director, person, day, record };
}
function mark(client: PoolClient, user: string, id: string, status: string, excuse: string | null = null) {
  return asUser(client, user, () => client.query('update servant_attendance_records set status=$1,excuse=$2 where id=$3 returning *', [status, excuse, id]));
}

it.each(['admin','program','coach','prayer','parent','kid','none'])('%s cannot read or manage servant attendance', async (role) => {
  await withTx(pool, async (c) => {
    const f = await seed(c);
    const user = await createProfile(c, { email: `${randomUUID()}@denied.test` });
    if (role !== 'none') await grantRole(c, user, role);
    expect((await asUser(c, user, () => c.query('select id from servant_attendance_days'))).rows).toEqual([]);
    expect((await asUser(c, user, () => c.query('select id,excuse from servant_attendance_records'))).rows).toEqual([]);
    expect((await mark(c, user, f.record, 'on_time')).rowCount).toBe(0);
    expect((await asUser(c, user, () => c.query('update servant_attendance_days set locked=true where id=$1', [f.day]))).rowCount).toBe(0);
    expect((await asUser(c, user, () => c.query('delete from servant_attendance_days where id=$1', [f.day]))).rowCount).toBe(0);
    await expect(asUser(c, user, () => c.query("select create_servant_attendance_day('2030-01-13')"))).rejects.toMatchObject({ code: '42501' });
    await expect(asUser(c, user, () => c.query('select refresh_servant_attendance_roster($1)', [f.day]))).rejects.toMatchObject({ code: '42501' });
  });
});

it('even a servant who is a Coach cannot mark or read their own attendance', async () => {
  await withTx(pool, async (c) => {
    const f = await seed(c);
    await grantRole(c, f.person.user, 'coach');
    expect((await mark(c, f.person.user, f.record, 'on_time')).rowCount).toBe(0);
    expect((await asUser(c, f.person.user, () => c.query('select * from servant_attendance_records'))).rows).toEqual([]);
  });
});

it('snapshots only serving registrations for the current season and does not duplicate a date', async () => {
  await withTx(pool, async (c) => {
    const f = await seed(c);
    await servant(c, f.season, 'Not serving', false);
    const otherSeason = (await c.query('insert into seasons(name,is_current) values ($1,false) returning id', [randomUUID()])).rows[0].id;
    await servant(c, otherSeason, 'Other season');
    const again = await asUser(c, f.director, () => c.query("select create_servant_attendance_day('2030-01-06') id"));
    expect(again.rows[0].id).toBe(f.day);
    expect((await c.query('select full_name,status from servant_attendance_records where day_id=$1', [f.day])).rows)
      .toEqual([{ full_name: 'Test Servant', status: 'unmarked' }]);
  });
});

it.each(['on_time','late','absent','unmarked'])('a Director can save %s and the database stamps the actor', async (status) => {
  await withTx(pool, async (c) => {
    const f = await seed(c);
    await mark(c, f.director, f.record, 'excused', 'Family emergency');
    const result = await mark(c, f.director, f.record, status);
    expect(result.rows[0]).toMatchObject({ status, excuse: null, marked_by: f.director });
    expect(result.rows[0].marked_at).toBeInstanceOf(Date);
  });
});

it('requires a real excuse in the database, trims it, and retains it after reload', async () => {
  await withTx(pool, async (c) => {
    const f = await seed(c);
    for (const reason of [null, '', '   ', 'a'.repeat(1001)]) {
      await expect(mark(c, f.director, f.record, 'excused', reason)).rejects.toMatchObject({ code: '23514' });
    }
    await mark(c, f.director, f.record, 'excused', '  Family emergency  ');
    const result = await asUser(c, f.director, () => c.query('select status,excuse from servant_attendance_records where id=$1', [f.record]));
    expect(result.rows).toEqual([{ status: 'excused', excuse: 'Family emergency' }]);
    await expect(mark(c, f.director, f.record, 'on_time', 'Stale excuse')).rejects.toMatchObject({ code: '23514' });
    await expect(mark(c, f.director, f.record, 'invalid')).rejects.toMatchObject({ code: '23514' });
  });
});

it('refresh adds newly serving servants and preserves names, marks and excuses already saved', async () => {
  await withTx(pool, async (c) => {
    const f = await seed(c);
    await mark(c, f.director, f.record, 'excused', 'Out of town');
    await c.query('update servant_registrations set full_name=$1 where id=$2', ['Changed name', f.person.registration]);
    await servant(c, f.season, 'New servant');
    await asUser(c, f.director, () => c.query('select refresh_servant_attendance_roster($1)', [f.day]));
    const rows = (await c.query('select full_name,status,excuse from servant_attendance_records where day_id=$1 order by full_name', [f.day])).rows;
    expect(rows).toEqual([
      { full_name: 'New servant', status: 'unmarked', excuse: null },
      { full_name: 'Test Servant', status: 'excused', excuse: 'Out of town' },
    ]);
    await asUser(c, f.director, () => c.query("update servant_attendance_records set status='on_time' where day_id=$1 and status='unmarked'", [f.day]));
    expect((await c.query('select status,excuse from servant_attendance_records where id=$1', [f.record])).rows[0])
      .toEqual({ status: 'excused', excuse: 'Out of town' });
  });
});

it('closed days reject marks and refreshes; reopening allows corrections', async () => {
  await withTx(pool, async (c) => {
    const f = await seed(c);
    await asUser(c, f.director, () => c.query('update servant_attendance_days set locked=true where id=$1', [f.day]));
    await expect(mark(c, f.director, f.record, 'late')).rejects.toMatchObject({ code: '55000' });
    await expect(asUser(c, f.director, () => c.query('select refresh_servant_attendance_roster($1)', [f.day]))).rejects.toMatchObject({ code: '55000' });
    expect((await asUser(c, f.director, () => c.query("select create_servant_attendance_day('2030-01-06') id"))).rows[0].id).toBe(f.day);
    await asUser(c, f.director, () => c.query('update servant_attendance_days set locked=false where id=$1', [f.day]));
    expect((await mark(c, f.director, f.record, 'late')).rows[0].status).toBe('late');
  });
});

it('preserves a closed roll call when a registration is removed', async () => {
  await withTx(pool, async (c) => {
    const f = await seed(c);
    await mark(c, f.director, f.record, 'on_time');
    await asUser(c, f.director, () => c.query('update servant_attendance_days set locked=true where id=$1', [f.day]));
    await c.query('delete from servant_registrations where id=$1', [f.person.registration]);
    expect((await c.query('select full_name,status,servant_registration_id from servant_attendance_records where id=$1', [f.record])).rows[0])
      .toEqual({ full_name: 'Test Servant', status: 'on_time', servant_registration_id: null });
  });
});

it('Directors cannot forge audit stamps, reassign records, or insert arbitrary attendance via the API', async () => {
  await withTx(pool, async (c) => {
    const f = await seed(c);
    for (const sql of [
      "update servant_attendance_records set marked_at=now()",
      "update servant_attendance_records set full_name='Fake'",
      "update servant_attendance_days set date='2030-02-01'",
      "insert into servant_attendance_days(season_id,date) select season_id,'2030-02-01' from servant_attendance_days",
      "insert into servant_attendance_records(day_id,full_name) select id,'Fake' from servant_attendance_days",
    ]) await expect(asUser(c, f.director, () => c.query(sql))).rejects.toMatchObject({ code: '42501' });
  });
});

it('revoking Director removes access immediately', async () => {
  await withTx(pool, async (c) => {
    const f = await seed(c);
    await c.query("select set_config('request.jwt.claims', '{}', true)");
    await c.query('delete from user_roles where user_id=$1', [f.director]);
    expect((await asUser(c, f.director, () => c.query('select * from servant_attendance_records'))).rows).toEqual([]);
    await expect(asUser(c, f.director, () => c.query('select refresh_servant_attendance_roster($1)', [f.day]))).rejects.toMatchObject({ code: '42501' });
  });
});

it('anonymous callers cannot execute the attendance RPCs or read attendance', async () => {
  const permissions = await pool.query(`select
    has_function_privilege('anon','public.create_servant_attendance_day(date)','execute') create_day,
    has_function_privilege('anon','public.refresh_servant_attendance_roster(uuid)','execute') refresh,
    has_function_privilege('authenticated','public.guard_servant_attendance_mark()','execute') trigger,
    has_table_privilege('anon','public.servant_attendance_records','select') records`);
  expect(permissions.rows[0]).toEqual({ create_day: false, refresh: false, trigger: false, records: false });
});

it.each([false, true])('a Director can delete a day (closed=%s) without affecting registrations or another day', async (locked) => {
  await withTx(pool, async (c) => {
    const f = await seed(c);
    const other = (await asUser(c, f.director, () => c.query("select create_servant_attendance_day('2030-01-13') id"))).rows[0].id;
    await mark(c, f.director, f.record, 'excused', 'Out of town');
    await asUser(c, f.director, () => c.query('update servant_attendance_days set locked=$1 where id=$2', [locked, f.day]));
    expect((await asUser(c, f.director, () => c.query('delete from servant_attendance_days where id=$1 returning id', [f.day]))).rows).toEqual([{ id: f.day }]);
    expect((await c.query('select id from servant_attendance_records where day_id=$1', [f.day])).rows).toEqual([]);
    expect((await c.query('select status from servant_attendance_records where day_id=$1', [other])).rows).toEqual([{ status: 'unmarked' }]);
    expect((await c.query('select id from servant_registrations where id=$1', [f.person.registration])).rowCount).toBe(1);
    expect((await c.query('select id from seasons where id=$1', [f.season])).rowCount).toBe(1);
    // Individual marks cannot be deleted through the API, even by Directors.
    await expect(asUser(c, f.director, () => c.query('delete from servant_attendance_records where day_id=$1', [other]))).rejects.toMatchObject({ code: '42501' });
  });
});
it('anonymous callers cannot delete days', async () => {
  expect((await pool.query("select has_table_privilege('anon','public.servant_attendance_days','delete') allowed")).rows[0].allowed).toBe(false);
});
