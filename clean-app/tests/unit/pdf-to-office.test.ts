import ExcelJS from 'exceljs';
import { strFromU8, unzipSync } from 'fflate';
import mammoth from 'mammoth';
import { PDFDocument } from 'pdf-lib';
import { beforeAll, describe, expect, it } from 'vitest';
import { createSamplePdfBytes } from '../../src/engines/pdf-convert';
import { embedPdfFont } from '../../src/engines/pdf-fonts';
import { contentToDocx, contentToMarkdown, contentToXlsx, readPdfContent } from '../../src/engines/pdf-to-office';

beforeAll(async () => {
  (globalThis as Record<string, unknown>).pdfjsWorker = await import(
    // @ts-expect-error the worker bundle ships without types
    'pdfjs-dist/build/pdf.worker.min.mjs'
  );
});

type Item = [text: string, x: number, y: number, opts?: { size?: number; right?: boolean }];

// `right` treats x as the right edge, the way spreadsheets print numbers.
async function pdfOf(...pages: Item[][]): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await embedPdfFont(doc, 'sans');
  for (const items of pages) {
    const page = doc.addPage([595, 842]);
    for (const [text, x, y, { size = 10, right = false } = {}] of items) {
      page.drawText(text, { x: right ? x - font.widthOfTextAtSize(text, size) : x, y, size, font });
    }
  }
  return doc.save();
}

const LETTER: Item[] = [
  ['Toplantı Özeti', 50, 780, { size: 20 }],
  ['ğüşıöç ĞÜŞİÖÇ harfleri & <işaretler> korunur.', 50, 740],
  ['Bu satır aynı paragrafın devamıdır.', 50, 726],
  ['• Birinci madde', 60, 690],
  ['• İkinci madde uzun olduğu için', 60, 676],
  ['alt satıra taşar', 70, 662],
  ['1. Numaralı adım', 60, 630]
];

const right = { right: true };
const INVOICE: Item[] = [
  ['Fatura', 50, 780, { size: 20 }],
  ['Ürün', 50, 740], ['Kod', 200, 740], ['Adet', 300, 740], ['Tutar', 380, 740],
  ['Çığ ışığı', 50, 722], ['00123', 200, 722], ['5', 350, 722, right], ['1.234,56', 450, 722, right],
  ['Güğüm', 50, 704], ['=1+1', 200, 704], ['12', 350, 704, right], ['12,50', 450, 704, right],
  ['Şırnak kilimi', 50, 686], ['7', 350, 686, right], ['1.234', 450, 686, right],
  ['Teşekkür ederiz.', 50, 640]
];

async function sheetsOf(pdf: Uint8Array) {
  const book = new ExcelJS.Workbook();
  await book.xlsx.load((await contentToXlsx(await readPdfContent(pdf))).slice().buffer);
  return book.worksheets;
}

const rowsOf = (sheet: ExcelJS.Worksheet) =>
  Array.from({ length: sheet.rowCount }, (_, r) =>
    Array.from({ length: sheet.columnCount }, (_, c) => sheet.getCell(r + 1, c + 1).value)
  );

const htmlOf = async (pdf: Uint8Array) =>
  (await mammoth.convertToHtml({ buffer: Buffer.from(contentToDocx(await readPdfContent(pdf))) })).value;

