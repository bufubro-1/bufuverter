import { describe, expect, it } from 'vitest';
import routes from '../../specs/routes.json';
import { getFeaturedTools, getAllTools, getToolBySlug, getToolsByCategory } from '../../src/tools/registry';
import { CATEGORY_IDS } from '../../src/utils/router';
import { matchToolsForFile } from '../../src/state/file-handoff';

const CATEGORIES = ['images', 'pdf', 'data', 'developer', 'text', 'files', 'utilities', 'security'];

describe('Bufuverter catalog', () => {
  it('offers exactly the eight chosen categories', () => {
    expect([...CATEGORY_IDS]).toEqual(CATEGORIES);
  });

  it('registers every routed tool, and only those, inside the chosen categories', () => {
    const routed = routes.filter((r) => r.startsWith('/tools/')).map((r) => r.slice('/tools/'.length, -1));
    expect(getAllTools().map((t) => t.slug).sort()).toEqual([...routed].sort());
    expect(routed).toHaveLength(458);
    for (const tool of getAllTools()) {
      for (const cat of [tool.category, ...(tool.secondaryCategories ?? [])]) {
        expect(CATEGORIES, tool.slug).toContain(cat);
      }
    }
  });

  it('keeps tools jellykit.dev lists in a chosen category even when ToolBox filed them under a dropped one', () => {
    expect(getToolsByCategory('images').map((t) => t.slug)).toContain('svg-to-png');
    expect(getToolsByCategory('developer').map((t) => t.slug)).toContain('color-tools');
    expect(getToolsByCategory('utilities').map((t) => t.slug)).toContain('metronome');
  });

  it('drops LaTeX and tools from unchosen categories', () => {
    for (const slug of ['latex-editor', 'invoice-generator', 'audio-trimmer', 'instagram-post-image']) {
      expect(getToolBySlug(slug), slug).toBeUndefined();
    }
  });

  it('never suggests a removed tool for a dropped file', () => {
    for (const kind of ['latex', 'mp3', 'mp4', 'svg', 'pdf', 'json', 'binary'] as const) {
      const detected = { kind, mime: '', extension: kind, confidence: 'magic', label: kind, isText: false } as const;
      for (const s of matchToolsForFile(detected, getAllTools())) {
        expect(getToolBySlug(s.slug), `${kind} -> ${s.slug}`).toBeDefined();
      }
    }
    expect(getFeaturedTools(8)).toHaveLength(8);
  });
});
