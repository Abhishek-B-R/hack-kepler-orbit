import type { AppData, Business, Customer, Invoice, LineItem } from '../../src/domain/types';

export const business: Business = {
  name: 'Test Shop',
  address: 'Bengaluru',
  phone: '9845012345',
  gstin: '27AAPFU0939F1ZV',
  stateCode: '27',
  upiId: 'shop@okaxis',
  invoicePrefix: 'INV',
  paymentTermDays: 15,
  roundTotals: true,
};

export const customer: Customer = {
  id: 'c1',
  name: 'Ravi',
  phone: '9876543210',
  address: '',
  gstin: '',
  stateCode: '27',
  language: 'kn',
  createdAt: '2026-12-01T00:00:00.000Z',
};

export const item: LineItem = { id: 'l1', description: 'Rice', quantityMilli: 10_000, unit: 'kg', unitPricePaise: 5000, gstRateBp: 500, hsn: '1006' };

export function invoice(overrides: Partial<Invoice> = {}): Invoice {
  return {
    id: 'i1',
    number: 'INV/2026-27/001',
    customerId: 'c1',
    taxMode: 'intra',
    placeOfSupply: '27',
    roundTotals: true,
    sellerGstin: '27AAPFU0939F1ZV',
    issueDate: '2026-12-01',
    dueDate: '2026-12-16',
    items: [item],
    notes: '',
    payments: [],
    reminders: [],
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    ...overrides,
  };
}

/** Rs 500 taxable plus 5% GST: Rs 525 total. */
export const INVOICE_TOTAL = 52_500;

export function data(overrides: Partial<AppData> = {}): AppData {
  return { version: 1, business, language: 'en', customers: [customer], invoices: [invoice()], sample: false, lastBackup: null, ...overrides };
}
