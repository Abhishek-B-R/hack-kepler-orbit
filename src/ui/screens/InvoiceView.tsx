import { useState } from 'preact/hooks';
import { formatMobile, upiPayLink } from '../../domain/contact';
import { isIsoDate } from '../../domain/dates';
import { formatRate, stateName } from '../../domain/gst';
import { formatQuantity } from '../../domain/invoice';
import { newId } from '../../domain/ids';
import { formatRupees, paiseToInput, parseRupees } from '../../domain/money';
import { PAYMENT_MODES, type Business, type PaymentMode } from '../../domain/types';
import { LIMITS } from '../../domain/validate';
import { amountInWords } from '../../domain/words';
import { ButtonLink, DateText, Field, Money, PageTitle, QrCode, StatusChip } from '../components';
import { useApp } from '../context';
import { href, navigate } from '../router';
import { findBill, type BillSummary } from '../selectors';

export function InvoiceView({ id }: { id: string }) {
  const { t, data, dispatch, notify } = useApp();
  const bill = findBill(data, id);
  const business = data.business;

  if (!bill || !business) {
    return (
      <div class="narrow">
        <PageTitle title={t.common.notFound}>{t.common.notFound}</PageTitle>
        <ButtonLink href={href.bills}>{t.common.back}</ButtonLink>
      </div>
    );
  }

  const { invoice } = bill;
  const onDelete = (): void => {
    if (!window.confirm(t.common.confirmDelete)) return;
    const result = dispatch({ type: 'deleteInvoice', invoiceId: invoice.id });
    if (result.ok) {
      notify(t.common.deletedToast);
      navigate(href.bills);
    } else notify(t.common.saveFailed, 'error');
  };

  return (
    <div class="bill-page">
      <div class="page-head no-print">
        <PageTitle title={invoice.number}>{invoice.number}</PageTitle>
        <StatusChip total={bill.totals.grandTotalPaise} paid={bill.paid} dueDate={invoice.dueDate} />
      </div>
      <div class="actions no-print">
        {bill.status !== 'paid' && (
          <ButtonLink href={href.remind(invoice.id)} variant="primary">
            {t.dues.remind}
          </ButtonLink>
        )}
        {bill.status !== 'paid' && (
          <button type="button" class="button button-secondary" onClick={focusPaymentAmount}>
            {t.payment.received}
          </button>
        )}
        <button type="button" class="button button-secondary" onClick={() => window.print()}>
          {t.invoices.print}
        </button>
        <ButtonLink href={href.editBill(invoice.id)}>{t.common.edit}</ButtonLink>
        <button type="button" class="button button-danger" onClick={onDelete}>
          {t.invoices.deleteInvoice}
        </button>
      </div>

      <BillDocument bill={bill} business={business} />

      {bill.status !== 'paid' && <PaymentForm key={bill.balance} bill={bill} />}

      <section class="panel no-print" aria-labelledby="payments-heading">
        <h2 id="payments-heading">{t.invoices.payments}</h2>
        {invoice.payments.length === 0 ? (
          <p class="muted">{t.invoices.noPayments}</p>
        ) : (
          <ul class="history">
            {invoice.payments.map((p) => (
              <li key={p.id}>
                <span>
                  <DateText date={p.date} /> · {t.payment.modes[p.mode]}
                  {p.note && ` · ${p.note}`}
                </span>
                <span class="history-end">
                  <Money paise={p.amountPaise} />
                  <button
                    type="button"
                    class="button button-ghost small"
                    aria-label={`${t.common.delete} ${formatRupees(p.amountPaise)}`}
                    onClick={() => {
                      if (!window.confirm(t.common.confirmDelete)) return;
                      const result = dispatch({ type: 'removePayment', invoiceId: invoice.id, paymentId: p.id });
                      notify(result.ok ? t.common.deletedToast : t.common.saveFailed, result.ok ? 'info' : 'error');
                    }}
                  >
                    {t.common.delete}
                  </button>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section class="panel no-print" aria-labelledby="reminders-heading">
        <h2 id="reminders-heading">{t.invoices.reminders}</h2>
        {invoice.reminders.length === 0 ? (
          <p class="muted">{t.invoices.noReminders}</p>
        ) : (
          <ul class="history">
            {[...invoice.reminders].reverse().map((r) => (
              <li key={r.id}>
                <span>
                  <DateText date={r.date} /> · {t.reminder.tones[r.tone]}
                </span>
                <span class="muted">{r.channel === 'whatsapp' ? 'WhatsApp' : r.channel === 'sms' ? 'SMS' : t.reminder.copy}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function BillDocument({ bill, business }: { bill: BillSummary; business: Business }) {
  const { t } = useApp();
  const { invoice, customer, totals } = bill;
  const gst = totals.mode !== 'none';
  const hsnColumn = gst && invoice.items.some((item) => item.hsn !== '');
  const upi = business.upiId !== '' && bill.balance > 0 ? upiPayLink({ upiId: business.upiId, payeeName: business.name, amountPaise: bill.balance, note: `${t.reminderText.invoice} ${invoice.number}` }) : null;

  return (
    <article class="document" aria-label={`${gst ? t.invoices.taxInvoice : t.invoices.bill} ${invoice.number}`}>
      <header class="doc-head">
        <div>
          <p class="doc-shop">{business.name}</p>
          {business.address && <p class="doc-address">{business.address}</p>}
          {business.phone && <p>{formatMobile(business.phone)}</p>}
          {invoice.sellerGstin && (
            <p>
              {t.invoices.gstin}: {invoice.sellerGstin}
            </p>
          )}
        </div>
        <div class="doc-meta">
          <p class="doc-type">{gst ? t.invoices.taxInvoice : t.invoices.bill}</p>
          <p>
            {t.invoices.number}: <strong>{invoice.number}</strong>
          </p>
          <p>
            {t.invoices.issueDate}: <DateText date={invoice.issueDate} />
          </p>
          <p>
            {t.invoices.dueDate}: <DateText date={invoice.dueDate} />
          </p>
        </div>
      </header>

      <section class="doc-party">
        <p class="label-like">{t.invoices.billTo}</p>
        <p class="doc-customer">{customer.name}</p>
        {customer.address && <p>{customer.address}</p>}
        {customer.phone && <p>{formatMobile(customer.phone)}</p>}
        {customer.gstin && (
          <p>
            {t.invoices.gstin}: {customer.gstin}
          </p>
        )}
        {gst && (
          <p>
            {t.invoices.placeOfSupply}: {stateName(invoice.placeOfSupply)} ({invoice.placeOfSupply})
          </p>
        )}
      </section>

      <div class="table-wrap" role="region" aria-label={t.invoices.items} tabIndex={0}>
        <table class="doc-items">
          <thead>
            <tr>
              <th scope="col">#</th>
              <th scope="col">{t.invoices.description}</th>
              {hsnColumn && (
                <th scope="col" class="wide-only">
                  {t.invoices.hsn}
                </th>
              )}
              <th scope="col" class="num wide-only">
                {t.invoices.quantity}
              </th>
              <th scope="col" class="num wide-only">
                {t.invoices.unitPrice}
              </th>
              {gst && (
                <th scope="col" class="num">
                  {t.invoices.gstRate}
                </th>
              )}
              <th scope="col" class="num">
                {t.invoices.amount}
              </th>
            </tr>
          </thead>
          <tbody>
            {invoice.items.map((item, index) => (
              <tr key={item.id}>
                <td>{index + 1}</td>
                <td>
                  {item.description}
                  {/* On phones the HSN, quantity and rate columns fold into this cell. */}
                  {hsnColumn && item.hsn && (
                    <span class="narrow-only muted small">
                      {t.invoices.hsn} {item.hsn}
                    </span>
                  )}
                  <span class="narrow-only muted small">
                    {formatQuantity(item.quantityMilli)}
                    {item.unit && ` ${item.unit}`} × <Money paise={item.unitPricePaise} />
                  </span>
                </td>
                {hsnColumn && <td class="wide-only">{item.hsn}</td>}
                <td class="num wide-only">
                  {formatQuantity(item.quantityMilli)}
                  {item.unit && ` ${item.unit}`}
                </td>
                <td class="num wide-only">
                  <Money paise={item.unitPricePaise} />
                </td>
                {gst && <td class="num">{formatRate(item.gstRateBp)}</td>}
                <td class="num">
                  <Money paise={totals.lines[index]?.taxablePaise ?? 0} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div class="doc-bottom">
        <div class="doc-left">
          {gst && totals.byRate.length > 0 && (
            <div class="table-wrap" role="region" aria-label={t.invoices.taxSummary} tabIndex={0}>
              <table class="doc-tax">
                <caption>{t.invoices.taxSummary}</caption>
                <thead>
                  <tr>
                    <th scope="col">{t.invoices.rate}</th>
                    <th scope="col" class="num">
                      {t.invoices.taxable}
                    </th>
                    {totals.mode === 'intra' ? (
                      <>
                        <th scope="col" class="num">
                          {t.invoices.cgst}
                        </th>
                        <th scope="col" class="num">
                          {t.invoices.sgst}
                        </th>
                      </>
                    ) : (
                      <th scope="col" class="num">
                        {t.invoices.igst}
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {totals.byRate.map((g) => (
                    <tr key={g.rateBp}>
                      <td>{formatRate(g.rateBp)}</td>
                      <td class="num">
                        <Money paise={g.taxablePaise} />
                      </td>
                      {totals.mode === 'intra' ? (
                        <>
                          <td class="num">
                            <Money paise={g.cgstPaise} />
                          </td>
                          <td class="num">
                            <Money paise={g.sgstPaise} />
                          </td>
                        </>
                      ) : (
                        <td class="num">
                          <Money paise={g.igstPaise} />
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p class="doc-words">
            <span class="label-like">{t.invoices.amountInWords}</span>
            {amountInWords(totals.grandTotalPaise)}
          </p>
          {invoice.notes && <p class="doc-notes">{invoice.notes}</p>}
          {upi && (
            <div class="doc-upi">
              <QrCode text={upi} label={`${t.invoices.payByUpi}: ${business.upiId}, ${formatRupees(bill.balance)}`} />
              <p>
                {t.invoices.payByUpi}
                <br />
                {t.invoices.upiId}: {business.upiId}
              </p>
            </div>
          )}
        </div>
        <dl class="totals doc-totals">
          {gst && (
            <>
              <dt>{t.invoices.subtotal}</dt>
              <dd>
                <Money paise={totals.taxablePaise} />
              </dd>
            </>
          )}
          {totals.mode === 'intra' && (
            <>
              <dt>{t.invoices.cgst}</dt>
              <dd>
                <Money paise={totals.cgstPaise} />
              </dd>
              <dt>{t.invoices.sgst}</dt>
              <dd>
                <Money paise={totals.sgstPaise} />
              </dd>
            </>
          )}
          {totals.mode === 'inter' && (
            <>
              <dt>{t.invoices.igst}</dt>
              <dd>
                <Money paise={totals.igstPaise} />
              </dd>
            </>
          )}
          {totals.roundOffPaise !== 0 && (
            <>
              <dt>{t.invoices.roundOff}</dt>
              <dd>
                <Money paise={totals.roundOffPaise} />
              </dd>
            </>
          )}
          <dt class="grand">{t.invoices.total}</dt>
          <dd class="grand">
            <Money paise={totals.grandTotalPaise} />
          </dd>
          {bill.paid > 0 && (
            <>
              <dt>{t.invoices.paid}</dt>
              <dd>
                <Money paise={bill.paid} />
              </dd>
              <dt class="grand">{t.invoices.balance}</dt>
              <dd class="grand">
                <Money paise={Math.max(0, bill.balance)} />
              </dd>
            </>
          )}
        </dl>
      </div>

      <footer class="doc-sign">
        <p>{t.invoices.forShop(business.name)}</p>
        <p class="doc-sign-line">{t.invoices.signatory}</p>
      </footer>
    </article>
  );
}

/**
 * The payment form sits below the whole bill, far down a phone screen. This
 * takes the user straight to the amount, selected so a part payment can be
 * typed over the full balance.
 */
function focusPaymentAmount(): void {
  const input = document.getElementById('pay-amount');
  if (!(input instanceof HTMLInputElement)) return;
  input.focus();
  input.select();
}

function PaymentForm({ bill }: { bill: BillSummary }) {
  const { t, today, dispatch, notify } = useApp();
  const [amount, setAmount] = useState(paiseToInput(bill.balance));
  const [date, setDate] = useState(today);
  const [mode, setMode] = useState<PaymentMode>('upi');
  const [note, setNote] = useState('');
  const [errors, setErrors] = useState<{ amount?: string; date?: string }>({});

  const onSubmit = (event: Event): void => {
    event.preventDefault();
    const parsed = parseRupees(amount);
    const next: { amount?: string; date?: string } = {};
    if (!parsed.ok || parsed.value === 0) next.amount = t.payment.errors.amount;
    else if (parsed.value > bill.balance) next.amount = t.payment.errors.tooMuch(formatRupees(bill.balance));
    if (!isIsoDate(date)) next.date = t.payment.errors.date;
    setErrors(next);
    if (next.amount || next.date || !parsed.ok) {
      document.getElementById(next.amount ? 'pay-amount' : 'pay-date')?.focus();
      return;
    }
    const result = dispatch({ type: 'addPayment', invoiceId: bill.invoice.id, payment: { id: newId(), date, amountPaise: parsed.value, mode, note: note.trim() } });
    if (!result.ok) {
      notify(result.error === 'paymentTooLarge' ? t.payment.errors.tooMuch(formatRupees(bill.balance)) : result.error === 'limitReached' ? t.common.limitReached : t.common.saveFailed, 'error');
      return;
    }
    // The form remounts with the new balance (it is keyed on it), so no reset is needed here.
    notify(t.payment.saved);
  };

  return (
    <form class="panel no-print" onSubmit={onSubmit} noValidate aria-labelledby="pay-heading">
      <h2 id="pay-heading">{t.payment.title}</h2>
      <div class="grid-4">
        <Field id="pay-amount" label={t.payment.amount} error={errors.amount}>
          {(describedBy, invalid) => <input id="pay-amount" inputMode="decimal" value={amount} maxLength={16} aria-describedby={describedBy} aria-invalid={invalid} required onInput={(e) => setAmount(e.currentTarget.value)} />}
        </Field>
        <Field id="pay-date" label={t.payment.date} error={errors.date}>
          {(describedBy, invalid) => <input id="pay-date" type="date" min="2000-01-01" max="2100-12-31" value={date} aria-describedby={describedBy} aria-invalid={invalid} required onInput={(e) => setDate(e.currentTarget.value)} />}
        </Field>
        <Field id="pay-mode" label={t.payment.mode}>
          {(describedBy) => (
            <select
              id="pay-mode"
              value={mode}
              aria-describedby={describedBy}
              onChange={(e) => {
                const value = e.currentTarget.value;
                const found = PAYMENT_MODES.find((m) => m === value);
                if (found) setMode(found);
              }}
            >
              {PAYMENT_MODES.map((m) => (
                <option key={m} value={m}>
                  {t.payment.modes[m]}
                </option>
              ))}
            </select>
          )}
        </Field>
        <Field id="pay-note" label={t.payment.note} optional>
          {(describedBy) => <input id="pay-note" value={note} maxLength={LIMITS.paymentNote} aria-describedby={describedBy} onInput={(e) => setNote(e.currentTarget.value)} />}
        </Field>
      </div>
      <div class="actions">
        <button type="submit" class="button button-primary">
          {t.payment.title}
        </button>
        <button type="button" class="button button-ghost" onClick={() => setAmount(paiseToInput(bill.balance))}>
          {t.payment.fullAmount}: {formatRupees(bill.balance)}
        </button>
      </div>
    </form>
  );
}
