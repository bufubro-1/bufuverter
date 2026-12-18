# Bufuverter

494 file, text and developer tools that run in your browser. Files are processed on your own device and never uploaded. After the first visit, the app also works offline. The optional Video tools (one video downloader per supported site) need a small service on your server.

![Bufuverter home page](docs/screenshot.png)

## Tools

| Category | Tools | Examples |
| --- | ---: | --- |
| Images | 98 | Convert, compress, resize, crop, annotate, redact |
| PDF | 67 | Merge, split, compress, scan, fill forms, sign, redact, convert to and from Word, Excel and Markdown |
| Data | 25 | Format, validate and convert JSON, CSV and TSV |
| Developer | 106 | Encoders, formatters, regex tester, JWT tools, playgrounds |
| Text | 63 | Case conversion, word count, diff, Markdown |
| Files | 13 | ZIP archives, hex viewer, batch rename, file comparison |
| Utilities | 90 | Unit converters, calculators, timers, QR codes and barcodes |
| Security | 21 | File encryption, password and key generators, TOTP, EXIF removal |
| Video | 21 | One downloader per site: YouTube, Instagram, TikTok, X and 17 more |

Some tools appear in more than one category.

## Features

- **Private:** no uploads, accounts, analytics or external APIs. Only HTTP Request Client and the Video tools use the network, and only when you press their button: HTTP Request Client calls the address you typed, and the video downloaders (one per supported site) send the link to your own server, which fetches the video from the site.
- **Offline:** a service worker stores the whole app (about 18 MB) on the first visit.
- **Turkish and English:** the Turkish interface keeps tool names in English; controls inside the tools are in English in both languages. Generated PDFs support Turkish characters.
- **Convenient:** search with <kbd>Ctrl</kbd>/<kbd>⌘</kbd>+<kbd>K</kbd>, drop a file to see matching tools, save favorites, and switch between light and dark themes.

## Run it locally

You only need Docker. Run these commands from the repository root.

1. Build the app. The output goes to `clean-app/dist-web/`.

   ```bash
   docker run --rm -u "$(id -u):$(id -g)" -e HOME=/tmp -v "$PWD/clean-app:/app" -w /app node:22-slim sh -c "npm ci --ignore-scripts && npm run build"
   ```

2. Serve it, then open <http://localhost:8080>.

   ```bash
   docker run --rm -p 127.0.0.1:8080:8080 -v "$PWD/Caddyfile:/etc/caddy/Caddyfile:ro" -v "$PWD/clean-app/dist-web:/srv:ro" caddy:2.11.9-alpine
   ```

## Self-host it

The server delivers static files and runs the small download service, so a Raspberry Pi is enough. This setup publishes the app through Cloudflare Tunnel and limits access to an email allowlist, without opening any router ports.

You need a domain on Cloudflare and a dashboard-managed `cloudflared` tunnel running on the server with host networking.

1. Put `compose.yaml`, `Caddyfile`, the `downloader/` and `cobalt/` folders and the built `dist-web/` folder in one directory on the server, then start it there. The first start builds both the download service and the cobalt service, which takes longer and needs about 2 GB of disk space in total on a 64-bit system:

   ```bash
   docker compose up -d
   ```

   The app is now available only on the server itself, at `http://localhost:8088`.

2. **Before publishing the address**, create a self-hosted application for your hostname under **Zero Trust > Access controls > Applications**. Add a single **Allow** policy that lists the permitted **Emails**, and use **One-time PIN** to sign in.

3. Under **Networking > Tunnels > your tunnel > Routes**, add a published application that points your hostname to `http://localhost:8088`. In **Additional application settings**, turn on **Protect with Access** and enter your team name and the application's AUD tag.

4. Turn off Web Analytics and Rocket Loader for the hostname. Both inject scripts into the pages.

5. Open the address in a private window. You should see the Cloudflare sign-in page, not the app.

### Update

Rebuild the app and copy the new files. The server needs a restart only when `compose.yaml`, `Caddyfile`, `downloader/` or `cobalt/` changed: copy them too, then run `docker compose up -d --build --force-recreate`.

```bash
rsync -a --delete clean-app/dist-web/ <server>:<app-directory>/dist-web/
```

Browsers load the new version on the next reload. Tabs that stay open show a notice with a Reload button when you return to them.

### Updating cobalt

Pull upstream updates into the vendored `cobalt/` folder:

```bash
git subtree pull --prefix=cobalt https://github.com/imputnet/cobalt main --squash
```

Then copy `cobalt/` to the server and run `docker compose up -d --build --force-recreate`.

## Known limitations

- **PDF passwords** use the outdated RC4-128 cipher. Use Encrypt File (AES-256-GCM) for sensitive files. A forgotten password cannot be recovered.
- **PDF compression** shrinks JPEG and plain RGB or gray images. CMYK, JPEG 2000 and other special images keep their size, and a PDF without images barely gets smaller.
- **Protected PDFs** must go through Unlock PDF before editing.
- **Excel to PDF** produces image-based pages, and **Word to PDF** does not preserve complex layouts.
- **PDF to Word, Excel and Markdown** keep text, headings, lists and simple tables, but not images, bold or italic text, or exact layout. Scanned PDFs do not work because there is no OCR. Check converted tables before relying on them.
- **The Video tools** handle single public videos from supported sites (one downloader per site), up to 1080p, 2 hours and 2 GB, one at a time (for posts with several items, the first video is saved). Sites change often; the service updates yt-dlp once a day before a download, but some videos can still fail. Downloading may be against the site's terms, so keep the app behind the email allowlist.
- **Large files** are limited by the memory of your device.
- **Removed users** cannot sign in again, but the copy cached in their browser keeps working.

## Development

Requires Node.js 22. Run these commands in `clean-app/`:

| Command | Purpose |
| --- | --- |
| `npm ci` | Install dependencies |
| `npm run dev` | Start the development server |
| `npm run build` | Type-check and build into `dist-web/` |
| `npm run test:unit` | Run the unit tests |
| `npm run test:e2e` | Run the browser tests against the latest build |

The browser tests need Chromium (`npx playwright install chromium`).

The download service has its own tests: run `python3 -m unittest` in `downloader/`.

Built with React, TypeScript, Vite and Tailwind CSS. The conversion code is in `src/engines/`, the tool interfaces are in `src/tools/`, and the translations are in `src/i18n/`.

## License and credits

The app is released under the [MIT License](LICENSE). Bufuverter is based on [ToolBox](https://github.com/jellykitsite/jellykitsite.github.io) by Vishal Arora, and its category list follows [jellykit.dev](https://jellykit.dev). It is not affiliated with either project.

The `cobalt/` folder is [cobalt](https://github.com/imputnet/cobalt) by imput, licensed under [AGPL-3.0](cobalt/LICENSE).

The embedded Noto fonts are licensed under the [SIL Open Font License](clean-app/src/assets/fonts/OFL.txt).

Unlock PDF uses [qpdf](https://github.com/qpdf/qpdf), licensed under the [Apache License 2.0](clean-app/public/licenses/qpdf.txt).

The Video tools use [yt-dlp](https://github.com/yt-dlp/yt-dlp), [Deno](https://deno.com) and [FFmpeg](https://ffmpeg.org), which are installed when the service is built.
