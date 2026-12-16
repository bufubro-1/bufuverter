import fontkit from '@pdf-lib/fontkit';
import type { PDFDocument, PDFFont } from 'pdf-lib';
import sansRegular from '../assets/fonts/NotoSans-Regular.ttf?url';
import sansBold from '../assets/fonts/NotoSans-Bold.ttf?url';
import sansItalic from '../assets/fonts/NotoSans-Italic.ttf?url';
import serifRegular from '../assets/fonts/NotoSerif-Regular.ttf?url';
import serifBold from '../assets/fonts/NotoSerif-Bold.ttf?url';
import serifItalic from '../assets/fonts/NotoSerif-Italic.ttf?url';
import sansMonoRegular from '../assets/fonts/NotoSansMono-Regular.ttf?url';
import sansMonoBold from '../assets/fonts/NotoSansMono-Bold.ttf?url';

// pdf-lib's built-in fonts cannot encode ğ ş ı İ, so every generated PDF embeds a Noto subset.
const FONT_URLS = {
  sans: sansRegular,
  'sans-bold': sansBold,
  'sans-italic': sansItalic,
  serif: serifRegular,
  'serif-bold': serifBold,
  'serif-italic': serifItalic,
  mono: sansMonoRegular,
  'mono-bold': sansMonoBold
};

export type PdfFontName = keyof typeof FONT_URLS;

const fontCharacters = new WeakMap<PDFFont, Set<number>>();

export async function embedPdfFont(doc: PDFDocument, name: PdfFontName): Promise<PDFFont> {
  const response = await fetch(FONT_URLS[name]);
  if (!response.ok) throw new Error(`Could not load the PDF font (${response.status}).`);
  doc.registerFontkit(fontkit);
  // Ligatures off: an "fi" glyph hides the dot that tells i from ı.
  const font = await doc.embedFont(await response.arrayBuffer(), {
    subset: true,
    features: { liga: false }
  });
  fontCharacters.set(font, new Set(font.getCharacterSet()));
  return font;
}

const SUBSTITUTES: Record<string, string> = {
  '\u2212': '-',
  '→': '->',
  '←': '<-',
  '↔': '<->',
  '≤': '<=',
  '≥': '>=',
  '≠': '!=',
  '≈': '~=',
  '✓': '[x]',
  '✔': '[x]'
};

/** The characters that toPdfText would turn into question marks. */
export function missingCharacters(input: string, font: PDFFont): string[] {
  return [...new Set(input.normalize('NFC'))].filter((char) => char !== '?' && toPdfText(char, font) === '?');
}

// Cleans text for drawing; only characters the font really lacks are replaced.
export function toPdfText(input: string, font: PDFFont): string {
  const supported = fontCharacters.get(font);
  const clean = input
    .normalize('NFC')
    .replace(/\r\n?/g, '\n')
    .replace(/\t/g, '    ')
    .replace(/[\u200B-\u200D\u2060\uFE0F\uFEFF]/g, '')
    .replace(/[\u00A0\u2000-\u200A\u202F\u205F\u3000]/g, ' ');
  return Array.from(clean, (char) =>
    char === '\n' || !supported || supported.has(char.codePointAt(0)!) ? char : (SUBSTITUTES[char] ?? '?')
  ).join('');
}
