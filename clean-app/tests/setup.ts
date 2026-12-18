import fs from 'node:fs';
import path from 'node:path';
import { vi } from 'vitest';

// In Node, qpdf reads its module from disk instead of from the bundled address.
vi.mock('@neslinesli93/qpdf-wasm/dist/qpdf.wasm?url', () => ({
  default: path.resolve('node_modules/@neslinesli93/qpdf-wasm/dist/qpdf.wasm')
}));

// Node 25+ has its own Web Storage that stays undefined without --localstorage-file and hides jsdom's.
const domWindow = (globalThis as unknown as { jsdom?: { window: Window } }).jsdom?.window;
for (const key of ['localStorage', 'sessionStorage'] as const) {
  if (domWindow && typeof globalThis[key] === 'undefined') {
    Object.defineProperty(globalThis, key, { value: domWindow[key], configurable: true, writable: true });
  }
}

// Vite serves bundled fonts over HTTP; unit tests have no server, so read them from disk.
const realFetch = globalThis.fetch;
globalThis.fetch = (input, init) => {
  const url = String(input);
  if (!url.startsWith('/src/assets/')) return realFetch(input, init);
  return Promise.resolve(new Response(fs.readFileSync(path.join(process.cwd(), url))));
};
