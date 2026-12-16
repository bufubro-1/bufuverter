import type { ToolDefinition } from '../../types/tool';

const TOOLS: readonly ToolDefinition[] = [
  {
    slug: 'pdf-fill-form',
    category: 'pdf',
    milestone: 'M9.7',
    keywords: ['form', 'fill', 'acroform', 'checkbox', 'sign'],
    accepts: { extensions: ['.pdf'], kinds: ['pdf'], mimes: ['application/pdf'] },
    load: () => import('./PdfFillFormTool')
  }
];

export default TOOLS;
