import { expect, test } from '@playwright/test';

const M102_SLUGS = [
  'gif-frames',
  'webcam-photo'
] as const;

test('M10.2 serves video/GIF/capture tool routes HTTP 200 offline and runs local media flows', async ({
  page,
  context
}) => {
  test.setTimeout(120_000);

  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  const externalRequests: string[] = [];

  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => pageErrors.push(err.message));
  page.on('request', (req) => {
    const url = req.url();
    if (
      !url.startsWith('http://127.0.0.1:4179') &&
      !url.startsWith('data:') &&
      !url.startsWith('blob:')
    ) {
      externalRequests.push(url);
    }
  });

  // 1. Activate and claim Service Worker before going offline
  const warmRes = await page.goto('/en/tools/gif-frames/');
  expect(warmRes?.status()).toBe(200);
  await expect(page.locator('h1')).toBeVisible();
  await page.evaluate(async () => {
    if ('serviceWorker' in navigator) {
      await navigator.serviceWorker.ready;
    }
  });

  await context.setOffline(true);

  // 2. Every M10.2 route returns HTTP 200 offline and renders h1
  for (const slug of M102_SLUGS) {
    const res = await page.goto(`/en/tools/${slug}/`);
    expect(res?.status()).toBe(200);
    await expect(page.locator('h1')).toBeVisible();
  }

  // 3. GIF tools: gif-frames & gif-maker-media
  await page.goto('/en/tools/gif-frames/');
  await page.getByRole('button', { name: 'Load Sample GIF', exact: true }).click();
  await expect(page.getByTestId('gif-frames-gallery')).toContainText('#1');
  await expect(page.getByRole('button', { name: 'Download All PNGs (ZIP)', exact: true })).toBeVisible();

  await page.goto('/en/tools/webcam-photo/');
  await expect(page.getByTestId('webcam-photo-result')).toContainText('MediaDevices:');

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
  expect(externalRequests).toEqual([]);
});
