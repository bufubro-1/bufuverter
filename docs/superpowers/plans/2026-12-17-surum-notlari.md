# Sürüm ve yenilikler Implementation Plan

> **For agentic workers:** Bu oturumda superpowers:executing-plans ile, ponytail (full) kurallarına uyarak uygulanır. Adımlar `- [ ]` ile takip edilir.

## Context

Uygulama sürümünü hiçbir yerde göstermiyor. Kullanıcı, Ayarlar sayfasında hangi sürümde olduğunu ve sürümlerde nelerin değiştiğini görmek istiyor.

**Goal:** Ayarlar sayfasının en altında sürüm numarasını ve sürüm notlarını Türkçe/İngilizce gösteren bir kart.

**Architecture:** Notlar tek bir TypeScript dosyasında durur ve uygulamayla birlikte paketlenir, yani çevrimdışı da çalışır. `SettingsPage` bunları tarayıcının `<details>` öğesiyle listeler. Bir birim testi, en üstteki notu `package.json` sürümüne bağlar.

**Tech Stack:** Mevcut React, Tailwind, Vitest, Playwright. Yeni paket yok.

**Spec:** `docs/superpowers/specs/2026-12-17-surum-notlari-design.md` (ilk adımda yazılır; içeriği sohbette anlatılan tasarım).

## Global Constraints

- Araç adları iki dilde de İngilizce ve uygulamadaki adıyla aynı kalır.
- İstek, bildirim, ayrı sayfa, "yeni" rozeti yok.
- Bu işte sürüm numarası artmaz, push ve Pi yayını yapılmaz.
- Önceki tasarımdan tek fark: dosya `src/data/` yerine `src/i18n/changelog.ts`. Çeviriler zaten orada, yeni klasör gerekmiyor.

## Review Focus

- **Saat dilimi:** `new Date('2026-12-16')` UTC gece yarısıdır, Amerika'da bir gün önce görünür. Tarih `timeZone: 'UTC'` ile yazılır. (e2e testi)
- **Not yazmadan sürüm artırmak:** test hata verir. (birim testi)
- **Bir dilde eksik not:** eksik dili `tsc`, eksik maddeyi birim testi yakalar.
- **Dil değişimi:** başlık, tarih ve notlar birlikte değişir. (e2e testi)
- **Çevrimdışı ve telefon ekranı:** `app.spec.ts` içindeki mevcut testler `/settings/` sayfasını zaten geziyor.

---

### Task 1: Sürüm kartı

**Files** (`clean-app/` altında):
- Create: `src/i18n/changelog.ts`, `tests/unit/changelog.test.ts`
- Modify: `src/components/pages/SettingsPage.tsx`, `src/i18n/locales/tr.json`, `src/i18n/locales/en.json`, `tests/e2e/app.spec.ts`

**Interfaces:**
- Consumes: `LocaleCode` (`src/types/tool.ts`), `useT()` (`src/i18n/index.ts`), `jk-surface` ve `jk-pill` sınıfları
- Produces: `CHANGELOG: { version: string; date: string; notes: Record<LocaleCode, string[]> }[]`, en yeni sürüm başta

- [ ] **Step 1: Hazırlık.** `bufuverter` dalından `surum-notlari` dalını aç. Kısa tasarımı yukarıdaki Spec yoluna, bu planı `docs/superpowers/plans/2026-12-17-surum-notlari.md` yoluna yaz ve commit et.

- [ ] **Step 2: Başarısız birim testini yaz** (`tests/unit/changelog.test.ts`)

```ts
import { expect, it } from 'vitest';
import { version } from '../../package.json';
import { CHANGELOG } from '../../src/i18n/changelog';

it('starts with notes for the version in package.json', () => {
  expect(CHANGELOG[0].version).toBe(version);
});

it('has every note in both languages', () => {
  for (const { version, notes } of CHANGELOG) {
    expect(notes.tr.length, version).toBeGreaterThan(0);
    expect(notes.en.length, version).toBe(notes.tr.length);
  }
});
```

- [ ] **Step 3: Başarısız e2e testini yaz** (`tests/e2e/app.spec.ts` sonuna). Hiç değişmeyecek olan v1.0.0'a bakar, böylece her sürümde güncellemek gerekmez.

```ts
test.describe('west of UTC', () => {
  test.use({ timezoneId: 'America/Los_Angeles' });

  test('settings lists the release notes in the chosen language', async ({ page }) => {
    for (const [path, date, note] of [
      ['/settings/', '16 Aralık 2026', /İlk sürüm/],
      ['/en/settings/', 'December 16, 2026', /First release/]
    ] as const) {
      await page.goto(path);
      const first = page.locator('details', { hasText: 'v1.0.0' });
      await expect(first.locator('summary')).toContainText(date);
      await expect(first.getByText(note)).toBeHidden();
      await first.locator('summary').click();
      await expect(first.getByText(note)).toBeVisible();
    }
  });
});
```

