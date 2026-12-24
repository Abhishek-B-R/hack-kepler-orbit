import { describe, expect, it } from 'vitest';
import { sampleData } from '../../src/domain/sample';
import { emptyData } from '../../src/domain/types';
import { BACKUP_EVERY_DAYS, backupNudge, billSummaries, collectedInMonth, openBills } from '../../src/ui/selectors';
import { data as realData } from './fixtures';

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

describe('backupNudge', () => {
  const today = '2026-12-24';

  it('stays quiet for sample data and for a shop with no bills', () => {
    expect(backupNudge(sampleData(today, 'en'), today)).toBeNull();
    expect(backupNudge(emptyData('en'), today)).toBeNull();
    expect(backupNudge(realData({ invoices: [] }), today)).toBeNull();
  });

  it('asks for a first backup once there is a real bill', () => {
    expect(backupNudge(realData(), today)).toEqual({ kind: 'never' });
  });

  it('asks again only when the last backup is a week old or more', () => {
    expect(backupNudge(realData({ lastBackup: today }), today)).toBeNull();
    expect(backupNudge(realData({ lastBackup: '2026-12-18' }), today)).toBeNull();
    expect(backupNudge(realData({ lastBackup: '2026-12-17' }), today)).toEqual({ kind: 'old', days: BACKUP_EVERY_DAYS });
    expect(backupNudge(realData({ lastBackup: '2026-10-01' }), today)).toEqual({ kind: 'old', days: 84 });
  });

  it('does not nag when the device clock moved back before the last backup', () => {
    expect(backupNudge(realData({ lastBackup: '2027-01-05' }), today)).toBeNull();
  });
});
