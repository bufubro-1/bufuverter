import type { ToolDefinition } from '../../types/tool';

const TOOLS: readonly ToolDefinition[] = [
  {
    slug: 'video-downloader',
    category: 'files',
    milestone: 'M12.1',
    online: true,
    keywords: ['video', 'download', 'youtube', 'shorts', 'twitter', 'x', 'mp4', 'mp3', 'link', 'music'],
    load: () => import('./batch-m12-1-ui')
  }
];

export default TOOLS;
