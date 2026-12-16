import { degrees, PDFBool, PDFDict, PDFDocument, PDFHexString, PDFName, PDFNumber, PDFString } from 'pdf-lib';
import type { TextItem } from 'pdfjs-dist/types/src/display/api';
import { beforeAll, describe, expect, it } from 'vitest';
import { extractPdfTextAndHtml } from '../../src/engines/pdf-convert';
import { fillPdfForm, readPdfForm, type PdfFormValues, type PdfFormWidget } from '../../src/engines/pdf-form';
import { flattenPdfForms, mergePdfs } from '../../src/engines/pdf-assembly';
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
  // Otherwise pdf-lib fixes automatic sizes and draws what the test left undrawn.
  return doc.save({ updateFieldAppearances: false });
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

// Values by field name; the engine itself wants the field's id, because names can repeat.
async function fill(bytes: Uint8Array, values: PdfFormValues, flatten: boolean) {
  const { widgets } = await readPdfForm(bytes);
  const entries = Object.entries(values).map(([key, value]) => [widgets.find((w) => w.name === key)!.field, value]);
  return fillPdfForm(bytes, Object.fromEntries(entries), flatten);
}

const valuesOf = async (bytes: Uint8Array) => (await readPdfForm(bytes)).widgets.map((w) => [w.name, w.value]);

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
    const out = await fill(
      input,
      { 'person.name': NAME, agree: 'Yes', plan: yearly, country: ['Türkiye'], extras: ['A', 'C'] },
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
    const out = await fill(await sampleForm(), { city: '', extras: [], country: [] }, false);
    expect(byName((await readPdfForm(out)).widgets, 'city')[0].value).toBe('');
  });

  it('flattens to readable text, even with an empty signature box', async () => {
    const input = await sampleForm((doc) => addSignature(doc));
    const out = await fill(input, { 'person.name': NAME }, true);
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
    const doc = await openPdfJsDocument(await fill(input, { city: 'ŞĞİ' }, true));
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
    const out = await fill(input, { 'person.name': NAME }, true);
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

  it('saves the box that was ticked when several boxes share one field', async () => {
    const input = await sampleForm((doc) => {
      const plan = doc.getForm().getRadioGroup('plan').acroField;
      // Without the radio flag and with named states, this is how "Yes / No" check boxes are built.
      plan.dict.set(PDFName.of('Ff'), PDFNumber.of(0));
      plan.dict.delete(PDFName.of('Opt'));
      plan.dict.set(PDFName.of('V'), PDFName.of('Off'));
      plan.getWidgets().forEach(({ dict }, i) => {
        const states = dict.lookup(PDFName.of('AP'), PDFDict).lookup(PDFName.of('N'), PDFDict);
        const on = states.keys().find((key) => key !== PDFName.of('Off'))!;
        states.set(PDFName.of(i ? 'No' : 'Yes'), states.get(on)!);
        states.delete(on);
        states.delete(PDFName.of('Off'));
        dict.set(PDFName.of('AS'), PDFName.of('Off'));
      });
    });
    const boxes = byName((await readPdfForm(input)).widgets, 'plan');
    expect(boxes.map((w) => [w.kind, w.onValue, w.value])).toEqual([['checkbox', 'Yes', false], ['checkbox', 'No', false]]);
    const no = await fill(input, { plan: 'No' }, false);
    expect(byName((await readPdfForm(no)).widgets, 'plan').map((w) => w.value)).toEqual([false, true]);
    const none = await fill(no, { plan: '' }, false);
    expect(byName((await readPdfForm(none)).widgets, 'plan').map((w) => w.value)).toEqual([false, false]);
  });

  it('keeps values that another program stored without drawing them', async () => {
    const input = await sampleForm((doc) => {
      const form = doc.getForm();
      const city = form.getTextField('city');
      city.setText('');
      city.updateAppearances(form.getDefaultFont());
      city.acroField.dict.set(PDFName.of('V'), PDFString.of('Prefilled'));
      form.acroForm.dict.set(PDFName.of('NeedAppearances'), PDFBool.True);
      form.markFieldAsClean(city.ref);
    });
    expect((await extractPdfTextAndHtml(await fill(input, { 'person.name': NAME }, true))).plainText).toContain('Prefilled');
  });

  it('leaves the size of a field open, so longer text still fits the next time', async () => {
    const input = await sampleForm((doc) => {
      const city = doc.getForm().getTextField('city');
      city.enableMultiline();
      city.setFontSize(0);
      doc.getForm().getTextField('person.name').setFontSize(0);
    });
    const styles = async (bytes: Uint8Array) =>
      (await PDFDocument.load(bytes)).getForm().getFields().slice(0, 2).map((f) => f.acroField.getDefaultAppearance());
    const once = await fill(input, { 'person.name': 'Ali', city: 'Adres' }, false);
    expect(await styles(once)).toEqual(await styles(input));
  });

  it('writes short text in a large box at a normal size', async () => {
    const input = await sampleForm((doc) => {
      const form = doc.getForm();
      const note = form.createTextField('note');
      note.enableMultiline();
      note.addToPage(doc.getPage(0), { x: 50, y: 400, width: 300, height: 120 });
      note.setFontSize(0);
    });
    const doc = await openPdfJsDocument(await fill(input, { note: 'Adres' }, true));
    const { items } = await (await doc.getPage(1)).getTextContent();
    await doc.destroy();
    expect(items.find((item): item is TextItem => 'str' in item && item.str === 'Adres')!.transform[3]).toBe(12);
  });

  it('fills a form that went through Merge PDF, and both copies of a field on their own', async () => {
    const sample = await sampleForm();
    const merged = await mergePdfs([{ bytes: sample }, { bytes: sample }]);
    const cities = byName((await readPdfForm(merged)).widgets, 'city');
    expect(cities.map((w) => w.pageIndex)).toEqual([0, 1]);
    const out = await fillPdfForm(merged, { [cities[0].field]: 'Iğdır', [cities[1].field]: 'Muş' }, false);
    expect(byName((await readPdfForm(out)).widgets, 'city').map((w) => w.value)).toEqual(['Iğdır', 'Muş']);
  });

  it('ticks a check box that has no drawing yet', async () => {
    const input = await sampleForm((doc) => {
      const { dict } = doc.getForm().getCheckBox('agree').acroField.getWidgets()[0];
      dict.delete(PDFName.of('AP'));
      dict.delete(PDFName.of('AS'));
    });
    const out = await fill(input, { agree: 'Yes' }, false);
    expect(byName((await readPdfForm(out)).widgets, 'agree')[0].value).toBe(true);
  });

  it('keeps the tick of an undrawn check box that was left alone', async () => {
    const input = await sampleForm((doc) => {
      const { acroField } = doc.getForm().getCheckBox('agree');
      const { dict } = acroField.getWidgets()[0];
      dict.delete(PDFName.of('AP'));
      dict.set(PDFName.of('AS'), PDFName.of('On'));
      acroField.dict.set(PDFName.of('V'), PDFName.of('On'));
    });
    const out = await fill(input, { city: 'x' }, false);
    expect(byName((await readPdfForm(out)).widgets, 'agree')[0].value).toBe(true);
  });

  it('does not offer hidden fields', async () => {
    const input = await sampleForm((doc) =>
      doc.getForm().getTextField('city').acroField.getWidgets()[0].dict.set(PDFName.of('F'), PDFNumber.of(2))
    );
    expect(byName((await readPdfForm(input)).widgets, 'city')).toEqual([]);
  });

  it('stores the code of a list choice and shows its label', async () => {
    const input = await sampleForm((doc) => {
      const { dict } = doc.getForm().getDropdown('country').acroField;
      dict.set(PDFName.of('Opt'), doc.context.obj([
        [PDFString.of('TR'), PDFHexString.fromText('Türkiye')],
        [PDFString.of('DE'), PDFHexString.fromText('Deutschland')]
      ]));
    });
    const out = await fill(input, { country: ['Türkiye'] }, false);
    const stored = (await PDFDocument.load(out)).getForm().getDropdown('country').acroField.getValues();
    expect(stored.map((v) => v.decodeText())).toEqual(['TR']);
    expect(await valuesOf(out)).toContainEqual(['country', ['Türkiye']]);
    expect((await extractPdfTextAndHtml(await fill(out, { city: 'x' }, true))).plainText).toContain('Türkiye');
  });

  it('refuses letters it cannot write instead of saving question marks', async () => {
    const input = await sampleForm();
    await expect(fill(input, { city: 'Ankara? \u0645\u0631\u0645 \u4e2d' }, false)).rejects.toThrow(
      'These characters in "city" cannot be written to the PDF: \u0645 \u0631 \u4e2d'
    );
    expect(await valuesOf(await fill(input, { city: 'Neden?' }, false))).toContainEqual(['city', 'Neden?']);
  });

  it('offers radio buttons that have no drawing yet', async () => {
    const input = await sampleForm((doc) => {
      for (const { dict } of doc.getForm().getRadioGroup('plan').acroField.getWidgets()) {
        dict.delete(PDFName.of('AP'));
        dict.delete(PDFName.of('AS'));
      }
    });
    const plans = byName((await readPdfForm(input)).widgets, 'plan');
    expect(plans.map((w) => w.value)).toEqual([true, false]);
    const untouched = await fill(input, { city: 'x' }, false);
    expect(byName((await readPdfForm(untouched)).widgets, 'plan').map((w) => w.value)).toEqual([true, false]);
    const yearly = await fill(input, { plan: plans[1].onValue! }, false);
    expect(byName((await readPdfForm(yearly)).widgets, 'plan').map((w) => w.value)).toEqual([false, true]);
    const [first, second] = (await PDFDocument.load(yearly)).getForm().getRadioGroup('plan').acroField.getWidgets();
    expect(first.getOnValue()).not.toBe(second.getOnValue());
  });

  it('flattens a drawing that has its own origin and scale into its field', async () => {
    const input = await sampleForm((doc) => {
      const widget = doc.getForm().getTextField('city').acroField.getWidgets()[0];
      const drawing = doc.context.stream('/Tx BMC BT /F 24 Tf 304 510 Td (Stamped) Tj ET EMC', {
        Type: 'XObject', Subtype: 'Form', BBox: [300, 500, 700, 540],
        Resources: { Font: { F: { Type: 'Font', Subtype: 'Type1', BaseFont: 'Helvetica' } } }
      });
      widget.setNormalAppearance(doc.context.register(drawing));
      doc.getForm().markFieldAsClean(doc.getForm().getTextField('city').ref);
    });
    const doc = await openPdfJsDocument(await fill(input, { 'person.name': 'x' }, true));
    const { items } = await (await doc.getPage(1)).getTextContent();
    await doc.destroy();
    const text = items.find((item): item is TextItem => 'str' in item && item.str === 'Stamped')!;
    // The field is 200 x 20 at (50, 100), so the 400 x 40 drawing is halved.
    expect(text.transform.map(Math.round)).toEqual([12, 0, 0, 12, 52, 105]);
  });
});

