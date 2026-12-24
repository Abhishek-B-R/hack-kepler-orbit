import { addCustomer, expect, loadSample, setUpShop, test } from './fixtures';

const GSTIN = '27AAPFU0939F1ZV';

test('first visit shows an empty state with a way to start', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: 'To collect' })).toBeVisible();
  await expect(page.getByText('No bills yet')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Add shop details' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Try with sample data' })).toBeVisible();
});

test('shop setup validates GSTIN, mobile and UPI ID', async ({ page }) => {
  await page.goto('/#/settings');
  await expect(page.getByRole('heading', { level: 1, name: 'Set up your shop' })).toBeVisible();
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Enter your shop name.')).toBeVisible();
  await expect(page.getByLabel('Shop name')).toBeFocused();

  await page.getByLabel('Shop name').fill('Lakshmi Stores');
  await page.getByLabel(/^Mobile number/u).fill('12345');
  await page.getByLabel(/^GSTIN/u).fill('27AAPFU0939F1ZW');
  await page.getByLabel(/^UPI ID/u).fill('not a upi');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Enter a 10 digit mobile number starting with 6, 7, 8 or 9.')).toBeVisible();
  await expect(page.getByText('This GSTIN has a typing mistake')).toBeVisible();
  await expect(page.getByText('Enter a UPI ID like yourshop@okaxis.')).toBeVisible();

  await page.getByLabel(/^Mobile number/u).fill('+91 98450 12345');
  await page.getByLabel(/^GSTIN/u).fill(GSTIN.toLowerCase());
  await page.getByLabel(/^UPI ID/u).fill('Lakshmi@OKAXIS');
  await page.getByRole('button', { name: 'Save' }).click();
  // The GSTIN is from Maharashtra but the default state is Karnataka.
  await expect(page.getByText('This GSTIN belongs to a different state than the one chosen.')).toBeVisible();
  await page.getByLabel('State').selectOption({ label: 'Maharashtra' });
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'To collect' })).toBeVisible();

  await page.goto('/#/settings');
  await expect(page.getByLabel(/^GSTIN/u)).toHaveValue(GSTIN);
  await expect(page.getByLabel(/^UPI ID/u)).toHaveValue('lakshmi@okaxis');
  await expect(page.getByLabel(/^Mobile number/u)).toHaveValue('9845012345');
});

