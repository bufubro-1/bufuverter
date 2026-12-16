import fs from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { PDFDocument, PDFName, PDFNumber, PDFRawStream, StandardFonts } from 'pdf-lib';

const pdfFile = (name: string, bytes: Uint8Array) => ({ name, mimeType: 'application/pdf', buffer: Buffer.from(bytes) });

const choosePdf = (page: Page, file: ReturnType<typeof pdfFile>) =>
  page.locator('main input[type=file]').first().setInputFiles(file);

async function downloadFrom(page: Page, button: string | RegExp): Promise<Buffer> {
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: button }).first().click();
  return fs.readFileSync(await (await download).path());
}

async function expectPdfText(page: Page, bytes: Buffer, text: string) {
  await page.goto('/en/tools/pdf-word-counter/');
  await choosePdf(page, pdfFile('result.pdf', bytes));
  await expect(page.locator('main')).toContainText(text);
}

test('Compress PDF shrinks a photo and keeps the text', async ({ page }) => {
  await page.goto('/en/tools/pdf-compress/');
  const photo = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 2400;
    canvas.height = 1600;
    const ctx = canvas.getContext('2d')!;
    const noise = ctx.createImageData(2400, 1600);
    for (let i = 0; i < noise.data.length; i++) noise.data[i] = i % 4 === 3 ? 255 : 90 + Math.random() * 80;
    ctx.putImageData(noise, 0, 0);
    ctx.fillStyle = '#ff0000';
    ctx.fillRect(0, 0, 1200, 1600);
    return canvas.toDataURL('image/jpeg', 0.95);
  });
  const doc = await PDFDocument.create();
  const sheet = doc.addPage([595, 842]);
  sheet.drawText('Selectable sentence', { x: 40, y: 780, font: await doc.embedFont(StandardFonts.Helvetica) });
  sheet.drawImage(await doc.embedJpg(photo), { x: 40, y: 300, width: 500, height: 333 });
  const input = await doc.save();

  await choosePdf(page, pdfFile('photo.pdf', input));
  await page.getByRole('button', { name: 'eBook (150 DPI)', exact: true }).click();
  await page.getByRole('button', { name: 'Compress PDF', exact: true }).click();
  await expect(page.getByText('1 / 1', { exact: true })).toBeVisible();
  const output = await downloadFrom(page, 'Download Compressed PDF');

  expect(output.length).toBeLessThan(input.length / 2);
  const image = (await PDFDocument.load(output)).context
    .enumerateIndirectObjects()
    .map(([, object]) => object)
    .find((o) => o instanceof PDFRawStream && o.dict.lookup(PDFName.of('Subtype')) === PDFName.of('Image')) as PDFRawStream;
  expect(image.dict.lookup(PDFName.of('Width'), PDFNumber).asNumber()).toBe(1754);
  const [left, right] = await page.evaluate(async (data) => {
    const bitmap = await createImageBitmap(new Blob([new Uint8Array(data)], { type: 'image/jpeg' }));
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(bitmap, 0, 0);
    return [400, 1300].map((x) => [...ctx.getImageData(x, 500, 1, 1).data]);
  }, [...image.contents]);
  expect(left[0]).toBeGreaterThan(230);
  expect(left[1]).toBeLessThan(40);
  expect(Math.abs(right[0] - right[1])).toBeLessThan(60);
  await expectPdfText(page, output, 'Selectable sentence');
});

async function samplePng(page: Page): Promise<Buffer> {
  const url = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 300;
    canvas.height = 200;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#0055ff';
    ctx.fillRect(0, 0, 300, 200);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(40, 40, 60, 60);
    return canvas.toDataURL('image/png');
  });
  return Buffer.from(url.split(',')[1], 'base64');
}

test('PDF Watermark stamps an image', async ({ page }) => {
  await page.goto('/en/tools/pdf-watermark/');
  await page.getByRole('button', { name: 'Load Sample PDF', exact: true }).first().click();
  await page.getByRole('group', { name: 'Watermark type' }).getByRole('button', { name: 'image' }).click();
  const download = page.getByRole('button', { name: 'Download PDF', exact: true }).last();
  await expect(download).toBeDisabled();

  await page.getByLabel('Watermark image').setInputFiles({ name: 'logo.png', mimeType: 'image/png', buffer: Buffer.from('GIF89a') });
  await expect(page.getByTestId('pdf-stamp-status')).toHaveText('Use a PNG or JPG image.');

  await page.getByLabel('Watermark image').setInputFiles({ name: 'logo.png', mimeType: 'image/png', buffer: await samplePng(page) });
  await expect(page.getByTestId('pdf-stamp-status')).toBeHidden();
  await download.click();
  await expect(page.getByTestId('pdf-stamp-status')).toContainText('Image watermark (diagonal)');
});

