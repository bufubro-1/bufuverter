import type { ToolComponentProps } from '../../types/tool';
import {
  PdfExtractImagesTool,
  PdfRenderImagesTool,
  PdfToHtmlTool,
  PdfToTextTool
} from './m9-2-from-pdf';
import {
  DocxToPdfTool,
  ImagesToPdfTool,
  MarkupTextToPdfTool,
  PptxToPdfTool
} from './m9-2-to-pdf';
import type { ImageToPdfSlug } from './m9-2-to-pdf';

export default function BatchM92Ui({
  tool,
  initialFile,
  onClearInitialFile
}: ToolComponentProps) {
  switch (tool.slug) {
    case 'pdf-to-images':
      return (
        <PdfRenderImagesTool
          mode="images"
          initialFile={initialFile}
          onClearInitialFile={onClearInitialFile}
        />
      );
    case 'pdf-to-png':
      return (
        <PdfRenderImagesTool
          mode="png"
          initialFile={initialFile}
          onClearInitialFile={onClearInitialFile}
        />
      );
    case 'pdf-to-jpg':
      return (
        <PdfRenderImagesTool
          mode="jpg"
          initialFile={initialFile}
          onClearInitialFile={onClearInitialFile}
        />
      );
    case 'pdf-to-webp':
      return (
        <PdfRenderImagesTool
          mode="webp"
          initialFile={initialFile}
          onClearInitialFile={onClearInitialFile}
        />
      );
    case 'pdf-screenshot':
      return (
        <PdfRenderImagesTool
          mode="screenshot"
          initialFile={initialFile}
          onClearInitialFile={onClearInitialFile}
        />
      );
    case 'pdf-images':
      return (
        <PdfExtractImagesTool
          initialFile={initialFile}
          onClearInitialFile={onClearInitialFile}
        />
      );
    case 'pdf-to-text':
      return (
        <PdfToTextTool
          initialFile={initialFile}
          onClearInitialFile={onClearInitialFile}
        />
      );
    case 'pdf-to-html':
      return (
        <PdfToHtmlTool
          initialFile={initialFile}
          onClearInitialFile={onClearInitialFile}
        />
      );
    case 'jpg-to-pdf':
    case 'png-to-pdf':
    case 'webp-to-pdf':
    case 'gif-to-pdf':
    case 'bmp-to-pdf':
    case 'avif-to-pdf':
    case 'svg-to-pdf':
      return (
        <ImagesToPdfTool
          slug={tool.slug as ImageToPdfSlug}
          initialFile={initialFile}
          onClearInitialFile={onClearInitialFile}
        />
      );
    case 'text-to-pdf':
      return (
        <MarkupTextToPdfTool
          mode="text"
          initialFile={initialFile}
          onClearInitialFile={onClearInitialFile}
        />
      );
    case 'markdown-to-pdf':
      return (
        <MarkupTextToPdfTool
          mode="markdown"
          initialFile={initialFile}
          onClearInitialFile={onClearInitialFile}
        />
      );
    case 'html-to-pdf':
      return (
        <MarkupTextToPdfTool
          mode="html"
          initialFile={initialFile}
          onClearInitialFile={onClearInitialFile}
        />
      );
    case 'word-to-pdf':
    case 'docx-to-pdf':
      return (
        <DocxToPdfTool
          initialFile={initialFile}
          onClearInitialFile={onClearInitialFile}
        />
      );
    case 'powerpoint-to-pdf':
    case 'pptx-to-pdf':
      return (
        <PptxToPdfTool
          initialFile={initialFile}
          onClearInitialFile={onClearInitialFile}
        />
      );
    default:
      return (
        <PdfRenderImagesTool
          mode="images"
          initialFile={initialFile}
          onClearInitialFile={onClearInitialFile}
        />
      );
  }
}
