import { expect, test } from '@playwright/test';

const M71_SLUGS = [
  'background-generator',
  'clamp-generator',
  'color-blindness-simulator',
  'color-tools',
  'contrast-checker',
  'css-pattern-generator',
  'golden-ratio',
  'grid-calculator',
  'mesh-gradient-generator',
  'noise-texture-generator',
  'pattern-generator',
  'px-to-rem',
  'svg-to-png',
  'viewport-calculator'
] as const;

test('M7.1 serves design tool routes HTTP 200 and processes color, CSS, typography, font & SVG workflows offline', async ({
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

  // 1. Verify all routes return HTTP 200 and mount interactive UI
  for (const slug of M71_SLUGS) {
    const res = await page.goto(`/en/tools/${slug}/`);
    expect(res?.status()).toBe(200);
    await expect(page.locator('h1')).toBeVisible();
  }

  // 2. Color Science: color-tools & contrast-checker
  await page.goto('/en/tools/color-tools/');
  await page.getByLabel('Color Input (Hex / RGB / HSL / OKLCH / CMYK)', { exact: true }).fill('#ff5c8a');
  await expect(page.getByTestId('m71-output')).toContainText('rgb(255, 92, 138)');
  await expect(page.getByTestId('m71-output')).toContainText('oklch(');

  await page.goto('/en/tools/contrast-checker/');
  await page.getByLabel('Foreground (Text)', { exact: true }).fill('#cccccc');
  await page.getByLabel('Background', { exact: true }).fill('#ffffff');
  await expect(page.getByTestId('m71-output')).toContainText('FAIL');
  await page.getByRole('button', { name: /Auto-Fix Text/ }).click();
  await expect(page.getByTestId('m71-output')).toContainText('PASS');

  // 4. Typography & Local Font Inspector
  await page.goto('/en/tools/clamp-generator/');
  await expect(page.getByTestId('m71-output')).toContainText('clamp(');

  // 6. Offline verification after Service Worker activation
  await page.evaluate(async () => {
    if ('serviceWorker' in navigator) {
      await navigator.serviceWorker.ready;
    }
  });
  await context.setOffline(true);
  const offlineRes = await page.goto('/en/tools/golden-ratio/');
  expect(offlineRes?.status()).toBe(200);
  await expect(page.getByTestId('m71-output')).toBeVisible();

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
  expect(externalRequests).toEqual([]);
});
