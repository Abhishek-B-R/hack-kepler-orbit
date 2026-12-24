import { toIsoDate } from '../../domain/dates';
import { messagesFor } from '../../i18n';
import { preferredLanguage } from '../../store/storage';
import { downloadText } from '../download';

/** Shown when stored data cannot be read. Nothing is deleted without consent. */
export function CorruptData({ raw, onStartFresh }: { raw: string; onStartFresh: () => void }) {
  const t = messagesFor(preferredLanguage(navigator.languages));
  return (
    <main id="main" class="narrow">
      <h1 class="page-title">{t.storage.loadErrorTitle}</h1>
      <p>{t.storage.loadErrorBody}</p>
      <div class="actions">
        <button type="button" class="button button-primary" onClick={() => downloadText(`bahi-saved-data-${toIsoDate(new Date())}.txt`, raw, 'text/plain')}>
          {t.storage.downloadRaw}
        </button>
        <button
          type="button"
          class="button button-danger"
          onClick={() => {
            if (window.confirm(t.storage.startFreshConfirm)) onStartFresh();
          }}
        >
          {t.storage.startFresh}
        </button>
      </div>
    </main>
  );
}