test('make a GST bill, take part payment, then full payment', async ({ page }) => {
  await setUpShop(page, { gstin: GSTIN, upi: 'lakshmi@okaxis' });
  await addCustomer(page, 'Ravi Kumar', { phone: '9876543210', state: 'Maharashtra', language: 'ಕನ್ನಡ' });

  await page.goto('/#/bills/new');
  await expect(page.getByLabel('Bill number')).toHaveValue('INV/2026-27/001');
  await expect(page.getByLabel('Pay by')).toHaveValue('2027-01-08');
  await page.getByLabel('Customer').selectOption({ label: 'Ravi Kumar' });
  await page.getByLabel('Item', { exact: true }).fill('Rice');
  await page.getByLabel('Qty').fill('10');
  await page.getByLabel('Unit').fill('kg');
  await page.getByLabel('Rate (₹)').fill('50');
  await page.getByLabel('GST').selectOption({ label: '5%' });
  await page.getByRole('button', { name: 'Add item' }).click();
  const second = page.getByRole('group', { name: 'Item 2' });
  await expect(second.getByLabel('Item', { exact: true })).toBeFocused();
  await second.getByLabel('Item', { exact: true }).fill('Steel box');
  await second.getByLabel('Qty').fill('2');
  await second.getByLabel('Rate (₹)').fill('350');
  await second.getByLabel('GST').selectOption({ label: '18%' });

  const totals = page.getByRole('region', { name: 'Total' });
  await expect(totals).toContainText('₹1,200.00');
  await expect(totals).toContainText('₹75.50');
  await expect(totals).toContainText('₹1,351.00');
  await page.getByRole('button', { name: 'Save' }).click();

  await expect(page.getByRole('heading', { level: 1, name: 'INV/2026-27/001' })).toBeVisible();
  const doc = page.getByRole('article');
  await expect(doc).toContainText('Tax invoice');
  await expect(doc).toContainText('Place of supply: Maharashtra (27)');
  await expect(doc).toContainText('Rupees One Thousand Three Hundred Fifty-One Only');
  await expect(page.getByRole('img', { name: /Scan to pay by UPI: lakshmi@okaxis, ₹1,351.00/u })).toBeVisible();
  await expect(page.getByText('Due in 15 days')).toBeVisible();

  await page.getByLabel('Amount (₹)').fill('2000');
  await page.getByRole('button', { name: 'Record payment', exact: true }).click();
  await expect(page.getByText('This is more than the balance of ₹1,351.00.')).toBeVisible();
  await page.getByLabel('Amount (₹)').fill('351');
  await page.getByLabel('Paid by').selectOption({ label: 'Cash' });
  await page.getByRole('button', { name: 'Record payment', exact: true }).click();
  await expect(page.getByText('Part paid')).toBeVisible();
  await expect(doc).toContainText('Balance due');
  await expect(page.getByLabel('Amount (₹)')).toHaveValue('1000');
  await page.getByRole('button', { name: 'Record payment', exact: true }).click();
  await expect(page.locator('.page-head').getByText('Paid', { exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Send reminder' })).toHaveCount(0);

  await page.getByRole('link', { name: 'To collect' }).click();
  await expect(page.getByText('Nothing to collect')).toBeVisible();
  await expect(page.getByRole('definition').filter({ hasText: '₹1,351.00' })).toBeVisible();
});

test('a shop without GSTIN makes a plain bill with no tax lines', async ({ page }) => {
  await setUpShop(page);
  await addCustomer(page, 'Meena');
  await page.goto('/#/bills/new');
  await page.getByLabel('Customer').selectOption({ label: 'Meena' });
  await expect(page.getByLabel('GST')).toHaveCount(0);
  await page.getByLabel('Item', { exact: true }).fill('Sugar');
  await page.getByLabel('Qty').fill('1.5');
  await page.getByLabel('Rate (₹)').fill('45.25');
  await page.getByRole('button', { name: 'Save' }).click();
  const doc = page.getByRole('article');
  await expect(doc).toContainText('Bill');
  await expect(doc).not.toContainText('Tax invoice');
  await expect(doc).not.toContainText('CGST');
  // 1.5 x 45.25 = 67.875, rounded to 67.88, then to the rupee: 68.
  await expect(doc).toContainText('₹67.88');
  await expect(doc).toContainText('₹68.00');
});

test('bill form shows every problem and links to the fields', async ({ page }) => {
  await setUpShop(page);
  await addCustomer(page, 'Meena');
  await page.goto('/#/bills/new');
  await page.getByLabel('Rate (₹)').fill('12.345');
  await page.getByLabel('Qty').fill('0');
  await page.getByLabel('Pay by').fill('2026-12-01');
  await page.getByRole('button', { name: 'Save' }).click();
  const summary = page.getByRole('alert');
  await expect(summary).toBeFocused();
  await expect(summary).toContainText('Choose a customer.');
  await expect(summary).toContainText('Pay by date cannot be before the bill date.');
  await expect(summary).toContainText('Enter what was sold.');
  await expect(summary).toContainText('Enter a quantity above 0');
  await expect(summary).toContainText('Enter a rate in rupees');
  await summary.getByRole('link', { name: 'Choose a customer.' }).click();
  await expect(page.getByLabel('Customer')).toBeFocused();
  await expect(page.getByLabel('Customer')).toHaveAttribute('aria-invalid', 'true');
});

test('bill numbers cannot repeat and edits keep payments', async ({ page }) => {
  await setUpShop(page);
  await addCustomer(page, 'Meena');
  for (const item of ['Tea', 'Coffee']) {
    await page.goto('/#/bills/new');
    await page.getByLabel('Customer').selectOption({ label: 'Meena' });
    await page.getByLabel('Item', { exact: true }).fill(item);
    await page.getByLabel('Rate (₹)').fill('100');
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByRole('article')).toContainText(item);
  }
  await expect(page.getByRole('heading', { level: 1, name: 'INV/2026-27/002' })).toBeVisible();
  await page.getByLabel('Amount (₹)').fill('40');
  await page.getByRole('button', { name: 'Record payment', exact: true }).click();
  await expect(page.getByText('Part paid')).toBeVisible();

  await page.getByRole('link', { name: 'Edit' }).click();
  await page.getByLabel('Bill number').fill('INV/2026-27/001');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('alert')).toContainText('Another bill already has this number.');
  await page.getByLabel('Bill number').fill('INV/2026-27/002');
  await page.getByLabel('Rate (₹)').fill('30');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('alert')).toContainText('The total cannot be less than what has already been paid.');
  await page.getByLabel('Rate (₹)').fill('150');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('article')).toContainText('₹150.00');
  await expect(page.getByRole('article')).toContainText('₹110.00');
});

