import { describe, expect, it } from 'vitest';
import { composeReminder, suggestTone, type ReminderInput } from '../../src/domain/reminder';
import { LANGUAGES, REMINDER_TONES } from '../../src/domain/types';

const base: ReminderInput = {
  tone: 'overdue',
  language: 'en',
  customerName: ' Ravi Kumar ',
  businessName: 'Sample Kirana Store',
  businessPhone: '9845012345',
  upiId: 'shop@okaxis',
  invoiceNumber: 'INV/2026-27/001',
  balancePaise: 245_000,
  dueDate: '2026-12-01',
  daysOverdue: 23,
};

describe('suggestTone', () => {
  it('moves from upcoming to firm as the bill ages', () => {
    expect(suggestTone(-3)).toBe('upcoming');
    expect(suggestTone(0)).toBe('dueToday');
    expect(suggestTone(1)).toBe('overdue');
    expect(suggestTone(14)).toBe('overdue');
    expect(suggestTone(15)).toBe('firm');
  });
});

describe('composeReminder', () => {
  it('includes the bill, amount, due date, UPI ID and phone', () => {
    const text = composeReminder(base);
    expect(text).toContain('Namaste Ravi Kumar,');
    expect(text).toContain('23 days past its due date');
    expect(text).toContain('Bill: INV/2026-27/001');
    expect(text).toContain('Amount due: ₹2,450.00');
    expect(text).toContain('Due date: 1 Dec 2026');
    expect(text).toContain('Pay by UPI to shop@okaxis');
    expect(text).toContain('Call 98450 12345');
  });

  it('leaves out UPI and phone lines when they are not set', () => {
    const text = composeReminder({ ...base, upiId: '', businessPhone: '' });
    expect(text).not.toContain('UPI');
    expect(text).not.toContain('Call');
  });

  it('uses singular day wording', () => {
    expect(composeReminder({ ...base, daysOverdue: 1 })).toContain('1 day past');
  });

  it('writes every tone in every language with the amount and no template gaps', () => {
    for (const language of LANGUAGES) {
      for (const tone of REMINDER_TONES) {
        const text = composeReminder({ ...base, language, tone });
        expect(text).toContain('₹2,450.00');
        expect(text).toContain('INV/2026-27/001');
        expect(text).toContain('Ravi Kumar');
        expect(text).not.toMatch(/undefined|NaN|\$\{/u);
      }
    }
  });

  it('writes Hindi and Kannada text in their scripts', () => {
    expect(composeReminder({ ...base, language: 'hi' })).toMatch(/[\u0900-\u097F]/u);
    expect(composeReminder({ ...base, language: 'kn' })).toMatch(/[\u0C80-\u0CFF]/u);
  });
});
