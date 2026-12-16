import { PDFDocument, PDFName, PDFNumber, PDFRawStream, type PDFRef } from 'pdf-lib';
// @ts-expect-error upng-js ships without types
import UPNG from 'upng-js';
import { beforeAll, describe, expect, it } from 'vitest';
import { extractPdfTextAndHtml } from '../../src/engines/pdf-convert';
import { embedPdfFont } from '../../src/engines/pdf-fonts';
import { shrinkPdfImages, uprightJpeg, type ImageSource, type JpegEncoder } from '../../src/engines/pdf-image-shrink';
import { compressPdf } from '../../src/engines/pdf-inspect-crypto';

beforeAll(async () => {
  (globalThis as Record<string, unknown>).pdfjsWorker = await import(
    // @ts-expect-error the worker bundle ships without types
    'pdfjs-dist/build/pdf.worker.min.mjs'
  );
});

const name = PDFName.of;
const TEXT = 'Iğdır şubesi seçilebilir kalmalı';

const segment = (marker: number, body: number[]) => [0xff, marker, (body.length + 2) >> 8, (body.length + 2) & 255, ...body];
const ascii = (text: string) => [...text].map((c) => c.charCodeAt(0));

// Headers only: pdf-lib reads the size from them, and the fake encoder never decodes the pixels.
function fakeJpeg(width: number, height: number, opts: { exif?: boolean; adobeTransform?: number; channels?: number } = {}) {
  const channels = opts.channels ?? 3;
  return new Uint8Array([
    0xff, 0xd8,
    ...(opts.exif ? segment(0xe1, [...ascii('Exif'), 0, 0, 1, 2, 3, 4]) : []),
    ...(opts.adobeTransform === undefined ? [] : segment(0xee, [...ascii('Adobe'), 0, 100, 0, 0, 0, 0, opts.adobeTransform])),
    ...segment(0xc0, [
      8, height >> 8, height & 255, width >> 8, width & 255, channels,
      ...Array.from({ length: channels }, (_, i) => [i + 1, 0x11, 0]).flat()
    ]),
    ...segment(0xda, [channels, ...Array.from({ length: channels }, (_, i) => [i + 1, 0]).flat(), 0, 63, 0]),
    ...Array.from({ length: 5000 }, (_, i) => i % 200),
    0xff, 0xd9
  ]);
}

async function pdfWith(image: Uint8Array, edit?: (dict: PDFRawStream['dict'], doc: PDFDocument) => void) {
  const doc = await PDFDocument.create();
  const page = doc.addPage([595, 842]);
  page.drawText(TEXT, { x: 40, y: 780, size: 14, font: await embedPdfFont(doc, 'sans') });
  const embedded = image[0] === 0x89 ? await doc.embedPng(image) : await doc.embedJpg(image);
  page.drawImage(embedded, { x: 40, y: 300, width: 300, height: 200 });
  const bytes = await doc.save();
  const loaded = await PDFDocument.load(bytes);
  edit?.(images(loaded)[0].stream.dict, loaded);
  return loaded;
}

function images(doc: PDFDocument): Array<{ ref: PDFRef; stream: PDFRawStream }> {
  return doc.context
    .enumerateIndirectObjects()
    .flatMap(([ref, obj]) =>
      obj instanceof PDFRawStream && obj.dict.lookup(name('Subtype')) === name('Image') ? [{ ref, stream: obj }] : []
    );
}

const small: JpegEncoder = async () => new Uint8Array(100).fill(7);
const numberAt = (stream: PDFRawStream, key: string) => stream.dict.lookup(name(key), PDFNumber).asNumber();

function rgbaPng(width: number, height: number) {
  const rgba = new Uint8Array(width * height * 4);
  for (let i = 0; i < rgba.length; i++) rgba[i] = (i * 2654435761) >>> 24;
  return new Uint8Array(UPNG.encode([rgba.buffer], width, height, 0));
}