test('PDF Organizer adds pages from another PDF', async ({ page }) => {
  await page.goto('/en/tools/pdf-organizer/');
  await page.getByRole('button', { name: 'Load Sample PDF', exact: true }).first().click();
  const cards = page.getByTestId('pdf-organizer-grid').locator('> div');
  await expect(cards).toHaveCount(4);

  const add = page.getByLabel('Add pages from another PDF');
  await add.setInputFiles(pdfFile('broken.pdf', new Uint8Array([1, 2, 3])));
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(cards).toHaveCount(4);

  const other = await PDFDocument.create();
  other.addPage([500, 500]).drawText('From the other file', { x: 40, y: 400, font: await other.embedFont(StandardFonts.Helvetica) });
  await add.setInputFiles(pdfFile('other.pdf', await other.save()));
  await expect(cards).toHaveCount(5);
  await expect(page.getByRole('alert')).toBeHidden();
  await expect(cards.last()).toContainText('other.pdf');
  await expect(cards.last().getByRole('img')).toBeVisible();

  await page.getByRole('button', { name: 'Move card 5 left' }).click();
  await page.getByRole('button', { name: /^Export Organized PDF/ }).click();
  const output = await downloadFrom(page, 'Download Output');
  const widths = (await PDFDocument.load(output)).getPages().map((p) => p.getWidth());
  expect(widths).toEqual([612, 612, 612, 500, 612]);
  await expectPdfText(page, output, 'From the other file');
});

test('Fill PDF Form writes values that survive a reload', async ({ page }) => {
  await page.goto('/en/tools/pdf-fill-form/');
  await page.getByRole('button', { name: 'Load Sample Form', exact: true }).first().click();
  const name = page.getByLabel('applicant_name');
  await expect(name).toHaveValue('Ada Lovelace');
  await name.fill('Çağrı Işık');
  await page.getByLabel('local_confirm').check();
  const filled = await downloadFrom(page, 'Download PDF');

  await page.reload();
  await choosePdf(page, pdfFile('filled.pdf', filled));
  await expect(name).toHaveValue('Çağrı Işık');
  await expect(page.getByLabel('local_confirm')).toBeChecked();

  await page.getByLabel('Flatten after filling').check();
  const flat = await downloadFrom(page, 'Download PDF');
  if (process.env.KEEP_OUTPUT) fs.writeFileSync(`${process.env.KEEP_OUTPUT}/form.pdf`, filled);
  await choosePdf(page, pdfFile('flat.pdf', flat));
  await expect(page.getByText('This PDF has no fillable fields.')).toBeVisible();
  await expectPdfText(page, flat, 'Çağrı Işık');
});

