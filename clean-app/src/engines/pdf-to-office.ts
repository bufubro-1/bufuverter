import { strToU8, zipSync } from 'fflate';
import {
  classifyLinesToBlocks,
  lineFromRuns,
  readPdfLines,
  runEnd,
  type PdfReconstructedBlock,
  type PositionedTextRun,
  type VisualTextLine
} from './pdf-convert';

export type PdfContentBlock = PdfReconstructedBlock | { kind: 'table'; rows: string[][] };

export interface PdfContent {
  bodySize: number;
  pages: Array<{ pageNumber: number; width: number; height: number; blocks: PdfContentBlock[] }>;
}

export async function readPdfContent(pdfBytes: Uint8Array, pageRange = ''): Promise<PdfContent> {
  const { pages, medianSize } = await readPdfLines(pdfBytes, pageRange);
  if (pages.every((page) => page.lines.length === 0)) {
    throw new Error('No selectable text found. Scanned pages are images, and this tool cannot read text from images (OCR).');
  }
  return {
    bodySize: medianSize,
    pages: pages.map(({ lines, ...page }) => ({ ...page, blocks: linesToBlocks(lines, medianSize) }))
  };
}

// ---------------------------------------------------------------------------
// Tables: a PDF stores only positioned text, so columns are found by their gaps
// ---------------------------------------------------------------------------

const LIST_MARKER = /^(?:[\u2022\u25AA\u25CF\u25E6\uF0B7\-*]|\d+[.)])$/;

// Wider than any space between words, in letter heights.
const COLUMN_GAP = 0.6;

const runsOf = (line: VisualTextLine) => line.runs.filter((run) => run.str.trim());

function splitCells(line: VisualTextLine): VisualTextLine[] {
  const groups: PositionedTextRun[][] = [];
  let end = -Infinity;
  for (const run of runsOf(line)) {
    if (run.x - end > line.fontSize * COLUMN_GAP) groups.push([]);
    groups[groups.length - 1].push(run);
    end = Math.max(end, runEnd(run));
  }
  const cells = groups.flatMap((runs) => lineFromRuns(runs) ?? []);
  return cells.length === 2 && LIST_MARKER.test(cells[0].text) ? [line] : cells;
}

function linesToBlocks(lines: VisualTextLine[], medianSize: number): PdfContentBlock[] {
  const cells = lines.map(splitCells);
  const gapBefore = (i: number) => lines[i - 1].y - lines[i].y;
  const blocks: PdfContentBlock[] = [];
  let textStart = 0;

  for (let i = 0; i < lines.length; ) {
    let end = i;
    if (cells[i].length > 1) {
      let secondColumn = cells[i][1].xStart;
      for (end = i + 1; end < lines.length; end++) {
        const size = lines[end].fontSize;
        if (gapBefore(end) > size * 4) break;
        if (cells[end].length > 1) {
          secondColumn = Math.min(secondColumn, cells[end][1].xStart);
          continue;
        }
        // One cell alone still belongs when it fits a single column.
        const [only] = cells[end];
        const fits = only.xEnd < secondColumn || only.xStart > cells[i][0].xStart + size;
        if (!fits || (gapBefore(end) > size * 1.5 && !(cells[end + 1]?.length > 1))) break;
      }
    }
    const isGrid = cells.slice(i, end).filter((row) => row.length > 1).length > 1;
    const grid = isGrid ? gridToBlocks(lines.slice(i, end), medianSize) : null;
    if (!grid) {
      i++;
      continue;
    }
    blocks.push(...classifyLinesToBlocks(lines.slice(textStart, i), medianSize), ...grid);
    textStart = i = end;
  }
  blocks.push(...classifyLinesToBlocks(lines.slice(textStart), medianSize));
  return blocks;
}

interface Column {
  start: number;
  end: number;
}

const covers = (col: Column, run: PositionedTextRun) => run.x < col.end && runEnd(run) > col.start;

