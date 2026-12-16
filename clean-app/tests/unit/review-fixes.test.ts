import { PDFDocument, PDFName, PDFPageLeaf, PDFString, StandardFonts } from 'pdf-lib';
import { beforeAll, describe, expect, it } from 'vitest';
import { readFileAsText } from '../../src/engines/csv-json-engine';
import { extractPdfPages, mergePdfs, rotatePdfPages, splitPdf } from '../../src/engines/pdf-assembly';
import { convertTextToPdf, createSolidSamplePngBytes } from '../../src/engines/pdf-convert';
import {
  applyWatermarkToPdf,
  bakePdfAnnotations,
  exportSecureRedactedPdf,
  findTextRedactionMatches,
  type RedactionRect
} from '../../src/engines/pdf-editor-studio';
import { compressPdf, removePdfMetadata, restrictPdf } from '../../src/engines/pdf-inspect-crypto';
import { transformText } from '../../src/engines/text-transform';

beforeAll(async () => {
  (globalThis as Record<string, unknown>).pdfjsWorker = await import(
    // @ts-expect-error the worker bundle ships without types
    'pdfjs-dist/build/pdf.worker.min.mjs'
  );
});

// Page 1 links to page 2, as a table of contents does.
async function linkedPdf(link: 'Dest' | 'GoTo'): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const toc = doc.addPage([300, 300]);
  const secret = doc.addPage([300, 300]);
  secret.drawText('SECRET123', { x: 20, y: 200, font, size: 12 });
  const dest = [secret.ref, PDFName.of('Fit')];
  const annot = (extra: Record<string, unknown>) =>
    doc.context.register(
      doc.context.obj({ Type: 'Annot', Subtype: 'Link', Rect: [0, 0, 50, 50], P: toc.ref, ...extra } as never)
    );
  toc.node.set(
    PDFName.of('Annots'),
    doc.context.obj([
      annot(link === 'Dest' ? { Dest: dest } : { A: { S: 'GoTo', D: dest } }),
      annot({ A: { S: 'URI', URI: PDFString.of('https://ornek.com') } })
    ])
  );
  return doc.save();
}

async function pageObjects(pdf: Uint8Array): Promise<number> {
  const doc = await PDFDocument.load(pdf);
  return doc.context.enumerateIndirectObjects().filter(([, obj]) => obj instanceof PDFPageLeaf).length;
}

const blankRaster = async () => ({
  imageBytes: createSolidSamplePngBytes(8, 8, [255, 255, 255]),
  format: 'png' as const,
  widthPt: 300,
  heightPt: 300
});
const box = (pageIndex: number): RedactionRect => ({
  id: 'r', pageIndex, x: 0, y: 0, width: 1, height: 1, color: 'black'
});

describe('pages left out of a PDF really are gone', () => {
  it.each(['Dest', 'GoTo'] as const)('redaction drops the original page behind a %s link', async (link) => {
    const out = await exportSecureRedactedPdf(await linkedPdf(link), [box(1)], { customRasterizer: blankRaster });
    expect(await pageObjects(out)).toBe(2);
  });

  it('redaction rasterizes a page that shares images with a redacted one', async () => {
    const doc = await PDFDocument.create();
    const img = await doc.embedPng(createSolidSamplePngBytes(8, 8, [1, 2, 3]));
    for (let i = 0; i < 2; i++) doc.addPage([300, 300]).drawImage(img);
    doc.addPage([300, 300]);
    const rasterized: number[] = [];
    await exportSecureRedactedPdf(await doc.save(), [box(0)], {
      customRasterizer: async (pageIndex) => {
        rasterized.push(pageIndex);
        return blankRaster();
      }
    });
    expect(rasterized).toEqual([0, 1]);
  });

  it.each(['Dest', 'GoTo'] as const)('extract, split and ranged merge drop them, keeping web links (%s)', async (link) => {
    const pdf = await linkedPdf(link);
    for (const out of [
      await extractPdfPages(pdf, [0]),
      (await splitPdf(pdf, { mode: 'single' }))[0].bytes,
      await mergePdfs([{ bytes: pdf, pageRange: '1' }])
    ]) {
      expect(await pageObjects(out)).toBe(1);
      const page = (await PDFDocument.load(out)).getPage(0);
      expect(page.node.Annots()?.size()).toBe(2);
    }
  });
});

