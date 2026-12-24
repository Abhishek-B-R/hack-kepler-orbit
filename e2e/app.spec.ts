import { readFileSync, writeFileSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import { addCustomer, expect, hasHorizontalOverflow, loadSample, setUpShop, test } from './fixtures';

test('sample data fills the dues screen, labelled as sample', async ({ page }) => {
  await loadSample(page);
  const list = page.getByRole('list', { name: 'To collect' });
  await expect(list.getByRole('listitem')).toHaveCount(4);
  await expect(list.getByRole('listitem').first()).toContainText('Ravi Kumar');
  await expect(list.getByRole('listitem').first()).toContainText('Overdue by 25 days');
  await expect(page.getByText('Due today')).toBeVisible();
  await expect(page.getByText('Due in 10 days')).toBeVisible();
});

test('reminder: suggested tone, customer language, WhatsApp link and log', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await loadSample(page);
  await page.getByRole('link', { name: 'Send reminder: Ravi Kumar, SMP/2026-27/001' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Send reminder' })).toBeVisible();
  await expect(page.getByLabel('Tone')).toHaveValue('firm');
  await expect(page.getByLabel('Message language')).toHaveValue('kn');
  const message = page.getByLabel('Message', { exact: true });
  await expect(message).toHaveValue(/ಆತ್ಮೀಯ Ravi Kumar ಅವರೇ/u);
  await expect(message).toHaveValue(/₹2,415\.00/u);
  await expect(message).toHaveValue(/sample\.kirana@example/u);

  await page.getByLabel('Message language').selectOption('hi');
  await expect(message).toHaveValue(/आदरणीय Ravi Kumar जी/u);
  await page.getByLabel('Tone').selectOption('overdue');
  await expect(message).toHaveValue(/25 दिन बीत चुके हैं/u);
  await message.fill('Custom words for Ravi & family');

  const whatsapp = page.getByRole('link', { name: 'Open in WhatsApp' });
  await expect(whatsapp).toHaveAttribute('href', `https://wa.me/?text=${encodeURIComponent('Custom words for Ravi & family')}`);
  await expect(whatsapp).toHaveAttribute('target', '_blank');
  await expect(whatsapp).toHaveAttribute('rel', 'noopener noreferrer');
  // No mobile number on sample customers: no SMS button.
  await expect(page.getByRole('link', { name: 'Send as SMS' })).toHaveCount(0);

  await page.getByRole('button', { name: 'Copy message' }).click();
  await expect(page.getByText('Message copied')).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('Custom words for Ravi & family');

  await message.fill('   ');
  await expect(page.getByText('The message is empty.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Copy message' })).toBeDisabled();

  await page.getByRole('link', { name: 'Back' }).click();
  const reminders = page.getByRole('region', { name: 'Reminders sent' });
  await expect(reminders).toContainText('Polite, overdue');
  await page.getByRole('link', { name: 'To collect' }).click();
  await expect(page.getByText('Last reminder 24 Dec 2026')).toBeVisible();
});

test('reminder with a mobile number offers SMS and a direct WhatsApp chat', async ({ page }) => {
  await setUpShop(page, { upi: 'lakshmi@okaxis' });
  await addCustomer(page, 'Gopal', { phone: '9876501234' });
  await page.goto('/#/bills/new');
  await page.getByLabel('Customer').selectOption({ label: 'Gopal' });
  await page.getByLabel('Item', { exact: true }).fill('Oil');
  await page.getByLabel('Rate (₹)').fill('210');
  await page.getByRole('button', { name: 'Save' }).click();
  await page.getByRole('link', { name: 'Send reminder' }).click();
  await expect(page.getByLabel('Tone')).toHaveValue('upcoming');
  await expect(page.getByRole('link', { name: 'Open in WhatsApp' })).toHaveAttribute('href', /^https:\/\/wa\.me\/919876501234\?text=Namaste%20Gopal/u);
  await expect(page.getByRole('link', { name: 'Send as SMS' })).toHaveAttribute('href', /^sms:\+919876501234\?body=/u);
  await expect(page.getByLabel('Message', { exact: true })).toHaveValue(/Call 98450 12345/u);
});

test('reminder for a paid bill says there is nothing to remind', async ({ page }) => {
  await loadSample(page);
  await page.goto('/#/bills/sample-i5/remind');
  await expect(page.getByText('This bill is fully paid.')).toBeVisible();
});

test('switching to Hindi and Kannada changes the interface and page language', async ({ page }) => {
  await loadSample(page);
  await page.getByRole('combobox', { name: 'Language' }).selectOption('hi');
  await expect(page.getByRole('heading', { level: 1, name: 'वसूली' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'hi-IN');
  await expect(page.getByRole('navigation').getByRole('link', { name: 'ग्राहक' })).toBeVisible();
  await page.getByRole('combobox', { name: 'भाषा' }).selectOption('kn');
  await expect(page.getByRole('heading', { level: 1, name: 'ವಸೂಲಿ' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'kn-IN');
  await expect(page.getByText('25 ದಿನಗಳಿಂದ ಬಾಕಿ')).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name: 'ವಸೂಲಿ' })).toBeVisible();
});

test('bill list search and filters', async ({ page }) => {
  await loadSample(page);
  await page.getByRole('navigation').getByRole('link', { name: 'Bills' }).click();
  const list = page.getByRole('list', { name: 'Bills' });
  await expect(list.getByRole('listitem')).toHaveCount(5);
  await page.getByRole('radio', { name: 'Paid', exact: true }).check();
  await expect(list.getByRole('listitem')).toHaveCount(1);
  await page.getByRole('radio', { name: 'Unpaid' }).check();
  await expect(list.getByRole('listitem')).toHaveCount(4);
  await page.getByRole('radio', { name: 'All' }).check();
  await page.getByRole('searchbox').fill('meena');
  await expect(list.getByRole('listitem')).toHaveCount(2);
  await page.getByRole('searchbox').fill('zzz');
  await expect(page.getByText('No bills match your search.')).toBeVisible();
});

test('backup download, delete everything, restore; bad files are refused', async ({ page }, testInfo) => {
  await loadSample(page);
  await page.goto('/#/settings');
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download backup' }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe('bahi-backup-2026-12-24.json');
  const backupPath = testInfo.outputPath('backup.json');
  await download.saveAs(backupPath);
  expect(JSON.parse(readFileSync(backupPath, 'utf8'))).toMatchObject({ version: 1, sample: true });

  const csvPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download unpaid bills (CSV)' }).click();
  const csvPath = testInfo.outputPath('dues.csv');
  await (await csvPromise).saveAs(csvPath);
  const csv = readFileSync(csvPath, 'utf8');
  expect(csv.split('\r\n')[0]).toBe('\uFEFFBill number,Customer,Mobile,Bill date,Pay by,Days overdue,Total (INR),Paid (INR),Balance (INR)');
  expect(csv).toContain('SMP/2026-27/001,Ravi Kumar,,2026-11-14,2026-11-29,25,2415.00,0.00,2415.00');

  page.once('dialog', (dialog) => void dialog.accept());
  await page.getByRole('button', { name: 'Delete all data' }).click();
  await expect(page.getByText('No bills yet')).toBeVisible();

  await page.goto('/#/settings');
  await expect(page.getByRole('heading', { level: 1, name: 'Set up your shop' })).toBeVisible();
  // Restore lives in the full settings page, which appears once a shop exists.
  await page.getByLabel('Shop name').fill('Temp');
  await page.getByRole('button', { name: 'Save' }).click();
  await page.goto('/#/settings');

  const badPath = testInfo.outputPath('bad.json');
  writeFileSync(badPath, JSON.stringify({ version: 1, business: null, invoices: 'x' }));
  await page.getByText('Restore from backup').setInputFiles(badPath);
  await expect(page.getByText('This file is not a valid Bahi backup. Nothing was changed.')).toBeVisible();

  page.once('dialog', (dialog) => void dialog.accept());
  await page.getByText('Restore from backup').setInputFiles(backupPath);
  await expect(page.getByText('Backup restored')).toBeVisible();
  await page.getByRole('navigation').getByRole('link', { name: 'To collect' }).click();
  await expect(page.getByRole('list', { name: 'To collect' }).getByRole('listitem')).toHaveCount(4);
});

test('damaged saved data is kept until the user chooses to start fresh', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.setItem('bahi.data.v1', '{"version":1,"broken'));
  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name: 'Saved data could not be read' })).toBeVisible();
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download saved data' }).click();
  expect((await downloadPromise).suggestedFilename()).toBe('bahi-saved-data-2026-12-24.txt');
  expect(await page.evaluate(() => localStorage.getItem('bahi.data.v1'))).toBe('{"version":1,"broken');

  page.once('dialog', (dialog) => void dialog.dismiss());
  await page.getByRole('button', { name: 'Start fresh' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Saved data could not be read' })).toBeVisible();
  page.once('dialog', (dialog) => void dialog.accept());
  await page.getByRole('button', { name: 'Start fresh' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'To collect' })).toBeVisible();
});

