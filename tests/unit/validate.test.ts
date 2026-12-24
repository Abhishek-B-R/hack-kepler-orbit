import { describe, expect, it } from 'vitest';
import { sampleData } from '../../src/domain/sample';
import { emptyData } from '../../src/domain/types';
import { parseAppData } from '../../src/domain/validate';
import { customer, data, invoice, item } from './fixtures';

const roundTrip = (value: unknown): unknown => JSON.parse(JSON.stringify(value));

describe('parseAppData', () => {
  it('accepts valid data, empty data and the sample data', () => {
    expect(parseAppData(roundTrip(data()))).toEqual({ ok: true, data: data() });
    expect(parseAppData(roundTrip(emptyData('hi')))).toEqual({ ok: true, data: emptyData('hi') });
    const sample = sampleData('2026-12-24', 'kn');
    expect(parseAppData(roundTrip(sample))).toEqual({ ok: true, data: sample });
  });

  it.each([
    ['not an object', 'hello', '$'],
    ['null', null, '$'],
    ['an array', [], '$'],
    ['an unknown version', { ...data(), version: 2 }, '$.version'],
    ['a bad language', { ...data(), language: 'fr' }, '$.language'],
    ['a missing sample flag', { ...data(), sample: undefined }, '$.sample'],
    ['a bad state code', { ...data(), business: { ...data().business, stateCode: '99' } }, '$.business.stateCode'],
    ['an empty shop name', { ...data(), business: { ...data().business, name: '  ' } }, '$.business.name'],
    ['a bad prefix', { ...data(), business: { ...data().business, invoicePrefix: 'A/B' } }, '$.business.invoicePrefix'],
    ['a fractional price', { ...data(), invoices: [invoice({ items: [{ ...item, unitPricePaise: 1.5 }] })] }, '$.invoices[0].items[0].unitPricePaise'],
    ['a bad GST rate', { ...data(), invoices: [invoice({ items: [{ ...item, gstRateBp: 1700 as 1800 }] })] }, '$.invoices[0].items[0].gstRateBp'],
    ['no items', { ...data(), invoices: [invoice({ items: [] })] }, '$.invoices[0].items'],
    ['a due date before the bill date', { ...data(), invoices: [invoice({ dueDate: '2026-11-30' })] }, '$.invoices[0].dueDate'],
    ['an impossible date', { ...data(), invoices: [invoice({ issueDate: '2026-02-30' })] }, '$.invoices[0].issueDate'],
    ['a zero payment', { ...data(), invoices: [invoice({ payments: [{ id: 'p', date: '2026-12-02', amountPaise: 0, mode: 'cash', note: '' }] })] }, '$.invoices[0].payments[0].amountPaise'],
    ['a bad payment mode', { ...data(), invoices: [invoice({ payments: [{ id: 'p', date: '2026-12-02', amountPaise: 5, mode: 'gold' as 'cash', note: '' }] })] }, '$.invoices[0].payments[0].mode'],
    ['an unknown customer', { ...data(), invoices: [invoice({ customerId: 'nobody' })] }, '$.invoices[0].customerId'],
    ['duplicate bill numbers', { ...data(), invoices: [invoice(), invoice({ id: 'i2' })] }, '$.invoices'],
    ['duplicate ids', { ...data(), invoices: [invoice(), invoice({ number: 'X' })] }, '$.invoices'],
    ['bills without a shop', { ...data(), business: null }, '$.business'],
    ['an id the router cannot link to', { ...data(), customers: [{ ...customer, id: 'a_b' }], invoices: [invoice({ customerId: 'a_b' })] }, '$.customers[0].id'],
    ['a mobile number not in ten digit form', { ...data(), customers: [{ ...customer, phone: '+919876543210' }] }, '$.customers[0].phone'],
    ['a bad customer GSTIN', { ...data(), customers: [{ ...customer, gstin: '27AAPFU0939F1ZW' }] }, '$.customers[0].gstin'],
    ['a lower case GSTIN', { ...data(), business: { ...data().business, gstin: '27aapfu0939f1zv' } }, '$.business.gstin'],
    ['a shop GSTIN from another state', { ...data(), business: { ...data().business, stateCode: '29' } }, '$.business.gstin'],
    ['a malformed UPI ID', { ...data(), business: { ...data().business, upiId: 'pay me@x y' } }, '$.business.upiId'],
    ['a bad seller GSTIN on a bill', { ...data(), invoices: [invoice({ sellerGstin: 'X' })] }, '$.invoices[0].sellerGstin'],
    ['a bad last backup date', { ...data(), lastBackup: '2026-13-01' }, '$.lastBackup'],
    ['a last backup that is not a date', { ...data(), lastBackup: 20261224 }, '$.lastBackup'],
    ['an HSN code of the wrong length', { ...data(), invoices: [invoice({ items: [{ ...item, hsn: '10063' }] })] }, '$.invoices[0].items[0].hsn'],
    ['an HSN code with spaces left in', { ...data(), invoices: [invoice({ items: [{ ...item, hsn: '1006 30' }] })] }, '$.invoices[0].items[0].hsn'],
    ['an HSN code that is not text', { ...data(), invoices: [invoice({ items: [{ ...item, hsn: 1006 as unknown as string }] })] }, '$.invoices[0].items[0].hsn'],
    ['an over long name', { ...data(), customers: [{ ...customer, name: 'x'.repeat(121) }] }, '$.customers[0].name'],
  ])('rejects %s', (_label, value, path) => {
    expect(parseAppData(roundTrip(value))).toEqual({ ok: false, path });
  });

  it('reads the last backup date, and treats it as none in backups made before it existed', () => {
    const withDate = data({ lastBackup: '2026-12-20' });
    expect(parseAppData(roundTrip(withDate))).toEqual({ ok: true, data: withDate });
    const old = roundTrip(data()) as Record<string, unknown>;
    delete old.lastBackup;
    expect(parseAppData(old)).toEqual({ ok: true, data: data() });
  });

  it('reads items saved before HSN codes existed as having no code', () => {
    const old = roundTrip(data({ invoices: [invoice()] })) as { invoices: { items: Record<string, unknown>[] }[] };
    const first = old.invoices[0]?.items[0];
    if (!first) throw new Error('fixture has no item');
    delete first.hsn;
    const result = parseAppData(old);
    expect(result.ok && result.data.invoices[0]?.items[0]?.hsn).toBe('');
  });

  it('ignores unknown extra fields instead of keeping them', () => {
    const result = parseAppData({ ...roundTrip(data()) as object, extra: '<script>' });
    expect(result.ok && 'extra' in result.data).toBe(false);
  });
});
