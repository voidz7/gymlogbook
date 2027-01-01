import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { dateAgo, dump, heading, setUp, startRoutine, UPPER_NAMES } from './helpers.ts';

test('browser tab shows install instructions first', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByRole('heading', { name: 'Install before you log' })).toBeVisible();
  await expect(page.getByText('Add to Home Screen')).toBeVisible();
  await page.getByRole('button', { name: 'Use the browser anyway' }).click();
  await expect(page.getByRole('heading', { name: 'Set up your logbook' })).toBeVisible();
});

test('baselines can be skipped', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'standalone', { value: true }));
  await page.goto('./');
  await page.getByLabel('Your bodyweight').fill('80');
  for (const b of await page.getByRole('button', { name: 'Skip' }).all()) await b.click();
  await page.getByRole('button', { name: 'Start using the logbook' }).click();
  await expect(page.getByText('Nothing logged yet')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Start Upper' })).toBeVisible();
});

test('completes a full Upper session', async ({ page }) => {
  await setUp(page);
  // Upper was last, so Lower is next. Choose Upper instead.
  await expect(page.getByRole('button', { name: 'Start Lower' })).toBeVisible();
  await startRoutine(page, 'Upper');
  for (const [i, name] of UPPER_NAMES.entries()) {
    await expect(heading(page)).toHaveText(name);
    await expect(page.locator('.position')).toContainText(`${i + 1} of 16`);
    const sided = await page.getByLabel('Set 1 left reps', { exact: true }).count() > 0;
    const sets = await page.locator('.set').count();
    for (let n = 1; n <= sets; n++) {
      await expect(page.getByLabel(new RegExp(`^Set ${n} (added )?weight$`))).toHaveValue('');
      const copy = page.locator('.set').nth(n - 1).getByRole('button', { name: /Copy weight/ });
      if (await copy.count()) await copy.click();
      for (const side of sided ? [' left', ' right'] : ['']) {
        await page.getByLabel(`Set ${n}${side} reps`, { exact: true }).fill('9');
        await page.getByRole('button', { name: `Set ${n}${side} RIR 2` }).click();
      }
    }
    await page.getByRole('button', { name: i === 15 ? 'Finish' : 'Next', exact: true }).last().click();
  }
  await expect(page.getByRole('heading', { name: 'Upper saved' })).toBeVisible();
  await expect(page.locator('.stats')).toContainText('18');
  // 35 kg: 8 reps before, 9 reps + 2 RIR now = 47.83 against 44.33.
  await expect(page.locator('.row', { hasText: 'Preacher Curl' })).toContainText('+7.9%');
  await page.getByRole('button', { name: 'Done' }).click();
  await expect(page.getByRole('button', { name: 'Start Lower' })).toBeVisible();
  const saved = (await dump(page, 'sessions')).find((s) => s.source === 'live');
  expect(saved.status).toBe('completed');
  expect(saved.exercises.map((e: any) => e.name)).toEqual(UPPER_NAMES);
  expect(saved.exercises[1].sets[0]).toMatchObject({ weight: 13.75, left: { reps: 9, rir: 2 }, right: { reps: 9, rir: 2 } });
  expect(saved.exercises[3].sets[0]).toMatchObject({ weight: null, reps: 9, rir: 2 });
});

test('closing mid-workout returns to the same place with everything kept', async ({ page, context }) => {
  await setUp(page);
  await startRoutine(page, 'Upper');
  await page.getByLabel('Set 1 weight').pressSequentially('37,5');
  await page.getByLabel('Set 1 reps', { exact: true }).pressSequentially('7');
  await page.getByRole('button', { name: 'Set 1 RIR 4+' }).click();
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByLabel('Set 1 left reps', { exact: true }).pressSequentially('11');
  await page.close(); // no warning to the app, as when iOS kills it
  const again = await context.newPage();
  await again.addInitScript(() => Object.defineProperty(navigator, 'standalone', { value: true }));
  await again.goto('./'); // a cold launch always opens the start address
  await expect(heading(again)).toHaveText('Tricep Extension');
  await expect(again.getByLabel('Set 1 left reps', { exact: true })).toHaveValue('11');
  await again.getByRole('button', { name: 'Previous exercise' }).click();
  await expect(again.getByLabel('Set 1 weight')).toHaveValue('37.5');
  await expect(again.getByLabel('Set 1 reps', { exact: true })).toHaveValue('7');
  await expect(again.getByRole('button', { name: 'Set 1 RIR 4+' })).toHaveAttribute('aria-pressed', 'true');
  await again.getByRole('link', { name: 'Back' }).click();
  await expect(again.getByRole('button', { name: 'Resume Upper' })).toBeVisible();
});

