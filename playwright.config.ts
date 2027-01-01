import { defineConfig, devices } from '@playwright/test';
const { defaultBrowserType: _, ...iphone } = devices['iPhone 15'];
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 60_000,
  fullyParallel: true,
  workers: 6,
  reporter: 'list',
  // The installed app fills the whole screen, so test at the full screen size.
  use: { ...iphone, browserName: 'webkit', viewport: { width: 393, height: 852 }, baseURL: 'http://localhost:4173/gymlogbook/', locale: 'en-GB', trace: 'retain-on-failure' },
  webServer: [
    { command: 'node scripts/serve.mjs 4173', url: 'http://localhost:4173/gymlogbook/', reuseExistingServer: true },
    { command: 'npx vite --port 5199 --strictPort', url: 'http://localhost:5199/', reuseExistingServer: true },
  ],
});
