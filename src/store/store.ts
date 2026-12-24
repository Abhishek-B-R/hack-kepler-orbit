import type { AppData, Language } from '../domain/types';
import { parseAppData } from '../domain/validate';
import { reduce, type Action, type ReduceError } from './reducer';
import { clearData, loadData, saveData, STORAGE_KEY, type KeyValueStorage } from './storage';

export type Persistence = 'saved' | 'unavailable' | 'saveFailed';

export type StoreState =
  | { status: 'ready'; data: AppData; persistence: Persistence; changedInOtherTab: boolean }
  | { status: 'corrupt'; raw: string };

export type DispatchResult = { ok: true } | { ok: false; error: ReduceError | 'notReady' };

type Listener = (state: StoreState) => void;

/**
 * Holds the app data, applies actions through the pure reducer and writes
 * every accepted change to storage straight away.
 */
export class Store {
  private state: StoreState;
  private readonly listeners = new Set<Listener>();

  constructor(
    private readonly storage: KeyValueStorage | null,
    fallbackLanguage: Language,
  ) {
    const loaded = loadData(storage, fallbackLanguage);
    switch (loaded.kind) {
      case 'corrupt':
        this.state = { status: 'corrupt', raw: loaded.raw };
        break;
      case 'unavailable':
        this.state = { status: 'ready', data: loaded.data, persistence: 'unavailable', changedInOtherTab: false };
        break;
      default:
        this.state = { status: 'ready', data: loaded.data, persistence: 'saved', changedInOtherTab: false };
    }
  }

  getState(): StoreState {
    return this.state;
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  dispatch(action: Action): DispatchResult {
    if (this.state.status !== 'ready') return { ok: false, error: 'notReady' };
    const result = reduce(this.state.data, action);
    if (!result.ok) return { ok: false, error: result.error };
    const saved = saveData(this.storage, result.data);
    const persistence: Persistence = saved.ok ? 'saved' : this.storage ? 'saveFailed' : 'unavailable';
    this.set({ status: 'ready', data: result.data, persistence, changedInOtherTab: false });
    return { ok: true };
  }

  /** Discards unreadable stored data after the user has been offered a copy. */
  startFresh(language: Language): void {
    clearData(this.storage);
    const loaded = loadData(this.storage, language);
    const data = loaded.kind === 'corrupt' ? null : loaded.data;
    if (data) this.set({ status: 'ready', data, persistence: this.storage ? 'saved' : 'unavailable', changedInOtherTab: false });
  }

  /**
   * Called when another tab wrote to storage. Takes the newer data so this tab
   * never overwrites it with a stale copy.
   */
  handleExternalChange(key: string | null, newValue: string | null): void {
    if (key !== null && key !== STORAGE_KEY) return;
    if (newValue === null) {
      const language = this.state.status === 'ready' ? this.state.data.language : 'en';
      const loaded = loadData(this.storage, language);
      if (loaded.kind !== 'corrupt') this.set({ status: 'ready', data: loaded.data, persistence: 'saved', changedInOtherTab: true });
      return;
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(newValue);
    } catch {
      return;
    }
    const result = parseAppData(parsed);
    if (result.ok) this.set({ status: 'ready', data: result.data, persistence: 'saved', changedInOtherTab: true });
  }

  private set(state: StoreState): void {
    this.state = state;
    for (const listener of this.listeners) listener(state);
  }
}
