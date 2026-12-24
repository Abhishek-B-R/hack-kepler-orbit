import { render } from 'preact';
import { browserStorage, preferredLanguage } from './store/storage';
import { Store } from './store/store';
import { App } from './ui/App';
import './styles.css';

const store = new Store(browserStorage(), preferredLanguage(navigator.languages));

window.addEventListener('storage', (event) => {
  if (event.storageArea === null || event.storageArea === window.localStorage) store.handleExternalChange(event.key, event.newValue);
});

const root = document.getElementById('app');
if (!root) throw new Error('Missing #app element');
render(<App store={store} />, root);

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch((error: unknown) => {
      // Offline support is optional; the app works without it.
      console.warn('Service worker registration failed', error);
    });
  });
}
