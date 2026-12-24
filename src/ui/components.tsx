import type { ComponentChildren } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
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

/** Page heading that receives focus on navigation, and sets the tab title. */
export function PageTitle({ children, title }: { children: ComponentChildren; title: string }) {
  const ref = useRef<HTMLHeadingElement>(null);
  const { t } = useApp();
  useEffect(() => {
    document.title = `${title} · ${t.app.name}`;
    ref.current?.focus({ preventScroll: false });
  }, [title, t.app.name]);
  return (
    <h1 ref={ref} tabIndex={-1} class="page-title">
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
