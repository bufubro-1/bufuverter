import { useCallback } from 'react';
import enDict from './locales/en.json';
import trDict from './locales/tr.json';
import type { LocaleCode } from '../types/tool';
import { usePreferences } from '../state/preferences';
import { DEFAULT_LOCALE, isValidLocale } from '../utils/router';

export interface LocaleInfo {
  code: LocaleCode;
  nativeName: string;
}

export const SUPPORTED_LOCALES: readonly LocaleInfo[] = [
  { code: 'tr', nativeName: 'Türkçe' },
  { code: 'en', nativeName: 'English' }
];

// Tool names stay English; `aka` is the Turkish name, used only for search.
export type LocaleDict = typeof enDict & {
  tools: Record<string, { aka?: string; shortDesc?: string }>;
};

const DICTS: Record<LocaleCode, LocaleDict> = { tr: trDict, en: enDict };

// Auto-discover per-batch English tool metadata (./tools/*.json) without edit conflicts
const discoveredToolLocaleModules = import.meta.glob<{
  default: Record<string, { name: string; shortDesc: string }>;
}>('./tools/*.json', { eager: true });

const mergedEnglishTools: Record<string, { name: string; shortDesc?: string }> = {};

for (const mod of Object.values(discoveredToolLocaleModules)) {
  if (mod?.default && typeof mod.default === 'object') {
    Object.assign(mergedEnglishTools, mod.default);
  }
}

export function getLocale(): LocaleCode {
  if (typeof document !== 'undefined' && isValidLocale(document.documentElement.lang)) {
    return document.documentElement.lang;
  }
  return DEFAULT_LOCALE;
}

export function titleCaseSlug(slug: string): string {
  return slug
    .split('-')
    .filter(Boolean)
    .map((word) => {
      if (/^(pdf|csv|tsv|json|yaml|xml|html|css|js|sql|svg|png|jpg|webp|avif|gif|ico|bmp|url|jwt|ip|ipv6|cidr|utm|http|api|totp|rsa|ssh|qr|ean|upc|dpi|bmi|roi|roas|cpc|cpm|ctr|emi|cagr|sip|vat|exif|mp3|wav)$/i.test(word)) {
        return word.toUpperCase();
      }
      return word.charAt(0).toUpperCase() + word.slice(1);
    })
    .join(' ');
}

function getNested(obj: unknown, keyPath: string): unknown {
  if (!obj || typeof obj !== 'object') return undefined;
  const parts = keyPath.split('.');
  let curr: unknown = obj;
  for (const part of parts) {
    if (!curr || typeof curr !== 'object' || !(part in curr)) return undefined;
    curr = (curr as Record<string, unknown>)[part];
  }
  return curr;
}

export function translate(
  locale: LocaleCode,
  key: string,
  vars?: Record<string, string | number>
): string {
  const raw = getNested(DICTS[locale], key) ?? getNested(enDict, key) ?? key;

  if (typeof raw !== 'string') return key;
  if (!vars) return raw;

  return raw.replace(/\{(\w+)\}/g, (_, k: string) =>
    vars[k] !== undefined ? String(vars[k]) : `{${k}}`
  );
}

export function getToolMeta(
  slug: string,
  locale: LocaleCode = getLocale()
): { name: string; shortDesc: string; aka: string } {
  const localizedEntry = DICTS[locale].tools[slug];
  const fallbackEntry = mergedEnglishTools[slug];
  const name = fallbackEntry?.name || titleCaseSlug(slug);
  const shortDesc =
    localizedEntry?.shortDesc ||
    fallbackEntry?.shortDesc ||
    `Run ${name} locally in your browser with zero uploads.`;
  return { name, shortDesc, aka: localizedEntry?.aka ?? '' };
}

// Case- and diacritic-insensitive, so BIRLESTIRME, birleştirme and BİRLEŞTİRME all match.
export function foldForSearch(text: string): string {
  return text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/ı/g, 'i');
}

export function useT() {
  const { locale } = usePreferences();

  const t = useCallback(
    (key: string, vars?: Record<string, string | number>) => translate(locale, key, vars),
    [locale]
  );

  const toolMeta = useCallback(
    (slug: string) => getToolMeta(slug, locale),
    [locale]
  );

  return {
    t,
    locale,
    toolMeta
  };
}