test('customers with bills cannot be deleted; others can', async ({ page }) => {
  await setUpShop(page);
  await addCustomer(page, 'Meena');
  await addCustomer(page, 'Gopal', { phone: '9876501234' });
  await page.goto('/#/customers/new');
  await page.getByLabel('Name').fill('Gopal again');
  await page.getByLabel(/^Mobile number/u).fill('98765 01234');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('A customer with this mobile number already exists.')).toBeVisible();

  await page.goto('/#/customers');
  await page.getByRole('link', { name: 'Gopal' }).click();
  page.once('dialog', (dialog) => void dialog.accept());
  await page.getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Customers' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Gopal' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Meena' })).toBeVisible();
});

test('adding a customer from the bill form comes back with them chosen', async ({ page }) => {
  await setUpShop(page);
  await page.goto('/#/bills/new');
  await page.getByRole('link', { name: 'Add a new customer' }).click();
  await page.getByLabel('Name').fill('Anand Mess');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'New bill' })).toBeVisible();
  await expect(page.getByLabel('Customer')).toHaveValue(/.+/u);
  await expect(page.getByLabel('Customer').locator('option:checked')).toHaveText('Anand Mess');
});

test('a wrongly entered payment can be removed and the balance comes back', async ({ page }) => {
  await setUpShop(page);
  await addCustomer(page, 'Meena');
  await page.goto('/#/bills/new');
  await page.getByLabel('Customer').selectOption({ label: 'Meena' });
  await page.getByLabel('Item', { exact: true }).fill('Rice');
  await page.getByLabel('Rate (₹)').fill('500');
  await page.getByRole('button', { name: 'Save' }).click();
  await page.getByLabel('Amount (₹)').fill('200');
  await page.getByRole('button', { name: 'Record payment', exact: true }).click();
  const payments = page.getByRole('region', { name: 'Payments' });
  await expect(payments).toContainText('₹200.00');
  page.once('dialog', (dialog) => void dialog.accept());
  await payments.getByRole('button', { name: 'Delete ₹200.00' }).click();
  await expect(payments).toContainText('No payments recorded yet.');
  await expect(page.getByLabel('Amount (₹)')).toHaveValue('500');
});

test('changing a customer state later does not change a saved bill', async ({ page }) => {
  await setUpShop(page, { gstin: '27AAPFU0939F1ZV' });
  await addCustomer(page, 'Gopal', { state: 'Maharashtra' });
  await page.goto('/#/bills/new');
  await page.getByLabel('Customer').selectOption({ label: 'Gopal' });
  await page.getByLabel('Item', { exact: true }).fill('Box');
  await page.getByLabel('Rate (₹)').fill('100');
  await page.getByLabel('GST').selectOption({ label: '18%' });
  await page.getByRole('button', { name: 'Save' }).click();
  const url = page.url();
  await expect(page.getByRole('article')).toContainText('CGST');

  await page.goto('/#/customers');
  await page.getByRole('link', { name: 'Gopal' }).click();
  await page.getByLabel('State').selectOption({ label: 'Tamil Nadu' });
  await page.getByRole('button', { name: 'Save' }).click();
  await page.goto(url);
  await expect(page.getByRole('article')).toContainText('CGST');
  await expect(page.getByRole('article')).toContainText('Place of supply: Maharashtra (27)');
  await expect(page.getByRole('article')).toContainText('₹118.00');
});

