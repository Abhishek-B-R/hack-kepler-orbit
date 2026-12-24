import { messagesFor } from '../i18n';
import { formatMobile } from './contact';
import { formatDate, type IsoDate } from './dates';
import { formatRupees, type Paise } from './money';
import type { Language, ReminderTone } from './types';

/** Days overdue beyond which the suggested tone becomes firm. */
export const FIRM_AFTER_DAYS = 15;

/** Suggested tone from how far the due date is from today. */
export function suggestTone(daysOverdue: number): ReminderTone {
  if (daysOverdue < 0) return 'upcoming';
  if (daysOverdue === 0) return 'dueToday';
  return daysOverdue >= FIRM_AFTER_DAYS ? 'firm' : 'overdue';
}

export interface ReminderInput {
  tone: ReminderTone;
  language: Language;
  customerName: string;
  businessName: string;
  businessPhone: string;
  upiId: string;
  invoiceNumber: string;
  balancePaise: Paise;
  dueDate: IsoDate;
  daysOverdue: number;
}

/** Builds the reminder text in the chosen language. Plain text, safe for any channel. */
export function composeReminder(input: ReminderInput): string {
  const m = messagesFor(input.language);
  const t = m.reminderText;
  const params = { customer: input.customerName.trim(), business: input.businessName.trim(), days: Math.max(1, input.daysOverdue) };
  const lines = [
    t[input.tone](params),
    '',
    `${t.invoice}: ${input.invoiceNumber}`,
    `${t.amountDue}: ${formatRupees(input.balancePaise)}`,
    `${t.dueDate}: ${formatDate(input.dueDate, m.locale)}`,
  ];
  if (input.upiId !== '') lines.push('', t.payByUpi(input.upiId));
  if (input.businessPhone !== '') lines.push(t.callUs(formatMobile(input.businessPhone)));
  lines.push('', t.thanks);
  return lines.join('\n');
}
