import type { CategoryId, CategoryMeta, ToolDefinition } from '../types/tool';
import { foldForSearch, getToolMeta } from '../i18n';

export const CATEGORY_METAS: readonly CategoryMeta[] = [
  { id: 'images', accent: '#5b7cfa', accentVar: 'var(--accent-blue)', order: 1 },
  { id: 'pdf', accent: '#ff6b5e', accentVar: 'var(--accent-coral)', order: 2 },
  { id: 'data', accent: '#b8f34a', accentVar: 'var(--accent-lime)', order: 3 },
  { id: 'developer', accent: '#c4b5fd', accentVar: 'var(--accent-lavender)', order: 4 },
  { id: 'text', accent: '#ffd84d', accentVar: 'var(--accent-yellow)', order: 5 },
  { id: 'files', accent: '#6ee7b7', accentVar: 'var(--accent-mint)', order: 6 },
  { id: 'utilities', accent: '#ffa94d', accentVar: 'var(--accent-orange)', order: 7 },
  { id: 'security', accent: '#6ee7b7', accentVar: 'var(--accent-mint)', order: 8 },
  { id: 'video', accent: '#f4b9cb', accentVar: 'var(--accent-pink)', order: 9 }
] as const;

const CATEGORY_MAP = new Map<CategoryId, CategoryMeta>(
  CATEGORY_METAS.map((meta) => [meta.id, meta])
);

const toolMap = new Map<string, ToolDefinition>();

export function getCategoryMeta(id: CategoryId): CategoryMeta {
  return CATEGORY_MAP.get(id) ?? CATEGORY_METAS[0];
}

export function registerToolBatch(tools: readonly ToolDefinition[]): void {
  for (const tool of tools) {
    toolMap.set(tool.slug, tool);
  }
}

// Auto-discover batch manifest modules (./*/batch-m*.ts) at startup without edit conflicts
const discoveredBatchModules = import.meta.glob<{
  default?: readonly ToolDefinition[];
  TOOLS?: readonly ToolDefinition[];
}>('./*/batch-m*.ts', { eager: true });

for (const mod of Object.values(discoveredBatchModules)) {
  const batch = mod.default ?? mod.TOOLS;
  if (Array.isArray(batch)) {
    registerToolBatch(batch);
  }
}

export function getAllTools(): ToolDefinition[] {
  return Array.from(toolMap.values());
}

export function getToolBySlug(slug: string): ToolDefinition | undefined {
  return toolMap.get(slug);
}

export function getToolsByCategory(category: CategoryId): ToolDefinition[] {
  const list: ToolDefinition[] = [];
  for (const tool of toolMap.values()) {
    if (tool.category === category || tool.secondaryCategories?.includes(category)) {
      list.push(tool);
    }
  }
  return list;
}

export function getRelatedTools(tool: ToolDefinition, limit = 6): ToolDefinition[] {
  const sameCategory = getToolsByCategory(tool.category).filter((t) => t.slug !== tool.slug);
  const featuredFirst = [
    ...sameCategory.filter((t) => t.featured),
    ...sameCategory.filter((t) => !t.featured)
  ];
  if (featuredFirst.length >= limit) {
    return featuredFirst.slice(0, limit);
  }
  const seen = new Set([tool.slug, ...featuredFirst.map((t) => t.slug)]);
  const extra = getAllTools().filter((t) => !seen.has(t.slug));
  return [...featuredFirst, ...extra].slice(0, limit);
}

const HOME_TOOLS = [
  'pdf-merge',
  'pdf-compress',
  'docx-to-pdf',
  'image-compress',
  'image-resize',
  'image-convert',
  'json-formatter',
  'csv-to-json',
  'diff-checker',
  'qr-generator',
  'password-generator',
  'encrypt-file'
];

export function getHomeTools(): ToolDefinition[] {
  return HOME_TOOLS.flatMap((slug) => getToolBySlug(slug) ?? []);
}

export function searchTools(query: string, limit = 40): ToolDefinition[] {
  const q = foldForSearch(query.trim());
  const all = getAllTools();
  if (!q) {
    const featured = all.filter((t) => t.featured);
    return (featured.length > 0 ? featured : all).slice(0, limit);
  }

  const extQuery = q.startsWith('.') ? q.slice(1) : q;
  const scored: Array<{ tool: ToolDefinition; score: number }> = [];

  for (const tool of all) {
    const meta = getToolMeta(tool.slug);
    const nameLower = foldForSearch(meta.name);
    const slugLower = tool.slug.toLowerCase();
    const keywordsLower = tool.keywords.map((k) => k.toLowerCase());
    const extsLower = (tool.accepts?.extensions ?? []).map((e) => e.replace(/^\./, '').toLowerCase());

    let score = 0;
    if (slugLower === q || nameLower === q) score += 100;
    else if (slugLower.startsWith(q) || nameLower.startsWith(q)) score += 60;
    else if (nameLower.includes(q) || slugLower.includes(q)) score += 35;

    if (foldForSearch(meta.aka).includes(q)) score += 35;
    if (tool.category.includes(q)) score += 20;
    if (foldForSearch(meta.shortDesc).includes(q)) score += 10;
    if (keywordsLower.some((k) => k === q)) score += 45;
    else if (keywordsLower.some((k) => k.includes(q))) score += 20;

    if (extsLower.some((e) => e === extQuery || e.includes(extQuery))) score += 50;

    if (score > 0) {
      scored.push({ tool, score });
    }
  }

  scored.sort((a, b) => b.score - a.score || a.tool.slug.localeCompare(b.tool.slug));
  return scored.slice(0, limit).map((item) => item.tool);
}

// Tool batch loaders (M3.1–M10.2 register into this registry via registerToolBatch)
export type BatchLoader = () => Promise<void>;
const batchLoaders: BatchLoader[] = [];

export function registerLazyBatchLoader(loader: BatchLoader): void {
  batchLoaders.push(loader);
}

let batchesLoaded = false;
export async function ensureAllBatchesRegistered(): Promise<void> {
  if (batchesLoaded) return;
  batchesLoaded = true;
  await Promise.all(batchLoaders.map((load) => load().catch(() => undefined)));
}