describe('shrinking the images inside a PDF', () => {
  it('keeps text and shrinks a large photo to the page limit', async () => {
    const input = await (await pdfWith(fakeJpeg(2400, 1600))).save();
    const result = await compressPdf(input, 'ebook', { encode: small });
    expect(result).toMatchObject({ imagesShrunk: 1, imagesTotal: 1, pageCount: 1 });
    const [{ stream }] = images(await PDFDocument.load(result.bytes));
    expect([numberAt(stream, 'Width'), numberAt(stream, 'Height')]).toEqual([1754, 1169]);
    expect(stream.contents).toEqual(await small({} as ImageSource, 0, 0, 0));
    expect((await extractPdfTextAndHtml(result.bytes)).plainText).toContain(TEXT);
  });

  it('never enlarges a small image', async () => {
    const doc = await pdfWith(fakeJpeg(600, 400));
    const sizes: number[][] = [];
    await shrinkPdfImages(doc, { dpi: 150, quality: 0.8, encode: async (_src, w, h) => (sizes.push([w, h]), new Uint8Array(9)) });
    expect(sizes).toEqual([[600, 400]]);
  });

  it('hands the encoder a JPEG without EXIF, so a rotation tag cannot turn the picture', async () => {
    const doc = await pdfWith(fakeJpeg(2400, 1600, { exif: true }));
    let seen: ImageSource | undefined;
    await shrinkPdfImages(doc, { dpi: 150, quality: 0.8, encode: async (src) => ((seen = src), new Uint8Array(9)) });
    expect(seen && 'jpeg' in seen).toBe(true);
    const jpeg = (seen as { jpeg: Uint8Array }).jpeg;
    expect(String.fromCharCode(...jpeg.slice(0, 64))).not.toContain('Exif');
    expect(jpeg.length).toBeGreaterThan(5000);
  });

  it('decodes raw pixels and keeps transparency', async () => {
    const doc = await pdfWith(rgbaPng(80, 60));
    const before = images(doc);
    const main = before.find(({ stream }) => stream.dict.has(name('SMask')))!;
    const mask = before.find(({ stream }) => stream !== main.stream)!;
    const maskRef = main.stream.dict.get(name('SMask'));
    const seen: ImageSource[] = [];
    const result = await shrinkPdfImages(doc, {
      dpi: 150, quality: 0.8, encode: async (src) => (seen.push(src), new Uint8Array(9))
    });
    expect(result).toEqual({ shrunk: 1, total: 1 });
    expect(seen).toHaveLength(1);
    expect(seen[0]).toMatchObject({ width: 80, height: 60, channels: 3 });
    expect((seen[0] as { pixels: Uint8Array }).pixels).toHaveLength(80 * 60 * 3);
    const after = doc.context.lookup(main.ref) as PDFRawStream;
    expect(after.dict.get(name('SMask'))).toBe(maskRef);
    expect(after.dict.lookup(name('Filter'))).toBe(name('DCTDecode'));
    expect((doc.context.lookup(mask.ref) as PDFRawStream).contents).toBe(mask.stream.contents);
  });

  it('marks a gray image as RGB, because the browser writes RGB JPEGs', async () => {
    const doc = await pdfWith(fakeJpeg(2400, 1600, { channels: 1 }));
    await shrinkPdfImages(doc, { dpi: 150, quality: 0.8, encode: small });
    expect(images(doc)[0].stream.dict.lookup(name('ColorSpace'))).toBe(name('DeviceRGB'));
  });

  it.each([
    ['CMYK', fakeJpeg(2400, 1600, { channels: 4 }), undefined],
    ['Adobe RGB-coded', fakeJpeg(2400, 1600, { adobeTransform: 0 }), undefined],
    ['stencil', fakeJpeg(2400, 1600), (d: PDFRawStream['dict'], doc: PDFDocument) => d.set(name('ImageMask'), doc.context.obj(true))],
    ['color-keyed', fakeJpeg(2400, 1600), (d: PDFRawStream['dict'], doc: PDFDocument) => d.set(name('Mask'), doc.context.obj([0, 1, 0, 1, 0, 1]))],
    ['remapped', fakeJpeg(2400, 1600), (d: PDFRawStream['dict'], doc: PDFDocument) => d.set(name('Decode'), doc.context.obj([1, 0, 1, 0, 1, 0]))],
    ['predictor-coded', rgbaPng(80, 60), (d: PDFRawStream['dict'], doc: PDFDocument) => d.set(name('DecodeParms'), doc.context.obj({ Predictor: 15 }))]
  ])('leaves a %s image alone', async (_label, image, edit) => {
    const doc = await pdfWith(image, edit);
    const target = images(doc)[0];
    const result = await shrinkPdfImages(doc, { dpi: 150, quality: 0.8, encode: small });
    expect(result.shrunk).toBe(0);
    expect(doc.context.lookup(target.ref)).toBe(target.stream);
  });

  it('keeps an image that would not get clearly smaller', async () => {
    const doc = await pdfWith(fakeJpeg(2400, 1600));
    const [{ ref, stream }] = images(doc);
    const result = await shrinkPdfImages(doc, {
      dpi: 150, quality: 0.8, encode: async () => new Uint8Array(Math.ceil(stream.contents.length * 0.95))
    });
    expect(result).toEqual({ shrunk: 0, total: 1 });
    expect(doc.context.lookup(ref)).toBe(stream);
  });

  it('skips an image the browser cannot decode', async () => {
    const doc = await pdfWith(fakeJpeg(2400, 1600));
    const result = await shrinkPdfImages(doc, {
      dpi: 150, quality: 0.8, encode: async () => { throw new Error('broken image'); }
    });
    expect(result).toEqual({ shrunk: 0, total: 1 });
  });
});

