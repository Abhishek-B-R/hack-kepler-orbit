/**
 * Captures the README screenshots from the production build with the built-in
 * sample data (made-up shop and customers) on a fixed date.
 * Run with: npm run build && node scripts/screenshots.ts
 */
import { fileURLToPath } from 'node:url';
import { chromium, type Page } from '@playwright/test';
import { preview } from 'vite';

const OUT = fileURLToPath(new URL('../docs/screenshots/', import.meta.url));
const FIXED_NOW = new Date('2026-12-24T10:00:00+05:30');

const server = await preview({ preview: { port: 4176, strictPort: true }, logLevel: 'error' });
const base = 'http://localhost:4176';
const browser = await chromium.launch();

async function openWithSample(page: Page, language: string): Promise<void> {
  await page.clock.setFixedTime(FIXED_NOW);
  await page.goto(`${base}/`);
  await page.getByRole('button', { name: 'Try with sample data' }).click();
  await page.goto(`${base}/#/settings`);
  await page.locator('#set-lang').selectOption(language);
}

try {
  const desktop = await browser.newPage({ viewport: { width: 1200, height: 860 }, deviceScaleFactor: 1, locale: 'en-IN', timezoneId: 'Asia/Kolkata' });
  await openWithSample(desktop, 'en');
  await desktop.goto(`${base}/#/`);
  await desktop.screenshot({ path: `${OUT}dues-desktop.png` });
  await desktop.goto(`${base}/#/bills/sample-i1`);
  await desktop.screenshot({ path: `${OUT}bill-desktop.png`, fullPage: true });

  const phone = await browser.newPage({ viewport: { width: 375, height: 760 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'en-IN', timezoneId: 'Asia/Kolkata' });
  await openWithSample(phone, 'kn');
  await phone.goto(`${base}/#/`);
  await phone.screenshot({ path: `${OUT}dues-kannada-phone.png` });
  await phone.goto(`${base}/#/bills/sample-i1/remind`);
  await phone.screenshot({ path: `${OUT}reminder-kannada-phone.png` });
  console.log(`Screenshots written to ${OUT}`);
} finally {
  await browser.close();
  await server.close();
}
