import fs from 'node:fs';
import path from 'node:path';
import { vi } from 'vitest';

// In Node, qpdf reads its module from disk instead of from the bundled address.
vi.mock('@neslinesli93/qpdf-wasm/dist/qpdf.wasm?url', () => ({
  default: path.resolve('node_modules/@neslinesli93/qpdf-wasm/dist/qpdf.wasm')
}));

// Vite serves bundled fonts over HTTP; unit tests have no server, so read them from disk.
const realFetch = globalThis.fetch;
globalThis.fetch = (input, init) => {
  const url = String(input);
  if (!url.startsWith('/src/assets/')) return realFetch(input, init);
  return Promise.resolve(new Response(fs.readFileSync(path.join(process.cwd(), url))));
};
