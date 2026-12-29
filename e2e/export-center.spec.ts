import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import Papa from 'papaparse';
import { Client } from 'pg';

const DB_URL = process.env.SUPABASE_DB_URL ?? 'postgresql://postgres:postgres@127.0.0.1:54322/postgres';
const AUTH_URL = process.env.SUPABASE_AUTH_URL ?? 'http://127.0.0.1:54321';
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY ??
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU';
const PASSWORD = 'localdevpassword123';

test('Director assigns a division and exports only currently serving servants', async ({ page }) => {
  for (const url of [DB_URL, AUTH_URL]) {
    if (!['127.0.0.1', 'localhost', '[::1]'].includes(new URL(url).hostname)) {
      throw new Error('Export tests require a local stack.');
    }
  }
  const client = new Client({ connectionString: DB_URL });
  await client.connect();
  const ids: string[] = [];
  let seasonId: string | undefined;
  async function createAccount(name: string, roles: string[]) {
    const email = `exports-${randomUUID()}@local.test`;
    const response = await fetch(`${AUTH_URL}/auth/v1/admin/users`, {
      method: 'POST',
      headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password: PASSWORD, email_confirm: true }),
    });
    expect(response.ok).toBe(true);
    const { id } = await response.json();
    ids.push(id);
    await client.query('update profiles set display_name=$1 where id=$2', [name, id]);
    await client.query('insert into user_roles(user_id, role) select $1, unnest($2::app_role[])', [id, roles]);
    return email;
  }
  async function signIn(email: string) {
    await page.goto('/login');
    await page.getByPlaceholder('you@example.com').fill(email);
    await page.getByPlaceholder('Your password').fill(PASSWORD);
    await page.getByRole('button', { name: 'Sign In' }).click();
    await page.waitForURL(url => !url.pathname.startsWith('/login'));
  }

  try {
    const inserted = await client.query("insert into seasons (name, is_current) select 'Exports test season', true where not exists (select 1 from seasons where is_current) returning id");
    seasonId = inserted.rows[0]?.id;
    const director = await createAccount('Export director', ['director']);
    const servant = await createAccount('Export multirole servant', ['coach', 'program']);
    const declined = await createAccount('Export non-serving coach', ['coach']);
    const unregistered = await createAccount('Export unregistered coach', ['coach']);
    await client.query(`insert into servant_registrations (
      user_id, season_id, full_name, email, evaluation_status, is_serving, sessions, juniors_subteams,
      phone, emergency_contact_name, emergency_contact_phone, gender, dob, home_address
    ) select p.id, s.id, p.display_name, p.email, 'completed', p.email = $1,
      case when p.email = $1 then array['juniors'] else array[]::text[] end,
      case when p.email = $1 then array['coaches'] else array[]::text[] end,
      '555-0100', 'Test contact', '555-0101', 'male', '1990-01-01', 'Test address'
    from profiles p cross join seasons s where s.is_current and p.email in ($1, $2)`, [servant, declined]);
    await signIn(director);
    await page.goto('/more');
    await page.getByRole('link', { name: 'Servant profiles' }).click();
    const division = page.getByLabel('Division for Export multirole servant');
    await division.selectOption('juniors');
    await expect(division).toHaveValue('juniors');
    await expect(page.getByText('Saved', { exact: true })).toBeVisible();
    await division.selectOption('ambassadors');
    await expect(division).toHaveValue('ambassadors');

    await page.getByRole('link', { name: 'Exports', exact: true }).click();
    const exports = page.getByRole('combobox', { name: 'Export type' });
    await expect(exports.locator('optgroup')).toHaveCount(3);
    expect(await exports.locator('optgroup').evaluateAll(groups => groups.map(group => group.getAttribute('label'))))
      .toEqual(['Kids', 'Servants', 'Schedules']);
    await expect(exports.locator('optgroup[label="Kids"] option')).toHaveText([
      'Kids registration data', 'Kids attendance summary', 'Kids attendance awards', 'Attendance QR cards',
    ]);
    await exports.selectOption({ label: 'Servant roles and divisions' });
    const filters = page.getByRole('group', { name: 'Filter by serving role' });
    await expect(filters.getByRole('checkbox', { name: 'Coach', exact: true })).toBeEnabled();
    await filters.getByText('Coach', { exact: true }).click();
    await filters.getByText('Program Team', { exact: true }).click();
    await expect(filters.getByRole('checkbox', { name: 'Coach', exact: true })).toBeChecked();
    await expect(filters.getByRole('checkbox', { name: 'Program Team', exact: true })).toBeChecked();
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download CSV' }).click();
    const { data } = Papa.parse<Record<string, string>>(await readFile(await (await download).path(), 'utf8'), { header: true });
    expect(data.filter(row => row.Email === servant)).toEqual([expect.objectContaining({
      Name: 'Export multirole servant', Roles: 'Coach, Program Team', Division: 'Ambassadors',
    })]);
    expect(data.map(row => row.Email)).not.toContain(declined);
    expect(data.map(row => row.Email)).not.toContain(unregistered);

    for (const [name, button] of [
      ['Kids registration data', 'Download CSV'],
      ['Servant registrations', 'Export CSV'],
      ['Kids attendance summary', 'Export CSV'],
      ['Kids attendance awards', 'Export CSV'],
      ['Season and weekly schedules', 'Export season CSV'],
    ]) {
      await exports.selectOption({ label: name });
      await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();
      await expect(page.getByRole('button', { name: button, exact: true })).toBeVisible();
    }

    await page.context().clearCookies();
    await signIn(servant);
    await page.goto('/more/servant-profiles');
    await expect(page.getByRole('heading', { name: 'My serving profile' })).toBeVisible();
    await expect(page.getByText('Ambassadors', { exact: true })).toBeVisible();
    await page.goto('/more/exports?kind=roles');
    await expect(exports.locator('option[value="kids"]')).toHaveText('Kids registration data');
    await expect(exports.locator('option[value="attendance"]')).toHaveText('Kids attendance summary');
    await expect(exports.locator('optgroup[label="Servants"]')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Download CSV' })).toHaveCount(0);
  } finally {
    await client.query('delete from auth.users where id=any($1)', [ids]);
    if (seasonId) await client.query('delete from seasons where id=$1', [seasonId]);
    await client.end();
  }
});
