# Bahi: bills and payment reminders for small shops

Bahi helps a small shop in India make a bill, see who still owes money, and send a polite payment reminder on WhatsApp or SMS in the customer's own language (English, Hindi or Kannada).

It runs in the browser, works offline after the first visit and keeps all data on the device. There is no account, no server database and no tracking.

**Live app:** https://bahi.abhishekbr.workers.dev (tap Try with sample data)

Built for First Orbit, the Kepler hackathon by AiChargeLabs. I did not receive a Kepler key, so Kepler did not build or touch this code.

| To collect (desktop) | Reminder in Kannada (phone) |
| --- | --- |
| ![Dues screen with four unpaid sample bills](docs/screenshots/dues-desktop.png) | ![Kannada payment reminder ready to send](docs/screenshots/reminder-kannada-phone.png) |

The screenshots use the built-in sample data: a made-up shop and made-up customers.

## Try it in two minutes

1. Open the app and tap **Try with sample data**. A made-up shop with five bills loads.
2. **To collect** lists the four unpaid bills, most overdue first, with totals at the top.
3. Tap **Send reminder** on the first bill. The message is written for a bill 25 days late, so the tone is firm. Change **Message language** to हिन्दी or ಕನ್ನಡ and the text changes with it.
4. Go back and open the bill by tapping the customer's name. It is a GST tax invoice with a UPI QR code for the balance. Tap **Payment received**, type a part payment and watch the balance and status change.
5. Tap **Print or save PDF** for the A4 bill. Then make a **New bill** and type `sugar` as the item: the unit, rate and GST from the earlier bill fill in. Switch the interface language at the top right.
6. In **Settings**, use **Delete all data** to start your own shop from scratch.

## What it does

- **To collect**: every unpaid bill in one list, most overdue first, with the total to collect, the overdue amount and what came in this month.
- **Bills**: GST tax invoices (CGST and SGST within a state, IGST across states, an optional HSN or SAC code per item, a tax summary by rate and a line for the authorised signatory) or plain bills for shops that are not registered for GST. Amount in words in the Indian system (lakh, crore), optional rounding to the rupee, bill numbers that restart each financial year (`INV/2026-27/001`).
- **Repeat items**: an item billed before can be picked from a list while typing; its unit, rate, GST and HSN code fill in from the latest bill that had it. A rate the user typed is never overwritten.
- **UPI QR code** for the balance due on each unpaid bill, when the shop has entered its UPI ID, so the customer can scan and pay.
- **Payments**: record full or part payments by cash, UPI, bank transfer or cheque. **Payment received** at the top of a bill goes straight to the amount, so there is no scrolling past the bill on a phone. Balances and status update straight away.
- **Reminders**: a message in the customer's language whose tone follows how late the payment is (before due date, due today, polite overdue, firm after 15 days). Edit the words, then open WhatsApp or SMS with the text filled in, or copy it. Each reminder is noted on the bill.
- **Print or save as PDF**: the bill prints cleanly on A4.
- **Backup and restore** as a JSON file, and a CSV of unpaid bills for a spreadsheet. Once a shop has real bills, To collect asks for a backup until one is downloaded, and again when the last one is a week old.
- **Three interface languages**: English, हिन्दी and ಕನ್ನಡ.

## Privacy

All data is saved in the browser's local storage on the device. The app makes no network requests of its own; WhatsApp, SMS and UPI open only when the shop owner taps a button. The Worker that serves the files sets a strict Content Security Policy.

Because data lives in one browser, the owner should download a backup now and then (Settings, Backup); the app reminds them. When a bill is saved or a backup downloaded, the app also asks the browser to keep its storage (`navigator.storage.persist()`); the browser decides whether to agree. Safari may clear the data of a website that has not been opened for seven days, so on an iPhone the app suggests adding it to the Home Screen.

Browsers limit storage per site (commonly around 5 MB). In a unit test in this repository (`tests/unit/capacity.test.ts`), a shop with 300 customers and 3,000 GST bills of two items each, every item with an HSN code and half the bills part paid, took 2.33 MB. If storage fills up, the app shows a warning and asks for a backup instead of failing silently.

## Run it locally

Needs Node.js 22.12 or newer (the test runner requires it).

```bash
npm install
npm run dev
```

Open the address Vite prints (usually http://localhost:5173). Use "Try with sample data" to explore without typing anything.

No API keys or environment variables are needed. `.env.example` is empty on purpose.

## Checks

```bash
npm run check
```

`npm run check` runs, in order: TypeScript (`npm run typecheck`), ESLint plus a house style text check (`npm run lint`), unit tests (`npm test`), the production build (`npm run build`) and the browser tests (`npm run test:e2e`).

The browser tests use Playwright with Chromium at 1280px and 375px wide. They cover every main flow, offline use, printing, damaged storage, a full storage, two tabs open at once, and an axe accessibility scan (WCAG 2.2 AA rules) of every screen in all three languages. If Chromium is not installed yet, run `npx playwright install chromium` once.

Other scripts: `npm run screenshots` regenerates the README images from the sample data, and `npm run icons` redraws the PNG app icons from `public/icon.svg`.

## Deploy to Cloudflare Workers

The app is static files plus a small Worker (`worker/index.ts`) that adds security headers and cache rules.

```bash
npm run build
npx wrangler deploy
```

`wrangler.jsonc` holds the configuration. The first deploy asks you to log in to Cloudflare. To check the configuration without deploying or logging in, run `npx wrangler deploy --dry-run`; to try the Worker locally, `npx wrangler dev`.

## Project layout

```
src/domain/    money in paise, GST, invoice totals, dates, reminders, validation (no UI)
src/i18n/      English, Hindi and Kannada text; TypeScript checks every language has every string
src/store/     the data store: saves every change, survives damaged data, syncs between tabs
src/ui/        Preact screens and components
worker/        Cloudflare Worker that serves the build with security headers
scripts/       service worker template, icon and screenshot generators, text check
tests/unit/    Vitest unit tests
e2e/           Playwright browser tests
```

Money is held as whole paise and tax maths uses `BigInt`, so totals never drift by a paisa. GSTINs are checked with the standard GSTIN check character algorithm, so most typing mistakes are caught.

## Adding a language

1. Copy `src/i18n/en.ts` to a new file (for example `ta.ts`) and translate every string. TypeScript reports any string that is missing.
2. Add the language code to `LANGUAGES` in `src/domain/types.ts` and to `MESSAGES` in `src/i18n/index.ts`.
3. Run `npm run check`.

## Credits and licences

- [Preact](https://preactjs.com/) (MIT) for the interface.
- [uqr](https://github.com/unjs/uqr) (MIT) for QR codes; it is based on the QR Code generator by Project Nayuki (MIT).
- Development only: TypeScript, Vite, Vitest, Playwright, ESLint, typescript-eslint and Cloudflare Workers types (MIT or Apache 2.0), and axe-core (MPL 2.0) for accessibility tests. None of these ship in the app.

Bahi itself is released under the MIT licence (see `LICENSE`).