describe('Flatten PDF on the same forms', () => {
  const dropOffDrawing = (doc: PDFDocument) => {
    const tick = doc.getForm().getCheckBox('agree').acroField.getWidgets()[0].dict;
    tick.lookup(PDFName.of('AP'), PDFDict).lookup(PDFName.of('N'), PDFDict).delete(PDFName.of('Off'));
    tick.delete(PDFName.of('AS'));
  };

  it.each([
    ['a check box that has no drawing for "off"', dropOffDrawing, 6],
    ['an empty signature box', (doc: PDFDocument) => addSignature(doc), 7]
  ])('flattens a form with %s', async (_, edit, count) => {
    const out = await flattenPdfForms(await sampleForm(edit));
    expect([out.hadForms, out.flattenedFieldCount]).toEqual([true, count]);
    const doc = await PDFDocument.load(out.bytes);
    expect(doc.getForm().getFields()).toHaveLength(0);
    const annots = doc.getPage(0).node.Annots()?.asArray() ?? [];
    expect(annots.filter((ref) => !doc.context.lookup(ref))).toEqual([]);
    expect((await extractPdfTextAndHtml(out.bytes)).plainText).toContain('Ankara');
  });

  it('does not print hidden fields', async () => {
    const input = await sampleForm((doc) => {
      const form = doc.getForm();
      form.getTextField('person.name').setText('Visible');
      const city = form.getTextField('city');
      form.updateFieldAppearances();
      city.acroField.getWidgets()[0].dict.set(PDFName.of('F'), PDFNumber.of(2));
    });
    const text = (await extractPdfTextAndHtml((await flattenPdfForms(input)).bytes)).plainText;
    expect(text).toContain('Visible');
    expect(text).not.toContain('Ankara');
  });

  it('counts and flattens the fields of a form that went through Merge PDF', async () => {
    const sample = await sampleForm();
    const out = await flattenPdfForms(await mergePdfs([{ bytes: sample }, { bytes: sample }]));
    expect([out.hadForms, out.flattenedFieldCount]).toEqual([true, 12]);
    expect((await readPdfForm(out.bytes)).widgets).toEqual([]);
  });

  it('reports a form it cannot flatten instead of calling it a file without forms', async () => {
    const input = await sampleForm((doc) => {
      const { dict } = doc.getForm().getTextField('city').acroField.getWidgets()[0];
      dict.delete(PDFName.of('P'));
      doc.getPage(0).node.removeAnnot(doc.context.getObjectRef(dict)!);
    });
    await expect(flattenPdfForms(input).then((out) => out.hadForms)).rejects.toThrow('Could not find page');
  });

  it('leaves a file without forms as it is', async () => {
    const doc = await PDFDocument.create();
    doc.addPage();
    const out = await flattenPdfForms(await doc.save());
    expect([out.hadForms, out.flattenedFieldCount]).toEqual([false, 0]);
  });
});