function findColumns(lines: VisualTextLine[]): Column[] {
  const rows = lines.map(runsOf);
  const columns: Column[] = [];
  // Fullest lines first: they show the real columns before text that spans several is seen.
  for (const run of [...rows].sort((a, b) => b.length - a.length).flat()) {
    const hit = columns.filter((col) => covers(col, run));
    if (hit.length === 0) columns.push({ start: run.x, end: runEnd(run) });
    if (hit.length === 1) {
      hit[0].start = Math.min(hit[0].start, run.x);
      hit[0].end = Math.max(hit[0].end, runEnd(run));
    }
  }
  columns.sort((a, b) => a.start - b.start);

  // Neighbours stay apart only if more lines show a wide gap between them than text running across.
  // This joins the words of one cell, and a header that sits beside its numbers instead of above them.
  for (let c = 0; c + 1 < columns.length; ) {
    const [a, b] = [columns[c], columns[c + 1]];
    let votes = 0;
    for (const row of rows) {
      const left = row.filter((run) => covers(a, run) && !covers(b, run)).pop();
      const right = row.find((run) => covers(b, run) && !covers(a, run));
      if (row.some((run) => covers(a, run) && covers(b, run))) votes--;
      else if (left && right && right.x - runEnd(left) > left.fontSize * COLUMN_GAP) votes++;
    }
    if (votes > 0) c++;
    else columns.splice(c, 2, { start: a.start, end: Math.max(a.end, b.end) });
  }
  return columns;
}

// Returns null when the lines turn out to be ordinary text.
function gridToBlocks(lines: VisualTextLine[], medianSize: number): PdfContentBlock[] | null {
  const columns = findColumns(lines);
  if (columns.length < 2) return null;
  const grid = lines.map((line) =>
    columns.map((_, c) => {
      const runs = runsOf(line).filter((run) => columns.findIndex((col) => covers(col, run)) === c);
      return runs.length ? lineFromRuns(runs) : null;
    })
  );

  const isArticle = columns.every((_, c) => {
    const texts = grid.flatMap((row) => row[c] ?? []);
    return texts.reduce((sum, cell) => sum + cell.text.length, 0) / texts.length > 25;
  });
  if (isArticle) {
    return columns.flatMap((_, c) => classifyLinesToBlocks(grid.flatMap((row) => row[c] ?? []), medianSize));
  }

  const texts = grid.map((row) => row.map((cell) => cell?.text ?? ''));
  const gaps = lines.map((line, i) => (i ? lines[i - 1].y - line.y : 0));
  const rowSteps = gaps.filter((_, i) => i && texts[i][0] && texts[i].filter(Boolean).length > 1).sort((a, b) => a - b);
  const rowStep = rowSteps[Math.floor(rowSteps.length / 2)] ?? 0;

  const rows: string[][] = [];
  texts.forEach((row, i) => {
    const last = rows[rows.length - 1];
    const filled = row.filter(Boolean).length;
    // A wrapped line sits close below a fuller row and only continues a few of its cells.
    const wrapped =
      i > 0 &&
      gaps[i] * 1.25 < rowStep &&
      (!row[0] || filled === 1) &&
      filled * 2 <= last.filter(Boolean).length &&
      row.every((text, c) => !text || last[c]);
    if (wrapped) {
      row.forEach((text, c) => (last[c] = text ? `${last[c]} ${text}` : last[c]));
    } else {
      rows.push(row);
    }
  });
  return [{ kind: 'table', rows }];
}

// ---------------------------------------------------------------------------
// Markdown
// ---------------------------------------------------------------------------

