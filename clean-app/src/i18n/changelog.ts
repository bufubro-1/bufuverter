import type { LocaleCode } from '../types/tool';

// Newest first.
export const CHANGELOG: { version: string; date: string; notes: Record<LocaleCode, string[]> }[] = [
  {
    version: '1.5.1',
    date: '2026-12-18',
    notes: {
      tr: [
        'Yeni Video klasörü: YouTube, Instagram, TikTok, X ve 17 site için ayrı indirici. Video Downloader bunlarla değiştirildi.',
        'SoundCloud Downloader parçaları MP3 olarak kaydeder.'
      ],
      en: [
        'New Video folder: a separate downloader for YouTube, Instagram, TikTok, X and 17 more sites. They replace Video Downloader.',
        'SoundCloud Downloader saves tracks as MP3.'
      ]
    }
  },
  {
    version: '1.5.0',
    date: '2026-12-18',
    notes: {
      tr: [
        "Video Downloader artık Instagram, TikTok, Reddit, Vimeo, Facebook ve 14 siteden daha video indiriyor.",
        "https:// olmadan yapıştırılan linkler de kabul ediliyor."
      ],
      en: [
        'Video Downloader now saves videos from Instagram, TikTok, Reddit, Vimeo, Facebook and 14 more sites.',
        'Links pasted without https:// are accepted too.'
      ]
    }
  },
  {
    version: '1.4.0',
    date: '2026-12-18',
    notes: {
      tr: [
        "JPG, PNG, WebP, GIF, BMP, AVIF ve SVG to PDF ayrı araçlar oldu; Images to PDF kaldırıldı.",
        "Word, PowerPoint, Excel ve CSV to PDF eklendi.",
        "\"jpeg to pdf\" gibi aramalar doğru aracı buluyor; bırakılan görsellere PDF'e çevirme öneriliyor."
      ],
      en: [
        'JPG, PNG, WebP, GIF, BMP, AVIF and SVG to PDF are now separate tools; Images to PDF was removed.',
        'Added Word, PowerPoint, Excel and CSV to PDF.',
        'Searches like "jpeg to pdf" find the right tool, and dropped images suggest converting to PDF.'
      ]
    }
  },
  {
    version: '1.3.1',
    date: '2026-12-17',
    notes: {
      tr: ['Ayarlar sayfasına sürüm numarası ve sürüm notları eklendi.'],
      en: ['Added the version number and release notes to Settings.']
    }
  },
  {
    version: '1.3.0',
    date: '2026-12-17',
    notes: {
      tr: ['Video Downloader eklendi: YouTube ve X videolarını MP4 veya MP3 olarak indirir.'],
      en: ['Added Video Downloader: saves YouTube and X videos as MP4 or MP3.']
    }
  },
  {
    version: '1.2.0',
    date: '2026-12-16',
    notes: {
      tr: [
        'Fill PDF Form ve Scan to PDF eklendi.',
        'PDF Watermark artık görsel de ekleyebiliyor.',
        "Visual PDF Page Organizer başka bir PDF'ten sayfa ekleyebiliyor.",
        'Compress PDF ve Unlock PDF metni seçilebilir bırakıyor.',
        'Flatten PDF Forms & Layers, önceden hata verdiği formlarda da çalışıyor.'
      ],
      en: [
        'Added Fill PDF Form and Scan to PDF.',
        'PDF Watermark can now stamp an image.',
        'Visual PDF Page Organizer can add pages from another PDF.',
        'Compress PDF and Unlock PDF keep text selectable.',
        'Flatten PDF Forms & Layers works on forms it used to reject.'
      ]
    }
  },
  {
    version: '1.1.1',
    date: '2026-12-16',
    notes: {
      tr: ['Yeni sürüm çıkınca açık sekmelerde bildirim görünüyor.'],
      en: ['Open tabs show a notice when a new version is out.']
    }
  },
  {
    version: '1.1.0',
    date: '2026-12-16',
    notes: {
      tr: ['PDF to Word, PDF to Excel ve PDF to Markdown eklendi.'],
      en: ['Added PDF to Word, PDF to Excel and PDF to Markdown.']
    }
  },
  {
    version: '1.0.0',
    date: '2026-12-16',
    notes: {
      tr: ['İlk sürüm: sekiz kategoride araçlar, Türkçe ve İngilizce arayüz, çevrimdışı kullanım.'],
      en: ['First release: tools in eight categories, Turkish and English interface, offline use.']
    }
  }
];
