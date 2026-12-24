import { addCustomer, expect, hasHorizontalOverflow, loadSample, setUpShop, test } from './fixtures';

test('item suggestions: editing a bill keeps its rates; markup and very long names are safe', async ({ page }) => {
  await loadSample(page);
  // Editing an existing bill: retyping the name of another known item must not change the rate.
  await page.goto('/#/bills/sample-i3/edit');
  const row = page.getByRole('group', { name: 'Item 1' });
  await expect(row.getByLabel('Rate (₹)')).toHaveValue('46');
  await row.getByLabel('Item', { exact: true }).fill('Toor dal');
  await expect(row.getByLabel('Rate (₹)')).toHaveValue('46');
  await page.getByRole('link', { name: 'Cancel' }).click();
  await expect(page.getByRole('heading', { level: 1, name: /\/003$/u })).toBeVisible();

  // A bill with a markup name and a 200 char name, then suggestions.
  await page.goto('/#/bills/new');
  await page.getByLabel('Customer').selectOption({ label: 'Ravi Kumar' });
  const long = 'A'.repeat(200);
  await page.getByRole('group', { name: 'Item 1' }).getByLabel('Item', { exact: true }).fill('<img src=x onerror=alert(1)>');
  await page.getByRole('group', { name: 'Item 1' }).getByLabel('Rate (₹)').fill('10');
  await page.getByRole('button', { name: 'Add item' }).click();
  await page.getByRole('group', { name: 'Item 2' }).getByLabel('Item', { exact: true }).fill(long);
  await page.getByRole('group', { name: 'Item 2' }).getByLabel('Rate (₹)').fill('20');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('heading', { level: 1, name: /\/2026-27\//u })).toBeVisible();
  await page.goto('/#/bills/new');
  const options = await page.locator('#known-items option').evaluateAll((els) => els.map((e) => (e as HTMLOptionElement).value));
  expect(options[0]).toBe('<img src=x onerror=alert(1)>');
  expect(options).toContain(long);
  await page.getByRole('group', { name: 'Item 1' }).getByLabel('Item', { exact: true }).fill(long.toLowerCase());
  await expect(page.getByRole('group', { name: 'Item 1' }).getByLabel('Rate (₹)')).toHaveValue('20');
  expect(await hasHorizontalOverflow(page)).toBe(false);
  expect(await page.evaluate(() => document.querySelectorAll('img[src="x"]').length)).toBe(0);
});

test('item suggestions in a shop without GSTIN fill unit and rate only', async ({ page }) => {
  await setUpShop(page);
  await addCustomer(page, 'Ravi');
  await page.goto('/#/bills/new');
  await page.getByLabel('Customer').selectOption({ label: 'Ravi' });
  await page.getByLabel('Item', { exact: true }).fill('Ragi');
  await page.getByLabel('Unit').fill('kg');
  await page.getByLabel('Rate (₹)').fill('55.5');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('heading', { level: 1, name: /\/2026-27\//u })).toBeVisible();
  await page.goto('/#/bills/new');
  await page.getByLabel('Item', { exact: true }).fill('ragi');
  await expect(page.getByLabel('Rate (₹)')).toHaveValue('55.50');
  await expect(page.getByLabel('Unit')).toHaveValue('kg');
  await expect(page.getByLabel('GST')).toHaveCount(0);
});
