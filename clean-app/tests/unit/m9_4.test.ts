import { beforeAll, describe, expect, it } from 'vitest';
import { decodePDFRawStream, PDFArray, PDFDocument, PDFRawStream } from 'pdf-lib';
import TOOLS from '../../src/tools/pdf/batch-m9-4';
import m94Locale from '../../src/i18n/tools/m9_4.json';
import {
  applyBatesNumberingToPdf,
  applyDateStampToPdf,
  applyHeaderFooterToPdf,
  applyPageNumbersToPdf,
  applyWatermarkToPdf,
  bakePdfAnnotations,
  exportSecureRedactedPdf,
  findTextRedactionMatches,
  formatBatesNumber,
  formatStampDate,
  generateSamplePdfBytes,
  hexToRgb01,
  normToPdfPoint,
  parsePageRanges,
  toRoman,
  type PageRasterizer
} from '../../src/engines/pdf-editor-studio';
import { createSolidSamplePngBytes } from '../../src/engines/pdf-convert';
import { extractPdfPagesText, inspectPdfMetadata } from '../../src/engines/pdf-inspect-crypto';
import { pageXObjects } from '../../src/engines/pdf-load';

const EXPECTED_SLUGS = [
  'pdf-add-date',
  'pdf-annotate',
  'pdf-bates',
  'pdf-editor',
  'pdf-header-footer',
  'pdf-page-numbers',
  'pdf-redact',
  'pdf-sign',
  'pdf-studio',
  'pdf-watermark'
] as const;

beforeAll(async () => {
  // @ts-expect-error pdfjs-dist worker module has no bundled .d.ts declaration
  const workerMod = await import('pdfjs-dist/build/pdf.worker.mjs');
  (globalThis as Record<string, unknown>).pdfjsWorker = workerMod;
});

describe('M9.4 catalog and i18n registration', () => {
  it('registers all 10 exact M9.4 pdf slugs with locale metadata', () => {
    expect(TOOLS).toHaveLength(10);
    const slugs = TOOLS.map((t) => t.slug).sort();
    expect(slugs).toEqual([...EXPECTED_SLUGS].sort());

    for (const tool of TOOLS) {
      expect(tool.category).toBe('pdf');
      expect(tool.milestone).toBe('M9.4');
      expect(typeof tool.load).toBe('function');
      const entry = (m94Locale as Record<string, { name: string; shortDesc: string }>)[tool.slug];
      expect(entry).toBeDefined();
      expect(entry.name.trim().length).toBeGreaterThan(2);
      expect(entry.shortDesc.trim().length).toBeGreaterThan(10);
    }
  });
});

