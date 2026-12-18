import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import routes from '../../specs/routes.json';
import { SITES } from '../../src/tools/media/batch-m12-1';
import VideoDownloaderTool from '../../src/tools/media/batch-m12-1-ui';
import { getAllTools, getHomeTools, getToolBySlug, getToolsByCategory } from '../../src/tools/registry';
import { CATEGORY_IDS } from '../../src/utils/router';
import { matchToolsForFile } from '../../src/state/file-handoff';

const CATEGORIES = ['images', 'pdf', 'data', 'developer', 'text', 'files', 'utilities', 'security', 'video'];

describe('Bufuverter catalog', () => {
  it('offers exactly the nine chosen categories', () => {
    expect([...CATEGORY_IDS]).toEqual(CATEGORIES);
  });

  it('registers every routed tool, and only those, inside the chosen categories', () => {
    const routed = routes.filter((r) => r.startsWith('/tools/')).map((r) => r.slice('/tools/'.length, -1));
    expect(getAllTools().map((t) => t.slug).sort()).toEqual([...routed].sort());
    expect(routed).toHaveLength(494);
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
    expect(getHomeTools()).toHaveLength(12);
  });

  it('defines all 21 video downloader sites once and renders site-appropriate copy', () => {
    expect(SITES).toHaveLength(21);
    const sc = getToolBySlug('soundcloud-downloader');
    const yt = getToolBySlug('youtube-video-downloader');
    expect(sc).toBeDefined();
    expect(yt).toBeDefined();

    const scHtml = renderToStaticMarkup(createElement(VideoDownloaderTool, { tool: sc! }));
    expect(scHtml).toContain(
      'The link goes to this app&#x27;s server, which fetches the track from SoundCloud. Up to 2 hours; no live streams, playlists or tracks that need a login. Only download tracks you have the right to save.'
    );
    expect(scHtml).not.toContain('1080p');
    expect(scHtml).not.toContain('Download MP4');

    const ytHtml = renderToStaticMarkup(createElement(VideoDownloaderTool, { tool: yt! }));
    expect(ytHtml).toContain('fetches it from YouTube. Up to 1080p and 2 hours');
    expect(ytHtml).toContain('Only download videos you have the right to save.');

    expect(() =>
      renderToStaticMarkup(createElement(VideoDownloaderTool, { tool: { ...yt!, slug: 'unknown-site' } }))
    ).toThrow();
  });
});