const escapeMarkdown = (text: string) => text.replace(/[\\`*_[\]<>|]/g, '\\$&');

export function contentToMarkdown(content: PdfContent): string {
  const blocks = content.pages.flatMap((page) => page.blocks);
  let out = '';
  blocks.forEach((block, i) => {
    if (block.kind === 'table') {
      const row = (cells: string[]) => `| ${cells.map(escapeMarkdown).join(' | ')} |\n`;
      const [header, ...rest] = block.rows;
      out += row(header) + `| ${header.map(() => '---').join(' | ')} |\n` + rest.map(row).join('');
    } else if (block.kind === 'li') {
      out += `${block.marker ?? '-'} ${escapeMarkdown(block.text)}\n`;
      if (blocks[i + 1]?.kind === 'li') return;
    } else if (block.kind === 'p') {
      // A leading "#", "+" or "-" would start a heading or a list.
      out += `${escapeMarkdown(block.text).replace(/^[#+-]/, '\\$&')}\n`;
    } else {
      out += `${'#'.repeat(Number(block.kind[1]))} ${escapeMarkdown(block.text)}\n`;
    }
    out += '\n';
  });
  return `${out.trimEnd()}\n`;
}

// ---------------------------------------------------------------------------
// Word
// ---------------------------------------------------------------------------

// Word refuses a file that contains a character XML does not allow.
const cleanText = (text: string) => text.replace(/[^\t\n\r\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, '');

const escapeXml = (text: string) =>
  cleanText(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
const OFFICE = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const PART = 'application/vnd.openxmlformats-officedocument.wordprocessingml';
const MARGIN = 1134; // 2 cm in twentieths of a point

const paragraph = (text: string, props = '') =>
  `<w:p>${props && `<w:pPr>${props}</w:pPr>`}<w:r><w:t xml:space="preserve">${escapeXml(text)}</w:t></w:r></w:p>`;

function tableXml(rows: string[][], width: number): string {
  const weights = rows[0].map((_, c) => Math.min(40, Math.max(4, ...rows.map((row) => row[c].length))));
  const total = weights.reduce((sum, n) => sum + n, 0);
  const widths = weights.map((n) => Math.round((width * n) / total));
  const borders = ['top', 'left', 'bottom', 'right', 'insideH', 'insideV']
    .map((side) => `<w:${side} w:val="single" w:sz="4" w:space="0" w:color="A6A6A6"/>`)
    .join('');
  const body = rows
    .map((row) => `<w:tr>${row.map((text, c) => `<w:tc><w:tcPr><w:tcW w:w="${widths[c]}" w:type="dxa"/></w:tcPr>${paragraph(text, '<w:spacing w:after="0"/>')}</w:tc>`).join('')}</w:tr>`)
    .join('');
  const grid = widths.map((w) => `<w:gridCol w:w="${w}"/>`).join('');
  // Word joins two tables that touch, so an empty paragraph follows each one.
  return `<w:tbl><w:tblPr><w:tblW w:w="0" w:type="auto"/><w:tblBorders>${borders}</w:tblBorders></w:tblPr><w:tblGrid>${grid}</w:tblGrid>${body}</w:tbl><w:p/>`;
}

function blockXml(block: PdfContentBlock, width: number): string {
  if (block.kind === 'table') return tableXml(block.rows, width);
  if (block.kind === 'p') return paragraph(block.text);
  if (block.kind !== 'li') return paragraph(block.text, `<w:pStyle w:val="Heading${block.kind[1]}"/>`);
  return block.marker
    ? paragraph(`${block.marker} ${block.text}`, '<w:pStyle w:val="ListParagraph"/>')
    : paragraph(block.text, '<w:pStyle w:val="ListParagraph"/><w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr>');
}

function stylesXml(bodySize: number): string {
  const size = Math.round(bodySize * 2); // Word counts in half points
  const heading = (level: number, scale: number) =>
    `<w:style w:type="paragraph" w:styleId="Heading${level}"><w:name w:val="heading ${level}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="240" w:after="80"/><w:outlineLvl w:val="${level - 1}"/></w:pPr><w:rPr><w:b/><w:sz w:val="${Math.round(size * scale)}"/></w:rPr></w:style>`;
  return `${XML}<w:styles ${W}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:eastAsia="Calibri" w:cs="Calibri"/><w:sz w:val="${size}"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="120"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>${heading(1, 1.8)}${heading(2, 1.4)}${heading(3, 1.15)}<w:style w:type="paragraph" w:styleId="ListParagraph"><w:name w:val="List Paragraph"/><w:basedOn w:val="Normal"/><w:qFormat/><w:pPr><w:spacing w:after="40"/><w:ind w:left="720" w:hanging="360"/></w:pPr></w:style></w:styles>`;
}

export function contentToDocx(content: PdfContent): Uint8Array {
  const { width, height } = content.pages[0];
  const textWidth = Math.round(width * 20) - MARGIN * 2;
  const body = content.pages
    .map((page) => page.blocks.map((block) => blockXml(block, textWidth)).join(''))
    .join('<w:p><w:r><w:br w:type="page"/></w:r></w:p>');
  const landscape = width > height ? ' w:orient="landscape"' : '';
  const relationship = (id: number, type: string, target: string) =>
    `<Relationship Id="rId${id}" Type="${OFFICE}/${type}" Target="${target}"/>`;
  const relationships = (items: string) =>
    `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${items}</Relationships>`;
  const part = (name: string, type: string) =>
    `<Override PartName="/word/${name}.xml" ContentType="${PART}.${type}+xml"/>`;

  const files = {
    '[Content_Types].xml': `${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${part('document', 'document.main')}${part('styles', 'styles')}${part('numbering', 'numbering')}</Types>`,
    '_rels/.rels': relationships(relationship(1, 'officeDocument', 'word/document.xml')),
    'word/_rels/document.xml.rels': relationships(
      relationship(1, 'styles', 'styles.xml') + relationship(2, 'numbering', 'numbering.xml')
    ),
    'word/styles.xml': stylesXml(content.bodySize),
    'word/numbering.xml': `${XML}<w:numbering ${W}><w:abstractNum w:abstractNumId="0"><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="bullet"/><w:lvlText w:val="•"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="720" w:hanging="360"/></w:pPr></w:lvl></w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num></w:numbering>`,
    'word/document.xml': `${XML}<w:document ${W}><w:body>${body}<w:sectPr><w:pgSz w:w="${Math.round(width * 20)}" w:h="${Math.round(height * 20)}"${landscape}/><w:pgMar w:top="${MARGIN}" w:right="${MARGIN}" w:bottom="${MARGIN}" w:left="${MARGIN}" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>`
  };
  return zipSync(Object.fromEntries(Object.entries(files).map(([name, xml]) => [name, strToU8(xml)])));
}

// ---------------------------------------------------------------------------
// Excel
// ---------------------------------------------------------------------------

// Only numbers with one possible reading become numbers. "00123" is a code, and "1.234" is
// 1234 in Turkish but 1.234 in English, so both stay text.
function cellValue(text: string): { value: string | number; numFmt?: string } {
  const plain = /^-?(?:0|[1-9]\d*)(?:[.,](\d+))?$/.exec(text);
  const grouped = /^-?[1-9]\d{0,2}(?:(?:\.\d{3})+(?:,(\d+))?|(?:,\d{3})+(?:\.(\d+))?)$/.exec(text);
  const decimals = (plain?.[1] ?? grouped?.[1] ?? grouped?.[2] ?? '').length;
  const separators = text.match(/[.,]/g)?.length ?? 0;
  const ambiguous = grouped && separators === 1;
  if ((!plain && !grouped) || ambiguous || text.replace(/\D/g, '').length > 15) return { value: cleanText(text) };
  const whole = decimals ? text.slice(0, -decimals - 1) : text;
  return {
    value: Number(whole.replace(/[.,]/g, '') + (decimals ? `.${text.slice(-decimals)}` : '')),
    numFmt: (grouped ? '#,##0' : '0') + (decimals ? `.${'0'.repeat(decimals)}` : '')
  };
}

export async function contentToXlsx(content: PdfContent): Promise<Uint8Array> {
  const { default: ExcelJS } = await import('exceljs');
  const book = new ExcelJS.Workbook();
  for (const page of content.pages) {
    const sheet = book.addWorksheet(`Page ${page.pageNumber}`);
    let r = 0;
    for (const block of page.blocks) {
      if (block.kind !== 'table') {
        sheet.getCell(++r, 1).value = cleanText([block.marker, block.text].filter(Boolean).join(' '));
        continue;
      }
      for (const row of block.rows) {
        r++;
        row.forEach((text, c) => {
          if (!text) return;
          const { value, numFmt } = cellValue(text);
          const cell = sheet.getCell(r, c + 1);
          cell.value = value;
          if (numFmt) cell.numFmt = numFmt;
          const column = sheet.getColumn(c + 1);
          column.width = Math.max(column.width ?? 10, Math.min(60, text.length + 2));
        });
      }
    }
  }
  return new Uint8Array(await book.xlsx.writeBuffer());
}