it('shrinks images whose extra entries change nothing', async () => {
  const doc = await pdfWith(fakeJpeg(2400, 1600), (dict, owner) => {
    dict.set(PDFName.of('Decode'), owner.context.obj([0, 1, 0, 1, 0, 1]));
    dict.set(PDFName.of('ImageMask'), owner.context.obj(false));
  });
  expect(await shrinkPdfImages(doc, { dpi: 150, quality: 0.8, encode: small })).toEqual({ shrunk: 1, total: 1 });
  expect(images(doc)[0].stream.dict.has(PDFName.of('Decode'))).toBe(false);

  const inverted = await pdfWith(fakeJpeg(2400, 1600), (dict, owner) =>
    dict.set(PDFName.of('Decode'), owner.context.obj([1, 0, 1, 0, 1, 0]))
  );
  expect(await shrinkPdfImages(inverted, { dpi: 150, quality: 0.8, encode: small })).toEqual({ shrunk: 0, total: 1 });
});

describe('phone photos with a rotation tag', () => {
  const tagged = (orientation: number, littleEndian: boolean) => {
    const tiff = new DataView(new ArrayBuffer(26));
    tiff.setUint16(0, littleEndian ? 0x4949 : 0x4d4d);
    tiff.setUint16(2, 42, littleEndian);
    tiff.setUint32(4, 8, littleEndian);
    tiff.setUint16(8, 1, littleEndian);
    tiff.setUint16(10, 0x0112, littleEndian);
    tiff.setUint16(12, 3, littleEndian);
    tiff.setUint32(14, 1, littleEndian);
    tiff.setUint16(18, orientation, littleEndian);
    const plain = fakeJpeg(40, 30);
    const exif = segment(0xe1, [...ascii('Exif'), 0, 0, ...new Uint8Array(tiff.buffer)]);
    return new Uint8Array([...plain.slice(0, 2), ...exif, ...plain.slice(2)]);
  };
  const turn = async (bytes: Uint8Array) => {
    const sizes: number[][] = [];
    const out = await uprightJpeg(bytes, async (_src, w, h) => (sizes.push([w, h]), new Uint8Array([7])));
    return { sizes, same: out === bytes };
  };

  it('turns them, and swaps the sides only for a quarter turn', async () => {
    expect(await turn(tagged(6, false))).toEqual({ sizes: [[30, 40]], same: false });
    expect(await turn(tagged(8, true))).toEqual({ sizes: [[30, 40]], same: false });
    expect(await turn(tagged(3, true))).toEqual({ sizes: [[40, 30]], same: false });
  });

  it('leaves every other file as it is', async () => {
    const files = [tagged(1, false), fakeJpeg(40, 30), fakeJpeg(40, 30, { exif: true }), new Uint8Array([0x89, 0x50, 1, 2])];
    for (const file of files) expect(await turn(file)).toEqual({ sizes: [], same: true });
  });
});
