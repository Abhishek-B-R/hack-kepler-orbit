import { describe, expect, it } from 'vitest';
import { sampleData } from '../../src/domain/sample';
import { emptyData } from '../../src/domain/types';
import { parseAppData } from '../../src/domain/validate';
import { data, invoice } from './fixtures';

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
    ['a fractional price', { ...data(), invoices: [invoice({ items: [{ ...invoice().items[0]!, unitPricePaise: 1.5 }] })] }, '$.invoices[0].items[0].unitPricePaise'],
    ['a bad GST rate', { ...data(), invoices: [invoice({ items: [{ ...invoice().items[0]!, gstRateBp: 1700 as 1800 }] })] }, '$.invoices[0].items[0].gstRateBp'],
    ['no items', { ...data(), invoices: [invoice({ items: [] })] }, '$.invoices[0].items'],
    ['a due date before the bill date', { ...data(), invoices: [invoice({ dueDate: '2026-11-30' })] }, '$.invoices[0].dueDate'],
    ['an impossible date', { ...data(), invoices: [invoice({ issueDate: '2026-02-30' })] }, '$.invoices[0].issueDate'],
    ['a zero payment', { ...data(), invoices: [invoice({ payments: [{ id: 'p', date: '2026-12-02', amountPaise: 0, mode: 'cash', note: '' }] })] }, '$.invoices[0].payments[0].amountPaise'],
    ['a bad payment mode', { ...data(), invoices: [invoice({ payments: [{ id: 'p', date: '2026-12-02', amountPaise: 5, mode: 'gold' as 'cash', note: '' }] })] }, '$.invoices[0].payments[0].mode'],
    ['an unknown customer', { ...data(), invoices: [invoice({ customerId: 'nobody' })] }, '$.invoices[0].customerId'],
    ['duplicate bill numbers', { ...data(), invoices: [invoice(), invoice({ id: 'i2' })] }, '$.invoices'],
    ['duplicate ids', { ...data(), invoices: [invoice(), invoice({ number: 'X' })] }, '$.invoices'],
    ['bills without a shop', { ...data(), business: null }, '$.business'],
    ['an over long name', { ...data(), customers: [{ ...data().customers[0]!, name: 'x'.repeat(121) }] }, '$.customers[0].name'],
  ])('rejects %s', (_label, value, path) => {
    expect(parseAppData(roundTrip(value))).toEqual({ ok: false, path });
  });

  it('ignores unknown extra fields instead of keeping them', () => {
    const result = parseAppData({ ...roundTrip(data()) as object, extra: '<script>' });
    expect(result.ok && 'extra' in result.data).toBe(false);
  });
});
