import type { ToolDefinition } from '../../types/tool';

const TOOLS: readonly ToolDefinition[] = [
  {
    slug: 'pdf-fill-form',
    category: 'pdf',
    milestone: 'M9.7',
    keywords: ['form', 'fill', 'acroform', 'checkbox', 'sign'],
    accepts: { extensions: ['.pdf'], kinds: ['pdf'], mimes: ['application/pdf'] },
    load: () => import('./PdfFillFormTool')
  },
  {
    slug: 'pdf-scan',
    category: 'pdf',
    secondaryCategories: ['images'],
    milestone: 'M9.7',
    keywords: ['scan', 'camera', 'photo', 'document', 'perspective'],
    accepts: { extensions: ['.jpg', '.jpeg', '.png', '.webp'], kinds: ['jpeg', 'png', 'webp'], mimes: ['image/jpeg', 'image/png', 'image/webp'], multiple: true },
    load: () => import('./PdfScanTool')
  }
];

export default TOOLS;