test('a full or blocked storage is reported, not hidden', async ({ page }) => {
  await page.addInitScript(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException('full', 'QuotaExceededError');
    };
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Try with sample data' }).click();
  await expect(page.getByRole('alert')).toContainText('Could not save.');
});

test('changes made in another tab show up without a reload', async ({ page, context }) => {
  await loadSample(page);
  const other = await context.newPage();
  await other.clock.setFixedTime(new Date('2026-12-24T10:00:00+05:30'));
  await other.goto('/#/bills/sample-i3');
  await other.getByRole('button', { name: 'Record payment', exact: true }).click();
  await expect(other.getByText('Payment recorded')).toBeVisible();
  await expect(page.getByText('Updated from another tab')).toBeVisible();
  await expect(page.getByRole('list', { name: 'To collect' }).getByRole('listitem')).toHaveCount(3);
});

test('unknown pages and missing bills show a way back', async ({ page }) => {
  await page.goto('/#/nowhere');
  await expect(page.getByRole('heading', { level: 1, name: 'This page does not exist.' })).toBeVisible();
  await loadSample(page);
  await page.goto('/#/bills/does-not-exist');
  await expect(page.getByRole('heading', { level: 1, name: 'This page does not exist.' })).toBeVisible();
  await page.goto('/#/customers/does-not-exist');
  await expect(page.getByRole('heading', { level: 1, name: 'This page does not exist.' })).toBeVisible();
});

