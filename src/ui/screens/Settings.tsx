import { useRef, useState } from 'preact/hooks';
import { normaliseMobile, normaliseUpiId } from '../../domain/contact';
import { toCsv } from '../../domain/csv';
import { formatDate } from '../../domain/dates';
import { checkGstin, isStateCode, STATES, type StateCode } from '../../domain/gst';
import { paiseToPlain } from '../../domain/money';
import { isLanguage, LANGUAGES, type Business } from '../../domain/types';
import { LIMITS, parseAppData, PREFIX_PATTERN } from '../../domain/validate';
import { MESSAGES } from '../../i18n';
import { Field, PageTitle } from '../components';
import { useApp } from '../context';
import { downloadBackup } from '../backup';
import { downloadText } from '../download';
import { href, navigate } from '../router';
import { openBills } from '../selectors';

/** Largest backup file read, far above any realistic shop's data. */
const MAX_BACKUP_BYTES = 20 * 1024 * 1024;

interface BusinessDraft {
  name: string;
  address: string;
  phone: string;
  gstin: string;
  stateCode: StateCode;
  upiId: string;
  invoicePrefix: string;
  paymentTermDays: string;
  roundTotals: boolean;
}

type BusinessErrors = Partial<Record<'name' | 'phone' | 'gstin' | 'upiId' | 'invoicePrefix' | 'paymentTermDays', string>>;

export function Settings() {
  const { t, data } = useApp();
  const title = data.business ? t.settings.title : t.settings.setupTitle;
  return (
    <div class="narrow">
      <PageTitle title={title}>{title}</PageTitle>
      <BusinessForm key={data.business ? 'edit' : 'setup'} />
      {data.business && (
        <>
          <LanguageSection />
          <BackupSection />
          <DangerSection />
        </>
      )}
    </div>
  );
}

