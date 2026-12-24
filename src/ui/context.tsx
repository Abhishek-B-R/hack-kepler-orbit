import { createContext, type ComponentChildren } from 'preact';
import { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { toIsoDate, type IsoDate } from '../domain/dates';
import type { AppData } from '../domain/types';
import { messagesFor, type Messages } from '../i18n';
import type { Action } from '../store/reducer';
import type { DispatchResult, Persistence, Store } from '../store/store';

export interface Toast {
  id: number;
  text: string;
  tone: 'info' | 'error';
}

export interface AppContextValue {
  data: AppData;
  t: Messages;
  today: IsoDate;
  persistence: Persistence;
  dispatch: (action: Action) => DispatchResult;
  notify: (text: string, tone?: Toast['tone']) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function useApp(): AppContextValue {
  const value = useContext(AppContext);
  if (!value) throw new Error('useApp must be used inside AppProvider');
  return value;
}

/** Re-reads the calendar date every minute so "overdue" stays right past midnight. */
function useToday(): IsoDate {
  const [today, setToday] = useState(() => toIsoDate(new Date()));
  useEffect(() => {
    const timer = window.setInterval(() => setToday(toIsoDate(new Date())), 60_000);
    return () => window.clearInterval(timer);
  }, []);
  return today;
}

export function useToasts(): { toasts: Toast[]; notify: AppContextValue['notify'] } {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const nextId = useRef(1);
  const notify = useCallback((text: string, tone: Toast['tone'] = 'info') => {
    const id = nextId.current;
    nextId.current += 1;
    setToasts((list) => [...list.slice(-2), { id, text, tone }]);
    window.setTimeout(() => setToasts((list) => list.filter((toast) => toast.id !== id)), tone === 'error' ? 8000 : 4000);
  }, []);
  return { toasts, notify };
}

interface ProviderProps {
  store: Store;
  data: AppData;
  persistence: Persistence;
  notify: AppContextValue['notify'];
  children: ComponentChildren;
}

export function AppProvider({ store, data, persistence, notify, children }: ProviderProps) {
  const today = useToday();
  const dispatch = useCallback((action: Action) => store.dispatch(action), [store]);
  const value = useMemo<AppContextValue>(
    () => ({ data, t: messagesFor(data.language), today, persistence, dispatch, notify }),
    [data, today, persistence, dispatch, notify],
  );
  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}
