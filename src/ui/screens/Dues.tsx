import { formatDate } from '../../domain/dates';
import { sampleData } from '../../domain/sample';
import { ButtonLink, DateText, EmptyState, Money, PagedList, PageTitle, StatusChip } from '../components';
import { useApp } from '../context';
import { href } from '../router';
import { downloadBackup } from '../backup';
import { backupNudge, collectedInMonth, lastReminder, openBills } from '../selectors';

export function Dues() {
  const { t, data, today, dispatch } = useApp();

  if (!data.business || data.invoices.length === 0) {
    return (
      <div>
        <PageTitle title={t.dues.title}>{t.dues.title}</PageTitle>
        <EmptyState title={t.dues.noBillsTitle} body={t.dues.noBillsBody}>
          <ButtonLink href={data.business ? href.newBill() : href.settings} variant="primary">
            {data.business ? t.dues.newInvoice : t.invoices.setupLink}
          </ButtonLink>
          {!data.business && data.customers.length === 0 && (
            <button type="button" class="button button-secondary" onClick={() => dispatch({ type: 'replaceAll', data: sampleData(today, data.language) })}>
              {t.dues.loadSample}
            </button>
          )}
        </EmptyState>
        {!data.business && data.customers.length === 0 && <p class="hint center">{t.dues.sampleNote}</p>}
      </div>
    );
  }

  const open = openBills(data, today);
  const totalDue = open.reduce((sum, b) => sum + b.balance, 0);
  const overdue = open.filter((b) => b.daysOverdue > 0);
  const overdueSum = overdue.reduce((sum, b) => sum + b.balance, 0);

  return (
    <div>
      <div class="page-head">
        <PageTitle title={t.dues.title}>{t.dues.title}</PageTitle>
        <ButtonLink href={href.newBill()} variant="primary">
          {t.dues.newInvoice}
        </ButtonLink>
      </div>
      <dl class="stats">
        <div class="stat">
          <dt>{t.dues.totalDue}</dt>
          <dd>
            <Money paise={totalDue} />
            <span class="stat-sub">{t.dues.billsCount(open.length)}</span>
          </dd>
        </div>
        <div class={`stat${overdueSum > 0 ? ' stat-alert' : ''}`}>
          <dt>{t.dues.overdue}</dt>
          <dd>
            <Money paise={overdueSum} />
            <span class="stat-sub">{t.dues.billsCount(overdue.length)}</span>
          </dd>
        </div>
        <div class="stat">
          <dt>{t.dues.collectedThisMonth}</dt>
          <dd>
            <Money paise={collectedInMonth(data, today)} />
          </dd>
        </div>
      </dl>

      <BackupNudge />

      {open.length === 0 ? (
        <EmptyState title={t.dues.emptyTitle} body={t.dues.emptyBody} />
      ) : (
        <PagedList
          items={open}
          label={t.dues.title}
          resetKey="dues"
          render={(bill) => {
            const reminded = lastReminder(bill.invoice);
            return (
              <li key={bill.invoice.id} class="card due-card">
                <div class="due-main">
                  <h2 class="card-title">
                    <a href={href.bill(bill.invoice.id)}>{bill.customer.name}</a>
                  </h2>
                  <p class="muted">
                    {bill.invoice.number} · {t.invoices.dueDate}: <DateText date={bill.invoice.dueDate} />
                  </p>
                  <StatusChip total={bill.totals.grandTotalPaise} paid={bill.paid} dueDate={bill.invoice.dueDate} />
                  <p class="muted small">{reminded ? t.dues.lastReminded(formatDate(reminded, t.locale)) : t.dues.neverReminded}</p>
                </div>
                <div class="due-side">
                  <Money paise={bill.balance} class="amount-lg" />
                  <ButtonLink href={href.remind(bill.invoice.id)} variant="primary" aria-label={`${t.dues.remind}: ${bill.customer.name}, ${bill.invoice.number}`}>
                    {t.dues.remind}
                  </ButtonLink>
                </div>
              </li>
            );
          }}
        />
      )}
    </div>
  );
}


function BackupNudge() {
  const { t, data, today, dispatch } = useApp();
  const nudge = backupNudge(data, today);
  if (!nudge) return null;
  return (
    <section class="notice no-print" aria-labelledby="backup-nudge-heading">
      <h2 id="backup-nudge-heading" class="notice-title">
        {t.dues.backupTitle}
      </h2>
      <p>{nudge.kind === 'never' ? t.dues.backupNever : t.dues.backupOld(nudge.days)}</p>
      <button type="button" class="button button-secondary" onClick={() => downloadBackup(data, today, dispatch)}>
        {t.settings.exportJson}
      </button>
    </section>
  );
}