test('an item billed before fills in its unit, rate and GST, but never a rate the user typed', async ({ page }) => {
  await loadSample(page);
  await page.goto('/#/bills/new');
  await expect(page.getByText('Type or pick an item you have billed before to fill in its unit and rate.')).toBeVisible();
  await page.getByLabel('Customer').selectOption({ label: 'Meena Traders' });

  const first = page.getByRole('group', { name: 'Item 1' });
  // Case and extra spaces do not matter.
  await first.getByLabel('Item', { exact: true }).fill('sugar ');
  await expect(first.getByLabel('Unit')).toHaveValue('kg');
  await expect(first.getByLabel('Rate (₹)')).toHaveValue('46');
  await expect(first.getByLabel('GST')).toHaveValue('500');
  // A different known item replaces values that were filled in, not typed.
  await first.getByLabel('Item', { exact: true }).fill('Steel storage box');
  await expect(first.getByLabel('Unit')).toHaveValue('pc');
  await expect(first.getByLabel('Rate (₹)')).toHaveValue('350');
  await expect(first.getByLabel('GST')).toHaveValue('1800');
  await first.getByLabel('Qty').fill('2');

  await page.getByRole('button', { name: 'Add item' }).click();
  const second = page.getByRole('group', { name: 'Item 2' });
  await second.getByLabel('Rate (₹)').fill('40');
  await second.getByLabel('Item', { exact: true }).fill('Sugar');
  await expect(second.getByLabel('Rate (₹)')).toHaveValue('40');
  await expect(second.getByLabel('GST')).toHaveValue('1800');

  // An unknown item leaves the row as it is.
  await page.getByRole('button', { name: 'Add item' }).click();
  const third = page.getByRole('group', { name: 'Item 3' });
  await third.getByLabel('Item', { exact: true }).fill('Jaggery');
  await expect(third.getByLabel('Rate (₹)')).toHaveValue('');
  await page.getByRole('button', { name: 'Remove item 3' }).click();

  await page.getByRole('button', { name: 'Save' }).click();
  // 2 x 350 at 18% plus 1 x 40 at 18%: 740 + 133.20 = 873.20, rounded to the rupee in the sample shop.
  await expect(page.getByRole('definition').filter({ hasText: '₹873.00' })).toBeVisible();
  await expect(page.getByRole('cell', { name: /Steel storage box/u })).toBeVisible();
});

test('a shop with no earlier bills sees no item suggestions', async ({ page }) => {
  await setUpShop(page);
  await addCustomer(page, 'Ravi Kumar');
  await page.goto('/#/bills/new');
  await expect(page.getByRole('heading', { level: 1, name: 'New bill' })).toBeVisible();
  await expect(page.getByText('Type or pick an item you have billed before')).toHaveCount(0);
  await expect(page.getByLabel('Item', { exact: true })).not.toHaveAttribute('list');
});

test('"Payment received" jumps past the bill to the amount, ready to type over', async ({ page }) => {
  await loadSample(page);
  await page.goto('/#/bills/sample-i1');
  await page.getByRole('button', { name: 'Payment received' }).click();
  const amount = page.getByLabel('Amount (₹)');
  await expect(amount).toBeFocused();
  await expect(amount).toBeInViewport();
  // The full balance is selected, so typing replaces it.
  await page.keyboard.type('500');
  await expect(amount).toHaveValue('500');
  await page.keyboard.press('Enter');
  await expect(page.getByText('Part paid').first()).toBeVisible();

  // A paid bill has nothing to receive.
  await page.goto('/#/bills/sample-i5');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Payment received' })).toHaveCount(0);
});
