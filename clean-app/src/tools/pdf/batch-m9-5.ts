import type { ToolDefinition } from '../../types/tool';

const load = () => import('./SpreadsheetToPdfTool');

const TOOLS: readonly ToolDefinition[] = [
  {
    slug: 'xlsx-to-pdf',
    category: 'pdf',
    milestone: 'M9.5',
    accepts: {
      extensions: ['.xlsx', '.csv'],
      mimes: ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet']
    },
    keywords: ['excel', 'spreadsheet', 'xlsx', 'csv', 'pdf'],
    load
  },
  {
    slug: 'excel-to-pdf',
    category: 'pdf',
    milestone: 'M9.5',
    accepts: {
      extensions: ['.xlsx'],
      mimes: ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet']
    },
    keywords: ['excel', 'xlsx', 'xls', 'spreadsheet', 'pdf', 'excel to pdf', 'xlsx to pdf', 'xls to pdf'],
    load
  },
  {
    slug: 'csv-to-pdf',
    category: 'pdf',
    milestone: 'M9.5',
    accepts: {
      extensions: ['.csv'],
      kinds: ['csv'],
      mimes: ['text/csv']
    },
    keywords: ['csv', 'table', 'spreadsheet', 'pdf', 'csv to pdf', 'csv pdf'],
    load
  }
];

export default TOOLS;
