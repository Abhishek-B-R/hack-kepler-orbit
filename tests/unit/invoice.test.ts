import { describe, expect, it } from 'vitest';
import { addDays, daysBetween, financialYear, formatDate, isIsoDate, toIsoDate } from '../../src/domain/dates';
import {
  exceedsMaximum,
  formatQuantity,
  invoiceTotals,
  lineAmount,
  lineTotals,
  nextInvoiceNumber,
  parseQuantity,
  paymentStatus,
  taxMode,
} from '../../src/domain/invoice';
import type { LineItem } from '../../src/domain/types';

const item = (quantityMilli: number, unitPricePaise: number, gstRateBp: LineItem['gstRateBp']): LineItem => ({
  id: 'x',
  description: 'x',
  unit: '',
  quantityMilli,
  unitPricePaise,
  gstRateBp,
  hsn: '',
});

describe('tax mode', () => {
  it('is none for an unregistered shop, intra in the same state, inter across states', () => {
    expect(taxMode({ gstin: '', stateCode: '29' }, '33')).toBe('none');
    expect(taxMode({ gstin: '29ABCDE1234F1Z5', stateCode: '29' }, '29')).toBe('intra');
    expect(taxMode({ gstin: '29ABCDE1234F1Z5', stateCode: '29' }, '33')).toBe('inter');
  });
});

describe('line totals', () => {
  it('multiplies fractional quantities and rounds to the paisa', () => {
    expect(lineAmount(item(1500, 6200, 0))).toBe(9300);
    expect(lineAmount(item(333, 100, 0))).toBe(33);
    expect(lineAmount(item(335, 100, 0))).toBe(34); // 33.5 paise rounds up
  });

  it('splits intra state tax into equal CGST and SGST, each rounded', () => {
    // 18% of 101 paise is 18.18: each half 9.09 rounds to 9.
    expect(lineTotals(item(1000, 101, 1800), 'intra')).toEqual({ taxablePaise: 101, cgstPaise: 9, sgstPaise: 9, igstPaise: 0, totalPaise: 119 });
    expect(lineTotals(item(1000, 101, 1800), 'inter')).toEqual({ taxablePaise: 101, cgstPaise: 0, sgstPaise: 0, igstPaise: 18, totalPaise: 119 });
    expect(lineTotals(item(1000, 101, 1800), 'none')).toEqual({ taxablePaise: 101, cgstPaise: 0, sgstPaise: 0, igstPaise: 0, totalPaise: 101 });
  });

  it('handles the 0.25% rate', () => {
    // 0.25% of Rs 1000 is Rs 2.50: halves of 125 paise each.
    expect(lineTotals(item(1000, 100_000, 25), 'intra').cgstPaise).toBe(125);
  });

  it('stays exact for the largest amounts', () => {
    const big = lineTotals(item(1_000_000, 100_000_000, 4000), 'inter');
    expect(big.taxablePaise).toBe(100_000_000_000);
    expect(big.igstPaise).toBe(40_000_000_000);
  });

  it('flags totals above the maximum', () => {
    expect(exceedsMaximum(invoiceTotals([item(1_000_000, 100_000_000, 0)], 'none', true))).toBe(false);
    expect(exceedsMaximum(invoiceTotals([item(1_000_000, 100_000_000, 1800)], 'inter', true))).toBe(true);
    expect(exceedsMaximum(invoiceTotals([item(1_000_000_000, 100_000_000_000, 4000)], 'inter', true))).toBe(true);
  });
});

