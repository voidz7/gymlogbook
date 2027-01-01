import { expect, type Page } from '@playwright/test';

export const UPPER_NAMES = ['Preacher Curl', 'Tricep Extension', 'Shoulder Press', 'Pull Up', 'Chest Fly', 'Rear Delt Fly', 'Kelso Shrug', 'Ab Crunch', 'Recline Curl', 'Incline Smith Bench', 'Lateral Raise', 'Single Arm Overhead Extension', 'Sagittal Plane Pulldown', 'Reverse Curl', 'Wrist Curl', 'Finger Flexion'];

export const dateAgo = (days: number) => { const d = new Date(); d.setDate(d.getDate() - days); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

/** Pretend the app was opened from the Home Screen. */
export const installed = (page: Page) => page.addInitScript(() => Object.defineProperty(navigator, 'standalone', { value: true }));

export const setUp = async (page: Page, { upper = dateAgo(2), lower = dateAgo(4) } = {}) => {
  await installed(page);
  await page.goto('./');
  await page.getByLabel('Your bodyweight').fill('80');
  const dates = page.getByLabel('Roughly when did you do it?');
  await dates.first().fill(upper);
  await dates.last().fill(lower);
  await page.getByRole('button', { name: 'Start using the logbook' }).click();
  await expect(page.getByRole('heading', { name: 'Today' })).toBeVisible();
};

export const startRoutine = async (page: Page, name: string) => {
  const start = page.getByRole('button', { name: `Start ${name}`, exact: true });
  if (!(await start.isVisible())) {
    await page.getByRole('button', { name: 'Choose another' }).click();
    await page.getByRole('dialog').getByRole('button', { name }).click();
  }
  await start.click();
  await expect(page.getByLabel('Set 1 reps', { exact: true }).or(page.getByLabel('Set 1 left reps', { exact: true }))).toBeVisible();
};

export const heading = (page: Page) => page.locator('.ex-name');

/** Everything in the database, for exact comparisons. */
export const dump = (page: Page, table: string): Promise<any[]> => page.evaluate((t) => new Promise((ok, no) => {
  const open = indexedDB.open('gymlogbook');
  open.onerror = () => no(open.error);
  open.onsuccess = () => { const r = open.result.transaction(t).objectStore(t).getAll(); r.onsuccess = () => { open.result.close(); ok(r.result); }; };
}), table);
