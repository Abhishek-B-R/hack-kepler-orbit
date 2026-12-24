import type { Paise } from './money';

const ONES = [
  '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten',
  'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen',
] as const;
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'] as const;

function belowHundred(n: number): string {
  if (n < 20) return ONES[n] ?? '';
  const ten = TENS[Math.trunc(n / 10)] ?? '';
  const one = ONES[n % 10] ?? '';
  return one ? `${ten}-${one}` : ten;
}

function belowThousand(n: number): string {
  const hundreds = Math.trunc(n / 100);
  const rest = n % 100;
  const parts: string[] = [];
  if (hundreds > 0) parts.push(`${ONES[hundreds] ?? ''} Hundred`);
  if (rest > 0) parts.push(belowHundred(rest));
  return parts.join(' ');
}

/** Whole number in the Indian system: thousand, lakh, crore. */
export function integerToIndianWords(n: number): string {
  if (!Number.isSafeInteger(n) || n < 0) throw new RangeError('expected a non-negative safe integer');
  if (n === 0) return 'Zero';
  const crore = Math.trunc(n / 1_00_00_000);
  const lakh = Math.trunc((n % 1_00_00_000) / 1_00_000);
  const thousand = Math.trunc((n % 1_00_000) / 1000);
  const rest = n % 1000;
  const parts: string[] = [];
  if (crore > 0) parts.push(`${integerToIndianWords(crore)} Crore`);
  if (lakh > 0) parts.push(`${belowHundred(lakh)} Lakh`);
  if (thousand > 0) parts.push(`${belowHundred(thousand)} Thousand`);
  if (rest > 0) parts.push(belowThousand(rest));
  return parts.join(' ');
}

/** "Rupees One Lakh Twenty-Five Thousand and Fifty Paise Only". */
export function amountInWords(paise: Paise): string {
  if (!Number.isSafeInteger(paise) || paise < 0) throw new RangeError('expected non-negative paise');
  const rupees = Math.trunc(paise / 100);
  const fraction = paise % 100;
  const rupeePart = `Rupees ${integerToIndianWords(rupees)}`;
  if (fraction === 0) return `${rupeePart} Only`;
  return `${rupeePart} and ${belowHundred(fraction)} Paise Only`;
}
