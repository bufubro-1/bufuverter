import type { CategoryId, LocaleCode, ParsedRoute } from '../types/tool';

// Turkish lives at the URL root, English under /en/.
export const DEFAULT_LOCALE: LocaleCode = 'tr';
export const ALL_LOCALE_CODES: readonly LocaleCode[] = ['tr', 'en'];

export const CATEGORY_IDS: readonly CategoryId[] = [
  'images',
  'pdf',
  'data',
  'developer',
  'text',
  'files',
  'utilities',
  'security',
  'video'
] as const;

const CATEGORY_SET = new Set<string>(CATEGORY_IDS);
const PREFIXED_LOCALES = new Set<string>(ALL_LOCALE_CODES.filter((code) => code !== DEFAULT_LOCALE));

export function isValidLocale(code: string | null | undefined): code is LocaleCode {
  return ALL_LOCALE_CODES.includes(code as LocaleCode);
}

export function normalizePathname(raw: string): string {
  const withoutHash = raw.split('#')[0] || '/';
  const withoutQuery = withoutHash.split('?')[0] || '/';
  const ensuredLeading = withoutQuery.startsWith('/') ? withoutQuery : `/${withoutQuery}`;
  const collapsed = ensuredLeading.replace(/\/{2,}/g, '/');
  if (collapsed === '/') return '/';
  return collapsed.endsWith('/') ? collapsed : `${collapsed}/`;
}

export function parseRoutePath(rawPath: string, fallbackLocale: LocaleCode = DEFAULT_LOCALE): ParsedRoute {
  const normalized = normalizePathname(rawPath);
  const segments = normalized.split('/').filter(Boolean);

  let locale: LocaleCode = fallbackLocale;
  let rest = segments;

  if (segments.length > 0 && PREFIXED_LOCALES.has(segments[0])) {
    locale = segments[0] as LocaleCode;
    rest = segments.slice(1);
  }

  if (rest.length === 0) {
    return { kind: 'home', locale };
  }

  if (rest.length === 1) {
    const seg = rest[0];
    if (CATEGORY_SET.has(seg)) {
      return { kind: 'category', category: seg as CategoryId, locale };
    }
    if (seg === 'recent') return { kind: 'recent', locale };
    if (seg === 'favorites') return { kind: 'favorites', locale };
    if (seg === 'about') return { kind: 'about', locale };
    if (seg === 'privacy') return { kind: 'privacy', locale };
    if (seg === 'settings') return { kind: 'settings', locale };
  }

  if (rest.length === 2 && rest[0] === 'tools' && rest[1]) {
    return { kind: 'tool', slug: rest[1], locale };
  }

  return { kind: 'not-found', path: normalized, locale };
}

export function stripLocalePrefix(rawPath: string): string {
  const normalized = normalizePathname(rawPath);
  const segments = normalized.split('/').filter(Boolean);
  if (segments.length > 0 && PREFIXED_LOCALES.has(segments[0])) {
    const rest = segments.slice(1);
    return rest.length === 0 ? '/' : `/${rest.join('/')}/`;
  }
  return normalized;
}

export function buildRoutePath(canonicalRoute: string, locale: LocaleCode): string {
  const clean = normalizePathname(stripLocalePrefix(canonicalRoute));
  if (locale === DEFAULT_LOCALE) {
    return clean;
  }
  return clean === '/' ? `/${locale}/` : `/${locale}${clean}`;
}
