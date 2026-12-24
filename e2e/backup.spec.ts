import { readFileSync, writeFileSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import { addCustomer, expect, loadSample, setUpShop, test } from './fixtures';

const NUDGE = 'Keep a backup of your bills';

async function makeBill(page: import('@playwright/test').Page): Promise<void> {
  await setUpShop(page);
  await addCustomer(page, 'Ravi Kumar');
  await page.goto('/#/bills/new');
  await page.getByLabel('Customer').selectOption({ label: 'Ravi Kumar' });
  await page.getByLabel('Item', { exact: true }).fill('Rice');
  await page.getByLabel('Rate (₹)').fill('500');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Bill saved')).toBeVisible();
}

test('sample data and a shop with no bills are never asked for a backup', async ({ page }) => {
  await loadSample(page);
  await expect(page.getByRole('heading', { level: 1, name: 'To collect' })).toBeVisible();
  await expect(page.getByRole('heading', { name: NUDGE })).toHaveCount(0);

  await page.goto('/#/settings');
  page.once('dialog', (dialog) => void dialog.accept());
  await page.getByRole('button', { name: 'Delete all data' }).click();
  await setUpShop(page);
  await expect(page.getByRole('heading', { name: NUDGE })).toHaveCount(0);
});

test('after the first real bill the app asks for a backup until one is downloaded', async ({ page }, testInfo) => {
  await makeBill(page);
  await page.getByRole('navigation').getByRole('link', { name: 'To collect' }).click();
  const nudge = page.getByRole('region', { name: NUDGE });
  await expect(nudge).toContainText('Your bills are saved only in this browser.');
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  expect(results.violations.map((v) => v.id)).toEqual([]);

  const downloadPromise = page.waitForEvent('download');
  await nudge.getByRole('button', { name: 'Download backup' }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe('bahi-backup-2026-12-24.json');
  const path = testInfo.outputPath('backup.json');
  await download.saveAs(path);
  expect(JSON.parse(readFileSync(path, 'utf8'))).toMatchObject({ version: 1, sample: false, lastBackup: '2026-12-24' });
  await expect(nudge).toHaveCount(0);

  // The date is saved, so the reminder stays away after a reload.
  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name: 'To collect' })).toBeVisible();
  await expect(page.getByRole('heading', { name: NUDGE })).toHaveCount(0);
  await page.goto('/#/settings');
  await expect(page.getByText('Last backup on this device: 24 Dec 2026')).toBeVisible();
});

test('a backup older than a week is pointed out, and restoring a file counts as a backup', async ({ page }, testInfo) => {
  await makeBill(page);
  await page.goto('/#/settings');
  await expect(page.getByText('No backup downloaded on this device yet.')).toBeVisible();
  await expect(page.getByText(/add Bahi to your Home Screen/u)).toBeVisible();

  await page.evaluate(() => {
    const stored = JSON.parse(localStorage.getItem('bahi.data.v1') ?? '{}') as Record<string, unknown>;
    localStorage.setItem('bahi.data.v1', JSON.stringify({ ...stored, lastBackup: '2026-12-15' }));
  });
  await page.goto('/');
  await page.reload();
  await expect(page.getByRole('region', { name: NUDGE })).toContainText('Your last backup was 9 days ago.');

  // A backup from before the date was recorded has no lastBackup field at all.
  const stored = JSON.parse(await page.evaluate(() => localStorage.getItem('bahi.data.v1') ?? '{}')) as Record<string, unknown>;
  delete stored.lastBackup;
  const oldBackup = testInfo.outputPath('old-backup.json');
  writeFileSync(oldBackup, JSON.stringify(stored));
  await page.goto('/#/settings');
  page.once('dialog', (dialog) => void dialog.accept());
  await page.getByText('Restore from backup').setInputFiles(oldBackup);
  await expect(page.getByText('Backup restored')).toBeVisible();
  await expect(page.getByText('Last backup on this device: 24 Dec 2026')).toBeVisible();
  await page.getByRole('navigation').getByRole('link', { name: 'To collect' }).click();
  await expect(page.getByRole('list', { name: 'To collect' }).getByRole('listitem')).toHaveCount(1);
  await expect(page.getByRole('heading', { name: NUDGE })).toHaveCount(0);
});