- [ ] **Step 4: Testlerin başarısız olduğunu gör.** `npx vitest run tests/unit/changelog.test.ts` → `changelog` modülü bulunamaz. `npm run build` de aynı nedenle durur; e2e testi Step 7'de ilk kez çalışır.

- [ ] **Step 5: `src/i18n/changelog.ts` dosyasını yaz.** Metinler:

| Sürüm, tarih | tr | en |
|---|---|---|
| 1.3.0, 2026-12-17 | Video Downloader eklendi: YouTube ve X videolarını MP4 veya MP3 olarak indirir. | Added Video Downloader: saves YouTube and X videos as MP4 or MP3. |
| 1.2.0, 2026-12-16 | Fill PDF Form ve Scan to PDF eklendi. | Added Fill PDF Form and Scan to PDF. |
| | PDF Watermark artık görsel de ekleyebiliyor. | PDF Watermark can now stamp an image. |
| | Visual PDF Page Organizer başka bir PDF'ten sayfa ekleyebiliyor. | Visual PDF Page Organizer can add pages from another PDF. |
| | Compress PDF ve Unlock PDF metni seçilebilir bırakıyor. | Compress PDF and Unlock PDF keep text selectable. |
| | Flatten PDF Forms & Layers, önceden hata verdiği formlarda da çalışıyor. | Flatten PDF Forms & Layers works on forms it used to reject. |
| 1.1.1, 2026-12-16 | Yeni sürüm çıkınca açık sekmelerde bildirim görünüyor. | Open tabs show a notice when a new version is out. |
| 1.1.0, 2026-12-16 | PDF to Word, PDF to Excel ve PDF to Markdown eklendi. | Added PDF to Word, PDF to Excel and PDF to Markdown. |
| 1.0.0, 2026-12-16 | İlk sürüm: sekiz kategoride araçlar, Türkçe ve İngilizce arayüz, çevrimdışı kullanım. | First release: tools in eight categories, Turkish and English interface, offline use. |

- [ ] **Step 6: Kartı ekle.** İki dil dosyasında `pages.settings.changelogTitle`: "Sürüm ve yenilikler" / "Version and release notes". `useT()` zaten `locale` döndürüyor, ama sayfa onu `usePreferences()` ile alıyor; olanı kullan. `SettingsPage` içinde veri silme bölümünden sonra:

```tsx
{/* Version */}
<section className="p-5 sm:p-6 bg-[var(--surface)] jk-surface space-y-3">
  <div className="flex items-center justify-between gap-3">
    <h2 className="text-base font-extrabold">{t('pages.settings.changelogTitle')}</h2>
    <span className="jk-pill">v{CHANGELOG[0].version}</span>
  </div>
  {CHANGELOG.map(({ version, date, notes }, i) => (
    <details key={version} open={i === 0}>
      <summary className="text-sm font-semibold cursor-pointer">
        v{version} · {new Date(date).toLocaleDateString(locale, { dateStyle: 'long', timeZone: 'UTC' })}
      </summary>
      <ul className="mt-2 ps-8 list-disc space-y-1 text-sm text-[var(--ink-muted)]">
        {notes[locale].map((note) => <li key={note}>{note}</li>)}
      </ul>
    </details>
  ))}
</section>
```

- [ ] **Step 7: Doğrula** (aşağıdaki bölüm), sonra commit: `Show the version and release notes in Settings`.

## Verification

`clean-app/` içinde:

1. `npx vitest run tests/unit/changelog.test.ts` → 2 test geçer.
2. `npm run test:unit` → yeni hata yok. Bu bilgisayarda Node 26'nın `localStorage` davranışı yüzünden eskiden beri 3 test kalıyor (`m11_1`: 1, `m2_1`: 2); yalnızca bunlar kalmalı.
3. `npm run build` → tip kontrolü ve derleme geçer.
4. `npm run test:e2e` → önceki 48 test ve yeni test geçer.
5. Derlenmiş sayfayı tarayıcıda aç: `/settings/` açık ve koyu temada, masaüstü ve 390 px genişlikte, Türkçe ve İngilizce. Klavyeyle Tab ve Enter bir sürümü açıp kapatmalı.
6. `ponytail:ponytail-review` ile farkı gözden geçir, ardından superpowers:verification-before-completion ve superpowers:finishing-a-development-branch. Birleştirme kararı kullanıcıya sorulur.

## Sonraki sürümlerde

Sürüm commit'i `package.json` ve `package-lock.json` yanında `changelog.ts` dosyasının başına bir kayıt ekler. Bu özellik de yayınlanırken (muhtemelen v1.4.0) kendi notunu o zaman alır.
