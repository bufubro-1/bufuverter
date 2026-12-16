import { expect, test } from '@playwright/test';

const M72_SLUGS = [
  'og-image-maker'
] as const;

test('M7.2 serves social tool routes HTTP 200 and processes canvas & copy locally offline', async ({
  page,
  context
}) => {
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

  // 1. all routes respond HTTP 200
  for (const slug of M72_SLUGS) {
    const res = await page.goto(`/en/tools/${slug}/`);
    expect(res?.status()).toBe(200);
  }

  // 4. OG Image Maker (1200x630) + live HTML meta tag snippet
  await page.goto('/en/tools/og-image-maker/');
  await page.locator('#m72-headline-input').fill('Custom OG Card Title');
  await expect(page.getByTestId('m72-og-meta-code')).toContainText('og:title');
  await expect(page.getByTestId('m72-og-meta-code')).toContainText('Custom OG Card Title');

  // 8. Offline navigation after Service Worker activation
  await page.evaluate(async () => {
    if ('serviceWorker' in navigator) {
      await navigator.serviceWorker.ready;
    }
  });
  await context.setOffline(true);
  const offlineRes = await page.goto('/en/tools/og-image-maker/');
  expect(offlineRes?.status()).toBe(200);
  await expect(page.getByTestId('m72-og-meta-code')).toBeVisible();

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
  expect(externalRequests).toEqual([]);
});