describe('pdf-editor-studio engine', () => {
  it('handles Roman numerals, color parsing, page ranges, and rotation coordinates', () => {
    expect(toRoman(4, true)).toBe('IV');
    expect(toRoman(14, false)).toBe('xiv');
    expect(parsePageRanges('all', 4)).toEqual([1, 2, 3, 4]);
    expect(parsePageRanges('1, 3-4', 5)).toEqual([1, 3, 4]);
    expect(hexToRgb01('#ff0000')).toEqual({ r: 1, g: 0, b: 0 });
    expect(normToPdfPoint(0.5, 0.25, 600, 800, 0)).toEqual({ x: 300, y: 600 });
    expect(normToPdfPoint(0, 0, 600, 800, 180)).toEqual({ x: 600, y: 0 });
  });

  it('applies watermark, page numbers, header/footer, Bates numbers, and date stamps into readable PDFs', async () => {
    const sample = await generateSamplePdfBytes('general');

    const wmBytes = await applyWatermarkToPdf(sample, {
      text: 'DRAFT COPY',
      layout: 'tiled',
      opacity: 0.3,
      pageRange: '1-2'
    });
    const wmText = await extractPdfPagesText(wmBytes);
    expect(wmText[0].text).toContain('DRAFT COPY');
    expect(wmText[1].text).toContain('DRAFT COPY');

    const pnBytes = await applyPageNumbersToPdf(sample, {
      format: 'page-of-total',
      numberStyle: 'roman-upper',
      position: 'bottom-center',
      skipFirstPage: true
    });
    const pnText = await extractPdfPagesText(pnBytes);
    expect(pnText[0].text).not.toContain('Page I of II');
    expect(pnText[1].text).toContain('Page II of II');

    const hfBytes = await applyHeaderFooterToPdf(sample, {
      headerLeft: '{title}',
      headerRight: '{date}',
      footerCenter: 'Page {page} of {total}',
      titleValue: 'Audit Brief',
      dateValue: '2026-12-07',
      dividerLine: true
    });
    const hfText = await extractPdfPagesText(hfBytes);
    expect(hfText[0].text).toContain('Audit Brief');
    expect(hfText[0].text).toContain('2026-12-07');
    expect(hfText[0].text).toContain('Page 1 of 2');

    expect(formatBatesNumber(7, 'DOC-', 5, '-A')).toBe('DOC-00007-A');
    const bates = await applyBatesNumberingToPdf(sample, {
      prefix: 'EXHIBIT-',
      digits: 4,
      startNumber: 12
    });
    expect(bates.firstCode).toBe('EXHIBIT-0012');
    expect(bates.lastCode).toBe('EXHIBIT-0013');
    expect(bates.stampedPages).toBe(2);
    const batesText = await extractPdfPagesText(bates.bytes);
    expect(batesText[0].text).toContain('EXHIBIT-0012');
    expect(batesText[1].text).toContain('EXHIBIT-0013');

    expect(formatStampDate('2026-12-07', 'MMM D, YYYY')).toBe('Dec 7, 2026');
    const dated = await applyDateStampToPdf(sample, {
      dateValue: '2026-12-07',
      format: 'YYYY-MM-DD',
      prefixLabel: 'Filed: ',
      boxBorder: true,
      pageRange: '1'
    });
    expect(dated.stampText).toBe('Filed: 2026-12-07');
    expect(dated.stampedPages).toBe(1);
    const datedText = await extractPdfPagesText(dated.bytes);
    expect(datedText[0].text).toContain('Filed: 2026-12-07');
  });

  it('bakes text, ink, shapes, highlights, arrows, signatures, and page plan transforms into PDFs', async () => {
    const contract = await generateSamplePdfBytes('contract');
    const sigPng = createSolidSamplePngBytes(120, 40, [17, 17, 17]);

    const baked = await bakePdfAnnotations(
      contract,
      [
        {
          id: 't1',
          type: 'text',
          pageIndex: 1,
          x: 0.1,
          y: 0.2,
          text: 'Verified Offline',
          fontSize: 14,
          color: '#111111',
          bgColor: '#ffd84d',
          fontFamily: 'sans',
          bold: true
        },
        {
          id: 'i1',
          type: 'ink',
          pageIndex: 0,
          points: [
            { x: 0.1, y: 0.3 },
            { x: 0.2, y: 0.35 }
          ],
          color: '#111111',
          strokeWidth: 3
        },
        {
          id: 'h1',
          type: 'highlight',
          pageIndex: 0,
          x: 0.1,
          y: 0.4,
          width: 0.3,
          height: 0.04,
          color: '#ffd84d',
          opacity: 0.35
        },
        {
          id: 'r1',
          type: 'rect',
          pageIndex: 0,
          x: 0.1,
          y: 0.48,
          width: 0.2,
          height: 0.08,
          color: '#ff6b5e',
          strokeWidth: 2
        },
        {
          id: 'c1',
          type: 'circle',
          pageIndex: 0,
          x: 0.4,
          y: 0.48,
          width: 0.15,
          height: 0.1,
          color: '#5b7cfa',
          strokeWidth: 2
        },
        {
          id: 'a1',
          type: 'arrow',
          pageIndex: 0,
          x1: 0.6,
          y1: 0.5,
          x2: 0.8,
          y2: 0.45,
          color: '#111111',
          strokeWidth: 2
        },
        {
          id: 's1',
          type: 'signature',
          pageIndex: 0,
          x: 0.15,
          y: 0.65,
          width: 0.25,
          height: 0.08,
          pngBytes: sigPng,
          dataUrl: 'data:image/png;base64,',
          label: 'Signer'
        }
      ],
      [
        { sourcePageIndex: 1, rotationDelta: 90 },
        { sourcePageIndex: 0, rotationDelta: 0 }
      ]
    );

    const outDoc = await PDFDocument.load(baked);
    expect(outDoc.getPageCount()).toBe(2);
    expect(outDoc.getPage(0).getRotation().angle).toBe(90);

    const pagesText = await extractPdfPagesText(baked);
    expect(pagesText[1].text).toContain('Verified Offline');
  });

  it('finds sensitive text matches and performs >=200 DPI secure rasterization with zero surviving text', async () => {
    const redactPdf = await generateSamplePdfBytes('redact');
    const matches = await findTextRedactionMatches(redactPdf, '123-45-6789');
    expect(matches.length).toBeGreaterThanOrEqual(1);
    expect(matches[0].pageIndex).toBe(0);

    let observedScale = 0;
    const customRasterizer: PageRasterizer = async (_pageIndex, scale) => {
      observedScale = scale;
      return {
        imageBytes: createSolidSamplePngBytes(64, 64, [255, 255, 255]),
        format: 'png',
        widthPt: 612,
        heightPt: 792
      };
    };

    const redactedBytes = await exportSecureRedactedPdf(redactPdf, matches, {
      dpi: 120, // Below minimum 200 DPI — engine must clamp up to >= 200 DPI
      stripMetadata: true,
      customRasterizer
    });

    expect(observedScale).toBeGreaterThanOrEqual(200 / 72);

    // Page 1 was rasterized -> zero extractable text remains; Page 2 untouched
    const extracted = await extractPdfPagesText(redactedBytes);
    expect(extracted[0].text).toBe('');
    expect(extracted[0].words).toBe(0);
    expect(extracted[1].text).toContain('Appendix A');

    const meta = await inspectPdfMetadata(redactedBytes);
    expect(meta.title).toBe('');
    expect(meta.author).toBe('');
  });
});

