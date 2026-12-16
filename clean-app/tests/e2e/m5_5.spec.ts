import { expect, test } from '@playwright/test';

test('money calculators that moved to Utilities compute a result', async ({ page }) => {
  for (const slug of ['freelance-rate-calculator', 'roi-calculator', 'salary-calculator']) {
    await page.goto(`/en/tools/${slug}/`);
    await expect(page.getByTestId('m55-primary-output')).toContainText(/\d/);
  }
});
