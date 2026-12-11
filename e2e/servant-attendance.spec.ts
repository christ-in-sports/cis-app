import { test, expect, type Page } from '@playwright/test';
import { Client } from 'pg';
import Papa from 'papaparse';

const DB_URL = process.env.SUPABASE_DB_URL ?? 'postgresql://postgres:postgres@127.0.0.1:54322/postgres';
const AUTH_URL = process.env.SUPABASE_AUTH_URL ?? 'http://127.0.0.1:54321';
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY ??
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU';
const DIRECTOR = 'e2e-servant-att-director@local.test';
const ADMIN = 'e2e-servant-att-admin@local.test';
const PASSWORD = 'localdevpassword123';
const DATE = '2099-02-15';
const EXPORT_DATE = '2099-02-22';
const names = ['E2E Anna OnTime', 'E2E Beth Late', 'E2E Carl Absent', 'E2E Dan Excused', 'E2E Eli Remaining'];
const ids: string[] = [];
let dayId = '';

async function db<T>(fn: (client: Client) => Promise<T>) {
  if (!['127.0.0.1','localhost','::1'].includes(new URL(DB_URL).hostname)) throw new Error('Servant attendance E2E only runs against a local database.');
  const client = new Client({ connectionString: DB_URL });
  await client.connect();
  try { return await fn(client); } finally { await client.end(); }
}
async function user(email: string, role: string) {
  await fetch(`${AUTH_URL}/auth/v1/admin/users`, {
    method: 'POST', headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: PASSWORD, email_confirm: true }),
  });
  return db(async (client) => {
    const id = (await client.query('select id from auth.users where email=$1', [email])).rows[0].id as string;
    ids.push(id);
    await client.query('delete from user_roles where user_id=$1', [id]);
    await client.query('insert into user_roles(user_id,role) values ($1,$2)', [id, role]);
    return id;
  });
}
async function signIn(page: Page, email: string) {
  await page.goto('/login');
  await page.getByPlaceholder('you@example.com').fill(email);
  await page.getByPlaceholder('Your password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign In' }).click();
  await page.waitForURL((url) => !url.pathname.startsWith('/login'));
}

test.beforeAll(async () => {
  await user(DIRECTOR, 'director');
  await user(ADMIN, 'admin');
  for (let i = 0; i < names.length; i++) {
    const id = await user(`e2e-servant-att-${i}@local.test`, 'coach');
    await db(async (client) => {
      await client.query('delete from servant_registrations where user_id=$1', [id]);
      await client.query(`insert into servant_registrations
        (user_id,season_id,full_name,evaluation_status,is_serving,sessions,juniors_subteams,email,phone,emergency_contact_name,emergency_contact_phone,gender,dob,home_address)
        select $1,id,$2,'completed',true,array['juniors'],array['coaches'],$3,'555','Contact','555','male','1990-01-01','1 Test St'
        from seasons where is_current`, [id, names[i], `e2e-servant-att-${i}@local.test`]);
    });
  }
  await db((client) => client.query('delete from servant_attendance_days where date=any($1::date[])', [[DATE, EXPORT_DATE]]));
});
test.afterAll(async () => {
  await db(async (client) => {
    await client.query('delete from servant_attendance_days where date=any($1::date[])', [[DATE, EXPORT_DATE]]);
    await client.query('delete from user_roles where user_id=any($1)', [ids]);
    await client.query('delete from auth.users where id=any($1)', [ids]);
  });
});
test.describe.configure({ mode: 'serial' });
test.use({ viewport: { width: 390, height: 844 } });

test('Director takes the roll call, saves an excuse, closes and reopens attendance', async ({ page }) => {
  await signIn(page, DIRECTOR);
  await page.getByRole('link', { name: 'Servant attendance', exact: true }).click();
  await page.getByRole('button', { name: 'Create attendance day' }).click();
  await page.getByLabel('Date', { exact: true }).fill(DATE);
  await page.getByRole('button', { name: 'Create day', exact: true }).click();
  await page.waitForURL(/\/servant-attendance\/[0-9a-f-]{36}$/);
  dayId = page.url().split('/').at(-1)!;

  for (const [name, status] of [[names[0], 'On time'], [names[1], 'Late'], [names[2], 'Absent']]) {
    const row = page.getByRole('listitem', { name, exact: true });
    await row.getByRole('button', { name: `${status} for ${name}`, exact: true }).click();
    await expect(row.getByRole('status')).toHaveText('Saved');
  }
  const excused = page.getByRole('listitem', { name: names[3], exact: true });
  await excused.getByRole('button', { name: `Excused for ${names[3]}` }).click();
  await expect(excused.getByRole('button', { name: 'Save excuse' })).toBeDisabled();
  await excused.getByLabel(`Excuse for ${names[3]}`).fill('Family emergency');
  await excused.getByRole('button', { name: 'Save excuse' }).click();
  await expect(excused.getByText('Excuse: Family emergency', { exact: true })).toBeVisible();

  await page.getByRole('button', { name: /^Mark all unmarked on time/ }).click();
  await expect(page.getByRole('listitem', { name: names[4], exact: true }).getByRole('button', { name: `On time for ${names[4]}` })).toHaveAttribute('aria-pressed', 'true');
  await page.reload();
  await expect(page.getByText('Excuse: Family emergency', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Close attendance', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Reopen attendance' })).toBeVisible();
  await expect(page.getByRole('button', { name: `On time for ${names[0]}` })).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Reopen attendance' })).toBeVisible();
  await page.getByRole('button', { name: 'Reopen attendance' }).click();
  await expect(page.getByRole('button', { name: `On time for ${names[0]}` })).toBeVisible();
  await page.getByLabel('Search servants').fill('Carl');
  await expect(page.getByRole('listitem', { name: names[0], exact: true })).toHaveCount(0);
  const absent = page.getByRole('listitem', { name: names[2], exact: true });
  await expect(absent.getByRole('button', { name: `Absent for ${names[2]}` })).toHaveAttribute('aria-pressed', 'true');
  const rows = await db(async (client) => (await client.query('select full_name,status,excuse from servant_attendance_records where day_id=$1 and full_name=any($2) order by full_name', [dayId, names])).rows);
  expect(rows.map((row) => row.status)).toEqual(['on_time','late','absent','excused','on_time']);
});

