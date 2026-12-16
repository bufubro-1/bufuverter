import {
  JpegEmbedder,
  PDFArray,
  PDFBool,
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

function findJpegSegment(bytes: Uint8Array, marker: number, label: string): Uint8Array | undefined {
  for (let at = 2; at + 15 < bytes.length && bytes[at] === 0xff && bytes[at + 1] !== 0xda; ) {
    const end = at + 2 + ((bytes[at + 2] << 8) | bytes[at + 3]);
    if (bytes[at + 1] === marker && String.fromCharCode(...bytes.subarray(at + 4, at + 4 + label.length)) === label) {
      return bytes.subarray(at + 4, end);
    }
    at = end;
  }
  return undefined;
}

// Adobe JPEGs can store plain RGB; the marker that says so is lost with the other metadata.
const isRgbCodedJpeg = (bytes: Uint8Array) => findJpegSegment(bytes, 0xee, 'Adobe')?.[11] === 0;

/** 1 is upright, 2 to 8 are the turned and mirrored ones; 5 and up lie on their side. */
function jpegOrientation(bytes: Uint8Array): number {
  const exif = findJpegSegment(bytes, 0xe1, 'Exif');
  if (!exif) return 1;
  try {
    const tiff = new DataView(exif.buffer, exif.byteOffset + 6, exif.length - 6);
    const littleEndian = tiff.getUint16(0) === 0x4949;
    const start = tiff.getUint32(4, littleEndian);
    for (let i = 0; i < tiff.getUint16(start, littleEndian); i++) {
      const entry = start + 2 + i * 12;
      if (tiff.getUint16(entry, littleEndian) === 0x0112) return tiff.getUint16(entry + 8, littleEndian);
    }
  } catch {
    // A damaged tag counts as no tag.
  }
  return 1;
}

/** Phones store photos sideways with a tag that says how to turn them, and PDF viewers ignore that tag. */
export async function uprightJpeg(bytes: Uint8Array, encode: JpegEncoder = encodeInBrowser): Promise<Uint8Array> {
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return bytes;
  const orientation = jpegOrientation(bytes);
  if (orientation < 2 || orientation > 8) return bytes;
  const { width, height } = await JpegEmbedder.for(bytes);
  // The browser applies the tag while it decodes.
  const [w, h] = orientation > 4 ? [height, width] : [width, height];
  return encode({ width, height, jpeg: bytes }, w, h, 0.92);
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
  if (['Mask', 'DecodeParms'].some((key) => dict.lookup(name(key)))) return undefined;
  if (dict.lookup(name('ImageMask')) === PDFBool.True) return undefined;
  // [0 1] for every channel is the default; anything else changes the colors.
  const decode = dict.lookup(name('Decode'));
  if (decode && !/^\[ (0(\.0*)? 1(\.0*)? )+\]$/.test(decode.toString())) return undefined;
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
      dict.delete(name('Decode'));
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