test('fast typing and the decimal point survive', async ({ page }) => {
  await setUp(page);
  await startRoutine(page, 'Upper');
  const w = page.getByLabel('Set 1 weight');
  await w.pressSequentially('102.25', { delay: 0 });
  await expect(w).toHaveValue('102.25');
  await page.getByRole('button', { name: /Copy weight/ }).click();
  await expect(w).toHaveValue('35');
  await w.fill('');
  await page.getByRole('button', { name: /Copy weight/ }).click();
  await expect(w).toHaveValue('35');
  await w.fill('12abc');
  await expect(w).toHaveValue('35');
});

test('jump, add and remove sets, skip, swap, add exercise, then finish with unfilled sets', async ({ page }) => {
  await setUp(page);
  await startRoutine(page, 'Upper');
  const list = page.getByRole('button', { name: /^All exercises/ });
  await list.click();
  await page.getByRole('dialog').getByRole('button', { name: /Chest Fly/ }).click();
  await expect(heading(page)).toHaveText('Chest Fly');
  await page.getByLabel('Set 1 weight').fill('25');
  await page.getByLabel('Set 1 reps', { exact: true }).fill('8');
  await page.getByRole('button', { name: 'Add set' }).click();
  await expect(page.getByText('2 sets today only.')).toBeVisible();
  expect((await dump(page, 'routines')).find((r) => r.name === 'Upper').items[4].sets).toBe(1);
  await page.getByRole('button', { name: 'Make 2 the default in Upper' }).click();
  await expect(page.getByText('today only')).toHaveCount(0);
  expect((await dump(page, 'routines')).find((r) => r.name === 'Upper').items[4].sets).toBe(2);
  await list.click();
  await expect(page.getByRole('dialog').getByRole('button', { name: /Chest Fly/ })).toContainText('Started, 1 of 2 sets');
  await page.getByRole('dialog').getByRole('button', { name: /Preacher Curl/ }).click();
  await page.getByRole('button', { name: 'Skip' }).click();
  await expect(heading(page)).toHaveText('Tricep Extension');
  await page.getByLabel('Set 1 weight').fill('10');
  await page.getByLabel('Set 1 left reps', { exact: true }).fill('8');
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByRole('button', { name: 'Swap' }).click();
  await page.getByLabel('Search exercises').fill('sldl');
  await page.getByRole('dialog').getByRole('button', { name: /SLDL/ }).click();
  await expect(heading(page)).toHaveText('SLDL');
  await expect(page.locator('.last-when')).toContainText('Lower');
  await page.getByRole('button', { name: 'Add exercise' }).click();
  await page.getByRole('button', { name: 'New exercise' }).click();
  await page.getByLabel('Name').fill('Dip');
  await page.getByLabel('Primary muscle').selectOption('triceps');
  await page.getByRole('button', { name: 'Create exercise' }).click();
  await expect(heading(page)).toHaveText('Dip');
  await expect(page.getByText('First time logging this exercise')).toBeVisible();
  await page.getByRole('button', { name: 'Finish' }).click();
  const d = page.getByRole('dialog');
  await expect(d).toContainText('Tricep Extension, set 1: only the left side has reps');
  await expect(d).toContainText('Chest Fly: 1 empty set');
  await expect(d).not.toContainText('Preacher Curl');
  await d.getByRole('button', { name: 'Keep logging' }).click();
  await page.getByRole('button', { name: 'Finish' }).click();
  await d.getByRole('button', { name: 'Finish workout' }).click();
  await expect(page.getByRole('heading', { name: 'Upper saved' })).toBeVisible();
  const saved = (await dump(page, 'sessions')).find((s) => s.source === 'live');
  expect(saved.exercises.map((e: any) => [e.name, e.sets.length])).toEqual([['Chest Fly', 1]]);
  expect((await dump(page, 'routines')).find((r) => r.name === 'Upper').items[2].exerciseId).toBe('ex-shoulder-press');
});