test('works offline after the first visit', async ({ page, context }) => {
  await page.goto('/');
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true);
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name: 'To collect' })).toBeVisible();
  await page.getByRole('button', { name: 'Try with sample data' }).click();
  await expect(page.getByRole('list', { name: 'To collect' }).getByRole('listitem')).toHaveCount(4);
  await context.setOffline(false);
});

test('print view shows only the bill', async ({ page }) => {
  await loadSample(page);
  await page.goto('/#/bills/sample-i1');
  await page.emulateMedia({ media: 'print' });
  await expect(page.getByRole('article')).toBeVisible();
  await expect(page.getByRole('navigation')).toBeHidden();
  await expect(page.getByRole('button', { name: 'Print or save PDF' })).toBeHidden();
  await expect(page.getByRole('heading', { name: 'Record payment' })).toBeHidden();
});

test('keyboard: skip link and focus moves to the page heading', async ({ page }) => {
  await page.goto('/');
  await page.keyboard.press('Tab');
  const skip = page.getByRole('link', { name: 'Skip to main content' });
  await expect(skip).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('main')).toBeFocused();
  await page.getByRole('navigation').getByRole('link', { name: 'Customers' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { level: 1, name: 'Customers' })).toBeFocused();
  await expect(page).toHaveTitle('Customers · Bahi');
});

const SCREENS = ['/', '/#/bills', '/#/bills/new', '/#/bills/sample-i2', '/#/bills/sample-i1/remind', '/#/customers', '/#/customers/new', '/#/settings'];

test('no accessibility violations (axe, WCAG 2.2 AA) and no sideways scrolling', async ({ page }) => {
  await loadSample(page);
  for (const path of SCREENS) {
    await page.goto(path);
    await expect(page.locator('h1')).toBeVisible();
    const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
    expect(results.violations.map((v) => `${path}: ${v.id} ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
    expect(await hasHorizontalOverflow(page), `${path} scrolls sideways`).toBe(false);
  }
});

test('Hindi and Kannada screens also pass axe and fit the screen', async ({ page }) => {
  await loadSample(page);
  for (const language of ['hi', 'kn']) {
    await page.goto('/#/settings');
    await page.locator('#set-lang').selectOption(language);
    for (const path of SCREENS) {
      await page.goto(path);
      await expect(page.locator('h1')).toBeVisible();
      const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
      expect(results.violations.map((v) => `${language} ${path}: ${v.id}`)).toEqual([]);
      expect(await hasHorizontalOverflow(page), `${language} ${path} scrolls sideways`).toBe(false);
    }
  }
});

test('robots.txt is a real text file, not the app page', async ({ request }) => {
  const response = await request.get('/robots.txt');
  expect(response.status()).toBe(200);
  expect(response.headers()['content-type']).toMatch(/^text\/plain/u);
  expect(await response.text()).toBe('User-agent: *\nAllow: /\n');
});
