import type { IsoDate } from '../domain/dates';
import { exceedsMaximum, paidPaise, taxBasis, totalsFor } from '../domain/invoice';
import type { AppData, Business, Customer, Invoice, Language, Payment, ReminderLog } from '../domain/types';
import { emptyData } from '../domain/types';
import { LIMITS } from '../domain/validate';

export type Action =
  | { type: 'setLanguage'; language: Language }
  | { type: 'saveBusiness'; business: Business }
  | { type: 'saveCustomer'; customer: Customer }
  | { type: 'deleteCustomer'; customerId: string }
  | { type: 'saveInvoice'; invoice: Invoice }
  | { type: 'deleteInvoice'; invoiceId: string }
  | { type: 'addPayment'; invoiceId: string; payment: Payment }
  | { type: 'removePayment'; invoiceId: string; paymentId: string }
  | { type: 'logReminder'; invoiceId: string; reminder: ReminderLog }
  | { type: 'markBackedUp'; date: IsoDate }
  | { type: 'replaceAll'; data: AppData }
  | { type: 'deleteAll' };

export type ReduceError =
  | 'notFound'
  | 'noBusiness'
  | 'customerHasInvoices'
  | 'duplicatePhone'
  | 'duplicateNumber'
  | 'totalBelowPaid'
  | 'paymentTooLarge'
  | 'alreadyPaid'
  | 'limitReached'
  | 'tooLarge';

export type ReduceResult = { ok: true; data: AppData } | { ok: false; error: ReduceError };

const ok = (data: AppData): ReduceResult => ({ ok: true, data });
const fail = (error: ReduceError): ReduceResult => ({ ok: false, error });

function upsert<T extends { id: string }>(list: readonly T[], item: T): T[] {
  const index = list.findIndex((x) => x.id === item.id);
  if (index < 0) return [...list, item];
  const copy = [...list];
  copy[index] = item;
  return copy;
}

export function balanceOf(invoice: Invoice): number {
  return totalsFor(invoice).grandTotalPaise - paidPaise(invoice);
}

function withInvoice(data: AppData, invoiceId: string, change: (invoice: Invoice) => Invoice | ReduceError): ReduceResult {
  const invoice = data.invoices.find((inv) => inv.id === invoiceId);
  if (!invoice) return fail('notFound');
  const next = change(invoice);
  if (typeof next === 'string') return fail(next);
  return ok({ ...data, invoices: upsert(data.invoices, next) });
}

/** Applies one change to the data. Pure: never mutates its input. */
export function reduce(data: AppData, action: Action): ReduceResult {
  switch (action.type) {
    case 'setLanguage':
      return ok({ ...data, language: action.language });

    case 'saveBusiness':
      return ok({ ...data, business: action.business });

    case 'saveCustomer': {
      const { customer } = action;
      if (customer.phone !== '' && data.customers.some((c) => c.id !== customer.id && c.phone === customer.phone)) {
        return fail('duplicatePhone');
      }
      const isNew = !data.customers.some((c) => c.id === customer.id);
      if (isNew && data.customers.length >= LIMITS.customers) return fail('limitReached');
      return ok({ ...data, customers: upsert(data.customers, customer) });
    }

    case 'deleteCustomer': {
      if (!data.customers.some((c) => c.id === action.customerId)) return fail('notFound');
      if (data.invoices.some((inv) => inv.customerId === action.customerId)) return fail('customerHasInvoices');
      return ok({ ...data, customers: data.customers.filter((c) => c.id !== action.customerId) });
    }

    case 'saveInvoice': {
      if (!data.business) return fail('noBusiness');
      const customer = data.customers.find((c) => c.id === action.invoice.customerId);
      if (!customer) return fail('notFound');
      // The tax basis always comes from the current settings at save time.
      const invoice: Invoice = { ...action.invoice, ...taxBasis(data.business, customer) };
      if (data.invoices.some((inv) => inv.id !== invoice.id && inv.number === invoice.number)) return fail('duplicateNumber');
      const isNew = !data.invoices.some((inv) => inv.id === invoice.id);
      if (isNew && data.invoices.length >= LIMITS.invoices) return fail('limitReached');
      const totals = totalsFor(invoice);
      if (exceedsMaximum(totals)) return fail('tooLarge');
      if (totals.grandTotalPaise < paidPaise(invoice)) return fail('totalBelowPaid');
      return ok({ ...data, invoices: upsert(data.invoices, invoice) });
    }

    case 'deleteInvoice': {
      if (!data.invoices.some((inv) => inv.id === action.invoiceId)) return fail('notFound');
      return ok({ ...data, invoices: data.invoices.filter((inv) => inv.id !== action.invoiceId) });
    }

    case 'addPayment':
      return withInvoice(data, action.invoiceId, (invoice) => {
        const balance = balanceOf(invoice);
        if (balance <= 0) return 'alreadyPaid';
        if (action.payment.amountPaise > balance) return 'paymentTooLarge';
        if (invoice.payments.length >= LIMITS.payments) return 'limitReached';
        return { ...invoice, payments: [...invoice.payments, action.payment] };
      });

    case 'removePayment':
      return withInvoice(data, action.invoiceId, (invoice) => {
        if (!invoice.payments.some((p) => p.id === action.paymentId)) return 'notFound';
        return { ...invoice, payments: invoice.payments.filter((p) => p.id !== action.paymentId) };
      });

    case 'logReminder':
      // Keep only the most recent entries so the log stays within the stored limit.
      return withInvoice(data, action.invoiceId, (invoice) => ({
        ...invoice,
        reminders: [...invoice.reminders, action.reminder].slice(-LIMITS.reminders),
      }));

    case 'markBackedUp':
      return ok({ ...data, lastBackup: action.date });

    case 'replaceAll':
      return ok(action.data);

    case 'deleteAll':
      return ok(emptyData(data.language));
  }
}