test('setup note is permanent', async ({ page }) => {
  await setUp(page);
  await startRoutine(page, 'Upper');
  await page.getByLabel('Setup').fill('Seat 4');
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(page.getByLabel('Setup')).toHaveValue('Height 28');
  await expect.poll(async () => (await dump(page, 'exercises')).find((e) => e.id === 'ex-preacher-curl').setupNote).toBe('Seat 4');
});

test('edits and deletes a past session', async ({ page }) => {
  await setUp(page);
  await page.goto('./#/history/baseline-rt-upper');
  await page.getByRole('link', { name: 'Edit' }).click();
  const first = page.getByRole('region', { name: 'Preacher Curl' });
  await first.getByLabel('Set 1 weight').fill('36');
  await first.getByRole('button', { name: 'Set 1 RIR 1' }).click();
  await first.getByRole('button', { name: 'Add set' }).click();
  await first.getByLabel('Set 2 weight').fill('30');
  await first.getByLabel('Set 2 reps', { exact: true }).fill('10');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('36 kg × 8')).toBeVisible();
  await expect(page.getByText('30 kg × 10')).toBeVisible();
  await expect(page.getByText('RIR 1')).toBeVisible();
  // Cancelled edits are not kept.
  await page.getByRole('link', { name: 'Edit' }).click();
  await first.getByLabel('Set 1 weight').fill('99');
  await page.getByRole('button', { name: 'Cancel' }).click();
  await page.getByRole('button', { name: 'Discard changes' }).click();
  await expect(page.getByText('36 kg × 8')).toBeVisible();
  await page.getByRole('button', { name: 'Delete session' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click();
  expect(await dump(page, 'sessions')).toHaveLength(2);
  await page.getByRole('button', { name: 'Delete session' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete session' }).click();
  await expect(page.getByRole('heading', { name: 'History' })).toBeVisible();
  expect(await dump(page, 'sessions')).toHaveLength(1);
});

test('logs a past workout on a chosen date', async ({ page }) => {
  await setUp(page);
  await page.goto('./#/history/log');
  await page.getByLabel('Date').fill(dateAgo(10));
  await page.getByRole('button', { name: 'Upper' }).click();
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByText('First time logging this exercise')).toBeVisible();
  await page.getByLabel('Set 1 weight').fill('32.5');
  await page.getByLabel('Set 1 reps', { exact: true }).fill('8');
  await page.getByRole('button', { name: 'Finish' }).click();
  await page.getByRole('button', { name: 'Finish workout' }).click();
  await page.getByRole('button', { name: 'Done' }).click();
  // The split still follows the most recent session, not the one logged last.
  await expect(page.getByRole('button', { name: 'Start Lower' })).toBeVisible();
  expect((await dump(page, 'sessions')).find((s) => s.source === 'past')).toMatchObject({ date: dateAgo(10), startedAt: null, endedAt: null });
});

test('renaming, removing and archiving keep history', async ({ page }) => {
  await setUp(page);
  const before = await dump(page, 'sessions');
  await page.goto('./#/settings/exercise/ex-preacher-curl');
  await page.getByLabel('Name').fill('EZ Curl');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await page.goto('./#/settings/routine/rt-upper');
  await page.getByRole('button', { name: 'Move EZ Curl down' }).click();
  await page.getByRole('button', { name: 'Remove EZ Curl' }).click();
  await page.getByRole('button', { name: 'Remove', exact: true }).click();
  await expect(page.getByText('1. Tricep Extension')).toBeVisible();
  await expect(page.getByText('EZ Curl')).toHaveCount(0);
  await page.goto('./#/settings/exercise/ex-preacher-curl');
  await expect(page.getByRole('button', { name: 'Delete' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Archive' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Archive' }).click();
  await expect(page.getByRole('button', { name: 'Unarchive' })).toBeVisible();
  expect(await dump(page, 'sessions')).toEqual(before);
  await page.goto('./#/history/baseline-rt-upper');
  await expect(page.getByRole('heading', { name: 'Preacher Curl' })).toBeVisible();
  await page.goto('./#/progress/exercise/ex-preacher-curl');
  await expect(page.getByRole('heading', { name: 'EZ Curl' })).toBeVisible();
  await expect(page.getByText('35 kg × 8').first()).toBeVisible();
  await expect(page.getByText('as “Preacher Curl”')).toBeVisible();
});

test('split can become Upper, Lower, Full Body', async ({ page }) => {
  await setUp(page, { upper: dateAgo(4), lower: dateAgo(2) });
  await page.goto('./#/settings/routines');
  await page.getByRole('button', { name: 'New' }).click();
  await page.getByLabel('Name').fill('Full Body');
  await page.getByLabel('Marker letter').fill('f');
  await page.getByRole('button', { name: 'Add exercise' }).click();
  await page.getByRole('dialog').getByRole('button', { name: /Calf Raise/ }).click();
  await page.getByRole('button', { name: 'More sets of Calf Raise' }).click();
  await page.goto('./#/settings/split');
  await page.getByRole('button', { name: 'Add routine' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Full Body' }).click();
  await page.goto('./#/');
  await page.getByRole('button', { name: 'Start Full Body' }).click();
  await expect(page.locator('.last-when')).toContainText('Lower');
  await expect(page.locator('.set')).toHaveCount(2);
});

test('backup and restore round trip; a bad file changes nothing', async ({ page }) => {
  await setUp(page);
  await page.goto('./#/settings/backup');
  await page.evaluate(() => { (navigator as any).canShare = undefined; });
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export backup' }).click()]);
  const text = await readFile(await download.path(), 'utf8');
  expect(download.suggestedFilename()).toMatch(/^gymlogbook-backup-\d{4}-\d\d-\d\d\.json$/);
  await expect(page.getByText(/Last backup: .*today/)).toBeVisible();
  const [csv] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export CSV' }).click()]);
  expect((await readFile(await csv.path(), 'utf8')).trim().split('\r\n')).toHaveLength(30);
  const before = { s: await dump(page, 'sessions'), e: await dump(page, 'exercises'), r: await dump(page, 'routines') };

  await page.goto('./#/history/baseline-rt-upper');
  await page.getByRole('button', { name: 'Delete session' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete session' }).click();
  await expect(page.getByRole('heading', { name: 'History' })).toBeVisible();
  await page.goto('./#/settings/backup');
  const upload = (body: string) => page.getByLabel('Backup file').setInputFiles({ name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(body) });
  for (const bad of ['nope', '{"app":"other"}', text.slice(0, 900), text.replace('"reps":8', '"reps":"8"')]) {
    await upload(bad);
    await expect(page.getByText('Your existing data has not been changed.')).toBeVisible();
    await page.getByRole('button', { name: 'OK' }).click();
  }
  expect(await dump(page, 'sessions')).toHaveLength(1);
  await upload(text);
  await expect(page.getByRole('dialog')).toContainText('Replace everything');
  await expect(page.locator('.facts')).toContainText('Sessions2');
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click();
  expect(await dump(page, 'sessions')).toHaveLength(1);
  await upload(text);
  await page.getByRole('button', { name: 'Replace my data' }).click();
  await expect(page.getByRole('heading', { name: 'Today' })).toBeVisible();
  expect({ s: await dump(page, 'sessions'), e: await dump(page, 'exercises'), r: await dump(page, 'routines') }).toEqual(before);
});

test('shares the backup as a file, and a cancelled share is not a backup', async ({ page }) => {
  await setUp(page);
  await page.goto('./#/settings/backup');
  await page.evaluate(() => {
    const n = navigator as any; n.canShare = () => true;
    n.share = async (d: any) => { if (!(window as any).allow) throw new DOMException('x', 'AbortError'); (window as any).shared = d.files[0].name; };
  });
  await page.getByRole('button', { name: 'Export backup' }).click();
  await expect(page.getByText('Last backup: never')).toBeVisible();
  await page.evaluate(() => { (window as any).allow = true; });
  await page.getByRole('button', { name: 'Export backup' }).click();
  await expect(page.getByText(/Last backup: .*today/)).toBeVisible();
  expect(await page.evaluate(() => (window as any).shared)).toMatch(/\.json$/);
});

test('every screen survives a refresh under the repository sub-path', async ({ page }) => {
  await setUp(page);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  for (const [path, title] of [['', 'Today'], ['progress', 'Progress'], ['progress/exercise/ex-pull-up', 'Pull Up'], ['progress/muscle/biceps', 'Biceps'], ['history', 'History'], ['history/log', 'Log a past workout'], ['history/baseline-rt-lower', 'Lower'], ['history/baseline-rt-lower/edit', 'Edit Lower'], ['settings', 'Settings'], ['settings/split', 'Split order'], ['settings/routines', 'Routines'], ['settings/routine/rt-upper', 'Upper'], ['settings/exercises', 'Exercises'], ['settings/exercise/new', 'New exercise'], ['settings/exercise/ex-sldl', 'Edit exercise'], ['settings/backup', 'Backup'], ['settings/install', 'Install on iPhone']]) {
    await page.goto(`./#/${path}`);
    await page.reload();
    await expect(page.getByRole('heading', { level: 1, name: title!, exact: true })).toBeVisible();
  }
  expect(errors).toEqual([]);
});

test('makes no requests to any other site', async ({ page }) => {
  const outside: string[] = [];
  page.on('request', (r) => { if (!/^(http:\/\/localhost:4173\/|data:|blob:)/.test(r.url())) outside.push(r.url()); });
  await setUp(page);
  for (const p of ['progress', 'history', 'settings']) await page.goto(`./#/${p}`);
  expect(outside).toEqual([]);
});

test('with the keyboard open, the field and the main button stay visible', async ({ page }) => {
  // Stands in for the iPhone keyboard: the page keeps its size while the visible part shrinks.
  await page.addInitScript(() => {
    const vv = Object.assign(new EventTarget(), { height: innerHeight, width: innerWidth, offsetTop: 0, offsetLeft: 0, scale: 1 });
    Object.defineProperty(window, 'visualViewport', { value: vv });
    (window as any).keyboard = (h: number) => { vv.height = innerHeight - h; vv.dispatchEvent(new Event('resize')); };
  });
  await setUp(page);
  await startRoutine(page, 'Upper');
  for (let i = 0; i < 6; i++) await page.getByRole('button', { name: 'Next' }).click();
  const last = page.getByLabel('Set 2 reps', { exact: true });
  await last.focus();
  await page.evaluate(() => (window as any).keyboard(336));
  const visible = 852 - 336;
  await expect.poll(async () => { const b = (await last.boundingBox())!; return b.y > 56 && b.y + b.height < visible; }).toBe(true);
  const next = (await page.getByRole('button', { name: 'Next' }).boundingBox())!;
  expect(next.y + next.height).toBeLessThanOrEqual(visible);
  await page.evaluate(() => { (document.activeElement as HTMLElement).blur(); (window as any).keyboard(0); });
  await expect.poll(async () => { const b = (await page.getByRole('button', { name: 'Next' }).boundingBox())!; return b.y > 700; }).toBe(true);
});

test('a dismissed backup reminder stays away', async ({ page }) => {
  await setUp(page);
  await startRoutine(page, 'Lower');
  await page.getByLabel('Set 1 weight').fill('60');
  await page.getByLabel('Set 1 reps', { exact: true }).fill('6');
  await page.getByRole('button', { name: 'Finish' }).click();
  await page.getByRole('button', { name: 'Finish workout' }).click();
  await page.getByRole('button', { name: 'Done' }).click();
  const reminder = page.getByText('the only copy of your workouts');
  await expect(reminder).toHaveCount(0);
  await page.clock.setFixedTime(Date.now() + 8 * 86_400_000);
  await page.reload();
  await expect(reminder).toBeVisible();
  await page.getByRole('button', { name: 'Dismiss' }).click();
  await expect(reminder).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Today' })).toBeVisible();
  await expect(reminder).toHaveCount(0);
});
