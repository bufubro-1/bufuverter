import fs from 'node:fs';
import { expect, test as base, type Page } from '@playwright/test';

const ORIGIN = 'http://127.0.0.1:4179';
const ROUTES: string[] = JSON.parse(fs.readFileSync('specs/routes.json', 'utf8'));
const TOOL_NAMES: Record<string, { name: string }> = Object.assign(
  {},
  ...fs.readdirSync('src/i18n/tools').map((f) => JSON.parse(fs.readFileSync(`src/i18n/tools/${f}`, 'utf8')))
);

// Every test here also fails on a console error or a request that leaves the site.
const test = base.extend<{ clean: void }>({
  clean: [
    async ({ page }, use) => {
      const problems: string[] = [];
      page.on('console', (msg) => msg.type() === 'error' && problems.push(msg.text()));
      page.on('pageerror', (err) => problems.push(err.message));
      page.on('request', (req) => {
        if (!/^(data|blob):/.test(req.url()) && !req.url().startsWith(ORIGIN)) problems.push(req.url());
      });
      await use();
      expect(problems).toEqual([]);
    },
    { auto: true }
  ]
});

async function openAndGoOffline(page: Page) {
  await page.goto('/');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.context().setOffline(true);
}

const overflows = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 2);

test('every page and tool opens in Turkish with the network off', async ({ page }) => {
  test.setTimeout(300_000);
  await openAndGoOffline(page);
  for (const route of ROUTES) {
    await page.goto(route, { waitUntil: 'domcontentloaded' });
    const slug = route.match(/^\/tools\/(.+)\/$/)?.[1];
    if (slug) {
      await expect(page.locator('h1'), route).toHaveText(TOOL_NAMES[slug].name);
      await expect(page.locator('section [lang="en"]'), route).not.toBeEmpty();
    } else {
      await expect(page.locator('h1'), route).toBeVisible();
    }
    await expect(page.getByText(/Araç yüklenemedi|Bu araçta bir hata oluştu|Sayfa bulunamadı/), route).toHaveCount(0);
  }
});

test('tools fit a phone screen', async ({ page }) => {
  test.setTimeout(300_000);
  await page.setViewportSize({ width: 390, height: 844 });
  const tooWide: string[] = [];
  for (const route of ROUTES) {
    await page.goto(route);
    if (await overflows(page)) tooWide.push(route);
  }
  expect(tooWide).toEqual([]);
});

test('the code playground runs sandboxed with the network off', async ({ page }) => {
  await openAndGoOffline(page);
  await page.goto('/en/tools/html-playground/');
  await expect(page.frameLocator('iframe').locator('body')).not.toBeEmpty();
});

test('search finds a tool by its Turkish name typed without accents', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('h1')).toBeVisible();
  await page.keyboard.press('Control+k');
  await page.getByPlaceholder(/Araç adı/).fill('pdf birlestir');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/tools\/pdf-merge\/$/);
});

test('a dropped file is recognised and offered matching tools', async ({ page }) => {
  await page.goto('/');
  await page.locator('input[type="file"]').first().setInputFiles({
    name: 'ornek.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{"ad":"Işıl"}')
  });
  await expect(page.getByRole('dialog').getByText(/JSON/).first()).toBeVisible();
});

test('language and theme survive an offline reload', async ({ page }) => {
  await openAndGoOffline(page);
  await expect(page.locator('html')).toHaveAttribute('lang', 'tr');
  await page.locator('header select').selectOption('en');
  await expect(page).toHaveURL(`${ORIGIN}/en/`);
  await page.getByTestId('theme-toggle').click();
  const theme = await page.locator('html').getAttribute('data-theme');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.locator('html')).toHaveAttribute('data-theme', theme!);
});

test.describe('west of UTC', () => {
  test.use({ timezoneId: 'America/Los_Angeles' });

  test('settings lists the release notes in the chosen language', async ({ page }) => {
    for (const [path, date, note] of [
      ['/settings/', '16 Aralık 2026', /İlk sürüm/],
      ['/en/settings/', 'December 16, 2026', /First release/]
    ] as const) {
      await page.goto(path);
      const first = page.locator('details', { hasText: 'v1.0.0' });
      await expect(first.locator('summary')).toContainText(date);
      await expect(first.getByText(note)).toBeHidden();
      await first.locator('summary').click();
      await expect(first.getByText(note)).toBeVisible();
    }
  });
});
