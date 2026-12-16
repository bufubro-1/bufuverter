import {
  PDFBool,
  PDFCheckBox,
  PDFDict,
  PDFDocument,
  PDFDropdown,
  PDFHexString,
  PDFName,
  PDFNumber,
  PDFOptionList,
  PDFRadioGroup,
  PDFRef,
  PDFSignature,
  PDFTextField,
  type PDFField,
  type PDFFont,
  type PDFObject
} from 'pdf-lib';
import { embedPdfFont, toPdfText } from './pdf-fonts';
import { openPdfJsDocument } from './pdf-inspect-crypto';
import { loadEditablePdf } from './pdf-load';

const name = PDFName.of;

export interface PdfFormWidget {
  name: string;
  /** Tells fields apart; names can repeat. */
  field: string;
  pageIndex: number;
  /** 0..1 of the page as it is shown, from the top left. */
  rect: { x: number; y: number; width: number; height: number };
  kind: 'text' | 'checkbox' | 'radio' | 'choice';
  /** For a check box or radio button: whether this one is on. */
  value: string | string[] | boolean;
  multiline: boolean;
  maxLength?: number;
  multiSelect: boolean;
  readOnly: boolean;
  options: string[];
  /** What a check box or radio button gives its field when it is on. */
  onValue?: string;
}

/** Only the changed fields, by PdfFormWidget.field. Check boxes and radio buttons take an onValue, or '' for off. */
export type PdfFormValues = Record<string, string | string[]>;

const isHidden = (flags: number) => (flags & (2 | 32)) !== 0;
const isButton = (field: PDFField): field is PDFCheckBox | PDFRadioGroup =>
  field instanceof PDFCheckBox || field instanceof PDFRadioGroup;

export async function openForm(bytes: Uint8Array): Promise<PDFDocument> {
  const doc = await loadEditablePdf(bytes);
  // Merging copies fields onto pages without listing them in the form. List them again, or they cannot be saved.
  const { acroForm } = doc.getForm();
  const listed = new Set<PDFObject>(acroForm.normalizedEntries().Fields.asArray());
  for (const { node } of doc.getPages()) {
    for (const annot of node.Annots()?.asArray() ?? []) {
      const widget = doc.context.lookup(annot);
      if (!(widget instanceof PDFDict) || widget.lookup(name('Subtype')) !== name('Widget')) continue;
      let ref = annot;
      let dict = widget;
      for (let parent; (parent = dict.lookup(name('Parent'))) instanceof PDFDict; dict = parent) {
        ref = dict.get(name('Parent'))!;
      }
      if (!(ref instanceof PDFRef) || listed.has(ref) || !dict.has(name('T'))) continue;
      acroForm.addField(ref);
      listed.add(ref);
    }
  }
  return doc;
}

export async function readPdfForm(bytes: Uint8Array): Promise<{ widgets: PdfFormWidget[]; signed: boolean }> {
  const source = await openForm(bytes);
  const fields = source.getForm().getFields();
  const signed = fields.some((field) => field instanceof PDFSignature && field.acroField.dict.has(name('V')));
  const owners = new Map<PDFDict, { field: PDFField; onValue?: string }>();
  for (const field of fields) {
    for (const widget of field.acroField.getWidgets()) {
      owners.set(widget.dict, {
        field,
        // "Yes" is what pdf-lib draws for a box that has no drawing yet.
        onValue: isButton(field)
          ? (widget.getOnValue()?.decodeText() ?? (field instanceof PDFCheckBox ? 'Yes' : undefined))
          : undefined
      });
    }
  }
  const ownerById = new Map(
    source.getPages().flatMap(({ node }) =>
      (node.Annots()?.asArray() ?? []).flatMap((ref) => {
        const owner = owners.get(source.context.lookup(ref) as PDFDict);
        // pdf.js writes "12R" for object 12, and adds the generation only when it is not 0.
        return owner && ref instanceof PDFRef
          ? [[`${ref.objectNumber}R${ref.generationNumber || ''}`, owner] as const]
          : [];
      })
    )
  );

  const doc = await openPdfJsDocument(bytes);
  try {
    const widgets: PdfFormWidget[] = [];
    for (let pageIndex = 0; pageIndex < doc.numPages; pageIndex++) {
      const page = await doc.getPage(pageIndex + 1);
      const viewport = page.getViewport({ scale: 1 });
      for (const a of await page.getAnnotations()) {
        const owner = ownerById.get(a.id);
        const kind =
          a.fieldType === 'Tx' ? 'text'
          : a.fieldType === 'Ch' ? 'choice'
          : a.checkBox ? 'checkbox'
          : a.radioButton ? 'radio'
          : undefined;
        // shortcut: radio buttons without any drawing are left out because their value is unknown, read it from Opt when a form needs them.
        if (!kind || !owner || isHidden(a.annotationFlags) || (kind === 'radio' && !owner.onValue)) continue;
        const [x1, y1, x2, y2] = viewport.convertToViewportRectangle(a.rect);
        const options: Array<{ exportValue: string; displayValue: string }> = a.options ?? [];
        widgets.push({
          name: owner.field.getName(),
          field: owner.field.ref.toString(),
          pageIndex,
          rect: {
            x: Math.min(x1, x2) / viewport.width,
            y: Math.min(y1, y2) / viewport.height,
            width: Math.abs(x2 - x1) / viewport.width,
            height: Math.abs(y2 - y1) / viewport.height
          },
          kind,
          value:
            kind === 'text' ? (a.fieldValue ?? '')
            : kind === 'checkbox' ? Boolean(a.fieldValue) && a.fieldValue !== 'Off'
            : kind === 'radio' ? a.buttonValue !== null && a.fieldValue === a.buttonValue
            : (a.fieldValue as string[]).map(
                (value) => options.find((option) => option.exportValue === value)?.displayValue ?? value
              ),
          multiline: Boolean(a.multiLine),
          maxLength: a.maxLen || undefined,
          multiSelect: Boolean(a.multiSelect),
          readOnly: Boolean(a.readOnly),
          options: options.map((option) => option.displayValue),
          onValue: owner.onValue
        });
      }
    }
    return { widgets, signed };
  } finally {
    await doc.destroy();
  }
}

