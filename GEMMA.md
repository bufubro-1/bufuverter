# GEMMA.md — Bufuverter kod kuralları

Bufuverter tarayıcıda çalışan bir araç koleksiyonudur. Yollar `clean-app/` klasörüne göredir.

1. TypeScript strict (ES2022) ve React 19 kullan; `any` ve `@ts-ignore` yazma.
2. Bileşenleri fonksiyon ve hook ile yaz; class bileşen yazma.
3. Biçim: 2 boşluk girinti, tek tırnak, noktalı virgül, sonda virgül yok; tip importlarında `import type` kullan.
4. Dosya adlarını kebab-case (`pdf-convert.ts`), bileşenleri PascalCase, fonksiyonları camelCase,
   modül sabitlerini UPPER_SNAKE_CASE (`IMAGE_TO_PDF_FORMATS`), araç slug'larını kebab-case (`jpg-to-pdf`) yaz.
5. Dönüşüm mantığını `src/engines/` altında saf TS fonksiyonu olarak yaz, React import etme;
   arayüzü `src/tools/<kategori>/` altında yaz.
6. Kod yorumlarını ve araç içindeki arayüz metinlerini İngilizce yaz; yorumu tek satır `//` ile,
   kodun gösteremediği "neden"i anlatacak şekilde kısa tut. JSDoc yalnız gerekirse, tek satır `/** ... */`.
7. Stil için Tailwind sınıflarını ve projenin `jk-surface`, `jk-tactile-sm`, `jk-input`, `jk-select`,
   `jk-pill` sınıflarını kullan; ikonları `lucide-react`'ten al.
8. Önce mevcut kütüphaneleri kullan: PDF için `pdf-lib`/`pdfjs-dist`, ZIP için `fflate`, CSV için `papaparse`,
   HTML temizleme için `dompurify`, Markdown için `marked`, YAML için `js-yaml`.
9. Harici ağ isteği, CDN, font/script bağlantısı veya analitik ekleme; dosyalar yalnız cihazda işlenir.
10. PDF'e metin yazarken pdf-lib'in standart fontlarını kullanma; Türkçe karakterler için
    `src/engines/pdf-fonts.ts` içindeki `embedPdfFont` ve `toPdfText`'i kullan.
11. Yeni aracı `src/tools/<kategori>/batch-m*.ts` dizisine `slug, category, milestone, accepts, keywords, load`
    alanlarıyla ekle; UI dosyasında `switch (tool.slug)` ile bileşene yönlendir; `specs/routes.json`'a `/tools/<slug>/` ekle.
12. Araç adını ve İngilizce açıklamayı `src/i18n/tools/<batch>.json` içine `name` + `shortDesc` olarak yaz.
13. Türkçe çeviriyi `src/i18n/locales/tr.json` → `tools.<slug>` altına yalnız `aka` (aramada kullanılan Türkçe ad)
    ve `shortDesc` olarak yaz; araç adını Türkçeye çevirme, `name` alanı ekleme.
14. Birim testlerini Vitest ile `tests/unit/*.test.ts` içine yaz; `describe, expect, it`'i `vitest`'ten açıkça
    import et, motor fonksiyonlarını doğrudan test et, `it` açıklamalarını İngilizce cümle olarak yaz.
15. Tarayıcı testlerini Playwright ile `tests/e2e/*.spec.ts` içine yaz.
