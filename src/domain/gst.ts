/** GST state codes as used in the first two digits of a GSTIN. */
export const STATES = [
  { code: '01', name: 'Jammu and Kashmir' },
  { code: '02', name: 'Himachal Pradesh' },
  { code: '03', name: 'Punjab' },
  { code: '04', name: 'Chandigarh' },
  { code: '05', name: 'Uttarakhand' },
  { code: '06', name: 'Haryana' },
  { code: '07', name: 'Delhi' },
  { code: '08', name: 'Rajasthan' },
  { code: '09', name: 'Uttar Pradesh' },
  { code: '10', name: 'Bihar' },
  { code: '11', name: 'Sikkim' },
  { code: '12', name: 'Arunachal Pradesh' },
  { code: '13', name: 'Nagaland' },
  { code: '14', name: 'Manipur' },
  { code: '15', name: 'Mizoram' },
  { code: '16', name: 'Tripura' },
  { code: '17', name: 'Meghalaya' },
  { code: '18', name: 'Assam' },
  { code: '19', name: 'West Bengal' },
  { code: '20', name: 'Jharkhand' },
  { code: '21', name: 'Odisha' },
  { code: '22', name: 'Chhattisgarh' },
  { code: '23', name: 'Madhya Pradesh' },
  { code: '24', name: 'Gujarat' },
  { code: '26', name: 'Dadra and Nagar Haveli and Daman and Diu' },
  { code: '27', name: 'Maharashtra' },
  { code: '29', name: 'Karnataka' },
  { code: '30', name: 'Goa' },
  { code: '31', name: 'Lakshadweep' },
  { code: '32', name: 'Kerala' },
  { code: '33', name: 'Tamil Nadu' },
  { code: '34', name: 'Puducherry' },
  { code: '35', name: 'Andaman and Nicobar Islands' },
  { code: '36', name: 'Telangana' },
  { code: '37', name: 'Andhra Pradesh' },
  { code: '38', name: 'Ladakh' },
  { code: '97', name: 'Other Territory' },
] as const;

export type StateCode = (typeof STATES)[number]['code'];

const STATE_CODES: ReadonlySet<string> = new Set(STATES.map((s) => s.code));

export function isStateCode(value: unknown): value is StateCode {
  return typeof value === 'string' && STATE_CODES.has(value);
}

export function stateName(code: StateCode): string {
  return STATES.find((s) => s.code === code)?.name ?? code;
}

/**
 * GST rates offered in the item rate picker, in basis points (1800 = 18%).
 * The shop owner picks the rate that applies to the item.
 */
export const GST_RATES_BP = [0, 25, 300, 500, 1200, 1800, 2800, 4000] as const;
export type GstRateBp = (typeof GST_RATES_BP)[number];

export function isGstRateBp(value: unknown): value is GstRateBp {
  return typeof value === 'number' && (GST_RATES_BP as readonly number[]).includes(value);
}

export function formatRate(bp: number): string {
  const percent = bp / 100;
  return `${Number.isInteger(percent) ? percent.toFixed(0) : String(percent)}%`;
}

const HSN_PATTERN = /^(?:\d{4}|\d{6}|\d{8})$/u;

/**
 * Normalises an HSN code (goods) or SAC code (services) as printed on a tax
 * invoice: 4, 6 or 8 digits, spaces removed. Returns an empty string for no
 * code and null for anything else.
 */
export function normaliseHsn(input: string): string | null {
  const code = input.replace(/\s+/gu, '');
  if (code === '') return '';
  return HSN_PATTERN.test(code) ? code : null;
}

const GSTIN_PATTERN = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/u;
const GSTIN_ALPHABET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';

/** Check character for the first 14 characters of a GSTIN. */
export function gstinCheckChar(first14: string): string {
  let sum = 0;
  for (let i = 0; i < 14; i += 1) {
    const value = GSTIN_ALPHABET.indexOf(first14.charAt(i));
    if (value < 0) throw new RangeError('invalid GSTIN character');
    const product = value * (i % 2 === 0 ? 1 : 2);
    sum += Math.trunc(product / 36) + (product % 36);
  }
  return GSTIN_ALPHABET.charAt((36 - (sum % 36)) % 36);
}

export type GstinCheck =
  | { ok: true; gstin: string; stateCode: StateCode }
  | { ok: false; error: 'format' | 'state' | 'checksum' };

/** Normalises (trim, upper case) and validates a 15 character GSTIN. */
export function checkGstin(input: string): GstinCheck {
  const gstin = input.trim().toUpperCase();
  if (!GSTIN_PATTERN.test(gstin)) return { ok: false, error: 'format' };
  const stateCode = gstin.slice(0, 2);
  if (!isStateCode(stateCode)) return { ok: false, error: 'state' };
  if (gstinCheckChar(gstin.slice(0, 14)) !== gstin.charAt(14)) return { ok: false, error: 'checksum' };
  return { ok: true, gstin, stateCode };
}