// pdf-lib refuses to flatten a widget it finds no drawing for, and prints hidden ones.
function giveEveryWidgetADrawing(doc: PDFDocument): void {
  const nothing = doc.context.register(doc.context.formXObject([]));
  for (const field of doc.getForm().getFields()) {
    for (const { dict } of field.acroField.getWidgets()) {
      const flags = dict.lookup(name('F'));
      const hidden = flags instanceof PDFNumber && isHidden(flags.asNumber());
      const appearance = dict.lookup(name('AP'));
      const normal = appearance instanceof PDFDict ? appearance.lookup(name('N')) : undefined;
      if (hidden || !normal) {
        dict.set(name('AP'), doc.context.obj({ N: nothing }));
      } else if (normal instanceof PDFDict) {
        if (!normal.has(name('Off'))) normal.set(name('Off'), nothing);
        (appearance as PDFDict).set(name('N'), normal);
      }
    }
  }
}

type WrittenField = PDFTextField | PDFDropdown | PDFOptionList;

const SIZE = /([\d.]+)(\s+Tf)/g;

function largestSize(field: WrittenField): number {
  const cells = field instanceof PDFTextField && field.isCombed() ? field.getMaxLength()! : undefined;
  const limits = field.acroField.getWidgets().map((widget) => {
    const { width, height } = widget.getRectangle();
    const border = widget.getBorderStyle()?.getWidth() ?? 0;
    const sideways = (widget.getAppearanceCharacteristics()?.getRotation() ?? 0) % 180 !== 0;
    return Math.min(
      ((sideways ? width : height) - 2 * (border + 1)) / 1.2,
      cells ? (sideways ? height : width) / cells : Infinity
    );
  });
  return Math.max(1, Math.min(...limits));
}

function drawText(field: WrittenField, font: PDFFont, formStyle: PDFObject | undefined): void {
  const targets = [field.acroField, ...field.acroField.getWidgets()];
  const own = field.acroField.dict;
  const inherited = own.has(name('DA')) ? undefined : (field.acroField.getInheritableAttribute(name('DA')) ?? formStyle);
  if (inherited) own.set(name('DA'), inherited);
  const styles = targets.map(({ dict }) => dict.get(name('DA')));
  const resize = (change: (size: number) => number) => {
    for (const target of targets) {
      const style = target.getDefaultAppearance();
      if (style) target.setDefaultAppearance(style.replace(SIZE, (_, size, rest) => change(Number(size)) + rest));
    }
  };
  const draw = () => field.defaultUpdateAppearances(font);

  if (field instanceof PDFTextField && field.isRichFormatted()) field.disableRichFormatting();
  if (field instanceof PDFOptionList) {
    draw();
  } else if (field instanceof PDFTextField && field.isMultiline()) {
    const automatic = targets.every((target) => !/[1-9][\d.]*\s+Tf/.test(target.getDefaultAppearance() ?? ''));
    draw();
    // Otherwise one word fills the whole box.
    if (automatic) {
      resize((size) => Math.min(size, 12));
      draw();
    }
  } else {
    const limit = largestSize(field);
    const oneLetterPerCell = field instanceof PDFTextField && field.isCombed();
    // Size 0 means the largest that fits; pdf-lib gets that right except with one letter per cell.
    resize((size) => (size > 0 && size <= limit ? size : oneLetterPerCell ? Math.floor(limit * 10) / 10 : 0));
    draw();
  }

  // Drawing stores the size it picked. Put "automatic" back, or longer text is cut off the next time.
  targets.forEach(({ dict }, i) => {
    if (styles[i]) dict.set(name('DA'), styles[i]);
  });
  if (inherited) own.delete(name('DA'));
}

