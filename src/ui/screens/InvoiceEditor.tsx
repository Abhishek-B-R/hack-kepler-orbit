import { useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { addDays, isIsoDate } from '../../domain/dates';
import { formatRate, GST_RATES_BP, isGstRateBp, normaliseHsn, stateName, type GstRateBp } from '../../domain/gst';
import { exceedsMaximum, formatQuantity, invoiceTotals, itemKey, knownItems, lineAmount, MAX_ITEMS, MAX_SUGGESTED_ITEMS, nextInvoiceNumber, parseQuantity, taxBasis, taxMode } from '../../domain/invoice';
import { paiseToInput, parseRupees } from '../../domain/money';
import { newId } from '../../domain/ids';
import type { Business, Invoice, LineItem } from '../../domain/types';
import { LIMITS } from '../../domain/validate';
import { requestPersistentStorage } from '../backup';
import { ButtonLink, EmptyState, Field, Money, PageTitle } from '../components';
import { useApp } from '../context';
import { href, navigate } from '../router';

interface ItemDraft {
  key: string;
  id: string;
  description: string;
  quantity: string;
  unit: string;
  price: string;
  rateBp: GstRateBp;
  hsn: string;
  /** True while unit, rate, GST and HSN came from an earlier bill and the user has not changed them. */
  autoFilled: boolean;
}

interface Draft {
  number: string;
  customerId: string;
  issueDate: string;
  dueDate: string;
  notes: string;
  items: ItemDraft[];
}

type Errors = Record<string, string>;

function emptyItem(rateBp: GstRateBp): ItemDraft {
  const id = newId();
  return { key: id, id, description: '', quantity: '1', unit: '', price: '', rateBp, hsn: '', autoFilled: false };
}

function draftFromInvoice(invoice: Invoice): Draft {
  return {
    number: invoice.number,
    customerId: invoice.customerId,
    issueDate: invoice.issueDate,
    dueDate: invoice.dueDate,
    notes: invoice.notes,
    items: invoice.items.map((item) => ({
      key: item.id,
      id: item.id,
      description: item.description,
      quantity: formatQuantity(item.quantityMilli),
      unit: item.unit,
      price: paiseToInput(item.unitPricePaise),
      rateBp: item.gstRateBp,
      hsn: item.hsn,
      autoFilled: false,
    })),
  };
}

/**
 * Parses a row; null when a field the amount depends on is not valid yet. An
 * HSN code still being typed does not hide the amount; saving checks it.
 */
function parseItem(item: ItemDraft, registered: boolean): LineItem | null {
  const quantityMilli = parseQuantity(item.quantity);
  const price = parseRupees(item.price);
  if (item.description.trim() === '' || quantityMilli === null || !price.ok) return null;
  return {
    id: item.id,
    description: item.description.trim(),
    quantityMilli,
    unit: item.unit.trim(),
    unitPricePaise: price.value,
    gstRateBp: registered ? item.rateBp : 0,
    hsn: registered ? (normaliseHsn(item.hsn) ?? '') : '',
  };
}

export function InvoiceEditor({ invoiceId, customerId }: { invoiceId: string | null; customerId: string | null }) {
  const { t, data, today } = useApp();
  const business = data.business;
  const existing = invoiceId ? data.invoices.find((inv) => inv.id === invoiceId) : undefined;
  const title = existing ? t.invoices.editInvoice : t.invoices.newInvoice;

  if (!business) {
    return (
      <div>
        <PageTitle title={title}>{title}</PageTitle>
        <EmptyState title={t.invoices.setupFirst} body={t.settings.setupIntro}>
          <ButtonLink href={href.settings} variant="primary">
            {t.invoices.setupLink}
          </ButtonLink>
        </EmptyState>
      </div>
    );
  }
  if (invoiceId && !existing) {
    return (
      <div class="narrow">
        <PageTitle title={t.common.notFound}>{t.common.notFound}</PageTitle>
        <ButtonLink href={href.bills}>{t.common.back}</ButtonLink>
      </div>
    );
  }
  if (data.customers.length === 0) {
    return (
      <div>
        <PageTitle title={title}>{title}</PageTitle>
        <EmptyState title={t.invoices.needCustomer} body={t.customers.emptyBody}>
          <ButtonLink href={href.newCustomer('newBill')} variant="primary">
            {t.invoices.addCustomer}
          </ButtonLink>
        </EmptyState>
      </div>
    );
  }
  return <EditorForm business={business} existing={existing ?? null} initialCustomerId={customerId} today={today} title={title} />;
}

function EditorForm({ business, existing, initialCustomerId, today, title }: { business: Business; existing: Invoice | null; initialCustomerId: string | null; today: string; title: string }) {
  const { t, data, dispatch, notify } = useApp();
  const registered = business.gstin !== '';
  const defaultRate: GstRateBp = registered ? 1800 : 0;
  const otherNumbers = useMemo(() => data.invoices.filter((inv) => inv.id !== existing?.id).map((inv) => inv.number), [data.invoices, existing]);

  const [draft, setDraft] = useState<Draft>(() => {
    if (existing) return draftFromInvoice(existing);
    const preset = initialCustomerId && data.customers.some((c) => c.id === initialCustomerId) ? initialCustomerId : '';
    return {
      number: nextInvoiceNumber(business.invoicePrefix, today, otherNumbers),
      customerId: preset,
      issueDate: today,
      dueDate: addDays(today, business.paymentTermDays),
      notes: '',
      items: [emptyItem(defaultRate)],
    };
  });
  const [numberTouched, setNumberTouched] = useState(existing !== null);
  const [dueTouched, setDueTouched] = useState(existing !== null);
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState('');
  const summaryRef = useRef<HTMLDivElement>(null);
  // Focus requests are applied in the same commit as the render that shows
  // their target, so nothing the user types in between can be interrupted.
  // The target is an element id, or null for the error summary.
  const [focusRequest, setFocusRequest] = useState<{ elementId: string | null; seq: number } | null>(null);
  const requestFocus = (elementId: string | null): void => setFocusRequest((prev) => ({ elementId, seq: (prev?.seq ?? 0) + 1 }));
  useLayoutEffect(() => {
    if (!focusRequest) return;
    if (focusRequest.elementId === null) summaryRef.current?.focus();
    else document.getElementById(focusRequest.elementId)?.focus();
  }, [focusRequest]);

  const customer = data.customers.find((c) => c.id === draft.customerId);
  const mode = customer ? taxMode(business, customer.stateCode) : registered ? 'intra' : 'none';
  const parsedItems = draft.items.map((item) => parseItem(item, registered));
  const totals = invoiceTotals(parsedItems.filter((x): x is LineItem => x !== null), mode, business.roundTotals);

  const update = (patch: Partial<Draft>): void => setDraft((d) => ({ ...d, ...patch }));
  const updateItem = (key: string, patch: Partial<ItemDraft>): void =>
    setDraft((d) => ({ ...d, items: d.items.map((item) => (item.key === key ? { ...item, ...patch } : item)) }));

  // Items from earlier bills: picking one fills in its unit, rate, GST and HSN.
  const known = useMemo(() => knownItems(data.invoices), [data.invoices]);
  const knownByKey = useMemo(() => new Map(known.map((k) => [itemKey(k.description), k])), [known]);
  const suggested = useMemo(() => known.slice(0, MAX_SUGGESTED_ITEMS), [known]);
  const onDescription = (key: string, value: string): void => {
    const match = knownByKey.get(itemKey(value));
    setDraft((d) => ({
      ...d,
      items: d.items.map((item) => {
        if (item.key !== key) return item;
        const next = { ...item, description: value };
        // Never overwrite a rate the user typed; replace one filled in earlier.
        if (!match || (!item.autoFilled && item.price.trim() !== '')) return next;
        return {
          ...next,
          unit: item.autoFilled || item.unit.trim() === '' ? match.unit : item.unit,
          price: paiseToInput(match.unitPricePaise),
          rateBp: registered && match.gstRateBp !== null ? match.gstRateBp : item.rateBp,
          hsn: item.autoFilled || item.hsn.trim() === '' ? match.hsn : item.hsn,
          autoFilled: true,
        };
      }),
    }));
  };

  const onIssueDate = (value: string): void => {
    const patch: Partial<Draft> = { issueDate: value };
    if (isIsoDate(value)) {
      if (!numberTouched) patch.number = nextInvoiceNumber(business.invoicePrefix, value, otherNumbers);
      if (!dueTouched) patch.dueDate = addDays(value, business.paymentTermDays);
    }
    update(patch);
  };

  const validate = (): { errors: Errors; items: LineItem[] } => {
    const errs: Errors = {};
    const number = draft.number.trim();
    if (number === '') errs['bill-number'] = t.invoices.errors.number;
    else if (otherNumbers.includes(number)) errs['bill-number'] = t.invoices.errors.duplicateNumber;
    if (!customer) errs['bill-customer'] = t.invoices.errors.customer;
    if (!isIsoDate(draft.issueDate)) errs['bill-issue'] = t.invoices.errors.date;
    if (!isIsoDate(draft.dueDate)) errs['bill-due'] = t.invoices.errors.date;
    else if (isIsoDate(draft.issueDate) && draft.dueDate < draft.issueDate) errs['bill-due'] = t.invoices.errors.dueBeforeIssue;
    if (draft.items.length === 0) errs['bill-items'] = t.invoices.errors.noItems;
    const items: LineItem[] = [];
    draft.items.forEach((item) => {
      if (item.description.trim() === '') errs[`item-${item.key}-desc`] = t.invoices.errors.description;
      if (parseQuantity(item.quantity) === null) errs[`item-${item.key}-qty`] = t.invoices.errors.quantity;
      if (!parseRupees(item.price).ok) errs[`item-${item.key}-price`] = t.invoices.errors.price;
      if (registered && normaliseHsn(item.hsn) === null) errs[`item-${item.key}-hsn`] = t.invoices.errors.hsn;
      const parsed = parseItem(item, registered);
      if (parsed) items.push(parsed);
    });
    return { errors: errs, items };
  };

  const onSubmit = (event: Event): void => {
    event.preventDefault();
    const result = validate();
    setErrors(result.errors);
    if (Object.keys(result.errors).length > 0 || !customer) {
      setFormError(t.invoices.errors.fixBelow);
      requestFocus(null);
      return;
    }
    const finalTotals = invoiceTotals(result.items, taxMode(business, customer.stateCode), business.roundTotals);
    if (exceedsMaximum(finalTotals)) {
      setFormError(t.invoices.errors.tooLarge);
      requestFocus(null);
      return;
    }
    const now = new Date().toISOString();
    const invoice: Invoice = {
      id: existing?.id ?? newId(),
      number: draft.number.trim(),
      customerId: customer.id,
      ...taxBasis(business, customer),
      issueDate: draft.issueDate,
      dueDate: draft.dueDate,
      items: result.items,
      notes: draft.notes.trim(),
      payments: existing?.payments ?? [],
      reminders: existing?.reminders ?? [],
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };
    const saved = dispatch({ type: 'saveInvoice', invoice });
    if (!saved.ok) {
      if (saved.error === 'duplicateNumber') setErrors({ 'bill-number': t.invoices.errors.duplicateNumber });
      setFormError(
        saved.error === 'totalBelowPaid'
          ? t.invoices.errors.totalBelowPaid
          : saved.error === 'tooLarge'
            ? t.invoices.errors.tooLarge
            : saved.error === 'duplicateNumber'
              ? t.invoices.errors.fixBelow
              : saved.error === 'limitReached'
                ? t.common.limitReached
                : t.common.saveFailed,
      );
      requestFocus(null);
      return;
    }
    // Real bills are worth keeping: ask the browser not to clear them.
    if (!data.sample) requestPersistentStorage();
    notify(t.invoices.created);
    navigate(href.bill(invoice.id));
  };

  const errorEntries = Object.entries(errors);

  return (
    <form class="editor" onSubmit={onSubmit} noValidate>
      <PageTitle title={title}>{title}</PageTitle>

      {formError && (
        <div class="error-summary" role="alert" tabIndex={-1} ref={summaryRef}>
          <p>{formError}</p>
          {errorEntries.length > 0 && (
            <ul>
              {errorEntries.map(([id, message]) => (
                <li key={id}>
                  <a href={`#${id}`} onClick={(e) => {
                    e.preventDefault();
                    document.getElementById(id)?.focus();
                  }}>
                    {message}
                  </a>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <section class="panel">
        <div class="grid-2">
          <Field id="bill-customer" label={t.invoices.customer} error={errors['bill-customer']}>
            {(describedBy, invalid) => (
              <select id="bill-customer" value={draft.customerId} aria-describedby={describedBy} aria-invalid={invalid} required onChange={(e) => update({ customerId: e.currentTarget.value })}>
                <option value="">{t.invoices.chooseCustomer}</option>
                {[...data.customers]
                  .sort((a, b) => a.name.localeCompare(b.name))
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
              </select>
            )}
          </Field>
          <div class="field field-link">
            <a href={href.newCustomer('newBill')}>{t.invoices.addCustomer}</a>
          </div>
          <Field id="bill-number" label={t.invoices.number} error={errors['bill-number']}>
            {(describedBy, invalid) => (
              <input
                id="bill-number"
                value={draft.number}
                maxLength={LIMITS.invoiceNumber}
                aria-describedby={describedBy}
                aria-invalid={invalid}
                required
                autocomplete="off"
                onInput={(e) => {
                  setNumberTouched(true);
                  update({ number: e.currentTarget.value });
                }}
              />
            )}
          </Field>
          {customer && registered && (
            <div class="field">
              <span class="label-like">{t.invoices.placeOfSupply}</span>
              <p class="static-value">{stateName(customer.stateCode)}</p>
            </div>
          )}
          <Field id="bill-issue" label={t.invoices.issueDate} error={errors['bill-issue']}>
            {(describedBy, invalid) => (
              <input id="bill-issue" type="date" min="2000-01-01" max="2100-12-31" value={draft.issueDate} aria-describedby={describedBy} aria-invalid={invalid} required onInput={(e) => onIssueDate(e.currentTarget.value)} />
            )}
          </Field>
          <Field id="bill-due" label={t.invoices.dueDate} error={errors['bill-due']}>
            {(describedBy, invalid) => (
              <input
                id="bill-due"
                type="date"
                min={isIsoDate(draft.issueDate) ? draft.issueDate : '2000-01-01'}
                max="2100-12-31"
                value={draft.dueDate}
                aria-describedby={describedBy}
                aria-invalid={invalid}
                required
                onInput={(e) => {
                  setDueTouched(true);
                  update({ dueDate: e.currentTarget.value });
                }}
              />
            )}
          </Field>
        </div>
      </section>

      <section class="panel" aria-labelledby="items-heading">
        <h2 id="items-heading">{t.invoices.items}</h2>
        {known.length > 0 && (
          <>
            <p class="hint" id="known-items-hint">
              {t.invoices.knownItemsHint}
            </p>
            <datalist id="known-items">
              {suggested.map((k) => (
                <option key={k.description} value={k.description} />
              ))}
            </datalist>
          </>
        )}
        {errors['bill-items'] && (
          <p class="error-text" id="bill-items" tabIndex={-1}>
            {errors['bill-items']}
          </p>
        )}
        <ol class="items">
          {draft.items.map((item, index) => {
            const parsed = parsedItems[index];
            const n = index + 1;
            return (
              <li key={item.key} class="item-row">
                <fieldset>
                  <legend>{t.invoices.itemLabel(n)}</legend>
                  <div class={`item-grid${registered ? ' with-gst' : ''}`}>
                    <Field id={`item-${item.key}-desc`} label={t.invoices.description} error={errors[`item-${item.key}-desc`]}>
                      {(describedBy, invalid) => (
                        <input
                          id={`item-${item.key}-desc`}
                          value={item.description}
                          maxLength={LIMITS.description}
                          list={known.length > 0 ? 'known-items' : undefined}
                          autocomplete="off"
                          aria-describedby={known.length > 0 ? [describedBy, 'known-items-hint'].filter(Boolean).join(' ') : describedBy}
                          aria-invalid={invalid}
                          required
                          onInput={(e) => onDescription(item.key, e.currentTarget.value)}
                        />
                      )}
                    </Field>
                    <Field id={`item-${item.key}-qty`} label={t.invoices.quantity} error={errors[`item-${item.key}-qty`]}>
                      {(describedBy, invalid) => (
                        <input id={`item-${item.key}-qty`} inputMode="decimal" value={item.quantity} maxLength={11} aria-describedby={describedBy} aria-invalid={invalid} required onInput={(e) => updateItem(item.key, { quantity: e.currentTarget.value })} />
                      )}
                    </Field>
                    <Field id={`item-${item.key}-unit`} label={t.invoices.unit} optional>
                      {(describedBy) => (
                        <input id={`item-${item.key}-unit`} value={item.unit} maxLength={LIMITS.unit} aria-describedby={describedBy} placeholder="kg" onInput={(e) => updateItem(item.key, { unit: e.currentTarget.value, autoFilled: false })} />
                      )}
                    </Field>
                    <Field id={`item-${item.key}-price`} label={t.invoices.unitPrice} error={errors[`item-${item.key}-price`]}>
                      {(describedBy, invalid) => (
                        <input id={`item-${item.key}-price`} inputMode="decimal" value={item.price} maxLength={16} aria-describedby={describedBy} aria-invalid={invalid} required onInput={(e) => updateItem(item.key, { price: e.currentTarget.value, autoFilled: false })} />
                      )}
                    </Field>
                    {registered && (
                      <Field id={`item-${item.key}-rate`} label={t.invoices.gstRate}>
                        {(describedBy) => (
                          <select
                            id={`item-${item.key}-rate`}
                            value={String(item.rateBp)}
                            aria-describedby={describedBy}
                            onChange={(e) => {
                              const value = Number(e.currentTarget.value);
                              if (isGstRateBp(value)) updateItem(item.key, { rateBp: value, autoFilled: false });
                            }}
                          >
                            {GST_RATES_BP.map((rate) => (
                              <option key={rate} value={String(rate)}>
                                {formatRate(rate)}
                              </option>
                            ))}
                          </select>
                        )}
                      </Field>
                    )}
                    {registered && (
                      <Field id={`item-${item.key}-hsn`} label={t.invoices.hsn} error={errors[`item-${item.key}-hsn`]} optional>
                        {(describedBy, invalid) => (
                          <input
                            id={`item-${item.key}-hsn`}
                            inputMode="numeric"
                            value={item.hsn}
                            maxLength={11}
                            autocomplete="off"
                            aria-describedby={describedBy}
                            aria-invalid={invalid}
                            onInput={(e) => updateItem(item.key, { hsn: e.currentTarget.value, autoFilled: false })}
                          />
                        )}
                      </Field>
                    )}
                    <div class="field item-amount">
                      <span class="label-like">{t.invoices.amount}</span>
                      <p class="static-value">{parsed ? <Money paise={lineAmount(parsed)} /> : '-'}</p>
                    </div>
                  </div>
                  {draft.items.length > 1 && (
                    <button type="button" class="button button-ghost small" onClick={() => setDraft((d) => ({ ...d, items: d.items.filter((x) => x.key !== item.key) }))}>
                      {t.invoices.removeItem(n)}
                    </button>
                  )}
                </fieldset>
              </li>
            );
          })}
        </ol>
        <button
          type="button"
          class="button button-secondary"
          disabled={draft.items.length >= MAX_ITEMS}
          onClick={() => {
            const item = emptyItem(draft.items.at(-1)?.rateBp ?? defaultRate);
            setDraft((d) => ({ ...d, items: [...d.items, item] }));
            requestFocus(`item-${item.key}-desc`);
          }}
        >
          {t.invoices.addItem}
        </button>
        {draft.items.length >= MAX_ITEMS && <p class="hint">{t.invoices.errors.tooManyItems}</p>}
      </section>

      <section class="panel">
        <Field id="bill-notes" label={t.invoices.notes} hint={t.invoices.notesHint} optional>
          {(describedBy) => <textarea id="bill-notes" rows={2} maxLength={LIMITS.notes} value={draft.notes} aria-describedby={describedBy} onInput={(e) => update({ notes: e.currentTarget.value })} />}
        </Field>
      </section>

      <section class="panel totals-panel" aria-label={t.invoices.total}>
        <dl class="totals">
          {totals.mode !== 'none' && (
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
          <dd class="grand" aria-live="polite">
            <Money paise={totals.grandTotalPaise} />
          </dd>
        </dl>
        <div class="actions">
          <button type="submit" class="button button-primary">
            {t.common.save}
          </button>
          <ButtonLink href={existing ? href.bill(existing.id) : href.bills}>{t.common.cancel}</ButtonLink>
        </div>
      </section>
    </form>
  );
}
