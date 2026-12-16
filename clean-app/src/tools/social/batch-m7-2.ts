import type { FileAcceptSpec, ToolDefinition } from '../../types/tool';

const loadUi = () => import('./batch-m7-2-ui');

const IMAGE_ACCEPTS: FileAcceptSpec = {
  extensions: ['.png', '.jpg', '.jpeg', '.webp', '.svg'],
  kinds: ['png', 'jpeg', 'webp', 'svg'],
  mimes: ['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml']
};

const TOOLS: readonly ToolDefinition[] = [
  {
    slug: 'og-image-maker',
    category: 'developer',
    milestone: 'M7.2',
    accepts: IMAGE_ACCEPTS,
    keywords: ['og', 'open graph', 'meta', '1200x630', 'social card', 'twitter card', 'seo'],
    featured: true,
    load: loadUi
  }
];

export default TOOLS;
