import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { PDFDocument } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import {
  convertDocxToPdf,
  convertHtmlToPdf,
  convertMarkdownToPdf,
  convertPptxToPdf,
  convertTextToPdf,
  createSampleDocxBytes,
  createSamplePptxBytes,
  extractPdfTextAndHtml
} from '../../src/engines/pdf-convert';
import {
  applyBatesNumberingToPdf,
  applyDateStampToPdf,
  applyHeaderFooterToPdf,
  applyPageNumbersToPdf,
  applyWatermarkToPdf,
  bakePdfAnnotations,
  findTextRedactionMatches
} from '../../src/engines/pdf-editor-studio';

// PDF.js runs its worker on the main thread when this global is set; Node cannot load it by URL.
(globalThis as Record<string, unknown>).pdfjsWorker = await import(
  // @ts-expect-error the worker bundle ships without types
  'pdfjs-dist/build/pdf.worker.min.mjs'
);

const TR = 'ğüşıöçĞÜŞİÖÇ';

async function readText(pdfBytes: Uint8Array): Promise<string> {
  return (await extractPdfTextAndHtml(pdfBytes)).plainText;
}

async function blankPdf(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.addPage([595, 842]);
  return doc.save();
}

function replaceInZip(bytes: Uint8Array, match: RegExp, from: RegExp, to: string): Uint8Array {
  const files = unzipSync(bytes);
  for (const name of Object.keys(files)) {
    if (match.test(name)) files[name] = strToU8(strFromU8(files[name]).replace(from, to));
  }
  return zipSync(files);
}

describe('Turkish text in generated PDFs', () => {
  it.each(['helvetica', 'times', 'courier'] as const)('text to PDF keeps it in %s', async (fontFamily) => {
    const { pdfBytes } = await convertTextToPdf(`Başlangıç ${TR} bitiş`, { fontFamily });
    expect(await readText(pdfBytes)).toContain(`Başlangıç ${TR} bitiş`);
  });

  it('Markdown and HTML to PDF keep it in every style', async () => {
    const md = await convertMarkdownToPdf(`# Baş${TR}\n\n**kalın${TR}** *eğik${TR}* \`kod${TR}\``);
    const html = await convertHtmlToPdf(`<h2>Baş${TR}</h2><p><b>kalın${TR}</b> <i>eğik${TR}</i> <code>kod${TR}</code></p>`);
    for (const pdf of [md, html]) {
      const text = await readText(pdf.pdfBytes);
      for (const word of ['Baş', 'kalın', 'eğik', 'kod']) expect(text).toContain(word + TR);
    }
  });

  it('Word and PowerPoint to PDF keep it', async () => {
    const docx = replaceInZip(createSampleDocxBytes(), /document\.xml$/, /Bufuverter/g, TR);
    expect(await readText((await convertDocxToPdf(docx)).pdfBytes)).toContain(TR);
    const pptx = replaceInZip(createSamplePptxBytes(), /slide1\.xml$/, /<a:t>[^<]*<\/a:t>/g, `<a:t>${TR}</a:t>`);
    expect(await readText((await convertPptxToPdf(pptx)).pdfBytes)).toContain(TR);
  });

  it('watermark, page number, header, Bates and date stamps keep it', async () => {
    const pdf = await blankPdf();
    expect(await readText(await applyWatermarkToPdf(pdf, { text: TR, angle: 0, layout: 'center' }))).toContain(TR);
    expect(
      await readText(await applyPageNumbersToPdf(pdf, { format: 'custom', customTemplate: `${TR} {n}` }))
    ).toContain(`${TR} 1`);
    expect(await readText(await applyHeaderFooterToPdf(pdf, { headerLeft: TR }))).toContain(TR);
    expect(await readText((await applyBatesNumberingToPdf(pdf, { prefix: TR })).bytes)).toContain(TR);
    expect(await readText((await applyDateStampToPdf(pdf, { prefixLabel: TR })).bytes)).toContain(TR);
  });

  it.each(['sans', 'serif', 'mono'] as const)('editor text boxes keep it in %s', async (fontFamily) => {
    for (const bold of [false, true]) {
      const bytes = await bakePdfAnnotations(await blankPdf(), [
        { id: 't', type: 'text', pageIndex: 0, x: 0.1, y: 0.1, text: TR, fontSize: 14, color: '#000000', fontFamily, bold }
      ]);
      expect(await readText(bytes)).toContain(TR);
    }
  });

  it('keeps fi readable as two letters and replaces only characters the font lacks', async () => {
    const { pdfBytes } = await convertTextToPdf('fiyat “tırnak” — €5 → ✓ 🚀 son');
    expect(await readText(pdfBytes)).toContain('fiyat “tırnak” — €5 -> [x] ? son');
  });

  it('composes decomposed letters, as macOS file names and copied PDF text have them', async () => {
    const { pdfBytes } = await convertTextToPdf(TR.normalize('NFD'));
    expect(await readText(pdfBytes)).toContain(TR);
  });
});

describe('finding Turkish text to redact', () => {
  it('matches I, ı, İ and i whichever case is typed', async () => {
    const { pdfBytes } = await convertTextToPdf('İSTANBUL IŞIK');
    expect(await findTextRedactionMatches(pdfBytes, 'istanbul')).toHaveLength(1);
    expect(await findTextRedactionMatches(pdfBytes, 'ışık')).toHaveLength(1);
  });

  it('keeps the box on the match when İ comes before it', async () => {
    const pdf = await applyWatermarkToPdf(await blankPdf(), { text: 'İİİİİİ 12345', angle: 0, layout: 'center' });
    const [loose] = await findTextRedactionMatches(pdf, '12345');
    const [exact] = await findTextRedactionMatches(pdf, '12345', { caseSensitive: true });
    expect(loose.label).toBe('12345');
    expect(loose.x).toBeCloseTo(exact.x);
  });
});