describe('PDF to Word', () => {
  it('keeps headings, paragraphs, lists and Turkish letters', async () => {
    const html = await htmlOf(await pdfOf(LETTER));
    expect(html).toContain('<h1>Toplantı Özeti</h1>');
    expect(html).toContain(
      '<p>ğüşıöç ĞÜŞİÖÇ harfleri &amp; &lt;işaretler&gt; korunur. Bu satır aynı paragrafın devamıdır.</p>'
    );
    expect(html).toContain('<li>Birinci madde</li><li>İkinci madde uzun olduğu için alt satıra taşar</li>');
    expect(html).toContain('1. Numaralı adım');
  });

  it('turns aligned text into a real table', async () => {
    const html = await htmlOf(await pdfOf(INVOICE));
    expect(html.match(/<tr>/g)).toHaveLength(4);
    expect(html).toContain('<td><p>Çığ ışığı</p></td><td><p>00123</p></td><td><p>5</p></td><td><p>1.234,56</p></td>');
    expect(html).toContain('<p>Teşekkür ederiz.</p>');
  });

  it('starts each PDF page on a new page of the same size', async () => {
    const files = unzipSync(contentToDocx(await readPdfContent(await pdfOf(LETTER, INVOICE))));
    const xml = strFromU8(files['word/document.xml']);
    expect(xml.match(/<w:br w:type="page"\/>/g)).toHaveLength(1);
    expect(xml).toContain('<w:pgSz w:w="11900" w:h="16840"/>');
  });

  it('drops characters that make Word refuse the file', () => {
    const content = { bodySize: 10, pages: [{ pageNumber: 1, width: 595, height: 842, blocks: [{ kind: 'p' as const, text: 'a\u0000b\u000Bc￿d' }] }] };
    expect(strFromU8(unzipSync(contentToDocx(content))['word/document.xml'])).toContain('>abcd<');
  });
});

describe('PDF to Markdown', () => {
  it('writes headings, lists and escaped text', async () => {
    const md = contentToMarkdown(await readPdfContent(await pdfOf([...LETTER, ['*yıldız* ve alt_çizgi', 50, 590]])));
    expect(md).toContain('# Toplantı Özeti\n\n');
    expect(md).toContain('- Birinci madde\n- İkinci madde uzun olduğu için alt satıra taşar\n');
    expect(md).toContain('1. Numaralı adım');
    expect(md).toContain('\\*yıldız\\* ve alt\\_çizgi');
  });

  it('writes tables', async () => {
    const md = contentToMarkdown(await readPdfContent(await pdfOf(INVOICE)));
    expect(md).toContain('| Ürün | Kod | Adet | Tutar |\n| --- | --- | --- | --- |\n| Çığ ışığı | 00123 | 5 | 1.234,56 |');
  });
});