describe('invoice totals', () => {
  const items = [item(25_000, 6200, 500), item(5000, 15_000, 500), item(4000, 35_000, 1800)];

  it('sums lines, groups tax by rate and rounds to the rupee', () => {
    const t = invoiceTotals(items, 'intra', true);
    expect(t.taxablePaise).toBe(155_000 + 75_000 + 140_000);
    expect(t.cgstPaise).toBe(3875 + 1875 + 12_600);
    expect(t.sgstPaise).toBe(t.cgstPaise);
    expect(t.exactTotalPaise).toBe(370_000 + 2 * 18_350);
    expect(t.grandTotalPaise % 100).toBe(0);
    expect(t.grandTotalPaise - t.exactTotalPaise).toBe(t.roundOffPaise);
    expect(t.byRate.map((g) => g.rateBp)).toEqual([1800, 500]);
    expect(t.byRate[1]?.taxablePaise).toBe(230_000);
  });

  it('keeps paise when rounding is off and has no tax summary without GST', () => {
    const t = invoiceTotals([item(1000, 12_345, 1800)], 'none', false);
    expect(t.grandTotalPaise).toBe(12_345);
    expect(t.roundOffPaise).toBe(0);
    expect(t.byRate).toEqual([]);
  });

  it('rounds half a rupee up and less than half down', () => {
    expect(invoiceTotals([item(1000, 12_350, 0)], 'none', true).grandTotalPaise).toBe(12_400);
    expect(invoiceTotals([item(1000, 12_349, 0)], 'none', true).grandTotalPaise).toBe(12_300);
  });

  it('is zero for no items', () => {
    expect(invoiceTotals([], 'intra', true).grandTotalPaise).toBe(0);
  });
});

describe('status', () => {
  it('derives paid, partial and unpaid', () => {
    expect(paymentStatus(1000, 1000)).toBe('paid');
    expect(paymentStatus(1000, 1)).toBe('partial');
    expect(paymentStatus(1000, 0)).toBe('unpaid');
    expect(paymentStatus(0, 0)).toBe('paid');
  });
});

describe('invoice numbers', () => {
  it('continues the series within a financial year', () => {
    expect(nextInvoiceNumber('INV', '2026-12-24', [])).toBe('INV/2026-27/001');
    expect(nextInvoiceNumber('INV', '2026-12-24', ['INV/2026-27/001', 'INV/2026-27/009', 'X/2026-27/050'])).toBe('INV/2026-27/010');
  });

  it('restarts in April', () => {
    expect(nextInvoiceNumber('INV', '2027-04-01', ['INV/2026-27/120'])).toBe('INV/2027-28/001');
    expect(nextInvoiceNumber('INV', '2027-03-31', ['INV/2026-27/120'])).toBe('INV/2026-27/121');
  });

  it('grows past three digits', () => {
    expect(nextInvoiceNumber('A', '2026-05-01', ['A/2026-27/999'])).toBe('A/2026-27/1000');
  });
});

describe('quantities', () => {
  it('parses up to three decimals', () => {
    expect(parseQuantity('2')).toBe(2000);
    expect(parseQuantity('1.25')).toBe(1250);
    expect(parseQuantity(' 0.001 ')).toBe(1);
    expect(parseQuantity('0')).toBeNull();
    expect(parseQuantity('1.2345')).toBeNull();
    expect(parseQuantity('-1')).toBeNull();
    expect(parseQuantity('abc')).toBeNull();
    expect(parseQuantity('99999999')).toBeNull();
  });

  it('formats without trailing zeros', () => {
    expect(formatQuantity(2000)).toBe('2');
    expect(formatQuantity(1250)).toBe('1.25');
    expect(formatQuantity(1)).toBe('0.001');
  });
});

describe('dates', () => {
  it('validates calendar dates', () => {
    expect(isIsoDate('2028-02-29')).toBe(true);
    expect(isIsoDate('2027-02-29')).toBe(false);
    expect(isIsoDate('2026-13-01')).toBe(false);
    expect(isIsoDate('26-12-24')).toBe(false);
    expect(isIsoDate('1999-01-01')).toBe(false);
    expect(isIsoDate(20261224)).toBe(false);
  });

  it('adds and subtracts days across months and years', () => {
    expect(addDays('2026-12-24', 10)).toBe('2027-01-03');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(daysBetween('2026-12-24', '2027-01-03')).toBe(10);
    expect(daysBetween('2027-01-03', '2026-12-24')).toBe(-10);
  });

  it('labels financial years', () => {
    expect(financialYear('2026-04-01')).toBe('2026-27');
    expect(financialYear('2026-03-31')).toBe('2025-26');
    expect(financialYear('2099-12-31')).toBe('2099-00');
  });

  it('uses the local calendar date', () => {
    expect(toIsoDate(new Date(2026, 11, 24, 23, 59))).toBe('2026-12-24');
  });

  it('formats in each language', () => {
    expect(formatDate('2026-12-24', 'en-IN')).toBe('24 Dec 2026');
    expect(formatDate('2026-12-24', 'hi-IN')).toContain('2026');
    expect(formatDate('2026-12-24', 'kn-IN')).toContain('2026');
  });
});
