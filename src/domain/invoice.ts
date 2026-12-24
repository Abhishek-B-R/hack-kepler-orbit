import { daysBetween, financialYear, type IsoDate } from './dates';
import type { GstRateBp, StateCode } from './gst';
import { MAX_PAISE, roundDiv, type Paise } from './money';
import type { Business, Customer, Invoice, LineItem, TaxMode } from './types';

export type { TaxMode } from './types';

export const MAX_QUANTITY_MILLI = 1_000_000_000; // 10 lakh units
export const MAX_ITEMS = 100;

/** No GST for an unregistered shop; CGST plus SGST within a state; IGST across states. */
export function taxMode(business: Pick<Business, 'gstin' | 'stateCode'>, placeOfSupply: StateCode): TaxMode {
  if (business.gstin === '') return 'none';
  return business.stateCode === placeOfSupply ? 'intra' : 'inter';
}

export interface LineTotals {
  taxablePaise: Paise;
  cgstPaise: Paise;
  sgstPaise: Paise;
  igstPaise: Paise;
  totalPaise: Paise;
}

/** Amount of one line: quantity times price, rounded to the paisa. */
export function lineAmount(item: Pick<LineItem, 'quantityMilli' | 'unitPricePaise'>): Paise {
  return Number(roundDiv(BigInt(item.quantityMilli) * BigInt(item.unitPricePaise), 1000n));
}

export function lineTotals(item: Pick<LineItem, 'quantityMilli' | 'unitPricePaise' | 'gstRateBp'>, mode: TaxMode): LineTotals {
  const taxable = lineAmount(item);
  const big = BigInt(taxable) * BigInt(item.gstRateBp);
  let cgst = 0;
  let sgst = 0;
  let igst = 0;
  if (mode === 'intra') {
    // Each half is rounded separately, the way the two taxes are reported.
    cgst = Number(roundDiv(big, 20_000n));
    sgst = cgst;
  } else if (mode === 'inter') {
    igst = Number(roundDiv(big, 10_000n));
  }
  return { taxablePaise: taxable, cgstPaise: cgst, sgstPaise: sgst, igstPaise: igst, totalPaise: taxable + cgst + sgst + igst };
}

export interface RateBreakup {
  rateBp: number;
  taxablePaise: Paise;
  cgstPaise: Paise;
  sgstPaise: Paise;
  igstPaise: Paise;
}

export interface InvoiceTotals {
  mode: TaxMode;
  lines: LineTotals[];
  /** Tax summary grouped by rate, highest rate first. Empty when mode is none. */
  byRate: RateBreakup[];
  taxablePaise: Paise;
  cgstPaise: Paise;
  sgstPaise: Paise;
  igstPaise: Paise;
  /** Total before rounding to the rupee. */
  exactTotalPaise: Paise;
  /** Rounding adjustment, between -50 and +50 paise. */
  roundOffPaise: Paise;
  grandTotalPaise: Paise;
}

export function invoiceTotals(items: readonly LineItem[], mode: TaxMode, roundTotals: boolean): InvoiceTotals {
  const lines = items.map((item) => lineTotals(item, mode));
  const sum = (pick: (l: LineTotals) => number): number => lines.reduce((acc, l) => acc + pick(l), 0);
  const taxable = sum((l) => l.taxablePaise);
  const cgst = sum((l) => l.cgstPaise);
  const sgst = sum((l) => l.sgstPaise);
  const igst = sum((l) => l.igstPaise);
  const exact = taxable + cgst + sgst + igst;
  const grand = roundTotals ? Number(roundDiv(BigInt(exact), 100n)) * 100 : exact;

  const groups = new Map<number, RateBreakup>();
  if (mode !== 'none') {
    items.forEach((item, index) => {
      const line = lines[index];
      if (!line) return;
      const group = groups.get(item.gstRateBp) ?? { rateBp: item.gstRateBp, taxablePaise: 0, cgstPaise: 0, sgstPaise: 0, igstPaise: 0 };
      group.taxablePaise += line.taxablePaise;
      group.cgstPaise += line.cgstPaise;
      group.sgstPaise += line.sgstPaise;
      group.igstPaise += line.igstPaise;
      groups.set(item.gstRateBp, group);
    });
  }

  return {
    mode,
    lines,
    byRate: [...groups.values()].sort((a, b) => b.rateBp - a.rateBp),
    taxablePaise: taxable,
    cgstPaise: cgst,
    sgstPaise: sgst,
    igstPaise: igst,
    exactTotalPaise: exact,
    roundOffPaise: grand - exact,
    grandTotalPaise: grand,
  };
}

/**
 * True when any amount on the bill is above the app maximum. Line amounts can
 * individually exceed it (quantity times rate), so every figure is checked.
 */
export function exceedsMaximum(totals: InvoiceTotals): boolean {
  return totals.grandTotalPaise > MAX_PAISE || totals.lines.some((l) => l.totalPaise > MAX_PAISE);
}

