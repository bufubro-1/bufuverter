# Sürüm ve yenilikler: kısa tasarım

Durum: kullanıcı tasarımı ve planı onayladı.

## Amaç

Ayarlar sayfasına bakan biri hangi sürümü kullandığını ve sürümlerde nelerin değiştiğini kendi dilinde görsün.

## Nasıl çalışır

- Ayarlar sayfasının en altında **Sürüm ve yenilikler** kartı durur, sağ üstünde güncel sürüm numarası yazar.
- Sürümler en yeniden eskiye sıralanır. Son sürümün notları açıktır, diğerleri tıklayınca açılır.
- Notlar `clean-app/src/i18n/changelog.ts` dosyasında Türkçe ve İngilizce durur ve uygulamayla paketlenir, çevrimdışı da görünür.
- En üstteki not `package.json` sürümüyle aynı değilse veya bir dilde madde eksikse birim testi hata verir.

## Kapsam dışı

"Yenilikler" bildirimi, ayrı sayfa, otomatik not üretimi.

## Yaklaşımlar

| Yol | Artısı | Eksisi |
|---|---|---|
| **A. Elle yazılan liste dosyası (seçilen)** | Çevrimdışı çalışır, iki dilli, anlaşılır | Her sürümde birkaç satır yazmak gerekir |
| B. GitHub'dan canlı çekmek | Elle liste gerekmez | İnternet ve dış istek ister, orada not yok |
| C. Commit mesajlarından üretmek | Kendiliğinden oluşur | İngilizce ve teknik, kullanıcıya bir şey anlatmaz |

## Bitti sayılması için

- Kart iki dilde, iki temada ve telefon genişliğinde doğru görünür.
- Yeni testler geçer, mevcut testlerde yeni hata çıkmaz.
