import { degrees, PDFBool, PDFDict, PDFDocument, PDFName, PDFNumber, PDFString } from 'pdf-lib';
import type { TextItem } from 'pdfjs-dist/types/src/display/api';
import { beforeAll, describe, expect, it } from 'vitest';
import { extractPdfTextAndHtml } from '../../src/engines/pdf-convert';
import { fillPdfForm, readPdfForm, type PdfFormWidget } from '../../src/engines/pdf-form';
import { openPdfJsDocument, protectPdf } from '../../src/engines/pdf-inspect-crypto';

beforeAll(async () => {
  (globalThis as Record<string, unknown>).pdfjsWorker = await import(
    // @ts-expect-error the worker bundle ships without types
    'pdfjs-dist/build/pdf.worker.min.mjs'
  );
});

const NAME = 'Iğdır Şişli ÇÖĞÜİ';

async function sampleForm(edit?: (doc: PDFDocument) => void): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([400, 600]);
  const form = doc.getForm();
  const at = (y: number, width = 200) => ({ x: 50, y, width, height: 20, borderWidth: 0 });

  const name = form.createTextField('person.name');
  name.setMaxLength(40);
  name.addToPage(page, at(60));
  const city = form.createTextField('city');
  city.setText('Ankara');
  city.addToPage(page, at(100));
  const agree = form.createCheckBox('agree');
  agree.addToPage(page, at(140, 20));
  const plan = form.createRadioGroup('plan');
  plan.addOptionToPage('Monthly', page, at(180, 20));
  plan.addOptionToPage('Yearly', page, at(220, 20));
  plan.select('Monthly');
  const country = form.createDropdown('country');
  country.addOptions(['Türkiye', 'Deutschland']);
  country.addToPage(page, at(260));
  const extras = form.createOptionList('extras');
  extras.addOptions(['A', 'B', 'C']);
  extras.enableMultiselect();
  extras.addToPage(page, { ...at(300), height: 60 });
  edit?.(doc);
  return doc.save();
}

function addSignature(doc: PDFDocument, value?: Record<string, string>) {
  const page = doc.getPage(0);
  const field = doc.context.obj({ Type: 'Annot', Subtype: 'Widget', FT: 'Sig', Rect: [50, 400, 250, 440] });
  field.set(PDFName.of('T'), PDFString.of('signature'));
  field.set(PDFName.of('P'), page.ref);
  if (value) field.set(PDFName.of('V'), doc.context.obj(value));
  const ref = doc.context.register(field);
  doc.getForm().acroForm.addField(ref);
  page.node.addAnnot(ref);
}

const byName = (widgets: PdfFormWidget[], name: string) => widgets.filter((w) => w.name === name);

