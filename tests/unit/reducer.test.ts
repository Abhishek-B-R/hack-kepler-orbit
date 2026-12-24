import { describe, expect, it } from 'vitest';
import { balanceOf, reduce } from '../../src/store/reducer';
import { business, customer, data, invoice, INVOICE_TOTAL, item } from './fixtures';

const payment = (amountPaise: number, id = 'p1') => ({ id, date: '2026-12-10', amountPaise, mode: 'upi' as const, note: '' });

describe('reduce', () => {
  it('never mutates its input', () => {
    const before = data();
    const snapshot = JSON.stringify(before);
    reduce(before, { type: 'addPayment', invoiceId: 'i1', payment: payment(100) });
    reduce(before, { type: 'deleteAll' });
    expect(JSON.stringify(before)).toBe(snapshot);
  });

  it('records payments up to the balance and rejects more', () => {
    const first = reduce(data(), { type: 'addPayment', invoiceId: 'i1', payment: payment(50_000) });
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    expect(balanceOf(invoice({ payments: [payment(50_000)] }))).toBe(INVOICE_TOTAL - 50_000);
    expect(reduce(first.data, { type: 'addPayment', invoiceId: 'i1', payment: payment(2501, 'p2') })).toEqual({ ok: false, error: 'paymentTooLarge' });
    const full = reduce(first.data, { type: 'addPayment', invoiceId: 'i1', payment: payment(2500, 'p2') });
    expect(full.ok).toBe(true);
    if (!full.ok) return;
    expect(reduce(full.data, { type: 'addPayment', invoiceId: 'i1', payment: payment(1, 'p3') })).toEqual({ ok: false, error: 'alreadyPaid' });
  });

  it('removes a payment', () => {
    const paid = reduce(data(), { type: 'addPayment', invoiceId: 'i1', payment: payment(100) });
    if (!paid.ok) throw new Error('setup failed');
    const removed = reduce(paid.data, { type: 'removePayment', invoiceId: 'i1', paymentId: 'p1' });
    expect(removed.ok && removed.data.invoices[0]?.payments).toEqual([]);
    expect(reduce(paid.data, { type: 'removePayment', invoiceId: 'i1', paymentId: 'nope' })).toEqual({ ok: false, error: 'notFound' });
  });

  it('rejects duplicate bill numbers and totals below what was paid', () => {
    expect(reduce(data(), { type: 'saveInvoice', invoice: invoice({ id: 'i2' }) })).toEqual({ ok: false, error: 'duplicateNumber' });
    const withPayment = invoice({ payments: [payment(INVOICE_TOTAL)] });
    const cheaper = { ...withPayment, items: [{ ...item, unitPricePaise: 1000 }] };
    expect(reduce(data(), { type: 'saveInvoice', invoice: cheaper })).toEqual({ ok: false, error: 'totalBelowPaid' });
  });

  it('rejects bills above the maximum amount', () => {
    const huge = invoice({ id: 'i2', number: 'X', items: [{ id: 'l', description: 'x', quantityMilli: 1_000_000_000, unit: '', unitPricePaise: 100_000_000, gstRateBp: 0, hsn: '' }] });
    expect(reduce(data(), { type: 'saveInvoice', invoice: huge })).toEqual({ ok: false, error: 'tooLarge' });
  });

  it('needs shop details and a known customer to save a bill', () => {
    expect(reduce(data({ business: null, invoices: [] }), { type: 'saveInvoice', invoice: invoice() })).toEqual({ ok: false, error: 'noBusiness' });
    expect(reduce(data(), { type: 'saveInvoice', invoice: invoice({ id: 'i2', number: 'X', customerId: 'ghost' }) })).toEqual({ ok: false, error: 'notFound' });
  });

  it('fixes the tax basis from current settings when a bill is saved', () => {
    // The incoming bill claims no tax; the shop is registered and the customer is in-state.
    const result = reduce(data({ invoices: [] }), { type: 'saveInvoice', invoice: invoice({ taxMode: 'none', placeOfSupply: '29', roundTotals: false, sellerGstin: '' }) });
    expect(result.ok && result.data.invoices[0]).toMatchObject({ taxMode: 'intra', placeOfSupply: '27', roundTotals: true, sellerGstin: '27AAPFU0939F1ZV' });
  });

  it('keeps saved bills unchanged when the customer or shop settings change later', () => {
    const saved = data();
    const before = balanceOf(saved.invoices[0] ?? invoice());
    const moved = reduce(saved, { type: 'saveCustomer', customer: { ...customer, stateCode: '33' } });
    if (!moved.ok) throw new Error('setup failed');
    const unregistered = reduce(moved.data, { type: 'saveBusiness', business: { ...business, gstin: '', roundTotals: false } });
    if (!unregistered.ok) throw new Error('setup failed');
    const bill = unregistered.data.invoices[0] ?? invoice();
    expect(bill.taxMode).toBe('intra');
    expect(balanceOf(bill)).toBe(before);
  });

  it('updates an existing bill in place', () => {
    const result = reduce(data(), { type: 'saveInvoice', invoice: invoice({ notes: 'changed' }) });
    expect(result.ok && result.data.invoices).toHaveLength(1);
    expect(result.ok && result.data.invoices[0]?.notes).toBe('changed');
  });

  it('protects customers who have bills', () => {
    expect(reduce(data(), { type: 'deleteCustomer', customerId: 'c1' })).toEqual({ ok: false, error: 'customerHasInvoices' });
    const noBills = reduce(data({ invoices: [] }), { type: 'deleteCustomer', customerId: 'c1' });
    expect(noBills.ok && noBills.data.customers).toEqual([]);
  });

  it('rejects a second customer with the same mobile number', () => {
    expect(reduce(data(), { type: 'saveCustomer', customer: { ...customer, id: 'c2' } })).toEqual({ ok: false, error: 'duplicatePhone' });
    expect(reduce(data(), { type: 'saveCustomer', customer: { ...customer, id: 'c2', phone: '' } }).ok).toBe(true);
  });

  it('caps the reminder log', () => {
    let state = data();
    for (let i = 0; i < 505; i += 1) {
      const result = reduce(state, { type: 'logReminder', invoiceId: 'i1', reminder: { id: `r${i}`, date: '2026-12-20', tone: 'overdue', channel: 'copy', language: 'en' } });
      if (!result.ok) throw new Error('log failed');
      state = result.data;
    }
    expect(state.invoices[0]?.reminders).toHaveLength(500);
    expect(state.invoices[0]?.reminders[0]?.id).toBe('r5');
  });

  it('records the backup date, and deleting everything forgets it', () => {
    const backedUp = reduce(data(), { type: 'markBackedUp', date: '2026-12-24' });
    expect(backedUp.ok && backedUp.data.lastBackup).toBe('2026-12-24');
    if (!backedUp.ok) return;
    const cleared = reduce(backedUp.data, { type: 'deleteAll' });
    expect(cleared.ok && cleared.data.lastBackup).toBeNull();
  });

  it('keeps the language when deleting everything', () => {
    const result = reduce(data({ language: 'kn' }), { type: 'deleteAll' });
    expect(result).toEqual({ ok: true, data: { version: 1, business: null, language: 'kn', customers: [], invoices: [], sample: false, lastBackup: null } });
  });
});
