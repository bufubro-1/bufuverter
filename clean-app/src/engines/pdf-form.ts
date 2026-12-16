import {
  PDFCheckBox,
  PDFDict,
  PDFDocument,
  PDFDropdown,
  PDFName,
  PDFNumber,
  PDFOptionList,
  PDFRadioGroup,
  PDFRef,
  PDFSignature,
  PDFTextField
} from 'pdf-lib';
import { embedPdfFont, toPdfText } from './pdf-fonts';
import { openPdfJsDocument } from './pdf-inspect-crypto';
import { loadEditablePdf } from './pdf-load';

const name = PDFName.of;

export interface PdfFormWidget {
  name: string;
  pageIndex: number;
  /** 0..1 of the page as it is shown, from the top left. */
  rect: { x: number; y: number; width: number; height: number };
  kind: 'text' | 'checkbox' | 'radio' | 'choice';
  value: string | string[] | boolean;
  multiline: boolean;
  maxLength?: number;
  multiSelect: boolean;
  readOnly: boolean;
  options: string[];
  /** The value a radio button gives its group. */
  onValue?: string;
}

/** Only the fields that changed. A radio group takes the onValue of the chosen button. */
export type PdfFormValues = Record<string, string | string[] | boolean>;

export async function readPdfForm(bytes: Uint8Array): Promise<{ widgets: PdfFormWidget[]; signed: boolean }> {
  const source = await loadEditablePdf(bytes, { updateMetadata: false });
  const signed = source
    .getForm()
    .getFields()
    .some((field) => field instanceof PDFSignature && field.acroField.dict.has(name('V')));

  const doc = await openPdfJsDocument(bytes);
  try {
    const widgets: PdfFormWidget[] = [];
    for (let pageIndex = 0; pageIndex < doc.numPages; pageIndex++) {
      const page = await doc.getPage(pageIndex + 1);
      const viewport = page.getViewport({ scale: 1 });
      for (const a of await page.getAnnotations()) {
        const kind =
          a.fieldType === 'Tx' ? 'text'
          : a.fieldType === 'Ch' ? 'choice'
          : a.checkBox ? 'checkbox'
          : a.radioButton ? 'radio'
          : undefined;
        if (!kind || !a.fieldName) continue;
        const [x1, y1, x2, y2] = viewport.convertToViewportRectangle(a.rect);
        const options: Array<{ exportValue: string; displayValue: string }> = a.options ?? [];
        widgets.push({
          name: a.fieldName,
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
          onValue: a.buttonValue ?? undefined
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
      const hidden = flags instanceof PDFNumber && (flags.asNumber() & (2 | 32)) !== 0;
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

function shrinkTallText(field: PDFTextField | PDFDropdown): void {
  const widgets = field.acroField.getWidgets();
  const cells = field instanceof PDFTextField && field.isCombed() ? field.getMaxLength()! : undefined;
  const limits = widgets.map((widget) => {
    const { width, height } = widget.getRectangle();
    const border = widget.getBorderStyle()?.getWidth() ?? 0;
    const sideways = (widget.getAppearanceCharacteristics()?.getRotation() ?? 0) % 180 !== 0;
    return Math.min(
      ((sideways ? width : height) - 2 * (border + 1)) / 1.2,
      cells ? (sideways ? height : width) / cells : Infinity
    );
  });
  const limit = Math.max(1, Math.min(...limits));
  for (const target of [field.acroField, ...widgets]) {
    const style = target.getDefaultAppearance();
    if (!style) continue;
    target.setDefaultAppearance(
      style.replace(/([\d.]+)(\s+Tf)/g, (all, size, rest) => {
        // Size 0 means the largest that fits; pdf-lib gets that right except with one letter per cell.
        if (Number(size) > 0 && Number(size) <= limit) return all;
        return (cells ? limit.toFixed(1) : '0') + rest;
      })
    );
  }
}

// shortcut: check boxes that share a name count as one box and list values are stored as their visible text, handle them apart when a form needs its hidden codes.
export async function fillPdfForm(bytes: Uint8Array, values: PdfFormValues, flatten: boolean): Promise<Uint8Array> {
  const doc = await loadEditablePdf(bytes);
  const form = doc.getForm();
  const font = await embedPdfFont(doc, 'sans');

  for (const [fieldName, value] of Object.entries(values)) {
    const field = form.getField(fieldName);
    if (field instanceof PDFTextField) {
      field.setText(toPdfText(String(value), font));
    } else if (field instanceof PDFCheckBox) {
      if (value) field.check();
      else field.uncheck();
    } else if (field instanceof PDFRadioGroup) {
      const chosen = field.acroField.getOnValues().find((on) => on.decodeText() === value);
      if (chosen) field.acroField.setValue(chosen);
    } else if (field instanceof PDFDropdown || field instanceof PDFOptionList) {
      if (Array.isArray(value) && value.length) field.select(value);
      else field.clear();
    }
  }

  // pdf-lib centers the font's full height, which cuts off the tails of ğ and ş. Center the capitals instead.
  font.heightAtSize = (size, options) => size * (options?.descender === false ? 0.72 : 1);
  for (const field of form.getFields()) {
    const oneLine = field instanceof PDFDropdown || (field instanceof PDFTextField && !field.isMultiline());
    if (oneLine && field.needsAppearancesUpdate()) shrinkTallText(field);
  }
  form.updateFieldAppearances(font);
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
