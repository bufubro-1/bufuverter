import type { ToolDefinition } from '../../types/tool';

const shared = {
  category: 'pdf',
  milestone: 'M9.6',
  accepts: { extensions: ['.pdf'], kinds: ['pdf'], mimes: ['application/pdf'] },
  load: () => import('./PdfToOfficeTool')
} satisfies Partial<ToolDefinition>;

const TOOLS: readonly ToolDefinition[] = [
  { ...shared, slug: 'pdf-to-word', keywords: ['pdf', 'word', 'docx', 'doc', 'editable', 'convert'], featured: true },
  { ...shared, slug: 'pdf-to-excel', keywords: ['pdf', 'excel', 'xlsx', 'spreadsheet', 'table', 'convert'], featured: true },
  { ...shared, slug: 'pdf-to-markdown', keywords: ['pdf', 'markdown', 'md', 'text', 'convert'] }
];

export default TOOLS;
