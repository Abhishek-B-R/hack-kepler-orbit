import { describe, expect, it } from 'vitest';
import { CONTENT_SECURITY_POLICY } from '../security-headers';
import { cacheControlFor, handle, type Env } from './index';

function envReturning(response: Response): Env & { requests: Request[] } {
  const requests: Request[] = [];
  const assets = {
    fetch: (input: Request) => {
      requests.push(input);
      return Promise.resolve(response.clone());
    },
    connect: () => {
      throw new Error('not used');
    },
  } as unknown as Fetcher;
  return { ASSETS: assets, requests };
}

describe('worker', () => {
  it('serves assets with security headers', async () => {
    const env = envReturning(new Response('<html></html>', { headers: { 'Content-Type': 'text/html' } }));
    const response = await handle(new Request('https://bahi.example/'), env);
    expect(response.status).toBe(200);
    expect(await response.text()).toBe('<html></html>');
    expect(response.headers.get('Content-Security-Policy')).toBe(CONTENT_SECURITY_POLICY);
    expect(response.headers.get('X-Content-Type-Options')).toBe('nosniff');
    expect(response.headers.get('X-Frame-Options')).toBe('DENY');
    expect(response.headers.get('Content-Type')).toBe('text/html');
    expect(response.headers.get('Cache-Control')).toBe('public, max-age=0, must-revalidate');
  });

  it('caches hashed build files for a year', async () => {
    const env = envReturning(new Response('x'));
    const response = await handle(new Request('https://bahi.example/assets/index-abc.js'), env);
    expect(response.headers.get('Cache-Control')).toBe('public, max-age=31536000, immutable');
    expect(cacheControlFor('/sw.js')).toBe('public, max-age=0, must-revalidate');
  });

  it('keeps error statuses from the asset store and still adds headers', async () => {
    const env = envReturning(new Response('missing', { status: 404 }));
    const response = await handle(new Request('https://bahi.example/nope.png'), env);
    expect(response.status).toBe(404);
    expect(response.headers.get('Content-Security-Policy')).toBe(CONTENT_SECURITY_POLICY);
    expect(response.headers.get('Cache-Control')).toBeNull();
  });

  it('rejects methods other than GET and HEAD without touching assets', async () => {
    const env = envReturning(new Response('x'));
    const response = await handle(new Request('https://bahi.example/', { method: 'POST', body: 'a' }), env);
    expect(response.status).toBe(405);
    expect(response.headers.get('Allow')).toBe('GET, HEAD');
    expect(env.requests).toHaveLength(0);
  });
});
