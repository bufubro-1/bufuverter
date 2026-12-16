import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  SUPPORTED_LOCALES,
  getToolMeta,
  translate
} from '../../src/i18n';
import {
  buildRoutePath,
  parseRoutePath
} from '../../src/utils/router';
import { getSavedLocale, setSavedLocale } from '../../src/state/preferences';
import { searchTools } from '../../src/tools/registry';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '../..');
const localesDir = path.join(rootDir, 'src', 'i18n', 'locales');
const toolsI18nDir = path.join(rootDir, 'src', 'i18n', 'tools');

function loadCanonicalEnglish(): Record<string, unknown> {
  const enBase = JSON.parse(fs.readFileSync(path.join(localesDir, 'en.json'), 'utf8')) as Record<
    string,
    unknown
  >;
  const mergedTools: Record<string, unknown> = {
    ...((enBase.tools as Record<string, unknown>) || {})
  };
  for (const file of fs.readdirSync(toolsI18nDir).sort()) {
    if (!file.endsWith('.json')) continue;
    const chunk = JSON.parse(fs.readFileSync(path.join(toolsI18nDir, file), 'utf8')) as Record<
      string,
      unknown
    >;
    Object.assign(mergedTools, chunk);
  }
  return { ...enBase, tools: mergedTools };
}

function collectLeafEntries(
  node: unknown,
  prefix = ''
): Array<{ key: string; value: string }> {
  if (typeof node === 'string') {
    return [{ key: prefix, value: node }];
  }
  if (Array.isArray(node)) {
    return node.flatMap((item, idx) => collectLeafEntries(item, `${prefix}[${idx}]`));
  }
  if (node && typeof node === 'object') {
    return Object.keys(node as Record<string, unknown>)
      .sort()
      .flatMap((k) =>
        collectLeafEntries(
          (node as Record<string, unknown>)[k],
          prefix ? `${prefix}.${k}` : k
        )
      );
  }
  return [];
}

function extractPlaceholders(str: string): string[] {
  return [...str.matchAll(/\{([a-zA-Z0-9_]+)\}/g)].map((m) => m[1]).sort();
}

describe('i18n runtime and locale completeness', () => {
  it('offers Turkish (default) and English', () => {
    expect(SUPPORTED_LOCALES.map((l) => l.code)).toEqual(['tr', 'en']);
    localStorage.clear();
    document.documentElement.lang = '';
    expect(getSavedLocale()).toBe('tr');
  });

  it('serves Turkish at the root and English under /en/', () => {
    expect(parseRoutePath('/')).toEqual({ kind: 'home', locale: 'tr' });
    expect(parseRoutePath('/pdf/')).toEqual({ kind: 'category', category: 'pdf', locale: 'tr' });
    expect(parseRoutePath('/en/tools/word-counter/')).toEqual({
      kind: 'tool',
      slug: 'word-counter',
      locale: 'en'
    });
    expect(buildRoutePath('/en/tools/word-counter/', 'tr')).toBe('/tools/word-counter/');
    expect(buildRoutePath('/tools/word-counter/', 'en')).toBe('/en/tools/word-counter/');
  });

  it('translates UI strings and descriptions but keeps tool and category names in English', () => {
    expect(translate('tr', 'nav.home')).toBe('Ana sayfa');
    expect(translate('en', 'nav.home')).toBe('Home');
    expect(translate('tr', 'pages.category.toolsCount', { count: 42 })).toBe('42 araç');
    expect(getToolMeta('pdf-merge', 'tr').name).toBe('Merge PDF Files');
    expect(getToolMeta('pdf-merge', 'en').name).toBe('Merge PDF Files');
    expect(getToolMeta('pdf-merge', 'tr').shortDesc).toMatch(/PDF'i/);
    expect(translate('tr', 'categories.security.name')).toBe('Security');
  });

  it('finds tools by a Turkish search term regardless of case and diacritics', () => {
    setSavedLocale('tr');
    for (const q of ['birleştirme', 'BİRLEŞTİRME', 'birlestirme', 'BIRLESTIRME']) {
      expect(searchTools(q).map((t) => t.slug), q).toContain('pdf-merge');
    }
    expect(searchTools('merge').map((t) => t.slug)).toContain('pdf-merge');
  });

  it('ensures all existing locale JSONs in src/i18n/locales/*.json match en.json + src/i18n/tools/*.json keys', () => {
    const canonicalEn = loadCanonicalEnglish();
    const expectedEntries = collectLeafEntries(canonicalEn);
    // Turkish entries carry a search-only `aka` in place of the English name.
    const expectedKeys = expectedEntries
      .map((e) => e.key.replace(/^(tools\..+)\.name$/, '$1.aka'))
      .sort();
    const expectedPlaceholders = new Map(
      expectedEntries.map((e) => [e.key, extractPlaceholders(e.value)])
    );

    const localeFiles = fs
      .readdirSync(localesDir)
      .filter((f) => f.endsWith('.json') && f !== 'en.json')
      .sort();

    expect(localeFiles.length).toBeGreaterThan(0);

    for (const file of localeFiles) {
      const data = JSON.parse(fs.readFileSync(path.join(localesDir, file), 'utf8')) as unknown;
      const actualEntries = collectLeafEntries(data);
      const actualKeys = actualEntries.map((e) => e.key).sort();

      expect(actualKeys, `${file} key set mismatch`).toEqual(expectedKeys);

      for (const entry of actualEntries) {
        expect(entry.value.trim().length, `${file}:${entry.key} empty`).toBeGreaterThan(0);
        const expVars = expectedPlaceholders.get(entry.key) ?? [];
        const actVars = extractPlaceholders(entry.value);
        expect(actVars, `${file}:${entry.key} placeholder mismatch`).toEqual(expVars);
      }
    }
  });
});
