import type { IsoDate } from './dates';
import type { GstRateBp, StateCode } from './gst';
import type { Paise } from './money';

export const LANGUAGES = ['en', 'hi', 'kn'] as const;
export type Language = (typeof LANGUAGES)[number];

export function isLanguage(value: unknown): value is Language {
  return typeof value === 'string' && (LANGUAGES as readonly string[]).includes(value);
}

export interface Business {
  name: string;
  address: string;
  /** Ten digit Indian mobile number, digits only. Empty when not given. */
  phone: string;
  /** Validated GSTIN, or empty for a shop that is not registered for GST. */
  gstin: string;
  stateCode: StateCode;
  /** UPI ID such as "shopname@okaxis", or empty. */
  upiId: string;
  invoicePrefix: string;
  /** Default payment term in days for new invoices. */
  paymentTermDays: number;
  roundTotals: boolean;
}

export interface Customer {
  id: string;
  name: string;
  phone: string;
  address: string;
  gstin: string;
  stateCode: StateCode;
  language: Language;
  createdAt: string;
}

export interface LineItem {
  id: string;
  description: string;
  /** Quantity in thousandths, so 1.5 kg is 1500. */
  quantityMilli: number;
  unit: string;
  unitPricePaise: Paise;
  gstRateBp: GstRateBp;
  /** HSN or SAC code (4, 6 or 8 digits) for a GST bill, or empty. */
  hsn: string;
}

export const PAYMENT_MODES = ['cash', 'upi', 'bank', 'cheque', 'other'] as const;
export type PaymentMode = (typeof PAYMENT_MODES)[number];

export interface Payment {
  id: string;
  date: IsoDate;
  amountPaise: Paise;
  mode: PaymentMode;
  note: string;
}

export const REMINDER_TONES = ['upcoming', 'dueToday', 'overdue', 'firm'] as const;
export type ReminderTone = (typeof REMINDER_TONES)[number];

export const REMINDER_CHANNELS = ['whatsapp', 'sms', 'copy'] as const;
export type ReminderChannel = (typeof REMINDER_CHANNELS)[number];

export interface ReminderLog {
  id: string;
  date: IsoDate;
  tone: ReminderTone;
  channel: ReminderChannel;
  language: Language;
}

export const TAX_MODES = ['none', 'intra', 'inter'] as const;
/** No GST; CGST plus SGST within a state; IGST across states. */
export type TaxMode = (typeof TAX_MODES)[number];

export interface Invoice {
  id: string;
  number: string;
  customerId: string;
  /**
   * Tax basis fixed when the bill is saved, so later changes to the shop's
   * GSTIN, the customer's state or the rounding setting never rewrite an
   * issued bill. Editing the bill recalculates them.
   */
  taxMode: TaxMode;
  placeOfSupply: StateCode;
  roundTotals: boolean;
  /** Shop GSTIN printed on this bill; empty for a plain bill. */
  sellerGstin: string;
  issueDate: IsoDate;
  dueDate: IsoDate;
  items: LineItem[];
  notes: string;
  payments: Payment[];
  reminders: ReminderLog[];
  createdAt: string;
  updatedAt: string;
}

export interface AppData {
  version: 1;
  /** Null until the shop owner fills in the shop details. */
  business: Business | null;
  /** Interface language chosen by the shop owner. */
  language: Language;
  customers: Customer[];
  invoices: Invoice[];
  /** True while the made-up sample data is loaded, so the app can label it. */
  sample: boolean;
  /**
   * Date of the last backup downloaded or restored on this device, or null if
   * there has been none. Missing in backups made before this field existed.
   */
  lastBackup: IsoDate | null;
}

export function emptyData(language: Language = 'en'): AppData {
  return { version: 1, business: null, language, customers: [], invoices: [], sample: false, lastBackup: null };
}
