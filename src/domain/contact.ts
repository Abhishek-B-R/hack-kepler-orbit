import { paiseToPlain, type Paise } from './money';

/**
 * Normalises an Indian mobile number to ten digits.
 * Accepts spaces, dashes, a leading 0, +91 or 91. Returns null when it is not
 * a valid mobile number (ten digits starting with 6, 7, 8 or 9).
 */
export function normaliseMobile(input: string): string | null {
  let digits = input.replace(/[\s\-().]/gu, '');
  if (digits.startsWith('+91')) digits = digits.slice(3);
  else if (digits.length === 12 && digits.startsWith('91')) digits = digits.slice(2);
  else if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1);
  return /^[6-9]\d{9}$/u.test(digits) ? digits : null;
}

/** "98450 12345" for display. */
export function formatMobile(tenDigits: string): string {
  return tenDigits.length === 10 ? `${tenDigits.slice(0, 5)} ${tenDigits.slice(5)}` : tenDigits;
}

/** WhatsApp click-to-chat link. Without a number WhatsApp asks whom to send it to. */
export function whatsappLink(mobile: string, text: string): string {
  const target = mobile === '' ? '' : `91${mobile}`;
  return `https://wa.me/${target}?text=${encodeURIComponent(text)}`;
}

export function smsLink(mobile: string, text: string): string {
  const target = mobile === '' ? '' : `+91${mobile}`;
  return `sms:${target}?body=${encodeURIComponent(text)}`;
}

const UPI_ID = /^[a-z0-9][a-z0-9._-]{1,255}@[a-z][a-z0-9.-]{1,63}$/u;

/** Normalises (trim, lower case) and validates a UPI ID such as "shop@okaxis". */
export function normaliseUpiId(input: string): string | null {
  const value = input.trim().toLowerCase();
  return UPI_ID.test(value) ? value : null;
}

export interface UpiRequest {
  upiId: string;
  payeeName: string;
  amountPaise: Paise;
  note: string;
}

/** UPI payment link (upi://pay) that UPI apps open with the amount filled in. */
export function upiPayLink(request: UpiRequest): string {
  const params: [string, string][] = [
    ['pa', request.upiId],
    ['pn', request.payeeName.slice(0, 50)],
    ['am', paiseToPlain(request.amountPaise)],
    ['cu', 'INR'],
    ['tn', request.note.slice(0, 50)],
  ];
  return `upi://pay?${params.map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&')}`;
}
