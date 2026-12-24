import { useState } from 'preact/hooks';
import { formatMobile, normaliseMobile } from '../../domain/contact';
import { checkGstin, isStateCode, STATES, type StateCode } from '../../domain/gst';
import { newId } from '../../domain/ids';
import { isLanguage, LANGUAGES, type Customer, type Language } from '../../domain/types';
import { LIMITS } from '../../domain/validate';
import { MESSAGES } from '../../i18n';
import { ButtonLink, EmptyState, Field, Money, PagedList, PageTitle } from '../components';
import { useApp } from '../context';
import { href, navigate } from '../router';
import { billSummaries } from '../selectors';

export function Customers() {
  const { t, data } = useApp();
  // One pass over the bills instead of one per customer.
  const statsByCustomer = new Map<string, { bills: number; due: number }>();
  for (const b of billSummaries(data)) {
    const stats = statsByCustomer.get(b.customer.id) ?? { bills: 0, due: 0 };
    stats.bills += 1;
    if (b.status !== 'paid') stats.due += b.balance;
    statsByCustomer.set(b.customer.id, stats);
  }
  const customers = [...data.customers].sort((a, b) => a.name.localeCompare(b.name));

  return (
    <div>
      <div class="page-head">
        <PageTitle title={t.customers.title}>{t.customers.title}</PageTitle>
        <ButtonLink href={href.newCustomer()} variant="primary">
          {t.customers.add}
        </ButtonLink>
      </div>
      {customers.length === 0 ? (
        <EmptyState title={t.customers.emptyTitle} body={t.customers.emptyBody} />
      ) : (
        <PagedList
          items={customers}
          label={t.customers.title}
          resetKey="customers"
          render={(c) => {
            const stats = statsByCustomer.get(c.id) ?? { bills: 0, due: 0 };
            return (
              <li key={c.id} class="card customer-row">
                <div>
                  <h2 class="card-title">
                    <a href={href.customer(c.id)}>{c.name}</a>
                  </h2>
                  <p class="muted">
                    {c.phone ? formatMobile(c.phone) : ''}
                    {c.phone ? ' · ' : ''}
                    {MESSAGES[c.language].languageName} · {t.customers.bills}: {stats.bills}
                  </p>
                </div>
                <div class="bill-amounts">
                  <span class="muted small">{t.customers.outstanding}</span>
                  <Money paise={stats.due} class="amount-lg" />
                  <ButtonLink href={href.newBill(c.id)}>{t.invoices.newInvoice}</ButtonLink>
                </div>
              </li>
            );
          }}
        />
      )}
    </div>
  );
}

interface CustomerDraft {
  name: string;
  phone: string;
  address: string;
  gstin: string;
  stateCode: StateCode;
  language: Language;
}

type CustomerErrors = Partial<Record<'name' | 'phone' | 'gstin', string>>;

