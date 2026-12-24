import { SECURITY_HEADERS } from '../security-headers';

export interface Env {
  ASSETS: Fetcher;
}

const IMMUTABLE = 'public, max-age=31536000, immutable';
const REVALIDATE = 'public, max-age=0, must-revalidate';

/** Hashed build files never change; everything else is checked on each visit. */
export function cacheControlFor(pathname: string): string {
  return pathname.startsWith('/assets/') ? IMMUTABLE : REVALIDATE;
}

export async function handle(request: Request, env: Env): Promise<Response> {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return new Response('Method not allowed', { status: 405, headers: { Allow: 'GET, HEAD', ...SECURITY_HEADERS } });
  }
  const assetResponse = await env.ASSETS.fetch(request);
  const response = new Response(assetResponse.body, assetResponse);
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) response.headers.set(name, value);
  if (assetResponse.ok) response.headers.set('Cache-Control', cacheControlFor(new URL(request.url).pathname));
  return response;
}

export default {
  fetch: handle,
} satisfies ExportedHandler<Env>;
