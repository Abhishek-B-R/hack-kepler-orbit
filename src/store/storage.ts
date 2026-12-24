import { emptyData, isLanguage, type AppData, type Language } from '../domain/types';
import { parseAppData } from '../domain/validate';

export const STORAGE_KEY = 'bahi.data.v1';

/** Minimal part of the Web Storage API the app uses; lets tests pass a fake. */
export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export type LoadResult =
  | { kind: 'ok'; data: AppData }
  | { kind: 'empty'; data: AppData }
  | { kind: 'corrupt'; raw: string }
  | { kind: 'unavailable'; data: AppData };

/** Picks the first supported language from the browser preferences. */
export function preferredLanguage(languages: readonly string[]): Language {
  for (const tag of languages) {
    const base = tag.toLowerCase().split('-')[0];
    if (isLanguage(base)) return base;
  }
  return 'en';
}

export function loadData(storage: KeyValueStorage | null, fallbackLanguage: Language): LoadResult {
  if (!storage) return { kind: 'unavailable', data: emptyData(fallbackLanguage) };
  let raw: string | null;
  try {
    raw = storage.getItem(STORAGE_KEY);
  } catch {
    return { kind: 'unavailable', data: emptyData(fallbackLanguage) };
  }
  if (raw === null) return { kind: 'empty', data: emptyData(fallbackLanguage) };
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { kind: 'corrupt', raw };
  }
  const result = parseAppData(parsed);
  return result.ok ? { kind: 'ok', data: result.data } : { kind: 'corrupt', raw };
}

export type SaveResult = { ok: true } | { ok: false; reason: 'quota' | 'unavailable' };

export function saveData(storage: KeyValueStorage | null, data: AppData): SaveResult {
  if (!storage) return { ok: false, reason: 'unavailable' };
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(data));
    return { ok: true };
  } catch (error) {
    const quota = error instanceof DOMException && (error.name === 'QuotaExceededError' || error.name === 'NS_ERROR_DOM_QUOTA_REACHED');
    return { ok: false, reason: quota ? 'quota' : 'unavailable' };
  }
}

export function clearData(storage: KeyValueStorage | null): void {
  try {
    storage?.removeItem(STORAGE_KEY);
  } catch {
    // Storage is blocked; there is nothing stored to clear.
  }
}

/** localStorage if the browser allows it, otherwise null (some privacy modes throw on access). */
export function browserStorage(): KeyValueStorage | null {
  try {
    const storage = window.localStorage;
    // Reading is enough to detect a blocked store; a full store must still be readable.
    storage.getItem(STORAGE_KEY);
    return storage;
  } catch {
    return null;
  }
}
