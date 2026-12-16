import fs from 'node:fs';
import { expect, test } from '@playwright/test';

for (const [slug, ext] of [['pdf-to-word', 'docx'], ['pdf-to-excel', 'xlsx'], ['pdf-to-markdown', 'md']]) {
  test(`${slug} converts a PDF and downloads the file`, async ({ page }) => {
    await page.goto(`/en/tools/${slug}/`);
    await page.getByRole('button', { name: 'Load Sample PDF', exact: true }).first().click();
    await expect(page.getByTestId('pdf-office-stats')).toHaveText('2 page(s) · 1 table(s)');
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: `Download .${ext}`, exact: true }).click();
    const file = await download;
    expect(file.suggestedFilename()).toBe(`bufuverter-sample-converted.${ext}`);
    const bytes = fs.readFileSync(await file.path());
    if (ext === 'md') expect(bytes.toString()).toContain('| Notebook | 12 | 3.50 |');
    else expect(bytes.subarray(0, 2).toString()).toBe('PK');
  });
}
