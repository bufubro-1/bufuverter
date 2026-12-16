import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { expect, test } from '@playwright/test';

const TYPES: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };

test('an open tab notices a new version and switches to it', async ({ page }) => {
  const site = fs.mkdtempSync(path.join(os.tmpdir(), 'bufuverter-'));
  fs.cpSync('dist-web', site, { recursive: true });
  const server = http.createServer((req, res) => {
    const name = path.join(site, new URL(req.url!, 'http://x').pathname);
    const file = fs.existsSync(name) && fs.statSync(name).isFile() ? name : path.join(site, 'index.html');
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] ?? 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(fs.readFileSync(file));
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  const origin = `http://127.0.0.1:${(server.address() as { port: number }).port}`;

  try {
    await page.goto(`${origin}/en/`);
    await page.waitForFunction(() => navigator.serviceWorker.controller);
    const banner = page.getByRole('status').filter({ hasText: 'A new version is ready.' });
    await expect(banner).toHaveCount(0);

    // Publish a new build: the main script gets a new name, as it does when the code changes.
    const index = fs.readFileSync(path.join(site, 'index.html'), 'utf8');
    const main = /assets\/(index-[^"]+\.js)/.exec(index)![1];
    fs.copyFileSync(path.join(site, 'assets', main), path.join(site, 'assets/index-NEW.js'));
    fs.writeFileSync(path.join(site, 'index.html'), index.replace(main, 'index-NEW.js').replace('<head>', '<head><meta name="build" content="new">'));
    const sw = fs.readFileSync(path.join(site, 'sw.js'), 'utf8');
    fs.writeFileSync(path.join(site, 'sw.js'), sw.replace(/bufuverter-\w+/, 'bufuverter-new').replace(main, 'index-NEW.js'));

    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await expect(banner).toBeVisible();
    await banner.getByRole('button', { name: 'Reload' }).click();
    await expect(page.locator('meta[name="build"]')).toHaveCount(1);
    await expect(banner).toHaveCount(0);

    // The offline copy is the new version too.
    await page.waitForLoadState('load');
    server.closeAllConnections();
    await new Promise((done) => server.close(done));
    await page.reload();
    await expect(page.locator('meta[name="build"]')).toHaveCount(1);
    await expect(page.locator('h1')).toBeVisible();
  } finally {
    server.close();
    fs.rmSync(site, { recursive: true, force: true });
  }
});
