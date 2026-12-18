import type { ToolDefinition } from '../../types/tool';

const loadUi = () => import('./batch-m9-2-ui');

const TOOLS: readonly ToolDefinition[] = [
  {
    slug: 'pdf-to-images',
    category: 'pdf',
    milestone: 'M9.2',
    accepts: {
      extensions: ['.pdf'],
      kinds: ['pdf'],
      mimes: ['application/pdf']
    },
    keywords: ['pdf', 'images', 'render', 'png', 'jpg', 'webp', 'dpi', 'zip', 'export'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'pdf-to-png',
    category: 'pdf',
    milestone: 'M9.2',
    accepts: {
      extensions: ['.pdf'],
      kinds: ['pdf'],
      mimes: ['application/pdf']
    },
    keywords: ['pdf', 'png', 'rasterize', 'lossless', 'transparent', 'dpi', 'zip'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'pdf-to-jpg',
    category: 'pdf',
    milestone: 'M9.2',
    accepts: {
      extensions: ['.pdf'],
      kinds: ['pdf'],
      mimes: ['application/pdf']
    },
    keywords: ['pdf', 'jpg', 'jpeg', 'render', 'quality', 'compress', 'zip'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'pdf-to-webp',
    category: 'pdf',
    milestone: 'M9.2',
    accepts: {
      extensions: ['.pdf'],
      kinds: ['pdf'],
      mimes: ['application/pdf']
    },
    keywords: ['pdf', 'webp', 'render', 'modern', 'quality', 'zip'],
    load: loadUi
  },
  {
    slug: 'pdf-screenshot',
    category: 'pdf',
    milestone: 'M9.2',
    accepts: {
      extensions: ['.pdf'],
      kinds: ['pdf'],
      mimes: ['application/pdf']
    },
    keywords: ['pdf', 'screenshot', 'snapshot', 'capture', 'high-res', 'png', 'clipboard'],
    load: loadUi
  },
  {
    slug: 'pdf-images',
    category: 'pdf',
    milestone: 'M9.2',
    accepts: {
      extensions: ['.pdf'],
      kinds: ['pdf'],
      mimes: ['application/pdf']
    },
    keywords: ['pdf', 'extract', 'embedded', 'images', 'xobject', 'photos', 'png', 'zip'],
    load: loadUi
  },
  {
    slug: 'pdf-to-text',
    category: 'pdf',
    milestone: 'M9.2',
    accepts: {
      extensions: ['.pdf'],
      kinds: ['pdf'],
      mimes: ['application/pdf']
    },
    keywords: ['pdf', 'text', 'txt', 'extract', 'copy', 'ocr-text', 'paragraphs'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'pdf-to-html',
    category: 'pdf',
    milestone: 'M9.2',
    accepts: {
      extensions: ['.pdf'],
      kinds: ['pdf'],
      mimes: ['application/pdf']
    },
    keywords: ['pdf', 'html', 'headings', 'paragraphs', 'dompurify', 'web', 'extract'],
    load: loadUi
  },
  {
    slug: 'jpg-to-pdf',
    category: 'pdf',
    secondaryCategories: ['images'],
    milestone: 'M9.2',
    accepts: {
      extensions: ['.jpg', '.jpeg'],
      kinds: ['jpeg'],
      mimes: ['image/jpeg'],
      multiple: true
    },
    keywords: ['jpg', 'jpeg', 'pdf', 'jpg to pdf', 'jpeg to pdf', 'jpg pdf', 'jpeg pdf', 'photo', 'combine'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'png-to-pdf',
    category: 'pdf',
    secondaryCategories: ['images'],
    milestone: 'M9.2',
    accepts: {
      extensions: ['.png'],
      kinds: ['png'],
      mimes: ['image/png'],
      multiple: true
    },
    keywords: ['png', 'pdf', 'png to pdf', 'png pdf', 'screenshot', 'combine'],
    load: loadUi
  },
  {
    slug: 'webp-to-pdf',
    category: 'pdf',
    secondaryCategories: ['images'],
    milestone: 'M9.2',
    accepts: {
      extensions: ['.webp'],
      kinds: ['webp'],
      mimes: ['image/webp'],
      multiple: true
    },
    keywords: ['webp', 'pdf', 'webp to pdf', 'webp pdf', 'combine'],
    load: loadUi
  },
  {
    slug: 'gif-to-pdf',
    category: 'pdf',
    secondaryCategories: ['images'],
    milestone: 'M9.2',
    accepts: {
      extensions: ['.gif'],
      kinds: ['gif'],
      mimes: ['image/gif'],
      multiple: true
    },
    keywords: ['gif', 'pdf', 'gif to pdf', 'gif pdf', 'combine'],
    load: loadUi
  },
  {
    slug: 'bmp-to-pdf',
    category: 'pdf',
    secondaryCategories: ['images'],
    milestone: 'M9.2',
    accepts: {
      extensions: ['.bmp'],
      kinds: ['bmp'],
      mimes: ['image/bmp'],
      multiple: true
    },
    keywords: ['bmp', 'bitmap', 'pdf', 'bmp to pdf', 'bmp pdf', 'combine'],
    load: loadUi
  },
  {
    slug: 'avif-to-pdf',
    category: 'pdf',
    secondaryCategories: ['images'],
    milestone: 'M9.2',
    accepts: {
      extensions: ['.avif'],
      kinds: ['avif'],
      mimes: ['image/avif'],
      multiple: true
    },
    keywords: ['avif', 'pdf', 'avif to pdf', 'avif pdf', 'combine'],
    load: loadUi
  },
  {
    slug: 'svg-to-pdf',
    category: 'pdf',
    secondaryCategories: ['images'],
    milestone: 'M9.2',
    accepts: {
      extensions: ['.svg'],
      kinds: ['svg'],
      mimes: ['image/svg+xml'],
      multiple: true
    },
    keywords: ['svg', 'vector', 'pdf', 'svg to pdf', 'svg pdf'],
    load: loadUi
  },
  {
    slug: 'text-to-pdf',
    category: 'pdf',
    secondaryCategories: ['text'],
    milestone: 'M9.2',
    accepts: {
      extensions: ['.txt', '.log', '.text'],
      kinds: ['text'],
      mimes: ['text/plain']
    },
    keywords: ['text', 'txt', 'pdf', 'typeset', 'a4', 'letter', 'font', 'wrap'],
    load: loadUi
  },
  {
    slug: 'markdown-to-pdf',
    category: 'pdf',
    secondaryCategories: ['text'],
    milestone: 'M9.2',
    accepts: {
      extensions: ['.md', '.markdown'],
      kinds: ['markdown', 'text'],
      mimes: ['text/markdown', 'text/plain']
    },
    keywords: ['markdown', 'md', 'pdf', 'headings', 'code', 'lists', 'export'],
    featured: true,
    load: loadUi
  },
  {
    slug: 'html-to-pdf',
    category: 'pdf',
    secondaryCategories: ['developer'],
    milestone: 'M9.2',
    accepts: {
      extensions: ['.html', '.htm'],
      kinds: ['html', 'text'],
      mimes: ['text/html']
    },
    keywords: ['html', 'pdf', 'dompurify', 'webpage', 'document', 'typeset'],
    load: loadUi
  },
  {
    slug: 'docx-to-pdf',
    category: 'pdf',
    milestone: 'M9.2',
    accepts: {
      extensions: ['.docx'],
      kinds: ['zip'],
      mimes: ['application/vnd.openxmlformats-officedocument.wordprocessingml.document']
    },
    keywords: ['docx', 'word', 'pdf', 'mammoth', 'document', 'convert'],
    load: loadUi
  },
  {
    slug: 'word-to-pdf',
    category: 'pdf',
    milestone: 'M9.2',
    accepts: {
      extensions: ['.docx'],
      mimes: ['application/vnd.openxmlformats-officedocument.wordprocessingml.document']
    },
    keywords: ['word', 'docx', 'doc', 'pdf', 'word to pdf', 'docx to pdf', 'doc to pdf'],
    load: loadUi
  },
  {
    slug: 'pptx-to-pdf',
    category: 'pdf',
    milestone: 'M9.2',
    accepts: {
      extensions: ['.pptx'],
      kinds: ['zip'],
      mimes: ['application/vnd.openxmlformats-officedocument.presentationml.presentation']
    },
    keywords: ['pptx', 'powerpoint', 'slides', 'deck', 'pdf', 'notes', 'presentation'],
    load: loadUi
  },
  {
    slug: 'powerpoint-to-pdf',
    category: 'pdf',
    milestone: 'M9.2',
    accepts: {
      extensions: ['.pptx'],
      mimes: ['application/vnd.openxmlformats-officedocument.presentationml.presentation']
    },
    keywords: ['powerpoint', 'pptx', 'ppt', 'slides', 'pdf', 'powerpoint to pdf', 'pptx to pdf', 'ppt to pdf'],
    load: loadUi
  }
];

export default TOOLS;