test('Scan to PDF straightens photos on a phone-sized screen', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 740 });
  await page.goto('/en/tools/pdf-scan/');
  const png = await samplePng(page);
  await page.getByLabel('Choose page images').setInputFiles([
    { name: 'one.png', mimeType: 'image/png', buffer: png },
    { name: 'two.png', mimeType: 'image/png', buffer: png }
  ]);
  await expect(page.getByRole('list', { name: 'Pages' }).getByRole('listitem')).toHaveCount(2);

  const corner = page.getByRole('button', { name: 'Top left corner' });
  await corner.focus();
  for (let i = 0; i < 5; i++) await corner.press('ArrowRight');
  await expect(corner).toHaveCSS('left', /^1[0-9]/);
  const box = (await corner.boundingBox())!;
  await page.mouse.move(box.x + 22, box.y + 22);
  await page.mouse.down();
  await page.mouse.move(box.x + 52, box.y + 42);
  await page.mouse.up();
  const moved = (await corner.boundingBox())!;
  expect(Math.round(moved.x - box.x)).toBe(30);
  expect(Math.round(moved.y - box.y)).toBe(20);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBe(0);

  await page.getByRole('button', { name: 'Black & white', exact: true }).click();
  await page.getByRole('button', { name: 'Build PDF', exact: true }).click();
  const doc = await PDFDocument.load(await downloadFrom(page, 'Download PDF'));
  expect(doc.getPageCount()).toBe(2);

  await page.getByLabel('Choose page images').setInputFiles({ name: 'broken.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('nope') });
  await page.getByRole('button', { name: 'Build PDF', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('broken.jpg');
});

test('Unlock PDF keeps the text, even offline', async ({ page, context }) => {
  await page.goto('/en/tools/pdf-unlock/');
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await page.reload();
  await context.setOffline(true);
  await page.getByRole('button', { name: 'Load Sample Encrypted PDF', exact: true }).first().click();
  await page.locator('#unlock-pw').fill('wrong');
  await page.getByRole('button', { name: 'Unlock PDF', exact: true }).click();
  await expect(page.locator('main')).toContainText('Incorrect PDF password');
  await page.locator('#unlock-pw').fill('bufuverter');
  await page.getByRole('button', { name: 'Unlock PDF', exact: true }).click();
  const unlocked = await downloadFrom(page, 'Download Unlocked PDF');
  expect((await PDFDocument.load(unlocked)).isEncrypted).toBe(false);
  await expectPdfText(page, unlocked, 'Executive Summary');
});

test('Compress PDF ignores a result for a file that was replaced meanwhile', async ({ page }) => {
  await page.goto('/en/tools/pdf-compress/');
  const photo = await samplePng(page);
  const pdfWith = async (pages: number) => {
    const doc = await PDFDocument.create();
    for (let i = 0; i < pages; i++) doc.addPage([400, 400]).drawImage(await doc.embedPng(photo), { x: 0, y: 0, width: 300, height: 200 });
    return doc.save();
  };
  await choosePdf(page, pdfFile('slow.pdf', await pdfWith(3)));
  // Hold the first run until the second file is in place.
  await page.evaluate(() => {
    const original = HTMLCanvasElement.prototype.toBlob;
    HTMLCanvasElement.prototype.toBlob = function (...args) {
      (window as unknown as { release: () => void }).release = () => {
        HTMLCanvasElement.prototype.toBlob = original;
        original.apply(this, args);
      };
    };
  });
  await page.getByRole('button', { name: 'Compress PDF', exact: true }).click();
  await page.waitForFunction(() => 'release' in window);
  await choosePdf(page, pdfFile('next.pdf', await pdfWith(1)));
  await expect(page.locator('main')).toContainText('next.pdf');
  await page.evaluate(() => (window as unknown as { release: () => void }).release());
  await expect(page.getByRole('button', { name: 'Compress PDF', exact: true })).toBeEnabled();
  await expect(page.getByText('Images shrunk')).toBeHidden();
  await page.getByRole('button', { name: 'Compress PDF', exact: true }).click();
  await expect(page.getByText('Images shrunk')).toBeVisible();
});

test('PDF Organizer does not add pages to a file that was opened meanwhile', async ({ page }) => {
  await page.goto('/en/tools/pdf-organizer/');
  await page.getByRole('button', { name: 'Load Sample PDF', exact: true }).first().click();
  const cards = page.getByTestId('pdf-organizer-grid').locator('> div');
  await expect(cards).toHaveCount(4);
  const withPages = async (pages: number) => {
    const doc = await PDFDocument.create();
    for (let i = 0; i < pages; i++) doc.addPage([300, 300]);
    return doc.save();
  };
  await page.evaluate(() => {
    const original = File.prototype.arrayBuffer;
    File.prototype.arrayBuffer = async function () {
      if (this.name === 'slow.pdf') await new Promise<void>((done) => Object.assign(window, { release: done }));
      return original.call(this);
    };
  });
  await page.getByLabel('Add pages from another PDF').setInputFiles(pdfFile('slow.pdf', await withPages(3)));
  await page.waitForFunction(() => 'release' in window);
  await choosePdf(page, pdfFile('next.pdf', await withPages(2)));
  await expect(cards).toHaveCount(2);
  await page.evaluate(() => (window as unknown as { release: () => void }).release());
  await expect(page.getByText('slow.pdf was not added')).toBeVisible();
  await expect(cards).toHaveCount(2);
});

test('sideways phone photos stand upright in Watermark and Images to PDF', async ({ page }) => {
  await page.goto('/en/tools/pdf-watermark/');
  const url = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 300;
    canvas.height = 200;
    canvas.getContext('2d')!.fillRect(0, 0, 150, 200);
    return canvas.toDataURL('image/jpeg', 0.9);
  });
  const plain = Buffer.from(url.split(',')[1], 'base64');
  // Exif orientation 6: turn a quarter clockwise before showing.
  const exif = Buffer.from('ffe100224578696600004d4d002a00000008000101120003000000010006000000000000', 'hex');
  const photo = { name: 'photo.jpg', mimeType: 'image/jpeg', buffer: Buffer.concat([plain.subarray(0, 2), exif, plain.subarray(2)]) };
  const imageSizes = async (bytes: Buffer) =>
    (await PDFDocument.load(bytes)).context
      .enumerateIndirectObjects()
      .flatMap(([, object]) => (object instanceof PDFRawStream && object.dict.get(PDFName.of('Subtype')) === PDFName.of('Image') ? [object.dict] : []))
      .map((dict) => [String(dict.get(PDFName.of('Width'))), String(dict.get(PDFName.of('Height')))]);

  await page.getByRole('button', { name: 'Load Sample PDF', exact: true }).first().click();
  await page.getByRole('group', { name: 'Watermark type' }).getByRole('button', { name: 'image' }).click();
  await page.getByLabel('Watermark image').setInputFiles(photo);
  const stamped = page.getByRole('button', { name: 'Download PDF', exact: true }).last();
  await expect(stamped).toBeEnabled();
  const download = page.waitForEvent('download');
  await stamped.click();
  expect(await imageSizes(fs.readFileSync(await (await download).path()))).toEqual([['200', '300']]);

  await page.goto('/en/tools/images-to-pdf/');
  await page.locator('main input[type=file]').first().setInputFiles(photo);
  expect(await imageSizes(await downloadFrom(page, /^Download/))).toEqual([['200', '300']]);
});
