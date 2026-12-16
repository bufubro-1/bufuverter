import { useCallback, useEffect, useRef, useState, type PointerEvent } from 'react';
import { Camera, ChevronDown, ChevronUp, FileText, ImagePlus, Trash2 } from 'lucide-react';
import { useToolShell } from '../../components/shell/ToolShell';
import { applyGrayscale, applyThreshold } from '../../engines/image-filters';
import { convertImagesToPdf, type ImagePdfInput } from '../../engines/pdf-convert';
import { flattenPerspective, type Corners } from '../../engines/scan-perspective';
import type { ToolComponentProps } from '../../types/tool';
import { decodeImageFile, encodePixelBufferToBlob } from '../images/m8-2-shared';
import {
  ErrorAlertBanner,
  PdfOutputSection,
  buildPreviewFromPdfBytes,
  revokeThumbs,
  type BuiltPdfPreview
} from './m9-2-shared';

const CORNER_NAMES = ['Top left', 'Top right', 'Bottom right', 'Bottom left'];
const FULL_FRAME: Corners = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }];
const ARROWS: Record<string, [number, number]> = {
  ArrowLeft: [-0.01, 0], ArrowRight: [0.01, 0], ArrowUp: [0, -0.01], ArrowDown: [0, 0.01]
};
const LOOKS = ['Color', 'Gray', 'Black & white'] as const;
type Look = (typeof LOOKS)[number];

interface ScanPage {
  file: File;
  url: string;
  corners: Corners;
}

const clamp01 = (value: number) => Math.max(0, Math.min(1, value));

async function scanPage(page: ScanPage, look: Look): Promise<ImagePdfInput> {
  let pixels = flattenPerspective(await decodeImageFile(page.file), page.corners);
  if (look === 'Gray') pixels = applyGrayscale(pixels);
  // Well below the usual 128, so camera noise on plain paper stays white.
  if (look === 'Black & white') pixels = applyThreshold(pixels, 90, 'adaptive').buffer;
  const format = look === 'Black & white' ? 'png' : 'jpeg';
  const blob = await encodePixelBufferToBlob(pixels, format, 0.85);
  return { name: page.file.name, bytes: new Uint8Array(await blob.arrayBuffer()), mime: blob.type };
}

