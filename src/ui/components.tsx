import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { encode } from 'uqr';
import { formatDate, type IsoDate } from '../domain/dates';
import { daysOverdue, paymentStatus } from '../domain/invoice';
import { formatRupees, type Paise } from '../domain/money';
import { useApp } from './context';

interface FieldProps {
  id: string;
  label: string;
  hint?: string | undefined;
  error?: string | undefined;
  optional?: boolean;
  children: (describedBy: string | undefined, invalid: boolean) => ComponentChildren;
}

/** Label, control, hint and error wired together for screen readers. */
export function Field({ id, label, hint, error, optional = false, children }: FieldProps) {
  const { t } = useApp();
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(' ') || undefined;
  return (
    <div class={`field${error ? ' field-invalid' : ''}`}>
      <label for={id}>
        {label}
        {optional && <span class="optional"> ({t.common.optional})</span>}
      </label>
      {children(describedBy, Boolean(error))}
      {hint && (
        <p class="hint" id={hintId}>
          {hint}
        </p>
      )}
      {error && (
        <p class="error-text" id={errorId}>
          {error}
        </p>
      )}
    </div>
  );
}

/** Page heading; sets the tab title. The shell moves focus here after navigation. */
export function PageTitle({ children, title }: { children: ComponentChildren; title: string }) {
  const { t } = useApp();
  useEffect(() => {
    document.title = `${title} · ${t.app.name}`;
  }, [title, t.app.name]);
  return (
    <h1 tabIndex={-1} class="page-title">
      {children}
    </h1>
  );
}

export function EmptyState({ title, body, children }: { title: string; body: string; children?: ComponentChildren }) {
  return (
    <section class="empty" aria-label={title}>
      <h2>{title}</h2>
      <p>{body}</p>
      {children && <div class="actions">{children}</div>}
    </section>
  );
}

export function Money({ paise, class: className }: { paise: Paise; class?: string }) {
  return <span class={`money${className ? ` ${className}` : ''}`}>{formatRupees(paise)}</span>;
}

/** Paid, part paid, due soon, due today or overdue, as a coloured label with text. */
export function StatusChip({ total, paid, dueDate }: { total: Paise; paid: Paise; dueDate: IsoDate }) {
  const { t, today } = useApp();
  const status = paymentStatus(total, paid);
  if (status === 'paid') return <span class="chip chip-paid">{t.status.paid}</span>;
  const days = daysOverdue(dueDate, today);
  const timing =
    days > 0 ? (
      <span class="chip chip-overdue">{t.status.overdueBy(days)}</span>
    ) : days === 0 ? (
      <span class="chip chip-today">{t.status.dueToday}</span>
    ) : (
      <span class="chip chip-upcoming">{t.status.dueIn(-days)}</span>
    );
  return (
    <span class="chips">
      {status === 'partial' && <span class="chip chip-partial">{t.status.partial}</span>}
      {timing}
    </span>
  );
}

export function DateText({ date }: { date: IsoDate }) {
  const { t } = useApp();
  return <time dateTime={date}>{formatDate(date, t.locale)}</time>;
}

/** QR code drawn as one SVG path; no canvas, no inline script, works in print. */
export function QrCode({ text, label, size = 168 }: { text: string; label: string; size?: number }) {
  const qr = encode(text, { ecc: 'M', border: 2 });
  let path = '';
  qr.data.forEach((row, y) => {
    row.forEach((dark, x) => {
      if (dark) path += `M${x} ${y}h1v1h-1z`;
    });
  });
  return (
    <svg class="qr" role="img" aria-label={label} width={size} height={size} viewBox={`0 0 ${qr.size} ${qr.size}`} shape-rendering="crispEdges">
      <rect width={qr.size} height={qr.size} fill="#fff" />
      <path d={path} fill="#000" />
    </svg>
  );
}

interface ButtonLinkProps {
  href: string;
  children: ComponentChildren;
  variant?: 'primary' | 'secondary';
  'aria-label'?: string;
}

export function ButtonLink({ href, children, variant = 'secondary', 'aria-label': ariaLabel }: ButtonLinkProps) {
  return (
    <a href={href} class={`button button-${variant}`} aria-label={ariaLabel}>
      {children}
    </a>
  );
}

/** Rows shown at first and added per "Show more" click in long lists. */
export const PAGE_SIZE = 50;

/**
 * Renders the first rows of a long list and a button for the next page, so a
 * shop with thousands of bills stays quick on a low-end phone.
 */
export function PagedList<T>({ items, label, render, resetKey }: { items: readonly T[]; label: string; render: (item: T) => ComponentChildren; resetKey: string }) {
  const { t } = useApp();
  const [state, setState] = useState({ key: resetKey, count: PAGE_SIZE });
  // Any change of search or filter starts again from the first page, even when
  // it returns to an earlier value. The derived count avoids a flash of rows.
  useEffect(() => {
    setState((prev) => (prev.key === resetKey ? prev : { key: resetKey, count: PAGE_SIZE }));
  }, [resetKey]);
  const count = state.key === resetKey ? state.count : PAGE_SIZE;
  const hidden = Math.max(0, items.length - count);
  return (
    <>
      <ul class="cards" aria-label={label}>
        {items.slice(0, count).map(render)}
      </ul>
      {hidden > 0 && (
        <div class="actions center-actions">
          <button type="button" class="button button-secondary" onClick={() => setState({ key: resetKey, count: count + PAGE_SIZE })}>
            {t.common.showMore(hidden)}
          </button>
        </div>
      )}
    </>
  );
}
