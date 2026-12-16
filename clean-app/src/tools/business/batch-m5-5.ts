import type { ToolDefinition } from '../../types/tool';

const loadUi = () => import('./batch-m5-5-ui');

const TOOLS: readonly ToolDefinition[] = [
  {
    slug: 'freelance-rate-calculator',
    category: 'utilities',
    milestone: 'M5.5',
    accepts: { extensions: ['.txt'], kinds: ['text'], mimes: ['text/plain'] },
    keywords: ['freelance', 'hourly rate', 'day rate', 'consultant', 'retainer', 'billable hours'],
    load: loadUi
  },
  {
    slug: 'roi-calculator',
    category: 'utilities',
    milestone: 'M5.5',
    accepts: { extensions: ['.txt'], kinds: ['text'], mimes: ['text/plain'] },
    keywords: ['roi', 'return on investment', 'annualized roi', 'payback', 'net gain'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'salary-calculator',
    category: 'utilities',
    milestone: 'M5.5',
    accepts: { extensions: ['.txt'], kinds: ['text'], mimes: ['text/plain'] },
    keywords: ['salary', 'hourly to annual', 'paycheck', 'biweekly', 'monthly', 'take home pay'],
    featured: true,
    load: loadUi
  }
];

export default TOOLS;