describe('PDF to Excel', () => {
  it('puts each page on its own sheet and each value in its own cell', async () => {
    const [first, second] = await sheetsOf(await pdfOf(INVOICE, LETTER));
    expect([first.name, second.name]).toEqual(['Page 1', 'Page 2']);
    expect(rowsOf(first)).toEqual([
      ['Fatura', null, null, null],
      ['Ürün', 'Kod', 'Adet', 'Tutar'],
      // 00123 is a code, =1+1 must never run, and 1.234 could mean two different numbers.
      ['Çığ ışığı', '00123', 5, 1234.56],
      ['Güğüm', '=1+1', 12, 12.5],
      ['Şırnak kilimi', null, 7, '1.234'],
      ['Teşekkür ederiz.', null, null, null]
    ]);
    expect(first.getCell('D4').numFmt).toBe('0.00');
  });

  it('keeps the lines of a table of contents apart', async () => {
    const [sheet] = await sheetsOf(
      await pdfOf([
        ['1', 50, 740], ['Giriş', 80, 740], ['9', 400, 740],
        ['1.1', 80, 728], ['Kapsam', 120, 728], ['9', 400, 728],
        ['1.2', 80, 716], ['Tanımlar', 120, 716], ['10', 400, 716],
        ['2', 50, 690], ['Yöntem', 80, 690], ['12', 400, 690],
        ['2.1', 80, 678], ['Veri', 120, 678], ['13', 400, 678],
        ['2.1.1', 120, 666], ['Kaynak', 160, 666], ['14', 400, 666]
      ])
    );
    expect(sheet.rowCount).toBe(6);
  });

  it('separates tight columns, as spreadsheet programs print them', async () => {
    const [sheet] = await sheetsOf(
      await pdfOf([
        ['No', 58, 740], ['Ürün adı', 79, 740], ['Adet', 130, 740], ['Fiyat', 160, 740],
        ['1', 76.5, 728, right], ['Çelik vida', 79, 728], ['12', 157, 728, right], ['45,9', 188, 728, right],
        ['2', 76.5, 716, right], ['Tornavida', 79, 716], ['1500', 157, 716, right], ['189,5', 188, 716, right]
      ])
    );
    expect(rowsOf(sheet)).toEqual([['No', 'Ürün adı', 'Adet', 'Fiyat'], [1, 'Çelik vida', 12, 45.9], [2, 'Tornavida', 1500, 189.5]]);
  });

  it('keeps a centred header in the column of the text below it', async () => {
    const [sheet] = await sheetsOf(
      await pdfOf([
        ['Şube', 50, 740], ['Müdür', 240, 740], ['Adet', 400, 740],
        ['İstanbul', 50, 720], ['Ayşe Çelik', 150, 720], ['5', 400, 720],
        ['Şırnak', 50, 700], ['Uğur Güneş, vekil müdür ve bölge sorumlusu', 150, 700], ['7', 400, 700]
      ])
    );
    expect(rowsOf(sheet)[1]).toEqual(['İstanbul', 'Ayşe Çelik', 5]);
    expect(rowsOf(sheet)[0]).toEqual(['Şube', 'Müdür', 'Adet']);
  });

  it('does not split a column between the words of a name', async () => {
    const row = (y: number, a: string, x: number, b: string, n: string): Item[] => [[a, 50, y], [b, x, y], [n, 200, y]];
    const [sheet] = await sheetsOf(await pdfOf([...row(740, 'Ayşe', 75, 'Çelik', '5'), ...row(720, 'Uğur', 77, 'Güneş', '7')]));
    expect(rowsOf(sheet)).toEqual([['Ayşe Çelik', 5], ['Uğur Güneş', 7]]);
  });

  it('joins a cell that wraps onto a second line', async () => {
    const [sheet] = await sheetsOf(
      await pdfOf([
        ['No', 50, 740], ['Açıklama', 120, 740], ['Adet', 300, 740],
        ['1', 50, 710], ['Uzun bir', 120, 710], ['4', 300, 710],
        ['açıklama', 120, 698],
        ['2', 50, 668], ['Kısa', 120, 668], ['9', 300, 668]
      ])
    );
    expect(rowsOf(sheet)).toEqual([['No', 'Açıklama', 'Adet'], [1, 'Uzun bir açıklama', 4], [2, 'Kısa', 9]]);
  });
});

describe('reading PDFs', () => {
  it('reads a two-column article one column at a time, not as a table', async () => {
    const left = ['Birinci sütun burada başlar ve', 'ikinci satırda devam eder ama', 'üçüncü satırda nihayet biter.'];
    const rightCol = ['İkinci sütun ayrı bir metindir', 've kendi içinde okunması gerekir', 'yoksa cümleler birbirine girer.'];
    const { pages } = await readPdfContent(
      await pdfOf([...left, ...rightCol].map((t, i): Item => [t, i < 3 ? 50 : 320, 740 - (i % 3) * 14]))
    );
    expect(pages[0].blocks).toEqual([
      { kind: 'p', text: left.join(' ') },
      { kind: 'p', text: rightCol.join(' ') }
    ]);
  });

  it('honours the page range', async () => {
    const { pages } = await readPdfContent(await pdfOf(LETTER, INVOICE), '2');
    expect(pages.map((p) => p.pageNumber)).toEqual([2]);
  });

  it('explains that a scanned PDF has no text', async () => {
    await expect(readPdfContent(await pdfOf([]))).rejects.toThrow(/no selectable text/i);
  });

  it('finds the table in the built-in sample', async () => {
    const { pages } = await readPdfContent(await createSamplePdfBytes());
    expect(pages[1].blocks.some((b) => b.kind === 'table')).toBe(true);
  });
});
