import { normaliseMobile, normaliseUpiId } from './contact';
import { isIsoDate } from './dates';
import { checkGstin, isGstRateBp, isStateCode, normaliseHsn } from './gst';
import { MAX_ITEMS, MAX_QUANTITY_MILLI } from './invoice';
import { isPaise } from './money';
import {
  isLanguage,
  PAYMENT_MODES,
  TAX_MODES,
  REMINDER_CHANNELS,
  REMINDER_TONES,
  type AppData,
  type Business,
  type Customer,
  type Invoice,
  type LineItem,
  type Payment,
  type ReminderLog,
} from './types';

/** Maximum text lengths, shared by forms (maxLength) and data validation. */
export const LIMITS = {
  name: 120,
  address: 300,
  description: 200,
  unit: 20,
  notes: 1000,
  paymentNote: 200,
  invoiceNumber: 40,
  prefix: 10,
  id: 64,
  customers: 5000,
  invoices: 20000,
  payments: 200,
  reminders: 500,
} as const;

export const PREFIX_PATTERN = /^[A-Za-z0-9-]{1,10}$/u;

/** Record ids: the same characters the router accepts in a link. */
export const ID_PATTERN = /^[A-Za-z0-9-]{1,64}$/u;

class InvalidData extends Error {
  constructor(readonly path: string) {
    super(`invalid data at ${path}`);
    this.name = 'InvalidData';
  }
}

type Obj = Record<string, unknown>;

function obj(value: unknown, path: string): Obj {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new InvalidData(path);
  return value as Obj;
}

function arr(value: unknown, path: string, max: number): unknown[] {
  if (!Array.isArray(value) || value.length > max) throw new InvalidData(path);
  return value;
}

function str(o: Obj, key: string, path: string, max: number, allowEmpty = true): string {
  const value = o[key];
  if (typeof value !== 'string' || value.length > max || (!allowEmpty && value.trim() === '')) throw new InvalidData(`${path}.${key}`);
  return value;
}

function id(o: Obj, key: string, path: string): string {
  const value = o[key];
  if (typeof value !== 'string' || !ID_PATTERN.test(value)) throw new InvalidData(`${path}.${key}`);
  return value;
}

/** Empty, or a mobile number already in the normalised ten digit form. */
function mobile(o: Obj, key: string, path: string): string {
  const value = str(o, key, path, 10);
  if (value !== '' && normaliseMobile(value) !== value) throw new InvalidData(`${path}.${key}`);
  return value;
}

/** Empty, or a valid upper case GSTIN; returns its state code when present. */
function gstin(o: Obj, key: string, path: string): { value: string; stateCode: string | null } {
  const value = str(o, key, path, 15);
  if (value === '') return { value, stateCode: null };
  const result = checkGstin(value);
  if (!result.ok || result.gstin !== value) throw new InvalidData(`${path}.${key}`);
  return { value, stateCode: result.stateCode };
}

function check<T>(value: unknown, guard: (v: unknown) => v is T, path: string): T {
  if (!guard(value)) throw new InvalidData(path);
  return value;
}

function oneOf<T extends string>(value: unknown, options: readonly T[], path: string): T {
  if (typeof value !== 'string' || !(options as readonly string[]).includes(value)) throw new InvalidData(path);
  return value as T;
}

function intInRange(value: unknown, min: number, max: number, path: string): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < min || value > max) throw new InvalidData(path);
  return value;
}

function bool(value: unknown, path: string): boolean {
  if (typeof value !== 'boolean') throw new InvalidData(path);
  return value;
}

function parseBusiness(value: unknown, path: string): Business {
  const o = obj(value, path);
  const prefix = str(o, 'invoicePrefix', path, LIMITS.prefix);
  if (!PREFIX_PATTERN.test(prefix)) throw new InvalidData(`${path}.invoicePrefix`);
  const stateCode = check(o.stateCode, isStateCode, `${path}.stateCode`);
  const tax = gstin(o, 'gstin', path);
  if (tax.stateCode !== null && tax.stateCode !== stateCode) throw new InvalidData(`${path}.gstin`);
  const upiId = str(o, 'upiId', path, 320);
  if (upiId !== '' && normaliseUpiId(upiId) !== upiId) throw new InvalidData(`${path}.upiId`);
  return {
    name: str(o, 'name', path, LIMITS.name, false),
    address: str(o, 'address', path, LIMITS.address),
    phone: mobile(o, 'phone', path),
    gstin: tax.value,
    stateCode,
    upiId,
    invoicePrefix: prefix,
    paymentTermDays: intInRange(o.paymentTermDays, 0, 365, `${path}.paymentTermDays`),
    roundTotals: bool(o.roundTotals, `${path}.roundTotals`),
  };
}

function parseCustomer(value: unknown, path: string): Customer {
  const o = obj(value, path);
  return {
    id: id(o, 'id', path),
    name: str(o, 'name', path, LIMITS.name, false),
    phone: mobile(o, 'phone', path),
    address: str(o, 'address', path, LIMITS.address),
    gstin: gstin(o, 'gstin', path).value,
    stateCode: check(o.stateCode, isStateCode, `${path}.stateCode`),
    language: check(o.language, isLanguage, `${path}.language`),
    createdAt: str(o, 'createdAt', path, 40),
  };
}