test('Admin cannot see servant attendance links or open either attendance page', async ({ page }) => {
  await signIn(page, ADMIN);
  await expect(page.getByRole('link', { name: 'Servant attendance', exact: true })).toHaveCount(0);
  await page.goto('/more');
  await expect(page.getByRole('link', { name: 'Servant attendance', exact: true })).toHaveCount(0);
  const response = await page.request.get('/servant-attendance/export');
  expect(response.status()).toBe(403);
  expect(response.headers()['content-disposition']).toBeUndefined();
  await page.goto('/servant-attendance');
  await expect(page).toHaveURL(/\/$/);
  await page.goto(`/servant-attendance/${dayId}`);
  await expect(page).toHaveURL(/\/$/);
});

test('Director exports attendance across open and closed days', async ({ page }) => {
  await signIn(page, DIRECTOR);
  await page.goto('/servant-attendance');
  await page.getByRole('button', { name: 'Create attendance day' }).click();
  await page.getByLabel('Date', { exact: true }).fill(EXPORT_DATE);
  await page.getByRole('button', { name: 'Create day', exact: true }).click();
  await page.waitForURL(/\/servant-attendance\/[0-9a-f-]{36}$/);
  await page.getByRole('button', { name: 'Close attendance', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Reopen attendance' })).toBeVisible();
  await page.getByRole('link', { name: 'All attendance days' }).click();
  const downloadEvent = page.waitForEvent('download');
  await page.getByRole('link', { name: 'Export CSV', exact: true }).click();
  const download = await downloadEvent;
  expect(download.suggestedFilename()).toBe('servant-attendance.csv');
  const stream = await download.createReadStream();
  const chunks: Buffer[] = [];
  for await (const chunk of stream!) chunks.push(Buffer.from(chunk));
  const parsed = Papa.parse<Record<string, string>>(Buffer.concat(chunks).toString('utf8'), { header: true });
  expect(parsed.errors).toEqual([]);
  const records = parsed.data.filter((row) => names.includes(row.Name));
  expect(records).toHaveLength(10);
  expect(records.filter((row) => row.Date === DATE).map((row) => row.Status)).toEqual(['On time', 'Late', 'Absent', 'Excused', 'On time']);
  expect(records.find((row) => row.Date === DATE && row.Name === names[3])?.Excuse).toBe('Family emergency');
  expect(records.filter((row) => row.Date === EXPORT_DATE).map((row) => row.Status)).toEqual(Array(5).fill('Unmarked'));
  expect(records.every((row) => row.Season.length > 0)).toBe(true);
});

test('Director cancels deletion, then deletes a closed day and its marks', async ({ page }) => {
  await signIn(page, DIRECTOR);
  await page.goto(`/servant-attendance/${dayId}`);
  await page.getByRole('button', { name: 'Close attendance', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Reopen attendance' })).toBeVisible();
  page.once('dialog', async (dialog) => {
    expect(dialog.message()).toContain('permanently deleted');
    await dialog.dismiss();
  });
  await page.getByRole('button', { name: 'Delete attendance day', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Reopen attendance' })).toBeVisible();
  expect(await db(async (client) => (await client.query('select id from servant_attendance_days where id=$1', [dayId])).rowCount)).toBe(1);
  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'Delete attendance day', exact: true }).click();
  await expect(page).toHaveURL(/\/servant-attendance$/);
  expect(await db(async (client) => (await client.query('select id from servant_attendance_records where day_id=$1', [dayId])).rowCount)).toBe(0);
  await page.reload();
  expect(await db(async (client) => (await client.query('select id from servant_attendance_days where id=$1', [dayId])).rowCount)).toBe(0);
});
