import { useState } from 'preact/hooks';
import { ButtonLink, DateText, EmptyState, Money, PagedList, PageTitle, StatusChip } from '../components';
import { useApp } from '../context';
import { href } from '../router';
import { billSummaries } from '../selectors';

type Filter = 'all' | 'unpaid' | 'paid';

export function InvoiceList() {
  const { t, data } = useApp();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');

  if (!data.business) {
    return (
      <div>
        <PageTitle title={t.invoices.title}>{t.invoices.title}</PageTitle>
        <EmptyState title={t.invoices.emptyTitle} body={t.invoices.setupFirst}>
          <ButtonLink href={href.settings} variant="primary">
            {t.invoices.setupLink}
          </ButtonLink>
        </EmptyState>
      </div>
    );
  }

  const all = billSummaries(data);
  const needle = query.trim().toLowerCase();
  const shown = all
    .filter((b) => (filter === 'all' ? true : filter === 'paid' ? b.status === 'paid' : b.status !== 'paid'))
    .filter((b) => needle === '' || b.customer.name.toLowerCase().includes(needle) || b.invoice.number.toLowerCase().includes(needle))
    .sort((a, b) => b.invoice.issueDate.localeCompare(a.invoice.issueDate) || b.invoice.number.localeCompare(a.invoice.number));

  return (
    <div>
      <div class="page-head">
        <PageTitle title={t.invoices.title}>{t.invoices.title}</PageTitle>
        <ButtonLink href={href.newBill()} variant="primary">
          {t.invoices.newInvoice}
        </ButtonLink>
      </div>

      {all.length === 0 ? (
        <EmptyState title={t.invoices.emptyTitle} body={t.invoices.emptyBody} />
      ) : (
        <>
          <div class="toolbar" role="search">
            <label class="toolbar-search">
              <span class="visually-hidden">{t.common.search}</span>
              <input type="search" value={query} placeholder={t.invoices.searchPlaceholder} onInput={(e) => setQuery(e.currentTarget.value)} maxLength={120} />
            </label>
            <fieldset class="segmented">
              <legend class="visually-hidden">{t.invoices.filterLabel}</legend>
              {(['all', 'unpaid', 'paid'] as const).map((value) => (
                <label key={value} class={filter === value ? 'selected' : ''}>
                  <input type="radio" name="bill-filter" value={value} checked={filter === value} onChange={() => setFilter(value)} />
                  {value === 'all' ? t.invoices.filterAll : value === 'unpaid' ? t.invoices.filterUnpaid : t.invoices.filterPaid}
                </label>
              ))}
            </fieldset>
          </div>
          {shown.length === 0 ? (
            <p class="muted" role="status">
              {t.invoices.noMatches}
            </p>
          ) : (
            <PagedList
              items={shown}
              label={t.invoices.title}
              resetKey={`${filter}|${needle}`}
              render={(bill) => (
                <li key={bill.invoice.id} class="card bill-row">
                  <div>
                    <h2 class="card-title">
                      <a href={href.bill(bill.invoice.id)}>{bill.invoice.number}</a>
                    </h2>
                    <p class="muted">
                      {bill.customer.name} · <DateText date={bill.invoice.issueDate} />
                    </p>
                    <StatusChip total={bill.totals.grandTotalPaise} paid={bill.paid} dueDate={bill.invoice.dueDate} />
                  </div>
                  <div class="bill-amounts">
                    <Money paise={bill.totals.grandTotalPaise} class="amount-lg" />
                    {bill.status !== 'paid' && bill.paid > 0 && (
                      <span class="muted small">
                        {t.invoices.balance}: <Money paise={bill.balance} />
                      </span>
                    )}
                  </div>
                </li>
              )}
            />
          )}
        </>
      )}
    </div>
  );
}
