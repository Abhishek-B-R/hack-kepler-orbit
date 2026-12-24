import { useEffect, useState } from 'preact/hooks';
import { ID_PATTERN as ID } from '../domain/validate';

export type Route =
  | { name: 'dues' }
  | { name: 'bills' }
  | { name: 'newBill'; customerId: string | null }
  | { name: 'bill'; id: string }
  | { name: 'editBill'; id: string }
  | { name: 'remind'; id: string }
  | { name: 'customers' }
  | { name: 'newCustomer'; next: 'newBill' | null }
  | { name: 'customer'; id: string }
  | { name: 'settings' }
  | { name: 'notFound' };

/** Parses "#/bills/abc/edit?x=1" style hashes. Unknown shapes become notFound. */
export function parseHash(hash: string): Route {
  const raw = hash.replace(/^#/u, '');
  const [path = '', query = ''] = raw.split('?', 2);
  const params = new URLSearchParams(query);
  const parts = path.split('/').filter((p) => p !== '');
  const [first, second, third] = parts;
  const validId = (value: string | undefined): value is string => value !== undefined && ID.test(value);

  if (parts.length === 0) return { name: 'dues' };
  if (first === 'bills') {
    if (parts.length === 1) return { name: 'bills' };
    if (second === 'new' && parts.length === 2) {
      const customerId = params.get('customer');
      return { name: 'newBill', customerId: customerId !== null && ID.test(customerId) ? customerId : null };
    }
    if (validId(second) && parts.length === 2) return { name: 'bill', id: second };
    if (validId(second) && parts.length === 3 && third === 'edit') return { name: 'editBill', id: second };
    if (validId(second) && parts.length === 3 && third === 'remind') return { name: 'remind', id: second };
  }
  if (first === 'customers') {
    if (parts.length === 1) return { name: 'customers' };
    if (second === 'new' && parts.length === 2) return { name: 'newCustomer', next: params.get('next') === 'newBill' ? 'newBill' : null };
    if (validId(second) && parts.length === 2) return { name: 'customer', id: second };
  }
  if (first === 'settings' && parts.length === 1) return { name: 'settings' };
  return { name: 'notFound' };
}

export const href = {
  dues: '#/',
  bills: '#/bills',
  newBill: (customerId?: string) => (customerId ? `#/bills/new?customer=${encodeURIComponent(customerId)}` : '#/bills/new'),
  bill: (id: string) => `#/bills/${encodeURIComponent(id)}`,
  editBill: (id: string) => `#/bills/${encodeURIComponent(id)}/edit`,
  remind: (id: string) => `#/bills/${encodeURIComponent(id)}/remind`,
  customers: '#/customers',
  newCustomer: (next?: 'newBill') => (next ? `#/customers/new?next=${next}` : '#/customers/new'),
  customer: (id: string) => `#/customers/${encodeURIComponent(id)}`,
  settings: '#/settings',
} as const;

export function navigate(to: string): void {
  if (window.location.hash === to) return;
  window.location.hash = to;
}

export function useRoute(): Route {
  const [route, setRoute] = useState<Route>(() => parseHash(window.location.hash));
  useEffect(() => {
    const onChange = (): void => setRoute(parseHash(window.location.hash));
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return route;
}
