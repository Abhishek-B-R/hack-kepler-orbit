import { describe, expect, it } from 'vitest';
import { preferredLanguage, STORAGE_KEY, type KeyValueStorage } from '../../src/store/storage';
import { Store } from '../../src/store/store';
import { data } from './fixtures';

class MemoryStorage implements KeyValueStorage {
  readonly map = new Map<string, string>();
  failWrites = false;
  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    if (this.failWrites) throw new DOMException('full', 'QuotaExceededError');
    this.map.set(key, value);
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
}

describe('Store', () => {
  it('starts empty in the fallback language and saves every change', () => {
    const storage = new MemoryStorage();
    const store = new Store(storage, 'hi');
    const state = store.getState();
    expect(state.status === 'ready' && state.data.language).toBe('hi');
    expect(store.dispatch({ type: 'setLanguage', language: 'kn' })).toEqual({ ok: true });
    expect(JSON.parse(storage.getItem(STORAGE_KEY) ?? '{}').language).toBe('kn');
  });

  it('loads saved data', () => {
    const storage = new MemoryStorage();
    storage.setItem(STORAGE_KEY, JSON.stringify(data()));
    const state = new Store(storage, 'en').getState();
    expect(state.status === 'ready' && state.data.invoices).toHaveLength(1);
  });

  it('keeps damaged data untouched until the user starts fresh', () => {
    const storage = new MemoryStorage();
    storage.setItem(STORAGE_KEY, '{"version":1,');
    const store = new Store(storage, 'en');
    expect(store.getState()).toEqual({ status: 'corrupt', raw: '{"version":1,' });
    expect(store.dispatch({ type: 'deleteAll' })).toEqual({ ok: false, error: 'notReady' });
    expect(storage.getItem(STORAGE_KEY)).toBe('{"version":1,');
    store.startFresh('en');
    expect(store.getState().status).toBe('ready');
    expect(storage.getItem(STORAGE_KEY)).toBeNull();
  });

  it('reports a failed save but keeps the change in memory', () => {
    const storage = new MemoryStorage();
    const store = new Store(storage, 'en');
    storage.failWrites = true;
    store.dispatch({ type: 'setLanguage', language: 'kn' });
    const state = store.getState();
    expect(state.status === 'ready' && state.persistence).toBe('saveFailed');
    expect(state.status === 'ready' && state.data.language).toBe('kn');
  });

  it('works without storage and says so', () => {
    const store = new Store(null, 'en');
    store.dispatch({ type: 'setLanguage', language: 'hi' });
    const state = store.getState();
    expect(state.status === 'ready' && state.persistence).toBe('unavailable');
  });

  it('takes newer data written by another tab and ignores junk', () => {
    const storage = new MemoryStorage();
    const store = new Store(storage, 'en');
    const seen: string[] = [];
    store.subscribe((s) => seen.push(s.status));
    store.handleExternalChange('other.key', 'x');
    store.handleExternalChange(STORAGE_KEY, 'not json');
    store.handleExternalChange(STORAGE_KEY, JSON.stringify({ version: 9 }));
    expect(seen).toEqual([]);
    store.handleExternalChange(STORAGE_KEY, JSON.stringify(data()));
    const state = store.getState();
    expect(state.status === 'ready' && state.changedInOtherTab).toBe(true);
    expect(state.status === 'ready' && state.data.invoices).toHaveLength(1);
  });

  it('stops notifying after unsubscribe', () => {
    const store = new Store(new MemoryStorage(), 'en');
    let calls = 0;
    const unsubscribe = store.subscribe(() => {
      calls += 1;
    });
    store.dispatch({ type: 'setLanguage', language: 'hi' });
    unsubscribe();
    store.dispatch({ type: 'setLanguage', language: 'kn' });
    expect(calls).toBe(1);
  });
});

describe('preferredLanguage', () => {
  it('picks the first supported browser language', () => {
    expect(preferredLanguage(['fr-FR', 'kn-IN', 'hi'])).toBe('kn');
    expect(preferredLanguage(['HI-in'])).toBe('hi');
    expect(preferredLanguage(['ta-IN'])).toBe('en');
    expect(preferredLanguage([])).toBe('en');
  });
});
