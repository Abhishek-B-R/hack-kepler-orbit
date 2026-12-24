import { addCustomer, expect, loadSample, setUpShop, test } from './fixtures';

test('HSN codes: filled from earlier bills, checked on save, printed on the tax invoice', async ({ page }) => {
  await loadSample(page);
  await page.goto('/#/bills/new');
  await page.getByLabel('Customer').selectOption({ label: 'Meena Traders' });

  const first = page.getByRole('group', { name: 'Item 1' });
  await first.getByLabel('Item', { exact: true }).fill('Sugar');
  await expect(first.getByLabel('HSN/SAC')).toHaveValue('1701');
  // Another known item replaces a code that was filled in.
  await first.getByLabel('Item', { exact: true }).fill('Toor dal');
  await expect(first.getByLabel('HSN/SAC')).toHaveValue('0713');

  await page.getByRole('button', { name: 'Add item' }).click();
  const second = page.getByRole('group', { name: 'Item 2' });
  await second.getByLabel('Item', { exact: true }).fill('Jaggery');
  await second.getByLabel('Rate (₹)').fill('60');
  await second.getByLabel('HSN/SAC').fill('170');
  // A code still being typed does not hide the line amount.
  await expect(second.getByText('₹60.00')).toBeVisible();

  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('alert')).toContainText('Enter an HSN or SAC code of 4, 6 or 8 digits, or leave it empty.');
  await expect(second.getByLabel('HSN/SAC')).toHaveAttribute('aria-invalid', 'true');

  // Spaces are allowed while typing and removed on save.
  await second.getByLabel('HSN/SAC').fill('1701 10');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'SMP/2026-27/006' })).toBeVisible();

  const bill = page.getByRole('article');
  const wide = (page.viewportSize()?.width ?? 0) > 480;
  if (wide) {
    await expect(bill.getByRole('columnheader', { name: 'HSN/SAC' })).toBeVisible();
    await expect(bill.getByRole('cell', { name: '0713', exact: true })).toBeVisible();
    await expect(bill.getByRole('cell', { name: '170110', exact: true })).toBeVisible();
  } else {
    // On phones the code folds under the item name.
    await expect(bill.getByText('HSN/SAC 0713')).toBeVisible();
    await expect(bill.getByText('HSN/SAC 170110')).toBeVisible();
  }
  await expect(bill.getByText('For Sample Kirana Store')).toBeVisible();
  await expect(bill.getByText('Authorised signatory')).toBeVisible();

  // Editing keeps the codes.
  await page.getByRole('link', { name: 'Edit' }).click();
  await expect(page.getByRole('group', { name: 'Item 1' }).getByLabel('HSN/SAC')).toHaveValue('0713');
  await expect(page.getByRole('group', { name: 'Item 2' }).getByLabel('HSN/SAC')).toHaveValue('170110');

  // Printed, the bill keeps the HSN codes and the signatory line. (A real A4
  // page is wide; the emulated print view keeps this test's viewport width.)
  await page.getByRole('link', { name: 'Cancel' }).click();
  await page.emulateMedia({ media: 'print' });
  if (wide) await expect(bill.getByRole('columnheader', { name: 'HSN/SAC' })).toBeVisible();
  else await expect(bill.getByText('HSN/SAC 0713')).toBeVisible();
  await expect(bill.getByText('Authorised signatory')).toBeVisible();
});

test('HSN codes: no column when no item has one, and no field on plain bills', async ({ page }) => {
  await loadSample(page);
  await page.goto('/#/bills/new');
  await page.getByLabel('Customer').selectOption({ label: 'Ravi Kumar' });
  const first = page.getByRole('group', { name: 'Item 1' });
  await first.getByLabel('Item', { exact: true }).fill('Coconut');
  await first.getByLabel('Rate (₹)').fill('30');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'SMP/2026-27/006' })).toBeVisible();
  await expect(page.getByRole('article').getByText('HSN/SAC')).toHaveCount(0);

  // A shop without a GSTIN makes plain bills: no HSN field at all.
  await page.goto('/#/settings');
  page.once('dialog', (dialog) => void dialog.accept());
  await page.getByRole('button', { name: 'Delete all data' }).click();
  await setUpShop(page);
  await addCustomer(page, 'Gopal');
  await page.goto('/#/bills/new');
  await expect(page.getByRole('heading', { level: 1, name: 'New bill' })).toBeVisible();
  await expect(page.getByLabel('HSN/SAC')).toHaveCount(0);
  await page.getByLabel('Customer').selectOption({ label: 'Gopal' });
  await page.getByLabel('Item', { exact: true }).fill('Rice');
  await page.getByLabel('Rate (₹)').fill('50');
  await page.getByRole('button', { name: 'Save' }).click();
  const bill = page.getByRole('article');
  await expect(bill.getByText('Bill', { exact: true })).toBeVisible();
  await expect(bill.getByText('HSN/SAC')).toHaveCount(0);
  await expect(bill.getByText('For Lakshmi Stores')).toBeVisible();
});
