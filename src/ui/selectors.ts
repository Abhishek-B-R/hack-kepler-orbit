import { daysOverdue, paidPaise, paymentStatus, totalsFor, type InvoiceStatus, type InvoiceTotals } from '../domain/invoice';
import { daysBetween, type IsoDate } from '../domain/dates';
import type { AppData, Customer, Invoice } from '../domain/types';

export interface BillSummary {
  invoice: Invoice;
  customer: Customer;
  totals: InvoiceTotals;
  paid: number;
  balance: number;
  status: InvoiceStatus;
}

const cache = new WeakMap<AppData, BillSummary[]>();

/** Every bill with its customer and money figures. Cached per data snapshot. */
export function billSummaries(data: AppData): BillSummary[] {
  const hit = cache.get(data);
  if (hit) return hit;
  const business = data.business;
  const customers = new Map(data.customers.map((c) => [c.id, c]));
  const result: BillSummary[] = [];
  if (business) {
    for (const invoice of data.invoices) {
      const customer = customers.get(invoice.customerId);
      if (!customer) continue;
      const totals = totalsFor(invoice);
      const paid = paidPaise(invoice);
      result.push({ invoice, customer, totals, paid, balance: totals.grandTotalPaise - paid, status: paymentStatus(totals.grandTotalPaise, paid) });
    }
  }
  cache.set(data, result);
  return result;
}

export function findBill(data: AppData, id: string): BillSummary | undefined {
  return billSummaries(data).find((b) => b.invoice.id === id);
}

/** Unpaid bills, most overdue first, then by nearest due date. */
export function openBills(data: AppData, today: IsoDate): (BillSummary & { daysOverdue: number })[] {
  return billSummaries(data)
    .filter((b) => b.status !== 'paid')
    .map((b) => ({ ...b, daysOverdue: daysOverdue(b.invoice.dueDate, today) }))
    .sort((a, b) => b.daysOverdue - a.daysOverdue || b.balance - a.balance || a.invoice.number.localeCompare(b.invoice.number));
}

export function collectedInMonth(data: AppData, today: IsoDate): number {
  const month = today.slice(0, 7);
  return data.invoices.reduce((sum, inv) => sum + inv.payments.filter((p) => p.date.slice(0, 7) === month).reduce((s, p) => s + p.amountPaise, 0), 0);
}

export function lastReminder(invoice: Invoice): IsoDate | null {
  return invoice.reminders.reduce<IsoDate | null>((latest, r) => (latest === null || r.date > latest ? r.date : latest), null);
}

/** Days after the last backup when the app starts asking for a new one. */
export const BACKUP_EVERY_DAYS = 7;

export type BackupNudge = { kind: 'never' } | { kind: 'old'; days: number } | null;

/**
 * Whether to ask the shop owner for a backup: only for real data that holds at
 * least one bill, and only when there has been no backup for a week.
 */
export function backupNudge(data: AppData, today: IsoDate): BackupNudge {
  if (data.sample || data.invoices.length === 0) return null;
  if (data.lastBackup === null) return { kind: 'never' };
  const days = daysBetween(data.lastBackup, today);
  return days >= BACKUP_EVERY_DAYS ? { kind: 'old', days } : null;
}
