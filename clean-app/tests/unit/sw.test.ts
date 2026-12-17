import { beforeEach, describe, expect, it, vi } from 'vitest';
// @ts-expect-error plain JS build script
import { renderServiceWorker } from '../../scripts/build-sw.mjs';

type FakeRequest = { method: string; mode: string; url: string };
type Handler = (event: { request: FakeRequest; respondWith: (r: Promise<unknown>) => void }) => void;

const ORIGIN = 'https://araclar.example';
const cached: Record<string, string> = {
  '/': 'cached shell',
  '/icon.svg': 'cached icon',
  '/assets/app.js': 'cached app'
};
// Oldest first, the order browsers use.
const OLD: Record<string, string> = { '/': 'old shell', '/icon.svg': 'old icon', '/assets/app-old.js': 'old app' };
let stores: Map<string, Record<string, string>>;
let handlers: Record<string, (event: never) => void>;
let skipWaiting: ReturnType<typeof vi.fn>;
const network = vi.fn();
let onFetch: Handler;

async function request(path: string, mode = 'navigate', method = 'GET') {
  let response: Promise<unknown> | undefined;
  onFetch({ request: { method, mode, url: new URL(path, ORIGIN).href }, respondWith: (r) => (response = r) });
  return response;
}

beforeEach(() => {
  network.mockReset();
  handlers = {};
  skipWaiting = vi.fn(async () => {});
  stores = new Map([['bufuverter-v-1', {}], ['bufuverter-v0', OLD], ['bufuverter-v1', cached]]);
  const self = {
    location: { origin: ORIGIN },
    clients: { claim: async () => {} },
    skipWaiting,
    addEventListener: (type: string, fn: (event: never) => void) => (handlers[type] = fn)
  };
  const find = (store: Record<string, string>, req: string | FakeRequest) =>
    store[new URL(typeof req === 'string' ? req : req.url, ORIGIN).pathname];
  const caches = {
    keys: async () => [...stores.keys()],
    delete: async (key: string) => stores.delete(key),
    open: async (key: string) => ({ addAll: async () => {}, match: async (req: string | FakeRequest) => find(stores.get(key)!, req) }),
    match: async (req: string | FakeRequest) => [...stores.values()].map((store) => find(store, req)).find(Boolean)
  };
  new Function('self', 'caches', 'fetch', renderServiceWorker('v1', Object.keys(cached)))(self, caches, network);
  onFetch = handlers.fetch as unknown as Handler;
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
    expect(await request('/icon.svg')).toBe('cached icon');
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

  it('takes over at once after an update and keeps one older version for open tabs', async () => {
    let done: Promise<unknown> | undefined;
    const event = { waitUntil: (p: Promise<unknown>) => (done = p) } as never;
    handlers.install(event);
    await done;
    expect(skipWaiting).toHaveBeenCalled();
    handlers.activate(event);
    await done;
    expect([...stores.keys()]).toEqual(['bufuverter-v0', 'bufuverter-v1']);
    expect(await request('/assets/app-old.js', 'cors')).toBe('old app');
    expect(network).not.toHaveBeenCalled();
  });

  it('leaves downloads to the browser, so a failed one is never saved as the cached shell', async () => {
    expect(await request('/api/download/abc/file')).toBeUndefined();
  });

  it('ignores other origins and non-GET requests', async () => {
    expect(await request('https://api.example.com/', 'cors')).toBeUndefined();
    expect(await request('/', 'cors', 'POST')).toBeUndefined();
  });
});