// Where the middle of each drawn image lands on the page.
function imageCenters(doc: PDFDocument, pageIndex: number): number[][] {
  const contents = doc.getPage(pageIndex).node.Contents();
  const streams = contents instanceof PDFArray ? contents.asArray().map((ref) => doc.context.lookup(ref)) : [contents];
  const source = streams
    .map((s) => (s instanceof PDFRawStream ? new TextDecoder('latin1').decode(decodePDFRawStream(s).decode()) : ''))
    .join('\n');
  return [...source.matchAll(/q\s((?:(?!\bq\b)[\s\S])*?)\/\S+ Do/g)].map(([, ops]) => {
    const matrices = [...ops.matchAll(/([-\d.e]+) ([-\d.e]+) ([-\d.e]+) ([-\d.e]+) ([-\d.e]+) ([-\d.e]+) cm/g)];
    return matrices.reduceRight(([x, y], m) => {
      const [a, b, c, d, e, f] = m.slice(1).map(Number);
      return [a * x + c * y + e, b * x + d * y + f];
    }, [0.5, 0.5]);
  });
}

describe('image watermark', () => {
  const png = createSolidSamplePngBytes(80, 40);
  const blank = async () => {
    const doc = await PDFDocument.create();
    for (let i = 0; i < 3; i++) doc.addPage([600, 800]);
    return doc.save();
  };

  it('stamps only the chosen pages and draws no text', async () => {
    const out = await applyWatermarkToPdf(await blank(), { text: 'CONFIDENTIAL', image: png, pageRange: '2' });
    const doc = await PDFDocument.load(out);
    expect([0, 1, 2].map((i) => pageXObjects(doc, i).length)).toEqual([0, 1, 0]);
    expect((await extractPdfPagesText(out)).map((p) => p.text).join('')).not.toContain('CONFIDENTIAL');
  });

  it.each([0, 45, -90])('keeps the image centered at %i degrees', async (angle) => {
    const out = await applyWatermarkToPdf(await blank(), { text: '', image: png, layout: 'center', angle });
    const [center, ...rest] = imageCenters(await PDFDocument.load(out), 0);
    expect(rest).toEqual([]);
    expect(center[0]).toBeCloseTo(300, 1);
    expect(center[1]).toBeCloseTo(400, 1);
  });

  it('repeats the image across the page when tiled', async () => {
    const out = await applyWatermarkToPdf(await blank(), {
      text: '', image: png, layout: 'tiled', imageWidthPct: 10, tileGap: 100, pageRange: '1'
    });
    expect(imageCenters(await PDFDocument.load(out), 0).length).toBeGreaterThan(12);
  });

  it('refuses a file that is neither PNG nor JPG', async () => {
    const gif = new TextEncoder().encode('GIF89a-not-supported');
    await expect(applyWatermarkToPdf(await blank(), { text: '', image: gif })).rejects.toThrow('Use a PNG or JPG image.');
  });
});
