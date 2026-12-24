/**
 * Money is always held as an integer number of paise (1 rupee = 100 paise).
 * Floating point rupee values never enter calculations.
 */
export type Paise = number;

/** Largest amount accepted anywhere in the app: Rs 10,00,00,00,000 (100 crore). */
export const MAX_PAISE: Paise = 100_00_00_000 * 100;

export function isPaise(value: unknown): value is Paise {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value <= MAX_PAISE;
}

export type ParseResult<T> = { ok: true; value: T } | { ok: false; error: 'empty' | 'invalid' | 'tooLarge' | 'tooManyDecimals' };

/**
 * Parses user input such as "1,25,000.50", "₹ 499" or "12.5" into paise.
 * Accepts Indian or international digit grouping. Rejects negatives,
 * exponents and more than two decimal places.
 */
export function parseRupees(input: string): ParseResult<Paise> {
  const cleaned = input.trim().replace(/^₹\s*/u, '').replace(/^rs\.?\s*/iu, '').replace(/,/gu, '');
  if (cleaned === '') return { ok: false, error: 'empty' };
  const match = /^(\d+)(?:\.(\d*))?$/u.exec(cleaned);
  if (!match) return { ok: false, error: 'invalid' };
  const whole = match[1] ?? '';
  const fraction = match[2] ?? '';
  if (fraction.length > 2) return { ok: false, error: 'tooManyDecimals' };
  if (whole.replace(/^0+/u, '').length > 12) return { ok: false, error: 'tooLarge' };
  const paise = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  if (!Number.isSafeInteger(paise) || paise > MAX_PAISE) return { ok: false, error: 'tooLarge' };
  return { ok: true, value: paise };
}

const groupFormatter = new Intl.NumberFormat('en-IN', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
  useGrouping: true,
  numberingSystem: 'latn',
});

/** "₹1,25,000.50". Indian digit grouping, always two decimals. */
export function formatRupees(paise: Paise): string {
  const sign = paise < 0 ? '-' : '';
  const abs = Math.abs(paise);
  return `${sign}₹${groupFormatter.format(abs / 100)}`;
}

/** Plain value for input fields and links: "125000.50". */
export function paiseToPlain(paise: Paise): string {
  const sign = paise < 0 ? '-' : '';
  const abs = Math.abs(paise);
  const whole = Math.trunc(abs / 100);
  const fraction = String(abs % 100).padStart(2, '0');
  return `${sign}${whole}.${fraction}`;
}

/** Plain value without trailing ".00" for editable fields: "499" or "12.50". */
export function paiseToInput(paise: Paise): string {
  return paise % 100 === 0 ? String(paise / 100) : paiseToPlain(paise);
}

/**
 * Integer division of a non-negative numerator, rounding half away from zero.
 * Uses BigInt so products of large amounts and rates stay exact.
 */
export function roundDiv(numerator: bigint, denominator: bigint): bigint {
  if (denominator <= 0n) throw new RangeError('denominator must be positive');
  if (numerator < 0n) return -roundDiv(-numerator, denominator);
  return (numerator * 2n + denominator) / (denominator * 2n);
}
