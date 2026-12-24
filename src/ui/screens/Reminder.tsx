import { useRef, useState } from 'preact/hooks';
import { smsLink, whatsappLink } from '../../domain/contact';
import { daysOverdue } from '../../domain/invoice';
import { newId } from '../../domain/ids';
import { composeReminder, suggestTone } from '../../domain/reminder';
import { isLanguage, LANGUAGES, REMINDER_TONES, type Language, type ReminderChannel, type ReminderTone } from '../../domain/types';
import { MESSAGES } from '../../i18n';
import { ButtonLink, Field, Money, PageTitle } from '../components';
import { useApp } from '../context';
import { href } from '../router';
import { findBill, type BillSummary } from '../selectors';

export function Reminder({ id }: { id: string }) {
  const { t, data } = useApp();
  const bill = findBill(data, id);
  if (!bill || !data.business) {
    return (
      <div class="narrow">
        <PageTitle title={t.common.notFound}>{t.common.notFound}</PageTitle>
        <ButtonLink href={href.bills}>{t.common.back}</ButtonLink>
      </div>
    );
  }
  if (bill.balance <= 0) {
    return (
      <div class="narrow">
        <PageTitle title={t.reminder.title}>{t.reminder.title}</PageTitle>
        <p>{t.reminder.paidAlready}</p>
        <ButtonLink href={href.bill(bill.invoice.id)}>{t.common.back}</ButtonLink>
      </div>
    );
  }
  return <ReminderForm bill={bill} />;
}

function ReminderForm({ bill }: { bill: BillSummary }) {
  const { t, data, today, dispatch, notify } = useApp();
  const business = data.business;
  const { invoice, customer } = bill;
  const days = daysOverdue(invoice.dueDate, today);
  const [tone, setTone] = useState<ReminderTone>(() => suggestTone(days));
  const [language, setLanguage] = useState<Language>(customer.language);
  const compose = (nextTone: ReminderTone, nextLanguage: Language): string =>
    composeReminder({
      tone: nextTone,
      language: nextLanguage,
      customerName: customer.name,
      businessName: business?.name ?? '',
      businessPhone: business?.phone ?? '',
      upiId: business?.upiId ?? '',
      invoiceNumber: invoice.number,
      balancePaise: bill.balance,
      dueDate: invoice.dueDate,
      daysOverdue: days,
    });
  const [message, setMessage] = useState(() => compose(tone, language));
  const textRef = useRef<HTMLTextAreaElement>(null);
  const empty = message.trim() === '';

  const log = (channel: ReminderChannel): void => {
    const last = invoice.reminders.at(-1);
    if (last?.date === today && last.channel === channel && last.tone === tone && last.language === language) return;
    const result = dispatch({ type: 'logReminder', invoiceId: invoice.id, reminder: { id: newId(), date: today, tone, channel, language } });
    if (result.ok) notify(t.reminder.logged);
  };

  const copy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(message);
      notify(t.reminder.copied);
      log('copy');
    } catch {
      textRef.current?.focus();
      textRef.current?.select();
      notify(t.reminder.copyFailed, 'error');
    }
  };

  return (
    <div class="narrow">
      <PageTitle title={t.reminder.title}>{t.reminder.title}</PageTitle>
      <p class="lead">
        <strong>{customer.name}</strong> · {invoice.number} · <Money paise={bill.balance} />
      </p>

      <div class="panel">
        <div class="grid-2">
          <Field id="rem-tone" label={t.reminder.tone}>
            {(describedBy) => (
              <select
                id="rem-tone"
                value={tone}
                aria-describedby={describedBy}
                onChange={(e) => {
                  const value = REMINDER_TONES.find((x) => x === e.currentTarget.value);
                  if (!value) return;
                  setTone(value);
                  setMessage(compose(value, language));
                }}
              >
                {REMINDER_TONES.map((x) => (
                  <option key={x} value={x}>
                    {t.reminder.tones[x]}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Field id="rem-lang" label={t.reminder.language}>
            {(describedBy) => (
              <select
                id="rem-lang"
                value={language}
                aria-describedby={describedBy}
                onChange={(e) => {
                  const value = e.currentTarget.value;
                  if (!isLanguage(value)) return;
                  setLanguage(value);
                  setMessage(compose(tone, value));
                }}
              >
                {LANGUAGES.map((lang) => (
                  <option key={lang} value={lang} lang={MESSAGES[lang].locale}>
                    {MESSAGES[lang].languageName}
                  </option>
                ))}
              </select>
            )}
          </Field>
        </div>
        <Field id="rem-text" label={t.reminder.message} hint={t.reminder.messageHint} error={empty ? t.reminder.empty : undefined}>
          {(describedBy, invalid) => (
            <textarea
              id="rem-text"
              ref={textRef}
              rows={10}
              maxLength={2000}
              lang={MESSAGES[language].locale}
              value={message}
              aria-describedby={describedBy}
              aria-invalid={invalid}
              onInput={(e) => setMessage(e.currentTarget.value)}
            />
          )}
        </Field>
        {customer.phone === '' && <p class="hint">{t.reminder.noPhone}</p>}
        <div class="actions">
          {empty ? (
            <button type="button" class="button button-primary" disabled>
              {t.reminder.whatsapp}
            </button>
          ) : (
            <a class="button button-primary" href={whatsappLink(customer.phone, message)} target="_blank" rel="noopener noreferrer" onClick={() => log('whatsapp')}>
              {t.reminder.whatsapp}
            </a>
          )}
          {customer.phone !== '' && !empty && (
            <a class="button button-secondary" href={smsLink(customer.phone, message)} onClick={() => log('sms')}>
              {t.reminder.sms}
            </a>
          )}
          <button type="button" class="button button-secondary" disabled={empty} onClick={() => void copy()}>
            {t.reminder.copy}
          </button>
          <ButtonLink href={href.bill(invoice.id)} variant="secondary">
            {t.common.back}
          </ButtonLink>
        </div>
      </div>
    </div>
  );
}
