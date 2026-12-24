import { writeFileSync } from 'node:fs';
import { addCustomer, expect, hasHorizontalOverflow, setUpShop, test } from './fixtures';

const LONG = 'W'.repeat(120);

test('very long unbroken names and numbers do not break the layout', async ({ page }) => {
  await setUpShop(page);
  await addCustomer(page, LONG);
  await page.goto('/#/bills/new');
  await page.getByLabel('Customer').selectOption({ index: 1 });
  await page.getByLabel('Bill number').fill('N'.repeat(40));
  await page.getByLabel('Item', { exact: true }).fill('I'.repeat(200));
  await page.getByLabel('Unit').fill('U'.repeat(20));
  await page.getByLabel('Rate (₹)').fill('999999');
  await page.getByLabel('Note on bill').fill('X'.repeat(1000));
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('article')).toBeVisible();
  for (const path of [page.url(), '/#/', '/#/bills', '/#/customers', `${page.url()}/remind`]) {
    await page.goto(path);
    await expect(page.locator('h1')).toBeVisible();
    expect(await hasHorizontalOverflow(page), `${path} scrolls sideways`).toBe(false);
  }
});

test('markup in names is shown as text, never run', async ({ page }) => {
  let dialogs = 0;
  page.on('dialog', (dialog) => {
    dialogs += 1;
    void dialog.dismiss();
  });
  await setUpShop(page);
  const evil = '<img src=x onerror=alert(1)><script>alert(2)</script>';
  await addCustomer(page, evil);
  await expect(page.getByRole('link', { name: evil })).toBeVisible();
  await expect(page.locator('img[src="x"]')).toHaveCount(0);
  expect(dialogs).toBe(0);
});

test('amounts above ₹100 crore are refused with a clear message', async ({ page }) => {
  await setUpShop(page);
  await addCustomer(page, 'Meena');
  await page.goto('/#/bills/new');
  await page.getByLabel('Customer').selectOption({ label: 'Meena' });
  await page.getByLabel('Item', { exact: true }).fill('Gold');
  await page.getByLabel('Qty').fill('1000000');
  await page.getByLabel('Rate (₹)').fill('1000000000');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('alert')).toContainText('above ₹100 crore');
});

test('odd number formats are rejected or understood', async ({ page }) => {
  await setUpShop(page);
  await addCustomer(page, 'Meena');
  await page.goto('/#/bills/new');
  await page.getByLabel('Customer').selectOption({ label: 'Meena' });
  await page.getByLabel('Item', { exact: true }).fill('Tea');
  for (const bad of ['1e3', '-5', '12.345', 'abc', '1.2.3']) {
    await page.getByLabel('Rate (₹)').fill(bad);
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByRole('alert'), bad).toContainText('Enter a rate in rupees');
  }
  await page.getByLabel('Rate (₹)').fill('₹ 1,25,000.5');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('article')).toContainText('₹1,25,000.50');
});

test('a bill can hold 100 items and no more', async ({ page }) => {
  await setUpShop(page);
  await addCustomer(page, 'Meena');
  await page.goto('/#/bills/new');
  const add = page.getByRole('button', { name: 'Add item' });
  for (let i = 1; i < 100; i += 1) await add.click();
  await expect(page.getByRole('group', { name: 'Item 100' })).toBeVisible();
  await expect(add).toBeDisabled();
  await expect(page.getByText('A bill can have at most 100 items.')).toBeVisible();
});

test('a bill dated in the next financial year starts a new series', async ({ page }) => {
  await setUpShop(page);
  await addCustomer(page, 'Meena');
  await page.goto('/#/bills/new');
  await page.getByLabel('Bill date').fill('2027-04-01');
  await expect(page.getByLabel('Bill number')).toHaveValue('INV/2027-28/001');
  await expect(page.getByLabel('Pay by')).toHaveValue('2027-04-16');
});

test('a backup file that is too large is refused without reading it', async ({ page }, testInfo) => {
  await setUpShop(page);
  await page.goto('/#/settings');
  const big = testInfo.outputPath('big.json');
  writeFileSync(big, Buffer.alloc(21 * 1024 * 1024, 32));
  await page.getByText('Restore from backup').setInputFiles(big);
  await expect(page.getByText('This file is not a valid Bahi backup.')).toBeVisible();
});

test('long lists show 50 rows at a time and a new search starts again', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => {
    const customers = Array.from({ length: 120 }, (_, i) => ({ id: `c-${i}`, name: `Customer ${String(i).padStart(3, '0')}`, phone: '', address: '', gstin: '', stateCode: '29', language: 'en', createdAt: '2026-01-01T00:00:00.000Z' }));
    const invoices = customers.map((c, i) => ({
      id: `i-${i}`, number: `INV/2026-27/${String(i + 1).padStart(3, '0')}`, customerId: c.id, taxMode: 'none', placeOfSupply: '29', roundTotals: true, sellerGstin: '',
      issueDate: '2026-12-01', dueDate: '2026-12-10', items: [{ id: `l-${i}`, description: 'Rice', quantityMilli: 1000, unit: '', unitPricePaise: 10000, gstRateBp: 0 }],
      notes: '', payments: [], reminders: [], createdAt: '2026-12-01T00:00:00.000Z', updatedAt: '2026-12-01T00:00:00.000Z',
    }));
    const business = { name: 'Shop', address: '', phone: '', gstin: '', stateCode: '29', upiId: '', invoicePrefix: 'INV', paymentTermDays: 15, roundTotals: true };
    localStorage.setItem('bahi.data.v1', JSON.stringify({ version: 1, business, language: 'en', customers, invoices, sample: false }));
  });
  await page.reload();
  const dues = page.getByRole('list', { name: 'To collect' });
  await expect(dues.getByRole('listitem')).toHaveCount(50);
  await expect(page.getByText('₹12,000.00').first()).toBeVisible();
  await page.getByRole('button', { name: 'Show more (70 not shown)' }).click();
  await expect(dues.getByRole('listitem')).toHaveCount(100);
  await page.getByRole('button', { name: 'Show more (20 not shown)' }).click();
  await expect(dues.getByRole('listitem')).toHaveCount(120);
  await expect(page.getByRole('button', { name: /Show more/u })).toHaveCount(0);

  await page.goto('/#/bills');
  const bills = page.getByRole('list', { name: 'Bills' });
  await page.getByRole('button', { name: /Show more/u }).click();
  await expect(bills.getByRole('listitem')).toHaveCount(100);
  await page.getByRole('searchbox').fill('Customer 1');
  await expect(bills.getByRole('listitem')).toHaveCount(20); // Customer 100 to 119
  await page.getByRole('searchbox').fill('');
  await expect(bills.getByRole('listitem')).toHaveCount(50);

  await page.goto('/#/customers');
  await expect(page.getByRole('list', { name: 'Customers' }).getByRole('listitem')).toHaveCount(50);
});
