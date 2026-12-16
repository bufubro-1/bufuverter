# Bufuverter

Görsel, PDF, veri, geliştirici, metin, dosya, yardımcı ve güvenlik kategorilerinde 458 araç.
Dosyalar tarayıcıda işlenir, sunucuya gönderilmez. Site bir kez açıldıktan sonra internetsiz de çalışır.

## Derleme

Node kurmak gerekmez; derleme Docker içinde yapılır.

```bash
docker run --rm -u "$(id -u):$(id -g)" -e HOME=/tmp -v "$PWD/clean-app:/app" -w /app node:22-slim sh -c "npm ci --ignore-scripts && npm run build"
```

Çıktı `clean-app/dist-web/` klasörüne yazılır.

## Bu bilgisayarda deneme

```bash
docker run --rm -p 127.0.0.1:8080:8080 -v "$PWD/Caddyfile:/etc/caddy/Caddyfile:ro" -v "$PWD/clean-app/dist-web:/srv:ro" caddy:2.11.9-alpine
```

Ardından <http://localhost:8080> adresini açın.

## Raspberry Pi'de yayın

Sıra önemli: önce erişim listesi, sonra adres.

1. **Access uygulaması** (Cloudflare Zero Trust > Access > Applications): Self-hosted, adres `araclar.<domain>`. Tek kural: Allow, Emails, izinli adresler. Giriş yöntemi: One-time PIN.
2. **Tünel** (Networks > Tunnels): yeni bir tünel oluşturun, jetonu kopyalayın.
3. Pi'de bu klasörde `.env.example` dosyasını `.env` adıyla kopyalayıp jetonu içine yazın.
4. `clean-app/dist-web/`, `compose.yaml` ve `Caddyfile` Pi'de aynı düzende durmalı. Başlatın:

   ```bash
   docker compose up -d
   ```

5. **Yayın adresi** (tünel > Public Hostname): `araclar.<domain>` → `http://web:8080`. Ek ayarlarda **Protect with Access** seçeneğini açın.
6. Aynı adres için Web Analytics ve Rocket Loader kapalı olsun; ikisi de sayfaya betik ekler.

Gizli pencerede adresi açın: araçlar değil, giriş ekranı gelmeli.

## Güncelleme

Yeniden derleyin ve `dist-web/` klasörünü Pi'ye kopyalayın. Ardından Pi'de `docker compose restart web` çalıştırın; klasör silinip yeniden oluşturulduysa sunucu eskisini göstermeyi sürdürür. Yeni sürüm, cihazdaki açık Bufuverter sekmeleri kapatılınca etkinleşir.

## Bilinmesi gerekenler

- Araçların içindeki bazı düğmeler İngilizcedir.
- "HTTP Request Client" aracı, Send'e basıldığında yazılan adrese istek atar. Başka hiçbir araç dışarı bağlanmaz.
- Listeden çıkarılan biri yeniden giriş yapamaz, ama cihazında önbelleğe alınmış araçları kullanmayı sürdürebilir.
- Word→PDF metni ve temel biçimi aktarır, karmaşık sayfa düzenini korumaz.

## Geliştirme

`clean-app/` içinde: `npm run dev`, `npm run test:unit`, `npm run test:e2e`.

## Lisans

MIT. [ToolBox](https://github.com/jellykitsite/jellykitsite.github.io) (Vishal Arora) temel alınmıştır; bkz. [LICENSE](LICENSE). Gömülü Noto yazı tipleri [SIL Open Font License](clean-app/src/assets/fonts/OFL.txt) ile dağıtılır.

## Bilinen sınırlar

- "Protect PDF with Password" eski RC4-128 yöntemini kullanır. Önemli dosyalar için "Encrypt File" (AES-256-GCM) aracını kullanın. Parolayı unutursanız dosya geri açılamaz.
- "Compress PDF" aracının 72 ve 150 dpi ayarları sayfaları görsele çevirir, metin seçilemez olur. Metni korumak için "Lossless" seçin.
- "DOCX to PDF Converter" metni aktarır, karmaşık sayfa düzenini tam korumaz.
