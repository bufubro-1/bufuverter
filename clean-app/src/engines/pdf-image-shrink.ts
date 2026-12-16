import {
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFName,
  PDFNumber,
  PDFRawStream,
  decodePDFRawStream,
  type PDFObject,
  type PDFRef
} from 'pdf-lib';
import { stripJpegMetadata } from './image-studio';

const name = PDFName.of;

export type ImageSource = { width: number; height: number } & (
  | { jpeg: Uint8Array }
  | { pixels: Uint8Array; channels: 1 | 3 }
);

export type JpegEncoder = (
  source: ImageSource,
  width: number,
  height: number,
  quality: number
) => Promise<Uint8Array>;

function canvasOf(width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable.');
  return { canvas, ctx };
}

const encodeInBrowser: JpegEncoder = async (source, width, height, quality) => {
  let picture: CanvasImageSource;
  if ('jpeg' in source) {
    picture = await createImageBitmap(new Blob([new Uint8Array(source.jpeg)], { type: 'image/jpeg' }));
  } else {
    const { canvas, ctx } = canvasOf(source.width, source.height);
    const image = ctx.createImageData(source.width, source.height);
    for (let i = 0; i < source.width * source.height; i++) {
      const from = i * source.channels;
      const green = source.channels === 3 ? 1 : 0;
      image.data[i * 4] = source.pixels[from];
      image.data[i * 4 + 1] = source.pixels[from + green];
      image.data[i * 4 + 2] = source.pixels[from + green * 2];
      image.data[i * 4 + 3] = 255;
    }
    ctx.putImageData(image, 0, 0);
    picture = canvas;
  }
  const { canvas, ctx } = canvasOf(width, height);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(picture, 0, 0, width, height);
  if (picture instanceof ImageBitmap) picture.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
  if (!blob) throw new Error('Canvas image encoding failed.');
  return new Uint8Array(await blob.arrayBuffer());
};

function colorChannels(colorSpace: PDFObject | undefined): number | undefined {
  if (colorSpace === name('DeviceRGB')) return 3;
  if (colorSpace === name('DeviceGray')) return 1;
  if (!(colorSpace instanceof PDFArray) || colorSpace.lookup(0) !== name('ICCBased')) return undefined;
  const profile = colorSpace.lookup(1);
  const n = profile instanceof PDFRawStream ? profile.dict.lookup(name('N')) : undefined;
  return n instanceof PDFNumber ? n.asNumber() : undefined;
}

// Adobe JPEGs can store plain RGB; the marker that says so is lost with the other metadata.
function isRgbCodedJpeg(bytes: Uint8Array): boolean {
  for (let at = 2; at + 15 < bytes.length && bytes[at] === 0xff && bytes[at + 1] !== 0xda; ) {
    if (bytes[at + 1] === 0xee && String.fromCharCode(...bytes.subarray(at + 4, at + 9)) === 'Adobe') {
      return bytes[at + 15] === 0;
    }
    at += 2 + ((bytes[at + 2] << 8) | bytes[at + 3]);
  }
  return false;
}

// shortcut: CMYK, indexed, JPEG 2000, masked and predictor-coded images stay as they are, decode them when users report PDFs that barely shrink.
function readImage(stream: PDFRawStream): ImageSource | undefined {
  const { dict, contents } = stream;
  const size = ['Width', 'Height', 'BitsPerComponent'].map((key) => {
    const value = dict.lookup(name(key));
    return value instanceof PDFNumber ? value.asNumber() : 0;
  });
  const [width, height, bits] = size;
  const channels = colorChannels(dict.lookup(name('ColorSpace')));
  if (!width || !height || bits !== 8 || (channels !== 1 && channels !== 3)) return undefined;
  if (['ImageMask', 'Mask', 'Decode', 'DecodeParms'].some((key) => dict.lookup(name(key)))) return undefined;
  const softMask = dict.lookup(name('SMask'));
  if (softMask instanceof PDFRawStream && softMask.dict.has(name('Matte'))) return undefined;

  const filter = dict.lookup(name('Filter'));
  const only = filter instanceof PDFArray && filter.size() === 1 ? filter.lookup(0) : filter;
  if (only === name('DCTDecode')) {
    return isRgbCodedJpeg(contents) ? undefined : { width, height, jpeg: stripJpegMetadata(contents).cleaned };
  }
  if (only !== name('FlateDecode')) return undefined;
  const pixels = decodePDFRawStream(stream).decode();
  return pixels.length < width * height * channels ? undefined : { width, height, pixels, channels };
}

export async function shrinkPdfImages(
  doc: PDFDocument,
  options: { dpi: number; quality: number; encode?: JpegEncoder }
): Promise<{ shrunk: number; total: number }> {
  const encode = options.encode ?? encodeInBrowser;
  const images: Array<[PDFRef, PDFRawStream]> = [];
  const softMasks = new Set<PDFObject | undefined>();
  for (const [ref, object] of doc.context.enumerateIndirectObjects()) {
    if (!(object instanceof PDFRawStream) || object.dict.lookup(name('Subtype')) !== name('Image')) continue;
    images.push([ref, object]);
    softMasks.add(object.dict.get(name('SMask')));
  }

  // shortcut: the limit assumes a picture fills the page, track its drawn size when small but huge photos matter.
  const longestSide = Math.max(...doc.getPages().flatMap((page) => Object.values(page.getSize())));
  const maxPixels = (longestSide / 72) * options.dpi;
  const pictures = images.filter(([ref]) => !softMasks.has(ref));
  let shrunk = 0;

  for (const [ref, stream] of pictures) {
    try {
      const source = readImage(stream);
      if (!source) continue;
      const scale = Math.min(1, maxPixels / Math.max(source.width, source.height));
      const width = Math.max(1, Math.round(source.width * scale));
      const height = Math.max(1, Math.round(source.height * scale));
      const jpeg = await encode(source, width, height, options.quality);
      // A second JPEG pass costs quality, so it has to save at least a tenth.
      if (jpeg.length >= stream.contents.length * 0.9) continue;

      const dict = PDFDict.fromMapWithContext(new Map(stream.dict.entries()), doc.context);
      dict.set(name('Width'), PDFNumber.of(width));
      dict.set(name('Height'), PDFNumber.of(height));
      dict.set(name('Filter'), name('DCTDecode'));
      // The browser always writes three channels.
      if (colorChannels(dict.lookup(name('ColorSpace'))) === 1) dict.set(name('ColorSpace'), name('DeviceRGB'));
      doc.context.assign(ref, PDFRawStream.of(dict, jpeg));
      shrunk++;
    } catch {
      // One unreadable picture must not stop the others; it stays untouched and shows up in the count.
    }
  }
  return { shrunk, total: pictures.length };
}
