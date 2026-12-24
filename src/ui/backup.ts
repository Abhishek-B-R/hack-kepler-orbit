import type { IsoDate } from '../domain/dates';
import type { AppData } from '../domain/types';
import type { DispatchResult } from '../store/store';
import type { Action } from '../store/reducer';
import { downloadText } from './download';

export function backupFileName(today: IsoDate): string {
  return `bahi-backup-${today}.json`;
}

/**
 * Downloads the whole store as a JSON backup and records the date, so the app
 * knows when to ask for the next one. The file carries the same date.
 */
export function downloadBackup(data: AppData, today: IsoDate, dispatch: (action: Action) => DispatchResult): void {
  const snapshot: AppData = { ...data, lastBackup: today };
  downloadText(backupFileName(today), JSON.stringify(snapshot, null, 2), 'application/json');
  dispatch({ type: 'markBackedUp', date: today });
  requestPersistentStorage();
}

/**
 * Asks the browser to keep this site's storage when space runs low or the site
 * has not been opened for a while. Browsers decide on their own and some never
 * grant it; the app works the same either way, so a refusal is not an error.
 */
export function requestPersistentStorage(): void {
  const storage = typeof navigator === 'undefined' ? undefined : navigator.storage;
  if (!storage || typeof storage.persist !== 'function') return;
  storage
    .persisted()
    .then((already) => (already ? true : storage.persist()))
    .catch((error: unknown) => {
      console.warn('Persistent storage request failed', error);
    });
}
