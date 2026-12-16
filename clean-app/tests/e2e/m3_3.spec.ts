import { expect, test } from '@playwright/test';


test('M3.3 Text, Diff, and Markdown tools operate locally with DOMPurify XSS sanitization', async ({ page }) => {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  const externalRequests: string[] = [];

  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => pageErrors.push(err.message));
  page.on('request', (req) => {
    const url = req.url();
    if (!url.startsWith('http://127.0.0.1:4179') && !url.startsWith('data:') && !url.startsWith('blob:')) {
      externalRequests.push(url);
    }
  });

  // 1. Find & Replace
  await page.goto('/en/tools/find-replace/');
  await page.getByLabel('Text input').fill('hello world hello');
  await page.getByLabel('Find query').fill('hello');
  await page.getByLabel('Replacement text').fill('hi');
  await expect(page.getByLabel('Text output')).toHaveValue('hi world hi');

  // 2. Sort Lines (natural sort)
  await page.goto('/en/tools/sort-lines/');
  await page.getByLabel('Text input').fill('file-10\nfile-2\nfile-1');
  await page.getByLabel('Sort mode').selectOption('natural');
  await expect(page.getByLabel('Text output')).toHaveValue('file-1\nfile-2\nfile-10');

  // 3. Text Diff
  await page.goto('/en/tools/text-diff/');
  await page.getByLabel('Before text').fill('alpha\nbeta');
  await page.getByLabel('After text').fill('alpha\ngamma');
  await expect(page.getByTestId('diff-output')).toContainText('beta');
  await expect(page.getByTestId('diff-output')).toContainText('gamma');

  // 4. Markdown Editor + XSS Sanitization
  await page.goto('/en/tools/markdown-editor/');
  await page.getByLabel('Source input').fill('# Clean Heading\n\n<script>window.__xss=1</script><img src=x onerror="window.__xss=2">');
  const preview = page.getByTestId('markdown-preview-pane');
  await expect(preview.locator('h1')).toHaveText('Clean Heading');
  expect(await preview.locator('script').count()).toBe(0);
  expect(await page.evaluate(() => (window as { __xss?: number }).__xss ?? 0)).toBe(0);

  // 5. HTML to Markdown + Link Extractor + TOC
  await page.goto('/en/tools/html-to-markdown/');
  await page.getByLabel('Source input').fill('<h1>Title</h1><p><strong>Bold</strong></p>');
  await expect(page.getByLabel('Converted output')).toHaveValue('# Title\n\n**Bold**');

  await page.goto('/en/tools/markdown-toc/');
  await page.getByLabel('Source input').fill('# Intro\n## Details');
  await expect(page.getByLabel('Converted output')).toHaveValue('- [Intro](#intro)\n  - [Details](#details)');

  await page.goto('/en/tools/markdown-link-extractor/');
  await page.getByLabel('Source input').fill('[Site](https://example.org)');
  await expect(page.getByRole('cell', { name: 'https://example.org' })).toBeVisible();

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
  expect(externalRequests).toEqual([]);
});
