// Renders public/icon.svg into the PNG sizes iPhone and Android need. Run: node scripts/make-icons.mjs
import { chromium } from '@playwright/test';
import { readFileSync } from 'node:fs';
const svg = readFileSync('public/icon.svg', 'utf8');
const browser = await chromium.launch();
for (const [file, size, scale] of [['icon-192', 192, 1], ['icon-512', 512, 1], ['icon-maskable-512', 512, 0.8], ['apple-touch-icon', 180, 1]]) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(`<style>body{margin:0;background:#0b0c0a;display:grid;place-items:center;height:100vh}svg{width:${scale * 100}vw;display:block}</style>${svg}`);
  await page.screenshot({ path: `public/${file}.png` });
  await page.close();
}
await browser.close();