export default function PdfScanTool({ initialFile, onClearInitialFile }: ToolComponentProps) {
  const { setStatusText } = useToolShell();
  const cameraRef = useRef<HTMLInputElement>(null);
  const filesRef = useRef<HTMLInputElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const handledInitialRef = useRef<File | null>(null);
  const [pages, setPages] = useState<ScanPage[]>([]);
  const [selectedUrl, setSelectedUrl] = useState<string | null>(null);
  const [look, setLook] = useState<Look>('Color');
  const [progress, setProgress] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<BuiltPdfPreview | null>(null);
  const pagesRef = useRef(pages);
  pagesRef.current = pages;
  const selected = pages.find((page) => page.url === selectedUrl) ?? pages[0];

  useEffect(() => () => pagesRef.current.forEach((page) => URL.revokeObjectURL(page.url)), []);
  useEffect(() => () => revokeThumbs(preview?.thumbs ?? []), [preview]);
  useEffect(() => setPreview(null), [pages, look]);

  const addFiles = useCallback((files: File[]) => {
    const added = files.map((file) => ({ file, url: URL.createObjectURL(file), corners: FULL_FRAME }));
    setPages((prev) => [...prev, ...added]);
    if (added.length) setSelectedUrl(added[0].url);
    setError(null);
  }, []);

  useEffect(() => {
    if (!initialFile || initialFile === handledInitialRef.current) return;
    handledInitialRef.current = initialFile;
    addFiles([initialFile]);
    onClearInitialFile?.();
  }, [initialFile, addFiles, onClearInitialFile]);

  const movePage = (index: number, by: -1 | 1) =>
    setPages((prev) => {
      const next = [...prev];
      [next[index], next[index + by]] = [next[index + by], next[index]];
      return next;
    });

  const removePage = (page: ScanPage) => {
    URL.revokeObjectURL(page.url);
    setPages((prev) => prev.filter((p) => p !== page));
  };

  const setCorner = (index: number, x: number, y: number) =>
    setPages((prev) =>
      prev.map((page) =>
        page.url !== selected?.url
          ? page
          : { ...page, corners: page.corners.map((c, i) => (i === index ? { x: clamp01(x), y: clamp01(y) } : c)) as Corners }
      )
    );

  const dragCorner = (index: number, e: PointerEvent<HTMLButtonElement>) => {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const box = stageRef.current!.getBoundingClientRect();
    setCorner(index, (e.clientX - box.left) / box.width, (e.clientY - box.top) / box.height);
  };

  const build = async () => {
    setError(null);
    let current = '';
    try {
      const images: ImagePdfInput[] = [];
      for (const [i, page] of pages.entries()) {
        current = `Page ${i + 1} (${page.file.name}): `;
        setProgress(`Page ${i + 1} of ${pages.length}…`);
        images.push(await scanPage(page, look));
      }
      current = '';
      const { pdfBytes, pageCount } = await convertImagesToPdf(images, { pageSize: 'a4', orientation: 'auto', marginPt: 0 });
      setPreview(await buildPreviewFromPdfBytes('scan.pdf', pdfBytes, pageCount, look));
      setStatusText(`Built a ${pageCount}-page PDF`);
    } catch (err) {
      setError(current + (err instanceof Error ? err.message : 'Unable to build the PDF.'));
    } finally {
      setProgress(null);
    }
  };

  const picker = (ref: typeof filesRef, label: string, props: { multiple?: boolean; capture?: 'environment' }) => (
    <input
      ref={ref}
      type="file"
      accept="image/*"
      aria-label={label}
      className="sr-only"
      {...props}
      onChange={(e) => {
        addFiles(Array.from(e.target.files ?? []));
        e.target.value = '';
      }}
    />
  );
  const button = 'inline-flex items-center gap-1.5 px-3 py-2 text-xs font-extrabold bg-[var(--surface)] jk-tactile-sm cursor-pointer disabled:opacity-50';
  const iconButton = 'p-2 cursor-pointer disabled:opacity-30';
  const radius = { borderRadius: 'var(--radius-sm)' };

  return (
    <fieldset disabled={progress !== null} className="max-w-5xl mx-auto space-y-4 min-w-0">
      {picker(cameraRef, 'Take a photo of a page', { capture: 'environment' })}
      {picker(filesRef, 'Choose page images', { multiple: true })}

      <div className="p-4 jk-surface flex flex-wrap items-center gap-2.5">
        <button type="button" onClick={() => cameraRef.current?.click()} className={button} style={radius}>
          <Camera className="w-4 h-4" aria-hidden="true" /> Take Photo
        </button>
        <button type="button" onClick={() => filesRef.current?.click()} className={button} style={radius}>
          <ImagePlus className="w-4 h-4" aria-hidden="true" /> Choose Images
        </button>
        {selected && (
          <>
            <div className="flex flex-wrap gap-1" role="group" aria-label="Page look">
              {LOOKS.map((option) => (
                <button
                  key={option}
                  type="button"
                  aria-pressed={look === option}
                  onClick={() => setLook(option)}
                  className={`px-2.5 py-2 text-xs font-bold border border-[var(--line)] rounded cursor-pointer ${look === option ? 'bg-[var(--accent-yellow)] text-[#111111]' : 'bg-[var(--bg-subtle)]'}`}
                >
                  {option}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => void build()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-extrabold bg-[var(--ink)] text-[var(--bg)] jk-tactile-sm cursor-pointer disabled:opacity-50 sm:ml-auto"
              style={radius}
            >
              <FileText className="w-4 h-4" aria-hidden="true" /> {progress ?? 'Build PDF'}
            </button>
          </>
        )}
      </div>

      <ErrorAlertBanner error={error} />

      {!selected ? (
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            addFiles(Array.from(e.dataTransfer.files).filter((file) => file.type.startsWith('image/')));
          }}
          className="p-8 text-center bg-[var(--bg-subtle)] jk-surface text-sm font-extrabold"
        >
          Photograph your pages, or drop their pictures here
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_260px] gap-4 items-start">
          <div className="p-3 jk-surface space-y-2 min-w-0">
            <p className="text-xs">Drag the corners onto the corners of the paper. The arrow keys move them too.</p>
            <div className="p-6 flex justify-center">
              <div ref={stageRef} className="relative select-none">
                <img src={selected.url} alt={selected.file.name} draggable={false} className="block max-h-[70vh] max-w-full" />
                <svg viewBox="0 0 1 1" preserveAspectRatio="none" className="absolute inset-0 w-full h-full" aria-hidden="true">
                  <polygon
                    points={selected.corners.map((c) => `${c.x},${c.y}`).join(' ')}
                    fill="rgba(29,78,216,0.15)"
                    stroke="#1d4ed8"
                    strokeWidth={2}
                    vectorEffect="non-scaling-stroke"
                  />
                </svg>
                {selected.corners.map((corner, i) => (
                  <button
                    key={CORNER_NAMES[i]}
                    type="button"
                    aria-label={`${CORNER_NAMES[i]} corner`}
                    onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
                    onPointerMove={(e) => dragCorner(i, e)}
                    onKeyDown={(e) => {
                      const step = ARROWS[e.key];
                      if (!step) return;
                      e.preventDefault();
                      setCorner(i, corner.x + step[0], corner.y + step[1]);
                    }}
                    className="absolute w-11 h-11 -translate-x-1/2 -translate-y-1/2 flex items-center justify-center rounded-full cursor-grab touch-none"
                    style={{ left: `${corner.x * 100}%`, top: `${corner.y * 100}%` }}
                  >
                    <span className="w-5 h-5 rounded-full bg-white border-4 border-[#1d4ed8]" />
                  </button>
                ))}
              </div>
            </div>
          </div>

          <ol className="space-y-2" aria-label="Pages">
            {pages.map((page, i) => (
              <li key={page.url} className={`p-2 jk-surface flex items-center gap-1 ${page === selected ? 'outline-2 outline-[#1d4ed8]' : ''}`}>
                <button
                  type="button"
                  aria-label={`Edit page ${i + 1}`}
                  aria-current={page === selected}
                  onClick={() => setSelectedUrl(page.url)}
                  className="flex items-center gap-2 flex-1 min-w-0 cursor-pointer text-left text-xs font-bold"
                >
                  <img src={page.url} alt="" className="w-10 h-12 object-cover shrink-0" />
                  <span className="truncate" title={page.file.name}>{i + 1}. {page.file.name}</span>
                </button>
                <button type="button" aria-label={`Move page ${i + 1} up`} disabled={i === 0} onClick={() => movePage(i, -1)} className={iconButton}>
                  <ChevronUp className="w-4 h-4" aria-hidden="true" />
                </button>
                <button type="button" aria-label={`Move page ${i + 1} down`} disabled={i === pages.length - 1} onClick={() => movePage(i, 1)} className={iconButton}>
                  <ChevronDown className="w-4 h-4" aria-hidden="true" />
                </button>
                <button type="button" aria-label={`Remove page ${i + 1}`} onClick={() => removePage(page)} className={iconButton}>
                  <Trash2 className="w-4 h-4" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ol>
        </div>
      )}

      <PdfOutputSection preview={preview} />
    </fieldset>
  );
}
