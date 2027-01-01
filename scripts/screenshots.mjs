// Takes a screenshot of every screen at iPhone size into screenshots/. Needs "npm run dev -- --port 5199" running.
import { devices, webkit } from '@playwright/test';
import { mkdirSync } from 'node:fs';
mkdirSync('screenshots', { recursive: true });
const browser = await webkit.launch();
const shot = async (name, hash, { size = [393, 852], sample = true, act } = {}) => {
  const ctx = await browser.newContext({ ...devices['iPhone 15'], viewport: { width: size[0], height: size[1] }, deviceScaleFactor: 1.5, locale: 'en-GB' });
  const page = await ctx.newPage(); page.setDefaultTimeout(5000);
  page.on('pageerror', (e) => console.log(name, 'ERROR', e.message));
  if (name !== 'install') await page.addInitScript(() => Object.defineProperty(navigator, 'standalone', { value: true }));
  await page.goto(`http://localhost:5199/${sample ? '?sample' : ''}#/${hash}`);
  await page.locator('h1').first().waitFor();
  if (act) await act(page);
  await page.waitForTimeout(300);
  await page.screenshot({ path: `screenshots/${name}.png` });
  const wide = await page.evaluate(() => [...document.querySelectorAll('.body, .sheet-body')].filter((e) => e.scrollWidth > e.clientWidth).map((e) => `${e.className} ${e.scrollWidth}>${e.clientWidth}`));
  const small = await page.evaluate(() => [...document.querySelectorAll('button, a.row, a.btn, a.icon-btn, input:not([hidden]), select, textarea')].filter((e) => e.offsetParent && (e.getBoundingClientRect().height < 43.5 || e.getBoundingClientRect().width < 43.5)).map((e) => `${e.className || e.tagName} ${e.getAttribute('aria-label') ?? e.textContent?.slice(0, 20)}`));
  const font = await page.evaluate(() => [...document.querySelectorAll('input, select, textarea')].filter((e) => parseFloat(getComputedStyle(e).fontSize) < 16).length);
  if (wide.length || small.length || font) console.log(name, { wide, small, font });
  await ctx.close();
};
const scroll = (y) => (p) => p.locator('.body').evaluate((e, top) => e.scrollTo(0, top), y);
const start = (n) => async (p) => { await p.getByRole('button', { name: /^Choose another/ }).click(); await p.getByRole('dialog').getByRole('button', { name: n }).click(); await p.getByRole('button', { name: `Start ${n}` }).click(); await p.locator('.ex-name').waitFor(); };
const next = async (p, k) => { for (let i = 0; i < k; i++) await p.getByRole('button', { name: 'Next' }).click(); };
const range = (r, y = 0) => async (p) => { await p.getByRole('button', { name: r }).click(); await scroll(y)(p); };
const onboard = async (p) => { await p.getByLabel('Your bodyweight').fill('80'); for (const b of await p.getByRole('button', { name: 'Skip' }).all()) await b.click(); await p.getByRole('button', { name: 'Start using' }).click(); await p.getByText('Last session').waitFor(); };
const jobs = [
  ['install', '', { sample: false }], ['onboarding', '', { sample: false }], ['today', ''], ['today-empty', '', { sample: false, act: onboard }],
  ['workout', '', { act: async (p) => { await start('Upper')(p); await p.getByLabel('Set 1 weight').fill('37.5'); await p.getByLabel('Set 1 reps', { exact: true }).fill('8'); await p.getByRole('button', { name: 'Set 1 RIR 2' }).click(); } }],
  ['workout-sides', '', { act: async (p) => { await start('Upper')(p); await next(p, 11); } }], ['workout-two-sets', '', { act: async (p) => { await start('Upper')(p); await next(p, 6); } }],
  ['workout-bodyweight', '', { act: async (p) => { await start('Upper')(p); await next(p, 3); await p.getByRole('button', { name: 'Add set' }).click(); } }],
  ['workout-small', '', { size: [375, 667], act: async (p) => { await start('Upper')(p); await next(p, 11); } }],
  ['workout-list', '', { act: async (p) => { await start('Upper')(p); await p.getByLabel('Set 1 weight').fill('37.5'); await p.getByLabel('Set 1 reps', { exact: true }).fill('8'); await p.getByRole('button', { name: 'Skip' }).click(); await p.getByRole('button', { name: /^All exercises/ }).click(); } }],
  ['workout-swap', '', { act: async (p) => { await start('Upper')(p); await p.getByRole('button', { name: 'Swap' }).click(); } }],
  ['workout-finish', '', { act: async (p) => { await start('Upper')(p); await p.getByLabel('Set 1 weight').fill('37.5'); await p.getByLabel('Set 1 reps', { exact: true }).fill('8'); await p.getByRole('button', { name: 'Finish' }).click(); } }],
  ['summary', '', { act: async (p) => { await start('Lower')(p); await p.getByLabel('Set 1 weight').fill('70'); await p.getByLabel('Set 1 reps', { exact: true }).fill('8'); await next(p, 1); await p.getByLabel('Set 1 weight').fill('30'); await p.getByLabel('Set 1 reps', { exact: true }).fill('5'); await p.getByRole('button', { name: 'Finish' }).click(); await p.getByRole('button', { name: 'Finish workout' }).click(); await p.locator('.stats').waitFor(); } }],
  ['progress-muscles', 'progress'], ['progress-exercises', 'progress', { act: async (p) => { await p.getByRole('button', { name: 'Exercises' }).click(); await scroll(900)(p); } }], ['progress-4w', 'progress', { act: range('4 weeks', 300) }],
  ['progress-empty', '', { sample: false, act: async (p) => { await onboard(p); await p.getByRole('link', { name: 'Progress' }).click(); await p.locator('.how').waitFor(); } }],
  ['how', 'progress', { act: async (p) => { await p.getByText('How is this calculated?').click(); await p.locator('.how').evaluate((e) => e.scrollIntoView()); } }],
  ['exercise', 'progress/exercise/ex-preacher-curl', { act: range('All time') }], ['exercise-2', 'progress/exercise/ex-preacher-curl', { act: range('All time', 640) }],
  ['exercise-sides', 'progress/exercise/ex-lateral-raise', { act: range('All time', 480) }], ['exercise-bw', 'progress/exercise/ex-pull-up', { act: range('12 weeks') }],
  ['muscle', 'progress/muscle/chest', { act: range('All time') }], ['muscle-2', 'progress/muscle/biceps', { act: range('12 weeks', 500) }],
  ['history', 'history'], ['history-2', 'history', { act: scroll(560) }], ['log-past', 'history/log'], ['session', 'history/sample-20'], ['session-edit', 'history/sample-20/edit', { act: scroll(300) }],
  ['session-delete', 'history/sample-20', { act: async (p) => { await p.getByRole('button', { name: 'Delete session' }).click(); } }],
  ['settings', 'settings'], ['split', 'settings/split'], ['routines', 'settings/routines'], ['routine', 'settings/routine/rt-upper'], ['exercises', 'settings/exercises'], ['exercise-edit', 'settings/exercise/ex-single-arm-overhead-extension'], ['exercise-edit-2', 'settings/exercise/ex-single-arm-overhead-extension', { act: scroll(600) }], ['backup', 'settings/backup'],
];
const only = process.argv.slice(2);
const queue = jobs.filter(([n]) => !only.length || only.includes(n));
await Promise.all(Array.from({ length: 4 }, async () => { for (let j; (j = queue.shift());) await shot(...j).catch((e) => console.log(j[0], 'FAILED', e.message.split('\n').slice(0, 6).join(' | '))); }));
await browser.close();
