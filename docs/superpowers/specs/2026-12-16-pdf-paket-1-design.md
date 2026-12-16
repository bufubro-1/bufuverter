# PDF paketi 1: kısa tasarım

Durum: onaylandı.

## Amaç

iLovePDF'te olup bizde eksik ya da zayıf kalan, sunucu ve yeni kütüphane istemeyen beş işi eklemek.
Dosyalar cihazdan çıkmaz, uygulama çevrimdışı çalışmaya devam eder.

## Ne değişecek

### 1. Compress PDF: metin seçilebilir kalsın
- 150 ve 72 DPI ayarları sayfayı resme çevirmek yerine yalnızca PDF'in içindeki resimleri küçültür.
- Yazı, bağlantı ve form alanları olduğu gibi kalır. Yeni hâli daha büyük çıkan resme dokunulmaz.
- JPEG ile düz RGB/gri resimler işlenir. CMYK, JPEG2000 ve maskeli özel türler atlanır; sonuçta kaç resmin küçültüldüğü yazılır.
- Bilinen sınır: piksel üst sınırı resmin sayfadaki yerine göre değil, sayfa boyutuna göre hesaplanır. Küçük basılmış dev resimler gerekenden büyük kalabilir.
- Sayfayı tamamen resme çevirmek isteyen için Flatten PDF zaten var.

### 2. Fill PDF Form (yeni araç)
- Sayfa görünür, alanlar sayfanın üzerinde kendi yerinde doldurulur: metin, onay kutusu, seçenek düğmesi, liste.
- Türkçe karakterler için mevcut gömülü yazı tipi kullanılır.
- "Flatten" seçeneği doldurulan formu sabitler.
- Form alanı yoksa bunu söyler ve PDF Editor'a yönlendirir.

### 3. Watermark: resim
- Metnin yanına PNG/JPG seçeneği gelir. Yerleşim, açı, saydamlık ve sayfa aralığı ortaktır, boyut sayfa genişliğinin yüzdesidir.

### 4. PDF Organizer: başka PDF'ten sayfa
- "Add PDF" ikinci bir dosyanın sayfalarını listenin sonuna ekler; sıralama, döndürme ve silme aynen çalışır.
- Kartta sayfanın hangi dosyadan geldiği görünür. Korumalı dosyada mevcut uyarı çıkar.

### 5. Scan to PDF (yeni araç)
- Telefonda kendi kamerası açılır, bilgisayarda fotoğraf seçilir. Birden çok sayfa eklenir.
- Her sayfada dört köşe elle ayarlanır, eğik çekim düzeltilir. Renkli, gri ve siyah-beyaz seçenekleri vardır.

## Kapsam dışı

Forma yeni alan ekleme, alanları otomatik algılama, kenarları otomatik bulma, telefondan bilgisayara aktarma, OCR.

## Yaklaşımlar

| Yol | Artısı | Eksisi |
|---|---|---|
| **A. Tarayıcıda, mevcut kütüphanelerle (seçilen)** | Gizlilik ve çevrimdışı çalışma korunur, uygulama büyümez | Özel resim türleri atlanır |
| B. Ghostscript'i tarayıcıya gömmek | Sıkıştırma daha güçlü | Büyük dosya, AGPL lisansı MIT projeye uymaz |
| C. Pi'de işlem sunucusu | Masaüstü motorları kullanılabilir | Dosyalar cihazdan çıkar, Pi yavaş kalır, çevrimdışı çalışmaz |

## Ek: Unlock PDF (dahil, deneme geçerse)

Bugün parolası açılan PDF'in sayfaları resme dönüşüyor. `qpdf-wasm` (paketi açılmış hâliyle yaklaşık 1,4 MB) ile içerik bozulmadan
açılabilir; aynı kütüphane sonra AES-256 parola ve Repair PDF için de kullanılabilir. Yeni bağımlılığı kullanıcı onayladı.
Önce küçük bir denemeyle doğrulanır; çalışmazsa Unlock bugünkü gibi kalır.

## Bitti sayılması için

- Test raporunda 150 DPI çıktısının metni girdiyle aynı, dosyası girdiden küçük.
- Türkçe harflerle doldurulan form başka bir PDF okuyucuda doğru görünür.
- Her yeni davranışın birim testi, iki yeni aracın tarayıcı testi var; tüm testler geçer.
- Araç kayıtları, Türkçe ve İngilizce metinler, rota listesi, araç sayısı ve README'deki sınırlar güncel.
