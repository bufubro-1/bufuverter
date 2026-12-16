import { expect, test } from '@playwright/test';

const M101_SLUGS = [
  'metronome',
  'noise-generator',
  'tone-generator'
] as const;

test('M10.1 serves audio tool routes HTTP 200 offline and runs local DSP & synth flows', async ({
  page,
  context
}) => {
  test.setTimeout(90_000);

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
  const warmRes = await page.goto('/en/tools/audio-trimmer/');
  expect(warmRes?.status()).toBe(200);
  await expect(page.locator('h1')).toBeVisible();
  await page.evaluate(async () => {
    if ('serviceWorker' in navigator) {
      await navigator.serviceWorker.ready;
    }
  });

  await context.setOffline(true);

  // 2. Every M10.1 route returns HTTP 200 offline and renders h1
  for (const slug of M101_SLUGS) {
    const res = await page.goto(`/en/tools/${slug}/`);
    expect(res?.status()).toBe(200);
    await expect(page.locator('h1')).toBeVisible();
  }

  // 4. Signal & synthesis tools
  await page.goto('/en/tools/tone-generator/');
  await page.getByRole('button', { name: 'Render WAV', exact: true }).click();
  await expect(page.getByTestId('audio-output-result')).toBeVisible();

  await page.goto('/en/tools/noise-generator/');
  await page.getByRole('button', { name: 'Render Noise WAV', exact: true }).click();
  await expect(page.getByTestId('audio-output-result')).toBeVisible();

  await page.goto('/en/tools/metronome/');
  await expect(page.getByTestId('metronome-beats')).toBeVisible();
  await page.getByRole('button', { name: 'Render Click Track WAV', exact: true }).click();
  await expect(page.getByTestId('audio-output-result')).toBeVisible();

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
  expect(externalRequests).toEqual([]);
});
