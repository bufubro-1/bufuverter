import type { LocaleCode } from '../types/tool';

// Newest first.
export const CHANGELOG: { version: string; date: string; notes: Record<LocaleCode, string[]> }[] = [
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
