import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import { SECURITY_HEADERS } from './security-headers.ts';

const PUBLIC_FILES = ['/', '/index.html', '/manifest.webmanifest', '/icon.svg', '/icon-192.png', '/icon-512.png'];

/**
 * Writes sw.js with the exact list of built files, so the offline cache
 * always matches the release and is renamed whenever any file changes.
 */
function serviceWorker(): Plugin {
  return {
    name: 'bahi-service-worker',
    apply: 'build',
    generateBundle(_options, bundle) {
      const built = Object.keys(bundle)
        .filter((name) => name !== 'index.html' && !name.endsWith('.map'))
        .map((name) => `/${name}`)
        .sort();
      const assets = [...PUBLIC_FILES, ...built];
      const hash = createHash('sha256');
      for (const name of Object.keys(bundle).sort()) {
        const chunk = bundle[name];
        if (!chunk) continue;
        hash.update(name);
        hash.update(chunk.type === 'chunk' ? chunk.code : typeof chunk.source === 'string' ? chunk.source : Buffer.from(chunk.source));
      }
      // Files copied from public/ are not in the bundle; hash them too.
      for (const file of PUBLIC_FILES.filter((f) => f.includes('.') && f !== '/index.html')) {
        hash.update(file);
        hash.update(readFileSync(fileURLToPath(new URL(`./public${file}`, import.meta.url))));
      }
      const template = readFileSync(fileURLToPath(new URL('./scripts/sw-template.js', import.meta.url)), 'utf8');
      const source = template.replace("'__CACHE__'", JSON.stringify(`bahi-${hash.digest('hex').slice(0, 12)}`)).replace('__ASSETS__', JSON.stringify(assets));
      this.emitFile({ type: 'asset', fileName: 'sw.js', source });
    },
  };
}

export default defineConfig({
  plugins: [serviceWorker()],
  build: {
    target: 'es2022',
    sourcemap: false,
  },
  preview: {
    headers: { ...SECURITY_HEADERS },
  },
});