/** A list stores codes but shows labels; pdf-lib draws whatever is stored. */
function drawChoice(
  field: PDFDropdown | PDFOptionList,
  labels: string[] | undefined,
  font: PDFFont,
  formStyle: PDFObject | undefined
): void {
  const { acroField } = field;
  const options = acroField.getOptions().map(({ value, display }) => ({
    code: value.decodeText(),
    label: (display ?? value).decodeText()
  }));
  const shown =
    labels ??
    acroField.getValues().map((stored) => {
      const code = stored.decodeText();
      return options.find((option) => option.code === code)?.label ?? code;
    });
  const store = (texts: string[]) => {
    const values = texts.map((text) => PDFHexString.fromText(text));
    if (values.length === 0) acroField.dict.delete(name('V'));
    else acroField.dict.set(name('V'), values.length === 1 ? values[0] : acroField.dict.context.obj(values));
  };
  store(shown);
  drawText(field, font, formStyle);
  store(shown.map((label) => options.find((option) => option.label === label)?.code ?? label));
  if (labels) {
    const picked = options.flatMap((option, i) => (labels.includes(option.label) ? [i] : []));
    acroField.dict.set(name('I'), acroField.dict.context.obj(picked));
  }
}

// pdf-lib only accepts the first box's value when several boxes share a field.
function switchOn({ acroField }: PDFCheckBox | PDFRadioGroup, value: string): void {
  const widgets = acroField.getWidgets();
  const states = widgets.map((widget) => {
    const on = widget.getOnValue();
    return on?.decodeText() === value ? on : name('Off');
  });
  acroField.dict.set(name('V'), states.find((state) => state !== name('Off')) ?? name('Off'));
  widgets.forEach((widget, i) => widget.setAppearanceState(states[i]));
}

export async function fillPdfForm(bytes: Uint8Array, values: PdfFormValues, flatten: boolean): Promise<Uint8Array> {
  const doc = await openForm(bytes);
  const form = doc.getForm();
  const font = await embedPdfFont(doc, 'sans');
  // pdf-lib centers the font's full height, which cuts off the tails of ğ and ş. Center the capitals instead.
  font.heightAtSize = (size, options) => size * (options?.descender === false ? 0.72 : 1);

  const formStyle = form.acroForm.dict.get(name('DA'));
  // The flag says that the stored values may not be drawn yet.
  const redrawAll = form.acroForm.dict.lookup(name('NeedAppearances')) === PDFBool.True;
  for (const field of form.getFields()) {
    const value = values[field.ref.toString()];
    if (isButton(field)) {
      // Not needsAppearancesUpdate(): it also redraws boxes that only lack an "off" drawing, all with the same value.
      const undrawn = field instanceof PDFCheckBox && field.acroField.getWidgets().every((widget) => !widget.getOnValue());
      const stored = field.acroField.getValue() === name('Off') ? '' : 'Yes';
      if (undrawn) field.defaultUpdateAppearances();
      if (undrawn || typeof value === 'string') switchOn(field, typeof value === 'string' ? value : stored);
    } else if (field instanceof PDFTextField) {
      if (typeof value === 'string') field.setText(toPdfText(value, font));
      if (value !== undefined || redrawAll || field.needsAppearancesUpdate()) drawText(field, font, formStyle);
    } else if (field instanceof PDFDropdown || field instanceof PDFOptionList) {
      const labels = Array.isArray(value) ? value : undefined;
      if (labels || redrawAll || field.needsAppearancesUpdate()) drawChoice(field, labels, font, formStyle);
    } else if (field.needsAppearancesUpdate()) {
      field.defaultUpdateAppearances(font);
    }
  }
  // Viewers would redraw the fields with a font that may lack Turkish letters.
  form.acroForm.dict.delete(name('NeedAppearances'));
  if (flatten) {
    giveEveryWidgetADrawing(doc);
    form.flatten({ updateFieldAppearances: false });
    // pdf-lib deletes the fields but leaves the pages pointing at some of them.
    for (const { node } of doc.getPages()) {
      for (const ref of node.Annots()?.asArray().slice() ?? []) {
        if (ref instanceof PDFRef && !doc.context.lookup(ref)) node.removeAnnot(ref);
      }
    }
  }
  return doc.save({ updateFieldAppearances: false });
}