export type TaxBasis = Pick<Invoice, 'taxMode' | 'placeOfSupply' | 'roundTotals' | 'sellerGstin'>;

/** Tax basis for a bill from the current shop settings and customer. */
export function taxBasis(business: Business, customer: Pick<Customer, 'stateCode'>): TaxBasis {
  const mode = taxMode(business, customer.stateCode);
  return { taxMode: mode, placeOfSupply: customer.stateCode, roundTotals: business.roundTotals, sellerGstin: mode === 'none' ? '' : business.gstin };
}

/** Totals of a saved bill, from its own stored tax basis. */
export function totalsFor(invoice: Pick<Invoice, 'items' | 'taxMode' | 'roundTotals'>): InvoiceTotals {
  return invoiceTotals(invoice.items, invoice.taxMode, invoice.roundTotals);
}

export function paidPaise(invoice: Pick<Invoice, 'payments'>): Paise {
  return invoice.payments.reduce((acc, p) => acc + p.amountPaise, 0);
}

export type InvoiceStatus = 'paid' | 'partial' | 'unpaid';

export function paymentStatus(grandTotalPaise: Paise, paid: Paise): InvoiceStatus {
  if (paid >= grandTotalPaise) return 'paid';
  return paid > 0 ? 'partial' : 'unpaid';
}

/** Days past the due date; zero or negative when not yet overdue. */
export function daysOverdue(dueDate: IsoDate, today: IsoDate): number {
  return daysBetween(dueDate, today);
}

const NUMBER_PATTERN = /^(.*)\/(\d{4}-\d{2})\/(\d+)$/u;

/**
 * Next number in the series PREFIX/FY/NNN, for example "INV/2026-27/004".
 * The counter restarts every financial year and never reuses a number.
 */
export function nextInvoiceNumber(prefix: string, issueDate: IsoDate, existingNumbers: readonly string[]): string {
  const fy = financialYear(issueDate);
  let highest = 0;
  for (const number of existingNumbers) {
    const match = NUMBER_PATTERN.exec(number);
    if (match?.[1] === prefix && match[2] === fy) highest = Math.max(highest, Number(match[3]));
  }
  return `${prefix}/${fy}/${String(highest + 1).padStart(3, '0')}`;
}

/** Quantity in thousandths from user text such as "2" or "1.25". */
export function parseQuantity(input: string): number | null {
  const match = /^(\d{1,7})(?:\.(\d{0,3}))?$/u.exec(input.trim());
  if (!match) return null;
  const value = Number(match[1]) * 1000 + Number((match[2] ?? '').padEnd(3, '0'));
  if (value <= 0 || value > MAX_QUANTITY_MILLI) return null;
  return value;
}

export function formatQuantity(milli: number): string {
  const whole = Math.trunc(milli / 1000);
  const fraction = String(milli % 1000).padStart(3, '0').replace(/0+$/u, '');
  return fraction ? `${whole}.${fraction}` : String(whole);
}

/** An item the shop has billed before, with the details from its latest bill. */
export interface KnownItem {
  description: string;
  unit: string;
  unitPricePaise: Paise;
  /** Null when the latest bill was a plain bill, which records no GST rate. */
  gstRateBp: GstRateBp | null;
  /** HSN or SAC code from the latest bill, or empty. */
  hsn: string;
}

/** Most items shown in the suggestion list, so it stays quick on a phone. Typing any older item still fills it in. */
export const MAX_SUGGESTED_ITEMS = 300;

/** Compares item names ignoring case and repeated spaces: "Toor  Dal" is "toor dal". */
export function itemKey(description: string): string {
  return description.trim().replace(/\s+/gu, ' ').toLocaleLowerCase('en-IN');
}

/**
 * Items sold before, one per name, newest bill first, so a repeat item can be
 * picked instead of typed. Each entry keeps the unit, rate, GST rate and HSN
 * code from the most recent bill that has it.
 */
export function knownItems(invoices: readonly Pick<Invoice, 'issueDate' | 'updatedAt' | 'taxMode' | 'items'>[], limit = Number.POSITIVE_INFINITY): KnownItem[] {
  const newestFirst = [...invoices].sort((a, b) => (a.issueDate === b.issueDate ? b.updatedAt.localeCompare(a.updatedAt) : b.issueDate.localeCompare(a.issueDate)));
  const seen = new Set<string>();
  const result: KnownItem[] = [];
  for (const invoice of newestFirst) {
    for (const item of invoice.items) {
      const key = itemKey(item.description);
      if (key === '' || seen.has(key)) continue;
      seen.add(key);
      result.push({
        description: item.description.trim(),
        unit: item.unit,
        unitPricePaise: item.unitPricePaise,
        gstRateBp: invoice.taxMode === 'none' ? null : item.gstRateBp,
        hsn: item.hsn,
      });
      if (result.length >= limit) return result;
    }
  }
  return result;
}
