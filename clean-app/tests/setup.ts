import fs from 'node:fs';
import path from 'node:path';

// Vite serves bundled fonts over HTTP; unit tests have no server, so read them from disk.
const realFetch = globalThis.fetch;
globalThis.fetch = (input, init) => {
  const url = String(input);
  if (!url.startsWith('/src/assets/')) return realFetch(input, init);
  return Promise.resolve(new Response(fs.readFileSync(path.join(process.cwd(), url))));
};
