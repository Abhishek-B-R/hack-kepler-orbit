import { test as base, expect, type Page } from '@playwright/test';

/** 24 Dec 2026, 10:00 IST: every test runs on this fixed date. */
export const TODAY = new Date('2026-12-24T10:00:00+05:30');

interface Fixtures {
  consoleErrors: string[];
}

export const test = base.extend<Fixtures>({
  consoleErrors: [
    async ({ page }, use) => {
      const errors: string[] = [];
      page.on('console', (message) => {
        if (message.type() === 'error') errors.push(message.text());
      });
      page.on('pageerror', (error) => errors.push(error.message));
      await page.clock.setFixedTime(TODAY);
      await use(errors);
      // Any script error or Content Security Policy violation fails the test.
      expect(errors, 'browser console errors').toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };

export async function loadSample(page: Page): Promise<void> {
  await page.goto('/');
  await page.getByRole('button', { name: 'Try with sample data' }).click();
  await expect(page.getByText('Sample data is made up for trying the app.')).toBeVisible();
}

export async function setUpShop(page: Page, options: { gstin?: string; upi?: string } = {}): Promise<void> {
  await page.goto('/#/settings');
  await page.getByLabel('Shop name').fill('Lakshmi Stores');
  await page.getByLabel('Mobile number').fill('98450 12345');
  await page.getByLabel('State').selectOption({ label: 'Maharashtra' });
  if (options.gstin) await page.getByLabel(/^GSTIN/u).fill(options.gstin);
  if (options.upi) await page.getByLabel(/^UPI ID/u).fill(options.upi);
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'To collect' })).toBeVisible();
}

export async function addCustomer(page: Page, name: string, options: { phone?: string; state?: string; language?: string } = {}): Promise<void> {
  await page.goto('/#/customers/new');
  await page.getByLabel('Name').fill(name);
  if (options.phone) await page.getByLabel(/^Mobile number/u).fill(options.phone);
  if (options.language) await page.getByLabel('Reminder language').selectOption({ label: options.language });
  if (options.state) await page.getByLabel('State').selectOption({ label: options.state });
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Customers' })).toBeVisible();
}

/** True when the page is wider than the viewport (sideways scrolling). */
export async function hasHorizontalOverflow(page: Page): Promise<boolean> {
  return page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
}
