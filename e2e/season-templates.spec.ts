import { test, expect, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { Client } from 'pg';

const DB_URL = process.env.SUPABASE_DB_URL ?? 'postgresql://postgres:postgres@127.0.0.1:54322/postgres';
const AUTH_URL = process.env.SUPABASE_AUTH_URL ?? 'http://127.0.0.1:54321';
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY ??
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU';
const DIRECTOR = 'e2e-template-director@local.test';
const PROGRAM = 'e2e-template-program@local.test';
const PASSWORD = 'localdevpassword123';
const ids: string[] = [];

async function db<T>(fn: (client: Client) => Promise<T>) {
  if (!['127.0.0.1','localhost','::1'].includes(new URL(DB_URL).hostname)) throw new Error('Template E2E only runs against a local database.');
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

test.use({ viewport: { width: 390, height: 844 } });
test('Program saves a week that a Director can reopen without changing the other division', async ({page}, testInfo) => {
  await user(PROGRAM,'program');
  await user(DIRECTOR,'director');
  try {
    await db(c => c.query("insert into season_templates (division, week, plan) values ('ambassadors', 7, $1)", [{
      date: '2027-02-14', sport: 'Basketball', courts: ['Court 1'], templateVersion: 6,
      rows: [{ start: '13:00', end: '13:10', activity: '', teams: ['Earlier Eagles', 'Earlier Tigers', '', ''] }],
    }]));
    await signIn(page, PROGRAM);
    await page.goto('/sports/templates');
    await expect(page.getByLabel('Sport or event')).toHaveValue('Basketball');
    await expect(page.getByLabel('Row 1 start')).toHaveValue('12:30');
    await expect(page.getByLabel('Row 8 end')).toHaveValue('13:45');
    await page.getByRole('button', { name: 'Next week' }).click();
    await expect(page.getByLabel('Date')).toHaveValue('2027-01-17');
    await expect(page.getByRole('heading', { name: 'Juniors · Week 2' })).toBeVisible();
    await page.getByLabel('Week', { exact: true }).selectOption('2');
    await expect(page.getByLabel('Row 3 Half court 2 home')).toHaveValue('Team 4');
    await page.getByLabel('Row 3 Half court 2 home').fill('Team 1');
    await page.getByRole('button',{name:'Save week'}).click();
    await expect(page.getByRole('alert').filter({ hasText: 'only play once' })).toContainText('only play once');
    await page.getByLabel('Row 3 Half court 2 home').fill('Eagles');
    await page.getByRole('button', { name: 'Screenshot view' }).click();
    const view = page.getByRole('dialog', { name: 'Basketball' });
    await expect(view.getByText('Juniors · Week 2')).toBeVisible();
    await expect(view.getByText('Sunday, Jan 17, 2027')).toBeVisible();
    await expect(view.getByRole('columnheader', { name: 'Half court 2' })).toBeVisible();
    await expect(view.getByRole('columnheader', { name: 'Match' })).toBeVisible();
    await expect(view.getByRole('cell', { name: /Half court 1.*Group 1 league.*Half court 2.*Group 2 league/ }).first()).toBeVisible();
    await expect(view.getByText('Eagles vs Team 5')).toBeVisible();
    expect(await view.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
    const save = view.getByRole('button', { name: 'Save image' });
    await expect(save).toBeEnabled({ timeout: 15_000 });
    const imageDownload = page.waitForEvent('download');
    await save.click();
    const image = await imageDownload;
    expect(image.suggestedFilename()).toBe('cis-juniors-week-2-2027-01-17.png');
    const png = await readFile(await image.path());
    expect(png.subarray(0, 8)).toEqual(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
    await testInfo.attach('Exported weekly schedule', { body: png, contentType: 'image/png' });
    const schedule = await view.getByRole('article', { name: 'Weekly schedule' }).boundingBox();
    expect(png.readUInt32BE(20)).toBeGreaterThanOrEqual(Math.floor(schedule!.height * 2));

    await page.evaluate(() => {
      Object.defineProperties(navigator, {
        canShare: { configurable: true, value: () => true },
        share: { configurable: true, value: async ({ files }: ShareData) => {
          document.body.dataset.sharedSchedule = files?.[0]?.name;
        } },
      });
    });
    const share = view.getByRole('button', { name: 'Share', exact: true });
    await share.click();
    await expect(page.locator('body')).toHaveAttribute('data-shared-schedule', image.suggestedFilename());
    await page.evaluate(() => Object.defineProperty(navigator, 'canShare', { value: () => false }));
    const fallbackDownload = page.waitForEvent('download');
    await share.click();
    expect((await fallbackDownload).suggestedFilename()).toBe(image.suggestedFilename());
    await view.getByRole('button', { name: 'Back to templates' }).click();
    await expect(page.getByLabel('Row 3 Half court 2 home')).toHaveValue('Eagles');
    await page.getByRole('button',{name:'Save week'}).click();
    await expect(page.getByText('Week saved.')).toBeVisible();
    await page.context().clearCookies();
    await signIn(page, DIRECTOR);
    await page.goto('/sports/templates');
    await expect(page.getByLabel('Sport or event')).toHaveValue('Basketball');
    await page.getByLabel('Week', { exact: true }).selectOption('12');
    await expect(page.getByLabel('Sport or event')).toHaveValue('Frisbee');
    await expect(page.getByLabel('Row 3 Field 2 home')).toHaveValue('Team 2');
    await expect(page.getByRole('cell', { name: 'Field 1 · Final' })).toBeVisible();
    await expect(page.getByLabel('Row 11 end')).toHaveValue('14:55');
    await page.getByLabel('Week', { exact: true }).selectOption('2');
    await expect(page.getByLabel('Row 3 Half court 2 home')).toHaveValue('Eagles');
    await page.getByRole('button',{name:'Ambassadors',exact:true}).click();
    await expect(page.getByLabel('Row 3 activity')).toHaveValue('Get to know teams');
    await expect(page.getByLabel('Row 3 end')).toHaveValue('13:00');
    await expect(page.getByLabel('Row 4 Half court 1 home')).toHaveValue('Team 1');
    await expect(page.getByLabel('Row 4 Half court 2 home')).toHaveValue('Team 2');
    await expect(page.getByLabel('Location')).toHaveValue('School');
    await expect(page.getByRole('cell', { name: /Half court 1 · League.*Half court 2 · League/ }).first()).toBeVisible();
    await page.getByLabel('Week', { exact: true }).selectOption('0');
    await expect(page.getByLabel('Sport or event')).toHaveValue('Opening drills');
    await expect(page.getByLabel('Row 1 start')).toHaveValue('13:00');
    await expect(page.getByLabel('Row 3 activity')).toHaveValue('CIS rules and theme introduction');
    await expect(page.getByLabel('Row 3 end')).toHaveValue('13:35');
    await expect(page.getByLabel('Row 4 end')).toHaveValue('14:50');
    await page.getByLabel('Week', { exact: true }).selectOption('9');
    await expect(page.getByLabel('Sport or event')).toHaveValue('Soccer');
    await expect(page.getByLabel('Row 3 Field 3 home')).toHaveValue('Team 4');
    await page.getByRole('button', { name: 'Screenshot view' }).click();
    const soccer = page.getByRole('dialog', { name: 'Soccer' });
    await expect(soccer.getByRole('columnheader', { name: 'Field 3' })).toBeVisible();
    await expect(soccer.getByText('Team 4 vs Team 5').first()).toBeVisible();
    await soccer.getByRole('button', { name: 'Back to templates' }).click();
    await page.getByLabel('Week', { exact: true }).selectOption('6');
    await expect(page.getByLabel('Date')).toHaveValue('2027-02-14');
    await expect(page.getByLabel('Sport or event')).toHaveValue('Volleyball');
    await page.getByRole('button', { name: 'View earlier saved week' }).click();
    const earlier = page.getByRole('dialog', { name: 'Basketball' });
    await expect(earlier.getByText('Earlier Eagles vs Earlier Tigers')).toBeVisible();
    await earlier.getByRole('button', { name: 'Back to templates' }).click();
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Export season CSV' }).click();
    expect((await download).suggestedFilename()).toBe('cis-2027-season-schedule.csv');
  } finally {
    await db(async c => {
      await c.query("delete from season_templates where division='juniors' and week=3");
      await c.query("delete from season_templates where division='ambassadors' and week=7");
      await c.query('delete from auth.users where id=any($1)',[ids]);
    });
  }
});