describe('filling a PDF form', () => {
  it('reads every field kind with its place', async () => {
    const { widgets, signed } = await readPdfForm(await sampleForm());
    expect(signed).toBe(false);
    expect(widgets.map((w) => [w.name, w.kind, w.value])).toEqual([
      ['person.name', 'text', ''],
      ['city', 'text', 'Ankara'],
      ['agree', 'checkbox', false],
      ['plan', 'radio', true],
      ['plan', 'radio', false],
      ['country', 'choice', []],
      ['extras', 'choice', []]
    ]);
    const [name] = widgets;
    expect(name).toMatchObject({ pageIndex: 0, multiline: false, maxLength: 40, readOnly: false });
    expect(name.rect.x).toBeCloseTo(50 / 400);
    expect(name.rect.y).toBeCloseTo((600 - 80) / 600);
    expect(name.rect.width).toBeCloseTo(0.5);
    expect(name.rect.height).toBeCloseTo(20 / 600);
    expect(byName(widgets, 'country')[0]).toMatchObject({ options: ['Türkiye', 'Deutschland'], multiSelect: false });
    expect(byName(widgets, 'extras')[0]).toMatchObject({ options: ['A', 'B', 'C'], multiSelect: true });
  });

  it('places fields on a rotated page', async () => {
    const bytes = await sampleForm((doc) => doc.getPage(0).setRotation(degrees(90)));
    const { rect } = (await readPdfForm(bytes)).widgets[0];
    expect(rect.x).toBeCloseTo(60 / 600);
    expect(rect.y).toBeCloseTo(50 / 400);
    expect(rect.width).toBeCloseTo(20 / 600);
    expect(rect.height).toBeCloseTo(0.5);
  });

  it('writes Turkish text, ticks, radio and choice values', async () => {
    const input = await sampleForm((doc) =>
      doc.getForm().acroForm.dict.set(PDFName.of('NeedAppearances'), PDFBool.True)
    );
    const yearly = byName((await readPdfForm(input)).widgets, 'plan')[1].onValue!;
    const out = await fillPdfForm(
      input,
      { 'person.name': NAME, agree: true, plan: yearly, country: ['Türkiye'], extras: ['A', 'C'] },
      false
    );
    const { widgets } = await readPdfForm(out);
    expect(widgets.map((w) => [w.name, w.value])).toEqual([
      ['person.name', NAME],
      ['city', 'Ankara'],
      ['agree', true],
      ['plan', false],
      ['plan', true],
      ['country', ['Türkiye']],
      ['extras', ['A', 'C']]
    ]);
    // Otherwise viewers redraw the fields with a font that lacks Turkish letters.
    const form = (await PDFDocument.load(out)).getForm();
    expect(form.acroForm.dict.has(PDFName.of('NeedAppearances'))).toBe(false);
  });

  it('empties fields', async () => {
    const out = await fillPdfForm(await sampleForm(), { city: '', extras: [], country: [] }, false);
    expect(byName((await readPdfForm(out)).widgets, 'city')[0].value).toBe('');
  });

  it('flattens to readable text, even with an empty signature box', async () => {
    const input = await sampleForm((doc) => addSignature(doc));
    const out = await fillPdfForm(input, { 'person.name': NAME }, true);
    const doc = await PDFDocument.load(out);
    expect(doc.getForm().getFields()).toHaveLength(0);
    const annots = doc.getPage(0).node.Annots()?.asArray() ?? [];
    expect(annots.filter((ref) => !doc.context.lookup(ref))).toEqual([]);
    const text = (await extractPdfTextAndHtml(out)).plainText;
    expect(text).toContain(NAME);
    expect(text).toContain('Ankara');
  });

  it.each([
    [0, false], [10, false], [18, false],
    [0, true], [18, true]
  ])('keeps letters inside their box when the form asks for size %i (one letter per cell: %s)', async (size, comb) => {
    const input = await sampleForm((doc) => {
      const city = doc.getForm().getTextField('city');
      if (comb) {
        city.setMaxLength(10);
        city.enableCombing();
      }
      city.setFontSize(size);
    });
    const doc = await openPdfJsDocument(await fillPdfForm(input, { city: 'ŞĞİ' }, true));
    const { items } = await (await doc.getPage(1)).getTextContent();
    await doc.destroy();
    const text = items.find((item): item is TextItem => 'str' in item && item.str.includes('Ş'))!;
    const [fontSize, baseline] = [text.transform[3], text.transform[5]];
    expect(fontSize).toBeGreaterThanOrEqual(10);
    // The box spans 100 to 120; Noto Sans reaches 0.24 below the line (ş) and 0.92 above it (İ).
    expect(baseline - 0.24 * fontSize).toBeGreaterThanOrEqual(101);
    expect(baseline + 0.92 * fontSize).toBeLessThanOrEqual(119);
  });

  it('flattens check boxes that have no drawing for "off", and leaves hidden fields out', async () => {
    const input = await sampleForm((doc) => {
      const form = doc.getForm();
      const tick = form.getCheckBox('agree').acroField.getWidgets()[0].dict;
      tick.lookup(PDFName.of('AP'), PDFDict).lookup(PDFName.of('N'), PDFDict).delete(PDFName.of('Off'));
      const city = form.getTextField('city');
      city.updateAppearances(form.getDefaultFont());
      city.acroField.getWidgets()[0].dict.set(PDFName.of('F'), PDFNumber.of(2));
    });
    const out = await fillPdfForm(input, { 'person.name': NAME }, true);
    const text = (await extractPdfTextAndHtml(out)).plainText;
    expect(text).toContain(NAME);
    expect(text).not.toContain('Ankara');
  });

  it('reports a signed form, but not an empty signature box', async () => {
    const signed = await sampleForm((doc) => addSignature(doc, { Type: 'Sig' }));
    expect(await readPdfForm(signed)).toMatchObject({ signed: true, widgets: { length: 7 } });
    expect((await readPdfForm(await sampleForm((doc) => addSignature(doc)))).signed).toBe(false);
  });

  it('says how to handle a protected form', async () => {
    await expect(readPdfForm(await protectPdf(await sampleForm(), 'secret'))).rejects.toThrow('Unlock PDF');
  });
});
