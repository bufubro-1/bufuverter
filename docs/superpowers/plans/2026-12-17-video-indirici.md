# Video Downloader Implementation Plan

> **For agentic workers:** Implemented inline with superpowers:executing-plans.

**Goal:** Download a YouTube or X video as MP4 or MP3 from a pasted link.

**Architecture:** A standard-library Python server runs yt-dlp one job at a time behind Caddy at `/api/download`. The React tool starts a job, polls it and links to the finished file.

**Tech Stack:** Python 3.13, yt-dlp, Deno, ffmpeg, Caddy, React.

**Spec:** [2026-12-17-video-indirici-design.md](../specs/2026-12-17-video-indirici-design.md)

## Global Constraints

- YouTube and X only; 1080p H.264 MP4, 192 kbps MP3; 2 hours, 2 GB, 10 waiting jobs, 4 GB free disk, 30 minutes per job, files kept 30 minutes.
- No new npm or Python dependency besides `yt-dlp[default,deno]`.
- Tool names stay English; Turkish gets `aka` and `shortDesc`.

## Review Focus

- Share links with extra parameters (`?si=`, `&list=`, `?s=20`) download the single video.
- A look-alike host (`youtube.com.evil.test`, `evil.test/youtu.be/…`) is refused.
- A post that links to another site must not make the server fetch it.
- A phone that loses its connection for a moment keeps waiting for its job.
- Titles with Turkish letters, emoji or quotes keep their file name.

### Task 1: Download service

**Files:** Create `downloader/server.py`, `downloader/test_server.py`, `downloader/Dockerfile` · Modify `compose.yaml`, `Caddyfile`

**Produces:**
- `POST /api/download` with JSON `{url, format: "mp4"|"mp3"}` → 202 `{id}`; 400, 415, 429 or 507 `{error}`
- `GET /api/download/<id>` → `{status: "queued"|"running"|"done"|"error", error?}`; 404 `{error}`
- `GET /api/download/<id>/file` → the file as an attachment

- [ ] Write `test_server.py` (unittest, fake yt-dlp): link parsing, command restrictions, finished file and name, yt-dlp error, skipped video, timeout, full queue, expiry, non-JSON POST. Run `python3 -m unittest -v` in `downloader/`: fails, no module.
- [ ] Write `server.py` until it passes.
- [ ] Add the Dockerfile, the compose service without ports, and the Caddy route that skips the index.html rewrite.
- [ ] Commit.

### Task 2: Tool page

**Files:** Create `src/tools/media/batch-m12-1.ts`, `batch-m12-1-ui.tsx`, `src/i18n/tools/m12_1.json`, `tests/e2e/video-downloader.spec.ts` · Modify `src/types/tool.ts`, `ToolShell.tsx`, `scripts/build-sw.mjs`, `specs/routes.json`, `catalog.test.ts`, `sw.test.ts`, both locales, `README.md`

**Consumes:** the API of Task 1.

- [ ] Write failing tests: 464 tools, the service worker ignores `/api/`, the browser flow (wait, dropped connection, save, error).
- [ ] Add the tool, the `online` flag that hides the "Runs in this browser" footer, and the service worker rule until they pass.
- [ ] Correct the privacy, home and about texts and the README.
- [ ] Commit.

### Task 3: Real check

- [ ] Run the unit, build and browser suites.
- [ ] Start Caddy and the service with compose on another port and download real YouTube and X links through the page.