function BusinessForm() {
  const { t, data, dispatch, notify } = useApp();
  const existing = data.business;
  const [draft, setDraft] = useState<BusinessDraft>(() => ({
    name: existing?.name ?? '',
    address: existing?.address ?? '',
    phone: existing?.phone ?? '',
    gstin: existing?.gstin ?? '',
    stateCode: existing?.stateCode ?? '29',
    upiId: existing?.upiId ?? '',
    invoicePrefix: existing?.invoicePrefix ?? 'INV',
    paymentTermDays: String(existing?.paymentTermDays ?? 15),
    roundTotals: existing?.roundTotals ?? true,
  }));
  const [errors, setErrors] = useState<BusinessErrors>({});
  const update = (patch: Partial<BusinessDraft>): void => setDraft((d) => ({ ...d, ...patch }));

  const onSubmit = (event: Event): void => {
    event.preventDefault();
    const errs: BusinessErrors = {};
    const name = draft.name.trim();
    if (name === '') errs.name = t.settings.errors.name;

    let phone = '';
    if (draft.phone.trim() !== '') {
      const n = normaliseMobile(draft.phone);
      if (n === null) errs.phone = t.settings.errors.phone;
      else phone = n;
    }

    let gstin = '';
    if (draft.gstin.trim() !== '') {
      const check = checkGstin(draft.gstin);
      if (!check.ok) errs.gstin = check.error === 'format' ? t.settings.errors.gstinFormat : check.error === 'state' ? t.settings.errors.gstinState : t.settings.errors.gstinChecksum;
      else if (check.stateCode !== draft.stateCode) errs.gstin = t.settings.errors.gstinStateMismatch;
      else gstin = check.gstin;
    }

    let upiId = '';
    if (draft.upiId.trim() !== '') {
      const u = normaliseUpiId(draft.upiId);
      if (u === null) errs.upiId = t.settings.errors.upi;
      else upiId = u;
    }

    const prefix = draft.invoicePrefix.trim();
    if (!PREFIX_PATTERN.test(prefix)) errs.invoicePrefix = t.settings.errors.prefix;
    const terms = /^\d{1,3}$/u.test(draft.paymentTermDays.trim()) ? Number(draft.paymentTermDays.trim()) : NaN;
    if (!(terms >= 0 && terms <= 365)) errs.paymentTermDays = t.settings.errors.terms;

    setErrors(errs);
    const order = ['name', 'phone', 'gstin', 'upiId', 'invoicePrefix', 'paymentTermDays'] as const;
    const first = order.find((k) => errs[k]);
    if (first) {
      document.getElementById(`biz-${first}`)?.focus();
      return;
    }
    const business: Business = {
      name,
      address: draft.address.trim(),
      phone,
      gstin,
      stateCode: draft.stateCode,
      upiId,
      invoicePrefix: prefix,
      paymentTermDays: terms,
      roundTotals: draft.roundTotals,
    };
    const result = dispatch({ type: 'saveBusiness', business });
    if (!result.ok) {
      notify(t.common.saveFailed, 'error');
      return;
    }
    notify(t.common.savedToast);
    if (!existing) navigate(href.dues);
  };

  return (
    <form class="panel" onSubmit={onSubmit} noValidate aria-labelledby="shop-heading">
      <h2 id="shop-heading">{t.settings.shop}</h2>
      <p class="muted">{existing ? t.settings.shopIntro : t.settings.setupIntro}</p>
      <Field id="biz-name" label={t.settings.shopName} error={errors.name}>
        {(d, invalid) => <input id="biz-name" value={draft.name} maxLength={LIMITS.name} autocomplete="organization" aria-describedby={d} aria-invalid={invalid} required onInput={(e) => update({ name: e.currentTarget.value })} />}
      </Field>
      <Field id="biz-address" label={t.settings.address} optional>
        {(d) => <textarea id="biz-address" rows={2} value={draft.address} maxLength={LIMITS.address} aria-describedby={d} onInput={(e) => update({ address: e.currentTarget.value })} />}
      </Field>
      <Field id="biz-phone" label={t.settings.phone} error={errors.phone} optional>
        {(d, invalid) => <input id="biz-phone" type="tel" inputMode="tel" autocomplete="tel" value={draft.phone} maxLength={20} aria-describedby={d} aria-invalid={invalid} onInput={(e) => update({ phone: e.currentTarget.value })} />}
      </Field>
      <Field id="biz-state" label={t.settings.state}>
        {(d) => (
          <select
            id="biz-state"
            value={draft.stateCode}
            aria-describedby={d}
            onChange={(e) => {
              const v = e.currentTarget.value;
              if (isStateCode(v)) update({ stateCode: v });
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
      <Field id="biz-gstin" label={t.settings.gstin} hint={t.settings.gstinHint} error={errors.gstin} optional>
        {(d, invalid) => (
          <input id="biz-gstin" value={draft.gstin} maxLength={15} autocapitalize="characters" autocomplete="off" spellcheck={false} aria-describedby={d} aria-invalid={invalid} onInput={(e) => update({ gstin: e.currentTarget.value })} />
        )}
      </Field>
      <Field id="biz-upiId" label={t.settings.upiId} hint={t.settings.upiHint} error={errors.upiId} optional>
        {(d, invalid) => (
          <input id="biz-upiId" value={draft.upiId} maxLength={320} autocapitalize="none" autocomplete="off" spellcheck={false} aria-describedby={d} aria-invalid={invalid} onInput={(e) => update({ upiId: e.currentTarget.value })} />
        )}
      </Field>
      <div class="grid-2">
        <Field id="biz-invoicePrefix" label={t.settings.prefix} hint={t.settings.prefixHint} error={errors.invoicePrefix}>
          {(d, invalid) => (
            <input id="biz-invoicePrefix" value={draft.invoicePrefix} maxLength={LIMITS.prefix} autocapitalize="characters" autocomplete="off" aria-describedby={d} aria-invalid={invalid} required onInput={(e) => update({ invoicePrefix: e.currentTarget.value })} />
          )}
        </Field>
        <Field id="biz-paymentTermDays" label={t.settings.terms} hint={t.settings.termsHint} error={errors.paymentTermDays}>
          {(d, invalid) => (
            <input id="biz-paymentTermDays" inputMode="numeric" value={draft.paymentTermDays} maxLength={3} aria-describedby={d} aria-invalid={invalid} required onInput={(e) => update({ paymentTermDays: e.currentTarget.value })} />
          )}
        </Field>
      </div>
      <div class="field checkbox">
        <input id="biz-round" type="checkbox" checked={draft.roundTotals} onChange={(e) => update({ roundTotals: e.currentTarget.checked })} />
        <label for="biz-round">{t.settings.round}</label>
      </div>
      <div class="actions">
        <button type="submit" class="button button-primary">
          {t.common.save}
        </button>
      </div>
    </form>
  );
}

function LanguageSection() {
  const { t, data, dispatch } = useApp();
  return (
    <section class="panel" aria-labelledby="lang-heading">
      <h2 id="lang-heading">{t.settings.interfaceLanguage}</h2>
      <Field id="set-lang" label={t.settings.interfaceLanguage}>
        {(d) => (
          <select
            id="set-lang"
            value={data.language}
            aria-describedby={d}
            onChange={(e) => {
              const v = e.currentTarget.value;
              if (isLanguage(v)) dispatch({ type: 'setLanguage', language: v });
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
    </section>
  );
}

function BackupSection() {
  const { t, data, today, dispatch, notify } = useApp();
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  const exportCsv = (): void => {
    const rows: (string | number)[][] = [['Bill number', 'Customer', 'Mobile', 'Bill date', 'Pay by', 'Days overdue', 'Total (INR)', 'Paid (INR)', 'Balance (INR)']];
    for (const b of openBills(data, today)) {
      rows.push([b.invoice.number, b.customer.name, b.customer.phone, b.invoice.issueDate, b.invoice.dueDate, Math.max(0, b.daysOverdue), paiseToPlain(b.totals.grandTotalPaise), paiseToPlain(b.paid), paiseToPlain(b.balance)]);
    }
    downloadText(`bahi-unpaid-${today}.csv`, toCsv(rows), 'text/csv;charset=utf-8');
  };

  const onFile = async (file: File): Promise<void> => {
    if (file.size > MAX_BACKUP_BYTES) {
      notify(t.settings.importError, 'error');
      return;
    }
    setBusy(true);
    try {
      const text = await file.text();
      let parsed: unknown;
      try {
        parsed = JSON.parse(text);
      } catch {
        notify(t.settings.importError, 'error');
        return;
      }
      const result = parseAppData(parsed);
      if (!result.ok) {
        notify(t.settings.importError, 'error');
        return;
      }
      if (!window.confirm(t.settings.importConfirm)) return;
      // The file just restored is itself a backup, so count it as one.
      const applied = dispatch({ type: 'replaceAll', data: { ...result.data, lastBackup: today } });
      notify(applied.ok ? MESSAGES[result.data.language].settings.imported : t.common.saveFailed, applied.ok ? 'info' : 'error');
    } catch {
      notify(t.settings.importError, 'error');
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  return (
    <section class="panel" aria-labelledby="backup-heading">
      <h2 id="backup-heading">{t.settings.backup}</h2>
      <p class="muted">{t.settings.backupIntro}</p>
      <p class="muted">{data.lastBackup === null ? t.settings.noBackup : t.settings.lastBackup(formatDate(data.lastBackup, t.locale))}</p>
      <p class="muted">{t.settings.iphoneHint}</p>
      <div class="actions">
        <button type="button" class="button button-primary" onClick={() => downloadBackup(data, today, dispatch)}>
          {t.settings.exportJson}
        </button>
        <label class={`button button-secondary${busy ? ' is-busy' : ''}`}>
          {busy ? t.common.loading : t.settings.importJson}
          <input
            ref={fileRef}
            class="visually-hidden"
            type="file"
            accept="application/json,.json"
            disabled={busy}
            onChange={(e) => {
              const file = e.currentTarget.files?.[0];
              if (file) void onFile(file);
            }}
          />
        </label>
        <button type="button" class="button button-secondary" onClick={exportCsv}>
          {t.settings.exportCsv}
        </button>
      </div>
    </section>
  );
}

function DangerSection() {
  const { t, dispatch, notify } = useApp();
  return (
    <section class="panel panel-danger" aria-labelledby="danger-heading">
      <h2 id="danger-heading">{t.settings.danger}</h2>
      <p class="muted">{t.settings.dangerIntro}</p>
      <button
        type="button"
        class="button button-danger"
        onClick={() => {
          if (!window.confirm(t.settings.deleteAllConfirm)) return;
          const result = dispatch({ type: 'deleteAll' });
          notify(result.ok ? t.settings.deletedAll : t.common.saveFailed, result.ok ? 'info' : 'error');
          if (result.ok) navigate(href.dues);
        }}
      >
        {t.settings.deleteAll}
      </button>
    </section>
  );
}