describe('finding text to redact', () => {
  it('covers the whole run, because letter widths inside it are not known', async () => {
    const doc = await PDFDocument.create();
    const font = await doc.embedFont(StandardFonts.Helvetica);
    const line = 'Ali Illi willi, TC 12345678901 MUHAMMED WWWW';
    doc.addPage([400, 300]).drawText(line, { x: 20, y: 200, font, size: 12 });
    const [match] = await findTextRedactionMatches(await doc.save(), '12345678901');
    const start = 20 + font.widthOfTextAtSize('Ali Illi willi, TC ', 12);
    const end = start + font.widthOfTextAtSize('12345678901', 12);
    expect(match.x * 400).toBeLessThanOrEqual(start);
    expect((match.x + match.width) * 400).toBeGreaterThanOrEqual(end);
  });

  it('finds words that the PDF stores as separate pieces, also across lines', async () => {
    const { pdfBytes } = await convertTextToPdf('Sayın Ayşe Yılmaz\nANKARA');
    expect((await findTextRedactionMatches(pdfBytes, 'ayşe yılmaz')).length).toBeGreaterThan(0);
    expect((await findTextRedactionMatches(pdfBytes, 'Yılmaz Ankara')).length).toBeGreaterThan(1);
    expect(await findTextRedactionMatches(pdfBytes, 'Ayşe Demir')).toEqual([]);
  });
});

describe('PDFs with owner restrictions', () => {
  it('are refused with a hint instead of giving blank pages', async () => {
    const locked = await restrictPdf(await linkedPdf('Dest'), 'sahip', {});
    const image = { customRasterizer: blankRaster };
    for (const run of [
      () => mergePdfs([{ bytes: locked }]),
      () => rotatePdfPages(locked, 90),
      () => applyWatermarkToPdf(locked, { text: 'x' }),
      () => bakePdfAnnotations(locked, []),
      () => exportSecureRedactedPdf(locked, [box(1)], image),
      () => compressPdf(locked, 'lossless'),
      () => removePdfMetadata(locked)
    ]) {
      await expect(run(), run.toString()).rejects.toThrow(/Unlock PDF/);
    }
  });
});

describe('Turkish letters', () => {
  it('change case by Turkish rules when asked, and by default rules otherwise', () => {
    const tr = { turkish: true };
    expect(transformText('uppercase', 'istanbul ılık', tr)).toBe('İSTANBUL ILIK');
    expect(transformText('lowercase', 'IŞIK İZMİR', tr)).toBe('ışık izmir');
    expect(transformText('title-case', 'izmir IŞIK', tr)).toBe('İzmir Işık');
    expect(transformText('sentence-case', 'İYİ. ILIK', tr)).toBe('İyi. Ilık');
    expect(transformText('case-converter', 'iI', { ...tr, caseMode: 'inverse' })).toBe('İı');
    expect(transformText('case-converter', 'user id', { ...tr, caseMode: 'constant' })).toBe('USER_ID');
    expect(transformText('uppercase', 'title')).toBe('TITLE');
  });

  it('survive in a CSV that Excel saved as windows-1254', async () => {
    const bytes = new Uint8Array([0xfd, 0xfe, 0xf0, 0x3b, 0xdd, 0xde, 0xd0]); // ışğ;İŞĞ
    expect(await readFileAsText(new File([bytes], 'a.csv'))).toBe('ışğ;İŞĞ');
    expect(await readFileAsText(new File(['﻿ışğ'], 'b.csv'))).toBe('ışğ');
  });
});
