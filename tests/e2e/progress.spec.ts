import { expect, test } from '@playwright/test';
import { readdirSync, readFileSync } from 'node:fs';
import { installed } from './helpers.ts';

const SAMPLE = 'http://localhost:5199/?sample';

test('progress screens with six months of sample data', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await installed(page);
  await page.goto(`${SAMPLE}#/progress`);
  await page.getByRole('button', { name: 'All time' }).click();
  await page.getByRole('button', { name: 'Exercises', exact: true }).click();
  await expect(page.locator('.rank')).toHaveCount(24);
  const rates = (await page.locator('.rank-rate').allTextContents()).map((t) => Number(t.replace('−', '-').replace('%', '')));
  expect(rates).toEqual([...rates].sort((a, b) => b - a));
  const falling = page.locator('.rank', { hasText: 'Chest Fly' });
  await expect(falling).toContainText('Negative trend');
  await expect(falling).toContainText('Slower');
  await page.locator('.rank', { hasText: 'Lateral Raise' }).click();
  await expect(page.getByText('Trend (average of both)')).toBeVisible();
  const chart = page.getByRole('img', { name: 'Estimated strength over time' });
  await chart.click({ position: { x: 60, y: 80 } });
  const readout = page.locator('.readout').first(), early = await readout.textContent();
  await chart.click({ position: { x: 340, y: 80 } });
  expect(await readout.textContent()).not.toBe(early);
  await expect(readout).toContainText(/kg × L \d+ \/ R \d+.*RIR/);
  await page.goto(`${SAMPLE}=keep#/progress/muscle/chest`);
  await page.getByRole('button', { name: 'All time' }).click();
  // Both charts must share one time axis.
  const plots = page.locator('.u-over');
  await expect(plots).toHaveCount(2);
  const [a, b] = [await plots.nth(0).boundingBox(), await plots.nth(1).boundingBox()];
  expect([a!.x, a!.width]).toEqual([b!.x, b!.width]);
  expect(errors).toEqual([]);
});

test('sample data uses its own database and is not in the production build', async ({ page }) => {
  await installed(page);
  await page.goto(SAMPLE);
  await expect(page.getByText('Sample data (development only)')).toBeVisible();
  await page.goto('http://localhost:5199/');
  await expect(page.getByRole('heading', { name: 'Set up your logbook' })).toBeVisible();
  for (const f of readdirSync('dist/assets')) expect(readFileSync(`dist/assets/${f}`, 'utf8')).not.toContain('gymlogbook-sample');
  await page.goto('http://localhost:4173/gymlogbook/?sample');
  await expect(page.getByRole('heading', { name: 'Set up your logbook' })).toBeVisible();
});
