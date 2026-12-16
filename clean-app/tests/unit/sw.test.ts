import { beforeEach, describe, expect, it, vi } from 'vitest';
// @ts-expect-error plain JS build script
import { renderServiceWorker } from '../../scripts/build-sw.mjs';

type FakeRequest = { method: string; mode: string; url: string };
type Handler = (event: { request: FakeRequest; respondWith: (r: Promise<unknown>) => void }) => void;

const ORIGIN = 'https://araclar.example';
const cached: Record<string, string> = {
  '/': 'cached shell',
  '/playground.html': 'cached playground',
  '/assets/app.js': 'cached app'
};
const network = vi.fn();
let onFetch: Handler;

async function request(path: string, mode = 'navigate', method = 'GET') {
  let response: Promise<unknown> | undefined;
  onFetch({ request: { method, mode, url: new URL(path, ORIGIN).href }, respondWith: (r) => (response = r) });
  return response;
}

beforeEach(() => {
  network.mockReset();
  const handlers: Record<string, Handler> = {};
  const self = {
    location: { origin: ORIGIN },
    addEventListener: (type: string, fn: Handler) => (handlers[type] = fn)
  };
  const caches = {
    match: async (req: string | FakeRequest) => cached[new URL(typeof req === 'string' ? req : req.url, ORIGIN).pathname]
  };
  new Function('self', 'caches', 'fetch', renderServiceWorker('v1', Object.keys(cached)))(self, caches, network);
  onFetch = handlers.fetch;
});

describe('service worker', () => {
  it('serves pages from the network while the server answers', async () => {
    const page = { status: 200 };
    network.mockResolvedValue(page);
    expect(await request('/tools/pdf-merge/')).toBe(page);
  });

  it('falls back to the cached shell when there is no connection', async () => {
    network.mockRejectedValue(new TypeError('offline'));
    expect(await request('/tools/pdf-merge/')).toBe('cached shell');
    expect(await request('/playground.html')).toBe('cached playground');
  });

  it('falls back to the cached shell when Cloudflare is up but the Pi is down', async () => {
    for (const status of [502, 530]) {
      network.mockResolvedValue({ status });
      expect(await request('/pdf/')).toBe('cached shell');
    }
  });

  it('lets the Cloudflare Access login redirect through', async () => {
    const redirect = { type: 'opaqueredirect', status: 0 };
    network.mockResolvedValue(redirect);
    expect(await request('/')).toBe(redirect);
  });

  it('serves assets from the cache without asking the network', async () => {
    expect(await request('/assets/app.js', 'cors')).toBe('cached app');
    expect(network).not.toHaveBeenCalled();
  });

  it('ignores other origins and non-GET requests', async () => {
    expect(await request('https://api.example.com/', 'cors')).toBeUndefined();
    expect(await request('/', 'cors', 'POST')).toBeUndefined();
  });
});