function parseItem(value: unknown, path: string): LineItem {
  const o = obj(value, path);
  return {
    id: id(o, 'id', path),
    description: str(o, 'description', path, LIMITS.description, false),
    quantityMilli: intInRange(o.quantityMilli, 1, MAX_QUANTITY_MILLI, `${path}.quantityMilli`),
    unit: str(o, 'unit', path, LIMITS.unit),
    unitPricePaise: check(o.unitPricePaise, isPaise, `${path}.unitPricePaise`),
    gstRateBp: check(o.gstRateBp, isGstRateBp, `${path}.gstRateBp`),
    hsn: hsn(o, path),
  };
}

/** Empty or a normalised HSN or SAC code. Missing in data saved before the field existed. */
function hsn(o: Obj, path: string): string {
  if (o.hsn === undefined) return '';
  const value = str(o, 'hsn', path, 8);
  if (normaliseHsn(value) !== value) throw new InvalidData(`${path}.hsn`);
  return value;
}

function parsePayment(value: unknown, path: string): Payment {
  const o = obj(value, path);
  const amount = check(o.amountPaise, isPaise, `${path}.amountPaise`);
  if (amount === 0) throw new InvalidData(`${path}.amountPaise`);
  return {
    id: id(o, 'id', path),
    date: check(o.date, isIsoDate, `${path}.date`),
    amountPaise: amount,
    mode: oneOf(o.mode, PAYMENT_MODES, `${path}.mode`),
    note: str(o, 'note', path, LIMITS.paymentNote),
  };
}

function parseReminder(value: unknown, path: string): ReminderLog {
  const o = obj(value, path);
  return {
    id: id(o, 'id', path),
    date: check(o.date, isIsoDate, `${path}.date`),
    tone: oneOf(o.tone, REMINDER_TONES, `${path}.tone`),
    channel: oneOf(o.channel, REMINDER_CHANNELS, `${path}.channel`),
    language: check(o.language, isLanguage, `${path}.language`),
  };
}

function parseInvoice(value: unknown, path: string): Invoice {
  const o = obj(value, path);
  const issueDate = check(o.issueDate, isIsoDate, `${path}.issueDate`);
  const dueDate = check(o.dueDate, isIsoDate, `${path}.dueDate`);
  if (dueDate < issueDate) throw new InvalidData(`${path}.dueDate`);
  const items = arr(o.items, `${path}.items`, MAX_ITEMS).map((v, i) => parseItem(v, `${path}.items[${i}]`));
  if (items.length === 0) throw new InvalidData(`${path}.items`);
  return {
    id: id(o, 'id', path),
    number: str(o, 'number', path, LIMITS.invoiceNumber, false),
    customerId: id(o, 'customerId', path),
    taxMode: oneOf(o.taxMode, TAX_MODES, `${path}.taxMode`),
    placeOfSupply: check(o.placeOfSupply, isStateCode, `${path}.placeOfSupply`),
    roundTotals: bool(o.roundTotals, `${path}.roundTotals`),
    sellerGstin: gstin(o, 'sellerGstin', path).value,
    issueDate,
    dueDate,
    items,
    notes: str(o, 'notes', path, LIMITS.notes),
    payments: arr(o.payments, `${path}.payments`, LIMITS.payments).map((v, i) => parsePayment(v, `${path}.payments[${i}]`)),
    reminders: arr(o.reminders, `${path}.reminders`, LIMITS.reminders).map((v, i) => parseReminder(v, `${path}.reminders[${i}]`)),
    createdAt: str(o, 'createdAt', path, 40),
    updatedAt: str(o, 'updatedAt', path, 40),
  };
}

function assertUnique(values: readonly string[], path: string): void {
  if (new Set(values).size !== values.length) throw new InvalidData(path);
}

export type ParseDataResult = { ok: true; data: AppData } | { ok: false; path: string };

/**
 * Validates data from storage or a backup file. Rejects the whole document on
 * the first problem rather than keeping a partly valid copy.
 */
export function parseAppData(value: unknown): ParseDataResult {
  try {
    const o = obj(value, '$');
    if (o.version !== 1) throw new InvalidData('$.version');
    const customers = arr(o.customers, '$.customers', LIMITS.customers).map((v, i) => parseCustomer(v, `$.customers[${i}]`));
    const invoices = arr(o.invoices, '$.invoices', LIMITS.invoices).map((v, i) => parseInvoice(v, `$.invoices[${i}]`));
    assertUnique(customers.map((c) => c.id), '$.customers');
    assertUnique(invoices.map((inv) => inv.id), '$.invoices');
    assertUnique(invoices.map((inv) => inv.number), '$.invoices');
    const business = o.business === null ? null : parseBusiness(o.business, '$.business');
    // Totals are not checked here: they depend on shop settings (GSTIN, rounding)
    // that may change after a bill is paid, and stored data must stay loadable.
    const customerIds = new Set(customers.map((c) => c.id));
    invoices.forEach((inv, i) => {
      if (!customerIds.has(inv.customerId)) throw new InvalidData(`$.invoices[${i}].customerId`);
    });
    if (invoices.length > 0 && !business) throw new InvalidData('$.business');
    const data: AppData = {
      version: 1,
      business,
      language: check(o.language, isLanguage, '$.language'),
      customers,
      invoices,
      sample: bool(o.sample, '$.sample'),
      // Optional so backups made before the field existed still restore.
      lastBackup: o.lastBackup === undefined || o.lastBackup === null ? null : check(o.lastBackup, isIsoDate, '$.lastBackup'),
    };
    return { ok: true, data };
  } catch (error) {
    if (error instanceof InvalidData) return { ok: false, path: error.path };
    throw error;
  }
}
