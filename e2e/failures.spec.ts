import { expect, loadSample, test } from './fixtures';

test('storage blocked entirely (private mode): app still works and warns', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new DOMException('blocked', 'SecurityError');
      },
    });
  });
  await page.goto('/');
  await expect(page.getByRole('alert')).toContainText('This browser is blocking storage');
  await page.getByRole('button', { name: 'Try with sample data' }).click();
  await expect(page.getByRole('list', { name: 'To collect' }).getByRole('listitem')).toHaveCount(4);
});

test('clipboard refused: message is selected and the user is told to copy by hand', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: () => Promise.reject(new DOMException('denied', 'NotAllowedError')) },
    });
  });
  await loadSample(page);
  await page.goto('/#/bills/sample-i1/remind');
  await page.getByRole('button', { name: 'Copy message' }).click();
  await expect(page.getByText('Could not copy. Select the message and copy it by hand.')).toBeVisible();
  const message = page.getByLabel('Message', { exact: true });
  await expect(message).toBeFocused();
  const selected = await message.evaluate((el: HTMLTextAreaElement) => el.selectionEnd - el.selectionStart);
  expect(selected).toBeGreaterThan(50);
  // A failed copy is not logged as a sent reminder.
  await page.goto('/#/bills/sample-i1');
  await expect(page.getByText('No reminders sent yet.')).toBeVisible();
});

test('no clipboard API at all (plain http on a local network) is handled', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', { value: undefined });
  });
  await loadSample(page);
  await page.goto('/#/bills/sample-i1/remind');
  await page.getByRole('button', { name: 'Copy message' }).click();
  await expect(page.getByText('Could not copy.')).toBeVisible();
});

test('service worker file unavailable: app still loads, only a warning is logged', async ({ page, context, consoleErrors }) => {
  const warnings: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'warning') warnings.push(m.text());
  });
  await context.route('**/sw.js', (route) => route.fulfill({ status: 503, body: 'down' }));
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: 'To collect' })).toBeVisible();
  await expect.poll(() => warnings.some((w) => w.includes('Service worker registration failed'))).toBe(true);
  // Chromium itself logs the failed script fetch as an error; that one is expected here.
  const browserNotice = 'A bad HTTP response code (503) was received when fetching the script.';
  expect(consoleErrors).toContain(browserNotice);
  consoleErrors.splice(0, consoleErrors.length, ...consoleErrors.filter((e) => e !== browserNotice));
});
