import { useState } from 'react';
import { Download, RefreshCw } from 'lucide-react';
import { useToolShell } from '../../components/shell/ToolShell';
import {
  contentToDocx,
  contentToMarkdown,
  contentToXlsx,
  readPdfContent,
  type PdfContent,
  type PdfContentBlock
} from '../../engines/pdf-to-office';
import type { ToolComponentProps } from '../../types/tool';
import { deriveOutputName, downloadPdfBytes } from './m9-1-shared';
import { EmptyDropPrompt, FromPdfToolbar, usePdfBytesSource, type LoadedPdfDoc } from './m9-2-shared';

const OFFICE_MIME = 'application/vnd.openxmlformats-officedocument';

const TARGETS = {
  'pdf-to-word': {
    label: 'Word',
    ext: 'docx',
    mime: `${OFFICE_MIME}.wordprocessingml.document`,
    note: 'Text, headings, lists and simple tables are kept. Images and exact layout are not.',
    write: contentToDocx
  },
  'pdf-to-excel': {
    label: 'Excel',
    ext: 'xlsx',
    mime: `${OFFICE_MIME}.spreadsheetml.sheet`,
    note: 'Each PDF page becomes a sheet. Check the columns before you rely on the numbers.',
    write: contentToXlsx
  },
  'pdf-to-markdown': {
    label: 'Markdown',
    ext: 'md',
    mime: 'text/markdown;charset=utf-8',
    note: 'Text, headings, lists and simple tables are kept. Images are not.',
    write: (content: PdfContent) => new TextEncoder().encode(contentToMarkdown(content))
  }
};

const BUTTON =
  'inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-extrabold jk-tactile-sm cursor-pointer disabled:opacity-60';

export default function PdfToOfficeTool({ tool, initialFile, onClearInitialFile }: ToolComponentProps) {
  const target = TARGETS[tool.slug as keyof typeof TARGETS];
  const { setStatusText } = useToolShell();
  const [pageRange, setPageRange] = useState('');
  const [result, setResult] = useState<{ content: PdfContent; bytes: Uint8Array } | null>(null);

  const convert = async (doc: LoadedPdfDoc) => {
    setResult(null);
    const content = await readPdfContent(doc.bytes, pageRange);
    setResult({ content, bytes: await target.write(content) });
    setStatusText(`Converted ${content.pages.length} page(s) to ${target.label}`);
  };

  const source = usePdfBytesSource({ initialFile, onClearInitialFile, onLoaded: convert });
  const { doc } = source;

  const rerun = async () => {
    if (!doc) return;
    source.setLoading(true);
    source.setError(null);
    try {
      await convert(doc);
    } catch (err) {
      source.setError(err instanceof Error ? err.message : 'Conversion failed.');
    } finally {
      source.setLoading(false);
    }
  };

  const tables = result?.content.pages.flatMap((page) => page.blocks).filter((b) => b.kind === 'table').length ?? 0;

  return (
    <div className="max-w-5xl mx-auto space-y-4">
      <FromPdfToolbar
        doc={doc}
        loading={source.loading}
        error={source.error}
        onPickFile={(f) => void source.loadFile(f)}
        onLoadSample={() => void source.loadSample()}
        extraActions={
          doc &&
          result && (
            <button
              type="button"
              onClick={() => downloadPdfBytes(deriveOutputName(doc.fileName, 'converted', target.ext), result.bytes, target.mime)}
              className={`${BUTTON} bg-[var(--ink)] text-[var(--bg)]`}
              style={{ borderRadius: 'var(--radius-sm)' }}
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Download .{target.ext}</span>
            </button>
          )
        }
      />

      {!doc ? (
        <EmptyDropPrompt
          title={`Drop a PDF to convert it to ${target.label}`}
          subtitle={target.note}
          sampleLabel="Load Sample PDF"
          onPickFile={(f) => void source.loadFile(f)}
          onLoadSample={() => void source.loadSample()}
        />
      ) : (
        <>
          <div className="p-4 jk-surface flex flex-wrap items-end gap-3">
            <label className="space-y-1 text-xs font-bold flex-1 min-w-[140px]">
              <span className="block text-[11px] text-[var(--ink-muted)]">Pages (blank = all)</span>
              <input
                type="text"
                value={pageRange}
                onChange={(e) => setPageRange(e.target.value)}
                placeholder="e.g. 1-3"
                className="jk-input font-mono-jk text-xs"
              />
            </label>
            <button
              type="button"
              onClick={() => void rerun()}
              disabled={source.loading}
              className={`${BUTTON} bg-[var(--surface)]`}
              style={{ borderRadius: 'var(--radius-sm)' }}
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Convert Again</span>
            </button>
          </div>

          {result && (
            <div className="p-4 jk-surface space-y-3">
              <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--ink-muted)]">
                <span data-testid="pdf-office-stats" className="jk-pill bg-[var(--bg-subtle)] text-[var(--ink)]">
                  {result.content.pages.length} page(s) · {tables} table(s)
                </span>
                <span>{target.note}</span>
              </div>
              {tool.slug === 'pdf-to-markdown' ? (
                <textarea
                  readOnly
                  value={contentToMarkdown(result.content)}
                  rows={18}
                  aria-label="Generated Markdown"
                  className="jk-input font-mono-jk text-xs leading-relaxed"
                />
              ) : (
                <div
                  data-testid="pdf-office-preview"
                  className="max-h-[36rem] overflow-auto p-5 bg-white text-[#111111] border border-[var(--line)] rounded text-sm leading-relaxed space-y-6"
                >
                  {result.content.pages.map((page) => (
                    <section key={page.pageNumber} aria-label={`Page ${page.pageNumber}`} className="space-y-2">
                      {page.blocks.map((block, i) => (
                        <PreviewBlock key={i} block={block} />
                      ))}
                    </section>
                  ))}
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}

function PreviewBlock({ block }: { block: PdfContentBlock }) {
  if (block.kind === 'table') {
    return (
      <table className="border-collapse text-xs">
        <tbody>
          {block.rows.map((row, r) => (
            <tr key={r}>
              {row.map((text, c) => (
                <td key={c} className="border border-[#c8ccd4] px-2 py-1 align-top">
                  {text}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    );
  }
  if (block.kind === 'li') return <p className="ps-5">{block.marker ?? '•'} {block.text}</p>;
  if (block.kind === 'p') return <p>{block.text}</p>;
  const size = { h1: 'text-xl', h2: 'text-lg', h3: 'text-base' }[block.kind];
  return <p className={`${size} font-bold`}>{block.text}</p>;
}