export function CustomerEditor({ customerId, next }: { customerId: string | null; next: 'newBill' | null }) {
  const { t, data, dispatch, notify } = useApp();
  const existing = customerId ? data.customers.find((c) => c.id === customerId) : undefined;
  const title = existing ? t.customers.edit : t.customers.add;
  const [draft, setDraft] = useState<CustomerDraft>(() =>
    existing
      ? { name: existing.name, phone: existing.phone, address: existing.address, gstin: existing.gstin, stateCode: existing.stateCode, language: existing.language }
      : { name: '', phone: '', address: '', gstin: '', stateCode: data.business?.stateCode ?? '29', language: data.language },
  );
  const [errors, setErrors] = useState<CustomerErrors>({});

  if (customerId && !existing) {
    return (
      <div class="narrow">
        <PageTitle title={t.common.notFound}>{t.common.notFound}</PageTitle>
        <ButtonLink href={href.customers}>{t.common.back}</ButtonLink>
      </div>
    );
  }

  const update = (patch: Partial<CustomerDraft>): void => setDraft((d) => ({ ...d, ...patch }));
  const hasBills = existing ? data.invoices.some((inv) => inv.customerId === existing.id) : false;

  const onSubmit = (event: Event): void => {
    event.preventDefault();
    const errs: CustomerErrors = {};
    const name = draft.name.trim();
    if (name === '') errs.name = t.customers.errors.name;
    let phone = '';
    if (draft.phone.trim() !== '') {
      const normalised = normaliseMobile(draft.phone);
      if (normalised === null) errs.phone = t.customers.errors.phone;
      else phone = normalised;
    }
    let gstin = '';
    let stateCode = draft.stateCode;
    if (draft.gstin.trim() !== '') {
      const check = checkGstin(draft.gstin);
      if (!check.ok) errs.gstin = check.error === 'format' ? t.settings.errors.gstinFormat : check.error === 'state' ? t.settings.errors.gstinState : t.settings.errors.gstinChecksum;
      else {
        gstin = check.gstin;
        // A registered customer's place of supply is the state in their GSTIN.
        stateCode = check.stateCode;
      }
    }
    setErrors(errs);
    const firstError = (['name', 'phone', 'gstin'] as const).find((k) => errs[k]);
    if (firstError) {
      document.getElementById(`cust-${firstError}`)?.focus();
      return;
    }
    const customer: Customer = {
      id: existing?.id ?? newId(),
      name,
      phone,
      address: draft.address.trim(),
      gstin,
      stateCode,
      language: draft.language,
      createdAt: existing?.createdAt ?? new Date().toISOString(),
    };
    const result = dispatch({ type: 'saveCustomer', customer });
    if (!result.ok) {
      if (result.error === 'duplicatePhone') {
        setErrors({ phone: t.customers.errors.duplicate });
        document.getElementById('cust-phone')?.focus();
      } else notify(result.error === 'limitReached' ? t.common.limitReached : t.common.saveFailed, 'error');
      return;
    }
    notify(t.common.savedToast);
    navigate(next === 'newBill' ? href.newBill(customer.id) : href.customers);
  };

  const onDelete = (): void => {
    if (!existing) return;
    if (hasBills) {
      notify(t.customers.deleteBlocked, 'error');
      return;
    }
    if (!window.confirm(t.common.confirmDelete)) return;
    const result = dispatch({ type: 'deleteCustomer', customerId: existing.id });
    if (result.ok) {
      notify(t.common.deletedToast);
      navigate(href.customers);
    } else notify(result.error === 'customerHasInvoices' ? t.customers.deleteBlocked : t.common.saveFailed, 'error');
  };

  return (
    <form class="narrow" onSubmit={onSubmit} noValidate>
      <PageTitle title={title}>{title}</PageTitle>
      <div class="panel">
        <Field id="cust-name" label={t.customers.name} error={errors.name}>
          {(describedBy, invalid) => (
            <input id="cust-name" value={draft.name} maxLength={LIMITS.name} autocomplete="off" aria-describedby={describedBy} aria-invalid={invalid} required onInput={(e) => update({ name: e.currentTarget.value })} />
          )}
        </Field>
        <Field id="cust-phone" label={t.customers.phone} hint={t.customers.phoneHint} error={errors.phone} optional>
          {(describedBy, invalid) => (
            <input id="cust-phone" type="tel" inputMode="tel" autocomplete="off" value={draft.phone} maxLength={20} aria-describedby={describedBy} aria-invalid={invalid} onInput={(e) => update({ phone: e.currentTarget.value })} />
          )}
        </Field>
        <Field id="cust-language" label={t.customers.language}>
          {(describedBy) => (
            <select
              id="cust-language"
              value={draft.language}
              aria-describedby={describedBy}
              onChange={(e) => {
                const value = e.currentTarget.value;
                if (isLanguage(value)) update({ language: value });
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
        <Field id="cust-address" label={t.customers.address} optional>
          {(describedBy) => <textarea id="cust-address" rows={2} value={draft.address} maxLength={LIMITS.address} aria-describedby={describedBy} onInput={(e) => update({ address: e.currentTarget.value })} />}
        </Field>
        <Field id="cust-state" label={t.customers.state} hint={t.customers.stateHint}>
          {(describedBy) => (
            <select
              id="cust-state"
              value={draft.stateCode}
              aria-describedby={describedBy}
              onChange={(e) => {
                const value = e.currentTarget.value;
                if (isStateCode(value)) update({ stateCode: value });
              }}
            >
              {STATES.map((s) => (
                <option key={s.code} value={s.code}>
                  {s.name}
                </option>
              ))}
            </select>
          )}
        </Field>
        <Field id="cust-gstin" label={t.customers.gstin} hint={t.customers.gstinHint} error={errors.gstin} optional>
          {(describedBy, invalid) => (
            <input id="cust-gstin" value={draft.gstin} maxLength={15} autocapitalize="characters" autocomplete="off" spellcheck={false} aria-describedby={describedBy} aria-invalid={invalid} onInput={(e) => update({ gstin: e.currentTarget.value })} />
          )}
        </Field>
        <div class="actions">
          <button type="submit" class="button button-primary">
            {t.common.save}
          </button>
          <ButtonLink href={next === 'newBill' ? href.newBill() : href.customers}>{t.common.cancel}</ButtonLink>
          {existing && (
            <button type="button" class="button button-danger" onClick={onDelete}>
              {t.common.delete}
            </button>
          )}
        </div>
        {existing && hasBills && <p class="hint">{t.customers.deleteBlocked}</p>}
      </div>
    </form>
  );
}
