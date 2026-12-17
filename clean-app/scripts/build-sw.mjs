import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Every built file is precached, so one online visit makes the whole app work offline.
export function renderServiceWorker(version, urls) {
  return `const CACHE = 'bufuverter-${version}';
const URLS = ${JSON.stringify(urls)};

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(URLS))
      .then(() => self.skipWaiting())
  );
});

// The version before this one stays cached, because open tabs still load their tools from it.
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).slice(0, -1).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

async function current(request) {
  return (await caches.open(CACHE)).match(request);
}

async function page(request) {
  const cached = async () => (await current(request)) ?? current('/');
  try {
    const response = await fetch(request);
    // Cloudflare answers 5xx when the tunnel or the Pi is down.
    return response.status >= 500 ? ((await cached()) ?? response) : response;
  } catch (error) {
    const response = await cached();
    if (response) return response;
    throw error;
  }
}

async function asset(request) {
  return (await current(request)) ?? (await caches.match(request)) ?? fetch(request);
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const { origin, pathname } = new URL(request.url);
  if (request.method !== 'GET' || origin !== self.location.origin || pathname.startsWith('/api/')) return;
  event.respondWith(request.mode === 'navigate' ? page(request) : asset(request));
});
`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dist = path.resolve(path.dirname(process.argv[1]), '../dist-web');
  const hash = crypto.createHash('sha256');
  const urls = fs
    .readdirSync(dist, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name !== 'sw.js')
    .map((entry) => path.join(entry.parentPath, entry.name))
    .sort()
    .map((file) => {
      const url = `/${path.relative(dist, file).split(path.sep).join('/')}`;
      hash.update(url).update(fs.readFileSync(file));
      return url === '/index.html' ? '/' : url;
    });
  fs.writeFileSync(path.join(dist, 'sw.js'), renderServiceWorker(hash.digest('hex').slice(0, 12), urls));
  console.log(`sw.js: ${urls.length} files precached`);
}
