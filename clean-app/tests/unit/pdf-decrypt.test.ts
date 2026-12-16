// @vitest-environment node
import createQpdf from '@neslinesli93/qpdf-wasm';
import { PDFDocument } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import { embedPdfFont } from '../../src/engines/pdf-fonts';
import {
  changePdfPassword,
  extractPdfPagesText,
  PdfPasswordError,
  protectPdf,
  restrictPdf,
  unlockPdf
} from '../../src/engines/pdf-inspect-crypto';

const TEXT = 'Iğdır şubesi seçilebilir kalmalı';

async function letter(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.addPage([400, 200]).drawText(TEXT, { x: 20, y: 100, size: 14, font: await embedPdfFont(doc, 'sans') });
  doc.addPage([400, 200]);
  return doc.save();
}

const textOf = async (bytes: Uint8Array) => (await extractPdfPagesText(bytes)).map((page) => page.text).join('');

describe('unlocking a PDF', () => {
  it('opens an AES-256 file that has a Turkish password', async () => {
    const qpdf = await createQpdf({ locateFile: () => 'node_modules/@neslinesli93/qpdf-wasm/dist/qpdf.wasm' });
    qpdf.FS.writeFile('/in.pdf', await letter());
    qpdf.callMain(['--encrypt', 'çğıİöşü', 'owner', '256', '--', '/in.pdf', '/out.pdf']);
    const result = await unlockPdf(qpdf.FS.readFile('/out.pdf'), 'çğıİöşü');
    expect(result).toMatchObject({ wasEncrypted: true, pageCount: 2 });
    expect((await PDFDocument.load(result.bytes)).isEncrypted).toBe(false);
    expect(await textOf(result.bytes)).toContain(TEXT);
  });

  it('opens a restricted PDF without a password', async () => {
    const result = await unlockPdf(await restrictPdf(await letter(), 'owner', { allowCopying: false }), '');
    expect((await PDFDocument.load(result.bytes)).isEncrypted).toBe(false);
    expect(await textOf(result.bytes)).toContain(TEXT);
  });

  it('tells a missing password from a wrong one, and still works afterwards', async () => {
    const locked = await protectPdf(await letter(), 'right');
    await expect(unlockPdf(locked, '')).rejects.toMatchObject({ code: 'NEED_PASSWORD' });
    const wrong = unlockPdf(locked, 'wrong');
    await expect(wrong).rejects.toBeInstanceOf(PdfPasswordError);
    await expect(wrong).rejects.toMatchObject({ code: 'INCORRECT_PASSWORD' });
    expect(await textOf((await unlockPdf(locked, 'right')).bytes)).toContain(TEXT);
  });

  it('keeps the text when the password changes', async () => {
    const locked = await protectPdf(await letter(), 'old');
    const changed = await changePdfPassword(locked, { oldPassword: 'old', newUserPassword: 'new' });
    expect(changed.wasEncrypted).toBe(true);
    expect((await PDFDocument.load(changed.bytes, { ignoreEncryption: true })).isEncrypted).toBe(true);
    expect(await textOf((await unlockPdf(changed.bytes, 'new')).bytes)).toContain(TEXT);
  });

  it('says so when the file is not a PDF', async () => {
    await expect(unlockPdf(new TextEncoder().encode('not a pdf'), 'x')).rejects.toThrow('Invalid PDF structure');
  });
});
