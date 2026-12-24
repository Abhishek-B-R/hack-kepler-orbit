import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { LANGUAGES, isLanguage } from '../domain/types';
import { MESSAGES, messagesFor } from '../i18n';
import type { Store, StoreState } from '../store/store';
import { AppProvider, useApp, useToasts, type Toast } from './context';
import { CorruptData } from './screens/CorruptData';
import { Customers, CustomerEditor } from './screens/Customers';
import { Dues } from './screens/Dues';
import { InvoiceEditor } from './screens/InvoiceEditor';
import { InvoiceList } from './screens/InvoiceList';
import { InvoiceView } from './screens/InvoiceView';
import { NotFound } from './screens/NotFound';
import { Reminder } from './screens/Reminder';
import { Settings } from './screens/Settings';
import { href, useRoute, type Route } from './router';

function useStoreState(store: Store): StoreState {
  const [state, setState] = useState(store.getState());
  useEffect(() => store.subscribe(setState), [store]);
  return state;
}

export function App({ store }: { store: Store }) {
  const state = useStoreState(store);
  const { toasts, notify } = useToasts();
  const language = state.status === 'ready' ? state.data.language : 'en';

  useEffect(() => {
    document.documentElement.lang = messagesFor(language).locale;
  }, [language]);

  useEffect(() => {
    if (state.status === 'ready' && state.changedInOtherTab) notify(messagesFor(language).storage.otherTab);
  }, [state, language, notify]);

  if (state.status === 'corrupt') {
    return (
      <>
        <CorruptData raw={state.raw} onStartFresh={() => store.startFresh(language)} />
        <ToastRegion toasts={toasts} />
      </>
    );
  }

  return (
    <AppProvider store={store} data={state.data} persistence={state.persistence} notify={notify}>
      <Shell />
      <ToastRegion toasts={toasts} />
    </AppProvider>
  );
}

function Shell() {
  const { t, data, persistence, dispatch } = useApp();
  const route = useRoute();
  const section = sectionOf(route);
  useFocusOnNavigation(route);

  return (
    <>
      <a class="skip-link" href="#main" onClick={(e) => {
        e.preventDefault();
        document.getElementById('main')?.focus();
      }}>
        {t.app.skipToContent}
      </a>
      <header class="topbar no-print">
        <div class="topbar-inner">
          <a class="brand" href={href.dues}>
            <span class="brand-mark" aria-hidden="true">₹</span>
            <span class="brand-text">
              <span class="brand-name">{t.app.name}</span>
              <span class="brand-tagline">{t.app.tagline}</span>
            </span>
          </a>
          <label class="lang-picker">
            <span class="visually-hidden">{t.app.language}</span>
            <select
              value={data.language}
              onChange={(e) => {
                const value = e.currentTarget.value;
                if (isLanguage(value)) dispatch({ type: 'setLanguage', language: value });
              }}
            >
              {LANGUAGES.map((lang) => (
                <option key={lang} value={lang} lang={MESSAGES[lang].locale}>
                  {MESSAGES[lang].languageName}
                </option>
              ))}
            </select>
          </label>
        </div>
        <nav aria-label={t.app.mainNav} class="mainnav">
          <ul>
            <NavItem to={href.dues} active={section === 'dues'} label={t.nav.dues} />
            <NavItem to={href.bills} active={section === 'bills'} label={t.nav.invoices} />
            <NavItem to={href.customers} active={section === 'customers'} label={t.nav.customers} />
            <NavItem to={href.settings} active={section === 'settings'} label={t.nav.settings} />
          </ul>
        </nav>
      </header>
      {persistence !== 'saved' && (
        <div class="banner banner-error no-print" role="alert">
          {persistence === 'unavailable' ? t.storage.unavailable : t.storage.saveError}
        </div>
      )}
      {data.sample && (
        <div class="banner banner-info no-print">
          <strong>{t.common.syntheticBadge}:</strong> {t.dues.sampleNote}
        </div>
      )}
      <main id="main" tabIndex={-1}>
        <View route={route} />
      </main>
      <footer class="footer no-print">
        <p>
          {t.footer.privacy} {t.footer.offline}
        </p>
      </footer>
    </>
  );
}

/**
 * After an in-app navigation, moves keyboard and screen reader focus to the new
 * page heading. Not on first load, so the skip link stays the first Tab stop.
 * A layout effect runs before the browser paints, so focus can never be taken
 * from a control the user has already started using on the new page.
 */
function useFocusOnNavigation(route: Route): void {
  const first = useRef(true);
  useLayoutEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    document.querySelector<HTMLElement>('main h1')?.focus();
  }, [route]);
}

function NavItem({ to, active, label }: { to: string; active: boolean; label: string }) {
  return (
    <li>
      <a href={to} aria-current={active ? 'page' : undefined}>
        {label}
      </a>
    </li>
  );
}

function sectionOf(route: Route): 'dues' | 'bills' | 'customers' | 'settings' | null {
  switch (route.name) {
    case 'dues':
      return 'dues';
    case 'bills':
    case 'newBill':
    case 'bill':
    case 'editBill':
    case 'remind':
      return 'bills';
    case 'customers':
    case 'newCustomer':
    case 'customer':
      return 'customers';
    case 'settings':
      return 'settings';
    case 'notFound':
      return null;
  }
}

function View({ route }: { route: Route }) {
  switch (route.name) {
    case 'dues':
      return <Dues />;
    case 'bills':
      return <InvoiceList />;
    case 'newBill':
      return <InvoiceEditor key={`new-${route.customerId ?? ''}`} invoiceId={null} customerId={route.customerId} />;
    case 'editBill':
      return <InvoiceEditor key={`edit-${route.id}`} invoiceId={route.id} customerId={null} />;
    case 'bill':
      return <InvoiceView key={route.id} id={route.id} />;
    case 'remind':
      return <Reminder key={route.id} id={route.id} />;
    case 'customers':
      return <Customers />;
    case 'newCustomer':
      return <CustomerEditor key="new" customerId={null} next={route.next} />;
    case 'customer':
      return <CustomerEditor key={route.id} customerId={route.id} next={null} />;
    case 'settings':
      return <Settings />;
    case 'notFound':
      return <NotFound />;
  }
}

function ToastRegion({ toasts }: { toasts: Toast[] }) {
  return (
    <div class="toasts no-print" role="status" aria-live="polite">
      {toasts.map((toast) => (
        <p key={toast.id} class={`toast toast-${toast.tone}`}>
          {toast.text}
        </p>
      ))}
    </div>
  );
}
