import { chromium, expect, test, webkit, type BrowserContext, type Page } from '@playwright/test';
import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import { cpSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { dump, heading, setUp, startRoutine } from './helpers.ts';

const serve = async (port: number, dir: string): Promise<ChildProcess> => {
  const p = spawn('node', ['scripts/serve.mjs', String(port), dir]);
  await new Promise((ok) => p.stdout!.once('data', ok));
  return p;
};
const stop = (p: ChildProcess) => new Promise((ok) => { p.once('exit', ok); p.kill(); });
const waitForWorker = (page: Page) => page.evaluate(async () => { await navigator.serviceWorker.ready; });

// The server is really stopped and the browser really closed, so nothing but the phone's own copy can answer.
for (const [name, type, port] of [['webkit', webkit, 4181], ['chromium', chromium, 4182]] as const) {
  test(`cold launch and logging with no network (${name})`, async ({ viewport }) => {
    const profile = mkdtempSync(join(tmpdir(), 'gym-')), url = `http://localhost:${port}/gymlogbook/`;
    const open = (): Promise<BrowserContext> => type.launchPersistentContext(profile, { viewport, baseURL: url, hasTouch: true });
    const server = await serve(port, 'dist');
    try {
      let ctx = await open();
      let page = await ctx.newPage();
      await setUp(page);
      await waitForWorker(page);
      await ctx.close();
      await stop(server);
      await expect(fetch(url)).rejects.toThrow();

      ctx = await open();
      page = await ctx.newPage();
      await page.addInitScript(() => Object.defineProperty(navigator, 'standalone', { value: true }));
      await page.goto('./');
      await startRoutine(page, 'Upper');
      await page.getByLabel('Set 1 weight').fill('36');
      await page.getByLabel('Set 1 reps', { exact: true }).fill('8');
      await page.getByRole('button', { name: 'Set 1 RIR 1' }).click();
      await page.getByRole('button', { name: 'Finish' }).click();
      await page.getByRole('button', { name: 'Finish workout' }).click();
      await expect(page.getByRole('heading', { name: 'Upper saved' })).toBeVisible();
      for (const t of ['Progress', 'History', 'Settings']) { await page.goto(`./#/${t.toLowerCase()}`); await page.reload(); await expect(page.getByRole('heading', { level: 1, name: t })).toBeVisible(); }
      expect(await dump(page, 'sessions')).toHaveLength(3);
      await ctx.close();
    } finally { server.kill(); rmSync(profile, { recursive: true, force: true }); }
  });
}

test('an update waits for the workout to end and keeps the data', async ({ viewport }) => {
  const dir = mkdtempSync(join(tmpdir(), 'gym-site-')), url = 'http://localhost:4183/gymlogbook/';
  cpSync('dist', dir, { recursive: true });
  const server = await serve(4183, dir), browser = await chromium.launch();
  try {
    const page = await (await browser.newContext({ viewport, baseURL: url, hasTouch: true })).newPage();
    await setUp(page);
    await waitForWorker(page);
    await page.reload();
    await startRoutine(page, 'Upper');
    await page.getByLabel('Set 1 weight').fill('36');
    await page.evaluate(() => { (window as any).sameLoad = true; });

    execFileSync('npx', ['vite', 'build', '--outDir', dir, '--emptyOutDir'], { env: { ...process.env, APP_VERSION: 'two' } });
    await page.evaluate(async () => { const r = (await navigator.serviceWorker.getRegistration())!; await r.update(); });
    await expect.poll(() => page.evaluate(async () => !!(await navigator.serviceWorker.getRegistration())!.waiting)).toBe(true);
    await page.getByLabel('Set 1 reps', { exact: true }).fill('8');
    await expect(heading(page)).toHaveText('Preacher Curl');
    await page.getByRole('link', { name: 'Back' }).click();
    await expect(page.getByRole('button', { name: 'Resume Upper' })).toBeVisible();
    await expect(page.getByText('A new version is ready.')).toHaveCount(0);
    expect(await page.evaluate(() => (window as any).sameLoad)).toBe(true);

    await page.getByRole('button', { name: 'Resume Upper' }).click();
    await page.getByRole('button', { name: 'Finish' }).click();
    await page.getByRole('button', { name: 'Finish workout' }).click();
    await page.getByRole('button', { name: 'Done' }).click();
    await page.getByRole('button', { name: 'Update', exact: true }).click();
    await expect.poll(() => page.evaluate(() => (window as any).sameLoad).catch(() => true)).toBeUndefined();
    await page.goto('./#/settings');
    await expect(page.getByText('Version two')).toBeVisible();
    expect(await dump(page, 'sessions')).toHaveLength(3);
  } finally { server.kill(); await browser.close(); rmSync(dir, { recursive: true, force: true }); }
});
