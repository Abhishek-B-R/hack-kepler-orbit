import AxeBuilder from '@axe-core/playwright';
import { addCustomer, expect, loadSample, setUpShop, test } from './fixtures';

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

async function violations(page: import('@playwright/test').Page): Promise<string[]> {
  const results = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  return results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
}

test('error states, toasts and disabled buttons pass axe', async ({ page }) => {
  await page.goto('/#/settings');
  await page.getByLabel(/^Mobile number/u).fill('1');
  await page.getByLabel(/^GSTIN/u).fill('bad');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Enter your shop name.')).toBeVisible();
  expect(await violations(page)).toEqual([]);

  await page.reload();
  await setUpShop(page);
  await addCustomer(page, 'Meena');
  await page.goto('/#/bills/new');
  await page.getByLabel('Qty').fill('0');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('alert')).toBeVisible();
  expect(await violations(page)).toEqual([]);

  await loadSampleOver(page);
  await page.goto('/#/bills/sample-i1/remind');
  await page.getByLabel('Message', { exact: true }).fill('');
  await expect(page.getByRole('button', { name: 'Copy message' })).toBeDisabled();
  expect(await violations(page)).toEqual([]);
});

async function loadSampleOver(page: import('@playwright/test').Page): Promise<void> {
  await page.goto('/#/settings');
  page.once('dialog', (dialog) => void dialog.accept());
  await page.getByRole('button', { name: 'Delete all data' }).click();
  await loadSample(page);
}

test('toasts are announced politely and pass contrast', async ({ page }) => {
  await loadSample(page);
  await page.goto('/#/bills/sample-i3');
  await page.getByRole('button', { name: 'Record payment', exact: true }).click();
  const status = page.getByRole('status');
  await expect(status).toContainText('Payment recorded');
  await expect(status).toHaveAttribute('aria-live', 'polite');
  expect(await violations(page)).toEqual([]);
});

test('the whole bill flow works with the keyboard alone', async ({ page }, testInfo) => {
  // Hardware keyboard navigation is a desktop scenario; phone emulation handles arrow keys differently.
  test.skip(testInfo.project.name === 'mobile-375', 'desktop keyboard scenario');
  await setUpShop(page);
  await addCustomer(page, 'Meena');
  await page.goto('/#/bills/new');
  await page.getByLabel('Customer').focus();
  // Type-ahead picks an option on a focused select without opening it.
  await page.keyboard.type('Meena');
  await expect(page.getByLabel('Customer').locator('option:checked')).toHaveText('Meena');
  await page.getByLabel('Item', { exact: true }).focus();
  await page.keyboard.type('Tea');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await expect(page.getByLabel('Rate (₹)')).toBeFocused();
  await page.keyboard.type('120');
  await page.getByLabel('Rate (₹)').press('Enter');
  await expect(page.getByRole('heading', { level: 1, name: 'INV/2026-27/001' })).toBeFocused();

  // Filter radios move with arrow keys.
  await page.goto('/#/bills');
  await page.getByRole('radio', { name: 'All' }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('radio', { name: 'Unpaid' })).toBeChecked();
});

test('focus is visible on every kind of control', async ({ page }) => {
  await loadSample(page);
  await page.goto('/#/bills');
  for (const locator of [page.getByRole('link', { name: 'New bill' }), page.getByRole('searchbox'), page.getByRole('radio', { name: 'Paid', exact: true }), page.getByRole('navigation').getByRole('link', { name: 'Customers' })]) {
    await locator.focus();
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Tab');
    const outline = await page.evaluate(() => {
      const el = document.activeElement;
      if (!el) return 'none';
      const target = el.closest('label') ?? el;
      const style = getComputedStyle(el.matches(':focus-visible') ? el : target);
      const parentStyle = getComputedStyle(target);
      return `${style.outlineStyle}|${parentStyle.outlineStyle}`;
    });
    expect(outline, await locator.evaluate((e) => e.outerHTML.slice(0, 60))).toMatch(/solid/u);
  }
});
