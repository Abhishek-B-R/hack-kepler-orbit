import { describe, expect, it } from 'vitest';
import { sampleData } from '../../src/domain/sample';
import { billSummaries, collectedInMonth, openBills } from '../../src/ui/selectors';

describe('selectors on the sample data', () => {
  const today = '2026-12-24';
  const data = sampleData(today, 'en');

  it('summarises every bill', () => {
    expect(billSummaries(data)).toHaveLength(5);
    expect(billSummaries(data)).toBe(billSummaries(data));
  });

  it('orders open bills most overdue first and leaves out paid ones', () => {
    const open = openBills(data, today);
    expect(open.map((b) => b.daysOverdue)).toEqual([25, 3, 0, -10]);
    expect(open.every((b) => b.balance > 0)).toBe(true);
  });

  it('counts payments made this month', () => {
    expect(collectedInMonth(data, today)).toBe(200_000 + 27_500);
    expect(collectedInMonth(data, '2027-01-05')).toBe(0);
  });

  it('uses IGST for the out of state customer', () => {
    const tn = billSummaries(data).find((b) => b.customer.stateCode === '33');
    expect(tn?.totals.mode).toBe('inter');
    expect(tn?.totals.igstPaise).toBeGreaterThan(0);
  });
});
