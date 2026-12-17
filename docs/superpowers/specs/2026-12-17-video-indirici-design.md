# Video Downloader: kısa tasarım

Durum: kullanıcı kapsamı (YouTube ve X) seçip uygulanmasını istedi. Aşağıdaki sayısal sınırlar uygulayanın kararıdır.

## Amaç

Sisteme giriş izni olan birkaç kişi, YouTube veya X linki yapıştırıp videoyu MP4 ya da MP3 olarak indirebilsin.

## Nasıl çalışır

- Files kategorisine **Video Downloader** aracı gelir: bir link kutusu, "Download MP4" ve "Download MP3" düğmeleri.
- Link, Pi'deki yeni `downloader` servisine gider. Servis yt-dlp, Deno ve ffmpeg kullanır, aynı anda tek indirme yapar.
- Sayfa durumu 2 saniyede bir sorar. Böylece uzun işler Cloudflare'in süre sınırına takılmaz. Dosya hazır olunca "Save" düğmesi çıkar.
- MP4 en çok 1080p ve her cihazda açılan H.264'tür. MP3 192 kbps'tir.
- Hazır dosya sunucudan 30 dakika sonra silinir.

## Güvenlik ve sınırlar

- Sunucu yapıştırılan linki kullanmaz; içinden yalnızca video numarasını alıp adresi kendisi kurar. Başka siteye veya ev ağına istek gidemez.
- yt-dlp'ye yalnızca YouTube ve X izinlidir. X gönderisi başka siteye link veriyorsa indirme reddedilir.
- En çok 2 saat ve dosya başına 2 GB, kuyrukta en çok 10 iş, iş başına en çok 30 dakika. Sunucuda 4 GB'tan az boş yer varsa yeni iş alınmaz. Canlı yayın ve çalma listesi yok.
- Servis dışarıya port açmaz, yönetici olmayan kullanıcıyla çalışır. Giriş kontrolü mevcut Cloudflare Access'tir.
- Hesap veya çerez yok. Giriş isteyen videolar inmez ve nedeni ekranda yazar.

## Güncel kalma

YouTube sık değiştiği için servis, günde en çok bir kez, indirmeden önce yt-dlp'yi günceller. Güncelleme başarısızsa eldeki sürümle devam eder.

## Kapsam dışı

Instagram, çalma listesi, kalite seçimi, yüzde göstergesi, altyazı, PO Token eklentisi (deneme onsuz çalıştı).

## Yaklaşımlar

| Yol | Artısı | Eksisi |
|---|---|---|
| **A. Pi'de yt-dlp servisi (seçilen)** | Sık güncelleniyor, iki siteyi de destekliyor | Yeni bir konteyner (yaklaşık 1 GB) |
| B. cobalt | Hazır servis | Nisandan beri güncellenmemiş |
| C. Tarayıcıda | Sunucu istemez | Siteler izin vermiyor, mümkün değil |

## Deneme sonucu (2026-12-17, bu bilgisayar)

YouTube 1080p MP4 20 saniyede, MP3 4 saniyede, X videosu 1 saniyede indi. Pi'de ayrıca denenmeli.

## Bitti sayılması için

- Gerçek YouTube ve X linkleri uygulamanın kendisinden MP4 ve MP3 olarak iner.
- Link kontrolü, kuyruk, hata ve silme davranışlarının testi var; mevcut testler geçer.
- Gizlilik metinleri, README, araç sayısı ve Pi kurulum adımları günceldir.
