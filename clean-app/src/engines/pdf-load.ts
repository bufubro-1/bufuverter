import { PDFDict, PDFDocument, PDFName } from 'pdf-lib';

const name = PDFName.of;

// pdf-lib cannot decrypt: editing an owner-restricted file would save blank pages.
export async function loadEditablePdf(
  bytes: Uint8Array,
  options: { updateMetadata?: boolean } = {}
): Promise<PDFDocument> {
  const doc = await PDFDocument.load(bytes, { ...options, ignoreEncryption: true });
  if (doc.isEncrypted) {
    throw new Error('This PDF is protected. Open it in the "Unlock PDF" tool first, then use the unlocked copy here.');
  }
  return doc;
}

// Copying a page also copies every page it points to, hidden but readable. Cut those pointers first.
export function isolatePages(doc: PDFDocument): void {
  for (const { node } of doc.getPages()) {
    for (const key of ['B', 'AA']) node.delete(name(key));
    const annots = node.Annots();
    for (let i = 0; i < (annots?.size() ?? 0); i++) {
      const annot = annots!.lookup(i);
      if (!(annot instanceof PDFDict)) continue;
      for (const key of ['P', 'Dest', 'AA']) annot.delete(name(key));
      // A form field's parent lists the fields of every page.
      if (annot.lookup(name('Subtype')) === name('Widget')) annot.delete(name('Parent'));
      const action = annot.lookup(name('A'));
      if (!(action instanceof PDFDict)) continue;
      if (action.lookup(name('S')) === name('URI')) action.delete(name('Next'));
      else annot.delete(name('A'));
    }
  }
}

export function pageXObjects(doc: PDFDocument, pageIndex: number): string[] {
  const xObjects = doc.getPage(pageIndex).node.Resources()?.lookup(name('XObject'));
  return xObjects instanceof PDFDict ? xObjects.values().map(String) : [];
}
