/**
 * Calendar dates are stored as "YYYY-MM-DD" strings in the shop's local time.
 * Arithmetic goes through UTC midnight so daylight saving never shifts a day.
 */
export type IsoDate = string;

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/u;
const DAY_MS = 86_400_000;

function parts(date: IsoDate): [number, number, number] | null {
  const match = ISO_DATE.exec(date);
  if (!match) return null;
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

export function isIsoDate(value: unknown): value is IsoDate {
  if (typeof value !== 'string') return false;
  const p = parts(value);
  if (!p) return false;
  const [y, m, d] = p;
  if (y < 2000 || y > 2100) return false;
  const utc = new Date(Date.UTC(y, m - 1, d));
  return utc.getUTCFullYear() === y && utc.getUTCMonth() === m - 1 && utc.getUTCDate() === d;
}

function toUtcMs(date: IsoDate): number {
  const p = parts(date);
  if (!p || !isIsoDate(date)) throw new RangeError(`invalid date: ${date}`);
  return Date.UTC(p[0], p[1] - 1, p[2]);
}

function fromUtcMs(ms: number): IsoDate {
  return new Date(ms).toISOString().slice(0, 10);
}

/** Local calendar date for a moment in time. */
export function toIsoDate(moment: Date): IsoDate {
  const y = String(moment.getFullYear()).padStart(4, '0');
  const m = String(moment.getMonth() + 1).padStart(2, '0');
  const d = String(moment.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDays(date: IsoDate, days: number): IsoDate {
  return fromUtcMs(toUtcMs(date) + days * DAY_MS);
}

/** Whole days from `from` to `to`; positive when `to` is later. */
export function daysBetween(from: IsoDate, to: IsoDate): number {
  return Math.round((toUtcMs(to) - toUtcMs(from)) / DAY_MS);
}

/** Indian financial year label, April to March: 2026-12-24 gives "2026-27". */
export function financialYear(date: IsoDate): string {
  const p = parts(date);
  if (!p) throw new RangeError(`invalid date: ${date}`);
  const startYear = p[1] >= 4 ? p[0] : p[0] - 1;
  return `${startYear}-${String((startYear + 1) % 100).padStart(2, '0')}`;
}

/** Formats a date for display, for example "24 Dec 2026". */
export function formatDate(date: IsoDate, locale: string): string {
  return new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
    numberingSystem: 'latn',
  }).format(new Date(toUtcMs(date)));
}
