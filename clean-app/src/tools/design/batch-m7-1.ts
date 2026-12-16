import type { ToolDefinition } from '../../types/tool';

const loadUi = () => import('./batch-m7-1-ui');

const TOOLS: readonly ToolDefinition[] = [
  {
    slug: 'background-generator',
    category: 'images',
    milestone: 'M7.1',
    keywords: ['background', 'css', 'gradient', 'pattern', 'noise', 'layers', 'png'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'clamp-generator',
    category: 'developer',
    milestone: 'M7.1',
    keywords: ['clamp', 'fluid', 'typography', 'responsive', 'vw', 'rem', 'css'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'color-blindness-simulator',
    category: 'images',
    milestone: 'M7.1',
    keywords: ['color blindness', 'protanopia', 'deuteranopia', 'tritanopia', 'achromatopsia', 'cvd', 'accessibility'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'color-tools',
    category: 'developer',
    milestone: 'M7.1',
    keywords: ['color', 'hex', 'rgb', 'hsl', 'hsv', 'oklch', 'cmyk', 'converter', 'mixer'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'contrast-checker',
    category: 'developer',
    milestone: 'M7.1',
    keywords: ['contrast', 'wcag', 'aa', 'aaa', 'luminance', 'accessibility', 'a11y'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'css-pattern-generator',
    category: 'images',
    milestone: 'M7.1',
    keywords: ['pattern', 'css', 'dots', 'grid', 'stripes', 'checkerboard', 'background'],
    load: loadUi
  },
  {
    slug: 'golden-ratio',
    category: 'developer',
    secondaryCategories: ['utilities'],
    milestone: 'M7.1',
    keywords: ['golden ratio', 'phi', '1.618', 'proportion', 'layout', 'design'],
    load: loadUi
  },
  {
    slug: 'grid-calculator',
    category: 'developer',
    secondaryCategories: ['utilities'],
    milestone: 'M7.1',
    keywords: ['grid', 'columns', 'gutter', 'margin', 'layout', 'css grid'],
    load: loadUi
  },
  {
    slug: 'mesh-gradient-generator',
    category: 'images',
    milestone: 'M7.1',
    keywords: ['mesh gradient', 'radial', 'blur', 'css', 'svg', 'png'],
    load: loadUi
  },
  {
    slug: 'noise-texture-generator',
    category: 'images',
    milestone: 'M7.1',
    keywords: ['noise', 'texture', 'grain', 'canvas', 'png', 'background'],
    load: loadUi
  },
  {
    slug: 'pattern-generator',
    category: 'images',
    milestone: 'M7.1',
    keywords: ['pattern', 'svg', 'tile', 'seamless', 'waves', 'hexagons', 'png'],
    load: loadUi
  },
  {
    slug: 'px-to-rem',
    category: 'developer',
    secondaryCategories: ['utilities'],
    milestone: 'M7.1',
    keywords: ['px', 'rem', 'em', 'pt', 'converter', 'typography', 'css'],
    load: loadUi
  },
  {
    slug: 'svg-to-png',
    category: 'images',
    milestone: 'M7.1',
    accepts: { extensions: ['.svg'], kinds: ['svg'], mimes: ['image/svg+xml'] },
    keywords: ['svg', 'png', 'rasterize', 'export', 'canvas', 'converter'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'viewport-calculator',
    category: 'developer',
    secondaryCategories: ['utilities'],
    milestone: 'M7.1',
    keywords: ['viewport', 'vw', 'vh', 'vmin', 'vmax', 'px', 'responsive'],
    load: loadUi
  }
];

export default TOOLS;
