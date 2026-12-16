import { useEffect, useState } from 'react';
import { useToolShell } from '../../components/shell/ToolShell';
import { generateSamplePdf } from '../../engines/pdf-assembly';
import { fillPdfForm, readPdfForm, type PdfFormValues, type PdfFormWidget } from '../../engines/pdf-form';
import { getLocale } from '../../i18n';
import type { ToolComponentProps } from '../../types/tool';
import { buildRoutePath } from '../../utils/router';
import { deriveOutputName, downloadPdfBytes } from './m9-1-shared';
import { EmptyPdfDropPrompt, PdfPageCanvas, PdfUploadBar, usePdfInput } from './m9-4-shared';

const FIELD_CLASS = 'absolute bg-white text-[#111111] border border-[#1d4ed8] focus:outline-2 focus:outline-[#1d4ed8] disabled:bg-[#eeeeee] disabled:border-[#888888]';

function FormField({ widget, shared, value, pageHeight, onChange }: {
  widget: PdfFormWidget;
  /** Several buttons belong to the same field. */
  shared: boolean;
  value: string | string[] | boolean;
  pageHeight: number;
  onChange: (value: string | string[]) => void;
}) {
  const { rect, kind, options } = widget;
  const common = {
    'aria-label': shared ? `${widget.name}: ${widget.onValue}` : widget.name,
    title: widget.name,
    disabled: widget.readOnly,
    className: FIELD_CLASS,
    style: {
      left: `${rect.x * 100}%`,
      top: `${rect.y * 100}%`,
      width: `${rect.width * 100}%`,
      height: `${rect.height * 100}%`,
      padding: '0 2px',
      colorScheme: 'light', // The page under it is white in the dark theme too.
      fontSize: widget.multiline || widget.multiSelect ? 12 : Math.max(8, Math.min(16, rect.height * pageHeight * 0.65))
    }
  };

  if (kind === 'checkbox' || kind === 'radio') {
    return (
      <input
        {...common}
        type={kind}
        name={widget.field}
        checked={value === true || value === widget.onValue}
        onChange={(e) => onChange(e.target.checked ? widget.onValue! : '')}
      />
    );
  }
  if (kind === 'choice') {
    const chosen = value as string[];
    return (
      <select
        {...common}
        multiple={widget.multiSelect}
        value={widget.multiSelect ? chosen : (chosen[0] ?? '')}
        onChange={(e) => onChange(Array.from(e.target.selectedOptions, (option) => option.value).filter(Boolean))}
      >
        {!widget.multiSelect && <option value="" />}
        {[...new Set([...options, ...chosen])].map((option) => <option key={option}>{option}</option>)}
      </select>
    );
  }
  const text = { ...common, value: value as string, maxLength: widget.maxLength };
  return widget.multiline
    ? <textarea {...text} onChange={(e) => onChange(e.target.value)} />
    : <input {...text} type="text" onChange={(e) => onChange(e.target.value)} />;
}

export default function PdfFillFormTool({ initialFile, onClearInitialFile }: ToolComponentProps) {
  const { setStatusText } = useToolShell();
  const pdf = usePdfInput(initialFile, onClearInitialFile);
  const [form, setForm] = useState<{ widgets: PdfFormWidget[]; signed: boolean } | null>(null);
  const [values, setValues] = useState<PdfFormValues>({});
  const [flatten, setFlatten] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pageHeight, setPageHeight] = useState(0);
  const [onDimensions] = useState(() => (size: { height: number }) => setPageHeight(size.height));

  useEffect(() => {
    setForm(null);
    setValues({});
    setError(null);
    if (!pdf.bytes) return;
    let cancelled = false;
    readPdfForm(pdf.bytes).then(
      (result) => {
        if (cancelled) return;
        setForm(result);
        setStatusText(`${new Set(result.widgets.map((w) => w.field)).size} fields found`);
      },
      (err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Unable to read this form.');
      }
    );
    return () => { cancelled = true; };
  }, [pdf.bytes, setStatusText]);

  const loadSample = () => void generateSamplePdf('with-form').then((bytes) => pdf.loadBytes(bytes, 'sample-form.pdf'));

  const download = async () => {
    if (!pdf.bytes) return;
    setBusy(true);
    setError(null);
    try {
      const bytes = await fillPdfForm(pdf.bytes, values, flatten);
      const fileName = deriveOutputName(pdf.fileName, 'filled');
      downloadPdfBytes(fileName, bytes);
      setStatusText(`Saved ${fileName}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to fill this form.');
    } finally {
      setBusy(false);
    }
  };

  const message = pdf.error ?? error;
  return (
    <div className="space-y-4">
      <PdfUploadBar
        onPickFile={pdf.loadFromFile}
        onLoadSample={loadSample}
        sampleLabel="Load Sample Form"
        hasPdf={Boolean(pdf.bytes)}
        fileName={pdf.fileName}
        pageIndex={pdf.pageIndex}
        numPages={pdf.numPages}
        onPageChange={pdf.setPageIndex}
        onDownload={() => void download()}
        downloadLabel={busy ? 'Saving…' : 'Download PDF'}
        downloadDisabled={busy || !form?.widgets.length}
        extraActions={
          <label className="flex items-center gap-2 text-xs font-bold cursor-pointer" title="Turn the fields into plain page content that can no longer be edited">
            <input type="checkbox" checked={flatten} onChange={(e) => setFlatten(e.target.checked)} />
            <span>Flatten after filling</span>
          </label>
        }
      />

      {message && (
        <div role="alert" className="p-3 bg-[var(--accent-coral)] text-[#111111] jk-surface text-xs font-bold">{message}</div>
      )}
      {form?.signed && (
        <p className="p-3 bg-[var(--accent-yellow)] text-[#111111] jk-surface text-xs font-bold">
          This PDF is signed. Saving changes will invalidate the signature.
        </p>
      )}
      {form && form.widgets.length === 0 && (
        <p className="p-3 bg-[var(--bg-subtle)] jk-surface text-xs font-bold">
          This PDF has no fillable fields. Use{' '}
          <a className="underline" href={buildRoutePath('/tools/pdf-editor/', getLocale())}>PDF Editor</a> to write on it.
        </p>
      )}

      {!pdf.bytes ? (
        <EmptyPdfDropPrompt
          onPickFile={pdf.loadFromFile}
          onLoadSample={loadSample}
          title="Drop a PDF form here, or load the sample form"
          sampleLabel="Load Sample Form"
        />
      ) : (
        <div className="p-4 bg-[var(--bg-subtle)] jk-surface overflow-auto">
          <div className="relative w-fit mx-auto border border-[var(--line)]">
            <PdfPageCanvas pdfBytes={pdf.bytes} pageNumber={pdf.pageIndex + 1} onDimensions={onDimensions} />
            {form?.widgets.map((widget, i) =>
              widget.pageIndex !== pdf.pageIndex ? null : (
                <FormField
                  key={i}
                  widget={widget}
                  shared={widget.onValue !== undefined && form.widgets.some((w) => w.field === widget.field && w.onValue !== widget.onValue)}
                  value={values[widget.field] ?? widget.value}
                  pageHeight={pageHeight}
                  onChange={(value) => setValues((prev) => ({ ...prev, [widget.field]: value }))}
                />
              )
            )}
          </div>
        </div>
      )}
    </div>
  );
}
