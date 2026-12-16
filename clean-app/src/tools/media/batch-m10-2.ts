import type { ToolDefinition } from '../../types/tool';

const loadUi = () => import('./batch-m10-2-ui');

const TOOLS: readonly ToolDefinition[] = [
  {
    slug: 'gif-frames',
    category: 'images',
    milestone: 'M10.2',
    accepts: {
      extensions: ['.gif'],
      kinds: ['gif'],
      mimes: ['image/gif']
    },
    keywords: ['gif', 'frames', 'extract', 'png', 'zip', 'omggif', 'split'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'webcam-photo',
    category: 'images',
    milestone: 'M10.2',
    keywords: ['webcam', 'photo', 'camera', 'snapshot', 'mirror', 'filter'],
    load: loadUi
  }
];

export default TOOLS;
