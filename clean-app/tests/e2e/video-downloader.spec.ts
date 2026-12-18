import { expect, test } from '@playwright/test';

// The real service is replaced here; downloader/test_server.py covers it.
test('Video Downloader waits for the server, survives a dropped connection and offers the file', async ({ page }) => {
  const polls = ['queued', 'drop', 'running', 'done'];
  let sent: unknown;
  await page.route('**/api/download', async (route) => {
    sent = route.request().postDataJSON();
    await route.fulfill({ status: 202, json: { id: 'abc' } });
  });
  await page.route('**/api/download/abc', async (route) => {
    const status = polls.shift() ?? 'done';
    await (status === 'drop' ? route.abort() : route.fulfill({ json: { status } }));
  });

  await page.goto('/en/tools/youtube-video-downloader/');
  await expect(page.getByText('Runs in this browser · nothing uploaded')).toHaveCount(0);
  await page.getByLabel('YouTube link').fill('https://youtu.be/aqz-KE-bpKQ');
  await page.getByRole('button', { name: 'Download MP3' }).click();
  await expect(page.getByRole('button', { name: 'Download MP3' })).toBeDisabled();

  const save = page.getByRole('link', { name: 'Save MP3' });
  await expect(save).toBeVisible({ timeout: 15_000 });
  expect(sent).toEqual({ url: 'https://youtu.be/aqz-KE-bpKQ', format: 'mp3' });
  await expect(save).toHaveAttribute('href', '/api/download/abc/file');
});

test('Video Downloader shows why a download failed', async ({ page }) => {
  await page.goto('/en/tools/youtube-video-downloader/');
  const link = page.getByLabel('YouTube link');
  const alert = page.getByRole('alert');

  await page.route('**/api/download', (route) => route.fulfill({ status: 400, json: { error: 'Paste a link to a single video from a supported site.' } }));
  await link.fill('https://example.com');
  await page.getByRole('button', { name: 'Download MP4' }).click();
  await expect(alert).toHaveText('Paste a link to a single video from a supported site.');

  // Caddy answers an empty 502 when the download service is not running.
  await page.route('**/api/download', (route) => route.fulfill({ status: 502, body: '' }));
  await page.getByRole('button', { name: 'Download MP4' }).click();
  await expect(alert).toHaveText('The download server is not answering. Reload the page and try again.');

  await page.route('**/api/download', (route) => route.fulfill({ status: 202, json: { id: 'abc' } }));
  await page.route('**/api/download/abc', (route) => route.fulfill({ json: { status: 'error', error: 'This video is unavailable' } }));
  await page.getByRole('button', { name: 'Download MP4' }).click();
  await expect(alert).toHaveText('This video is unavailable');
  await expect(page.getByRole('button', { name: 'Download MP4' })).toBeEnabled();
});

test('SoundCloud Downloader offers only MP3 and submits MP3 on Enter', async ({ page }) => {
  let sent: unknown;
  await page.route('**/api/download', async (route) => {
    sent = route.request().postDataJSON();
    await route.fulfill({ status: 202, json: { id: 'sc1' } });
  });
  await page.route('**/api/download/sc1', (route) => route.fulfill({ json: { status: 'done' } }));

  await page.goto('/en/tools/soundcloud-downloader/');
  await expect(page.getByRole('button', { name: 'Download MP4' })).toHaveCount(0);
  await expect(page.getByText('fetches the track from SoundCloud')).toBeVisible();
  await expect(page.getByText('1080p')).toHaveCount(0);
  const link = page.getByLabel('SoundCloud link');
  await link.fill('https://soundcloud.com/artist/track');
  await link.press('Enter');

  const save = page.getByRole('link', { name: 'Save MP3' });
  await expect(save).toBeVisible({ timeout: 15_000 });
  expect(sent).toEqual({ url: 'https://soundcloud.com/artist/track', format: 'mp3' });
});
