"""Downloads videos with yt-dlp (YouTube, X) and cobalt (other supported sites) for the Video Downloader tool.

There is no login here: Caddy is the only way in, and Cloudflare Access guards Caddy.
"""

import ipaddress
import json
import os
import re
import secrets
import shutil
import signal
import socket
import subprocess
import sys
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from http.client import HTTPException
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.error import HTTPError
from urllib.parse import quote, urlsplit
from urllib.request import Request, urlopen

WORK = Path('/tmp/downloads')
YT_DLP = ['yt-dlp']
COBALT = 'http://cobalt:9000/'
MAX_JOBS = 10
MAX_BYTES = 2 * 1024**3
# Room for one 2 GB video while its parts are merged.
MIN_FREE_BYTES = 2 * MAX_BYTES
JOB_SECONDS = 30 * 60
KEEP_SECONDS = 30 * 60
UPDATE_SECONDS = 24 * 60 * 60

FORMATS = {
    'mp4': ['-S', 'vcodec:h264,res:1080,acodec:aac', '--merge-output-format', 'mp4', '--remux-video', 'mp4'],
    'mp3': ['-x', '--audio-format', 'mp3', '--audio-quality', '192K'],
}
TYPES = {
    '.mp4': 'video/mp4',
    '.webm': 'video/webm',
    '.mov': 'video/quicktime',
    '.mkv': 'video/x-matroska',
    '.mp3': 'audio/mpeg',
    '.m4a': 'audio/mp4',
    '.ogg': 'audio/ogg',
    '.opus': 'audio/opus',
    '.wav': 'audio/wav',
}
MEDIA_SUFFIXES = {
    'mp4': frozenset({'.mp4', '.webm', '.mov', '.mkv'}),
    'mp3': frozenset({'.mp3', '.m4a', '.ogg', '.opus', '.wav'}),
}

YOUTUBE = re.compile(
    r'(?:https?://)?(?:(?:(?:www|m|music)\.)?youtube\.com/(?:watch\?(?:\S*&)?v=|shorts/|live/|embed/)|youtu\.be/)'
    r'([\w-]{11})(?:[?&#/]\S*)?',
    re.ASCII | re.IGNORECASE,
)
X = re.compile(
    r'(?:https?://)?(?:(?:www|m|mobile)\.)?(?:x|twitter)\.com/(?:i/web|\w+)/status/(\d+)(/video/\d)?(?:[?#/]\S*)?',
    re.ASCII | re.IGNORECASE,
)

# Service domains, altDomains and short-link hosts from cobalt/api/src/processing/{service-config,url}.js (excluding YouTube and X).
COBALT_DOMAINS = frozenset({
    'b23.tv', 'bilibili.com', 'bilibili.tv', 'bsky.app', 'dai.ly', 'dailymotion.com',
    'ddinstagram.com', 'facebook.com', 'fb.watch', 'instagram.com', 'loom.com',
    'newgrounds.com', 'ok.ru', 'pin.it', 'pinterest.com', 'redd.it', 'reddit.com',
    'rutube.ru', 'snapchat.com', 'soundcloud.com', 'streamable.com', 'tiktok.com',
    'tumblr.com', 'twitch.tv', 'vimeo.com', 'vk.com', 'vk.ru', 'vkvideo.ru',
})
PINTEREST = re.compile(r'(?:[a-z0-9-]+\.)*pinterest\.(?:(?:co|com)\.[a-z]{2}|[a-z]{2,6})')

COBALT_ERRORS = {
    'content.post.private': 'This post is from a private account.',
    'content.video.private': 'This video is private.',
    'content.post.age': 'This post is age-restricted and cannot be downloaded anonymously.',
    'content.video.age': 'This video is age-restricted and cannot be downloaded anonymously.',
    'content.video.unavailable': 'This video is unavailable or restricted.',
    'content.post.unavailable': 'This post is unavailable or does not exist.',
    'fetch.rate': 'The site is rate limiting downloads right now; try again in a moment.',
    'rate_exceeded': 'Too many requests right now; try again in a moment.',
    'link.unsupported': 'That link format is not recognized; paste a link to a single video.',
    'fetch.fail': 'Could not fetch video information from that site.',
    'fetch.empty': 'Could not find any downloadable media at that link.',
    'content.too_long': 'This media is too long to download.',
}

jobs = {}
worker = ThreadPoolExecutor(max_workers=1)
last_update = 0.0


def video_url(link):
    """Rebuilds the address from the video id, so yt-dlp never sees what the user typed."""
    if not isinstance(link, str):
        return None
    if match := YOUTUBE.fullmatch(link.strip()):
        return f'https://www.youtube.com/watch?v={match[1]}'
    if match := X.fullmatch(link.strip()):
        return f'https://x.com/i/status/{match[1]}{match[2] or ""}'
    return None


def cobalt_url(link):
    """Validates a link against cobalt's supported domains and rebuilds it cleanly."""
    if not isinstance(link, str):
        return None
    text = link.strip()
    if not text or any(ch <= ' ' for ch in text):
        return None
    if '://' not in text:
        text = 'https://' + text
    parsed = urlsplit(text)
    if parsed.scheme not in ('http', 'https') or '@' in parsed.netloc or ':' in parsed.netloc:
        return None
    host = (parsed.hostname or '').lower().removesuffix('.')
    if not host or host.startswith('.') or '..' in host or not re.fullmatch(r'[a-z0-9.-]+', host):
        return None
    if not (any(host == domain or host.endswith('.' + domain) for domain in COBALT_DOMAINS) or PINTEREST.fullmatch(host)):
        return None
    return f'https://{host}{parsed.path}' + (f'?{parsed.query}' if parsed.query else '')


def is_public_https(url):
    # shortcut: no re-check after redirects or DNS rebinding; upgrade if picker hosts stop being the sites' CDNs.
    parsed = urlsplit(url)
    if parsed.scheme != 'https' or not parsed.hostname:
        return False
    try:
        infos = socket.getaddrinfo(parsed.hostname, parsed.port or 443, type=socket.SOCK_STREAM)
    except (OSError, ValueError):
        return False
    return bool(infos) and all(ipaddress.ip_address(info[4][0]).is_global for info in infos)


def yt_dlp(url, fmt, folder):
    return [
        *YT_DLP, '--ignore-config', '--no-playlist', '--playlist-items', '1',
        # A post on X can point anywhere; without this yt-dlp would follow it, even into the home network.
        '--use-extractors', 'youtube,twitter',
        '--match-filters', '!is_live & duration<=?7200', '--max-filesize', str(MAX_BYTES),
        '-P', str(folder), '-o', '%(title).80B [%(id)s].%(ext)s', '--print', 'after_move:filepath',
        *FORMATS[fmt], '--', url,
    ]


def update():
    """YouTube breaks old yt-dlp versions often. A failed update keeps the installed one."""
    global last_update
    if time.time() - last_update < UPDATE_SECONDS:
        return
    last_update = time.time()
    try:
        subprocess.run([sys.executable, '-m', 'pip', 'install', '-qU', 'yt-dlp[default,deno]'], timeout=600, check=True)
    except subprocess.SubprocessError as error:
        print('yt-dlp update failed:', error, file=sys.stderr, flush=True)


def download(url, fmt, folder):
    folder.mkdir(parents=True)
    # Own process group, so a timeout also stops the ffmpeg and Deno it started.
    process = subprocess.Popen(
        yt_dlp(url, fmt, folder), stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, start_new_session=True
    )
    try:
        out, err = process.communicate(timeout=JOB_SECONDS)
    except subprocess.TimeoutExpired:
        os.killpg(process.pid, signal.SIGKILL)
        process.communicate()
        raise RuntimeError('The download took too long and was stopped.')
    if process.returncode:
        if 'No suitable extractor' in err:
            raise RuntimeError('This post links to a video on another site, which is not supported.')
        errors = re.findall(r'^ERROR: (.*)', err, re.MULTILINE)
        raise RuntimeError(errors[-1][:300] if errors else 'The download failed.')
    if not out.strip():
        raise RuntimeError('This video is live, longer than 2 hours or larger than 2 GB.')
    return Path(out.strip().splitlines()[-1])


def from_cobalt(url, fmt, folder):
    deadline = time.monotonic() + JOB_SECONDS

    def left():
        seconds = deadline - time.monotonic()
        if seconds <= 0:
            raise RuntimeError('The download took too long and was stopped.')
        return min(60, seconds)

    def fail_network(error):
        if time.monotonic() >= deadline:
            raise RuntimeError('The download took too long and was stopped.') from error
        raise RuntimeError('The download service is not answering. Try again later.') from error

    payload = json.dumps({
        'url': url,
        'videoQuality': '1080',
        'downloadMode': 'audio' if fmt == 'mp3' else 'auto',
        'audioFormat': 'mp3',
        'filenameStyle': 'basic',
        'alwaysProxy': True,
    }).encode()
    request = Request(
        COBALT,
        data=payload,
        headers={'Accept': 'application/json', 'Content-Type': 'application/json'},
    )
    try:
        with urlopen(request, timeout=left()) as response:
            data = json.loads(response.read())
    except HTTPError as error:
        try:
            data = json.loads(error.read())
        except (OSError, ValueError):
            raise RuntimeError('The download service is not answering. Try again later.') from error
        finally:
            error.close()
    except (OSError, HTTPException, ValueError) as error:
        fail_network(error)

    if not isinstance(data, dict):
        raise RuntimeError('The download service is not answering. Try again later.')

    status = data.get('status')
    if status == 'error':
        code = (data.get('error') or {}).get('code', '')
        code = code.removeprefix('error.api.') if isinstance(code, str) else ''
        raise RuntimeError(COBALT_ERRORS.get(code, 'The site refused this link.'))
    if status in ('tunnel', 'redirect'):
        media_url, filename = data.get('url'), data.get('filename')
        allowed = isinstance(media_url, str) and media_url.startswith(COBALT)
    elif status == 'picker':
        if fmt == 'mp3':
            media_url = data.get('audio') or data.get('url')
            if not (isinstance(media_url, str) and media_url.startswith(COBALT)):
                raise RuntimeError('This post has several items. Download it as MP4.')
            filename, allowed = data.get('audioFilename') or data.get('filename'), True
        else:
            items = data.get('picker') if isinstance(data.get('picker'), list) else []
            video = next((item for item in items if isinstance(item, dict) and item.get('type') == 'video' and item.get('url')), None)
            if not video:
                raise RuntimeError('This post has no video.')
            media_url, filename = video['url'], video.get('filename')
            allowed = isinstance(media_url, str) and (media_url.startswith(COBALT) or is_public_https(media_url))
    else:
        raise RuntimeError('The download service is not answering. Try again later.')

    if not allowed:
        raise RuntimeError('The download service is not answering. Try again later.')

    folder.mkdir(parents=True)
    try:
        with urlopen(media_url, timeout=left()) as response:
            length = response.headers.get('Content-Length')
            if length and length.isdigit() and int(length) > MAX_BYTES:
                raise RuntimeError('This video is larger than 2 GB.')
            raw_name = filename or response.headers.get_filename() or ''
            if not raw_name:
                url_name = Path(urlsplit(media_url).path).name
                raw_name = url_name if Path(url_name).suffix else f'video.{fmt}'
            name = Path(raw_name).name
            if name in ('', '.', '..'):
                name = f'video.{fmt}'
            out = folder / name
            total = 0
            with out.open('wb') as dest:
                while chunk := response.read(65536):
                    if time.monotonic() > deadline:
                        raise RuntimeError('The download took too long and was stopped.')
                    total += len(chunk)
                    if total > MAX_BYTES:
                        raise RuntimeError('This video is larger than 2 GB.')
                    dest.write(chunk)
    except (OSError, HTTPException) as error:
        fail_network(error)
    if total == 0:
        raise RuntimeError('The site sent an empty file. Try again later.')
    if out.suffix.lower() not in MEDIA_SUFFIXES[fmt]:
        raise RuntimeError('This post has no video.')
    return out


def run(job_id, url, fmt):
    job = jobs[job_id]
    folder = WORK / job_id
    job['status'] = 'running'
    try:
        if job.get('cobalt'):
            job['file'] = from_cobalt(url, fmt, folder)
        else:
            update()
            job['file'] = download(url, fmt, folder)
        job['status'] = 'done'
    except Exception as error:
        shutil.rmtree(folder, ignore_errors=True)
        job['error'] = str(error)
        job['status'] = 'error'
    timer = threading.Timer(KEEP_SECONDS, forget, [job_id])
    timer.daemon = True
    timer.start()


def forget(job_id):
    jobs.pop(job_id, None)
    shutil.rmtree(WORK / job_id, ignore_errors=True)


class Handler(BaseHTTPRequestHandler):
    def reply(self, status, data):
        body = json.dumps(data).encode()
        self.send_response(status)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', str(len(body)))
        self.send_header('Cache-Control', 'no-store')
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self):
        if self.path != '/api/download':
            return self.reply(404, {'error': 'Not found.'})
        # Other sites cannot send JSON here without a CORS permission this server never gives.
        if self.headers.get_content_type() != 'application/json':
            return self.reply(415, {'error': 'Send JSON.'})
        try:
            data = json.loads(self.rfile.read(min(int(self.headers['Content-Length']), 4096)))
            raw, fmt = data['url'], data['format']
        except (ValueError, TypeError, KeyError):
            return self.reply(400, {'error': 'Invalid request.'})
        url = video_url(raw)
        use_cobalt = not url
        if use_cobalt:
            url = cobalt_url(raw)
        if not url or fmt not in ('mp4', 'mp3'):
            return self.reply(400, {'error': 'Paste a link to a single video from a supported site.'})
        if sum(job['status'] in ('queued', 'running') for job in list(jobs.values())) >= MAX_JOBS:
            return self.reply(429, {'error': 'Too many downloads right now. Try again in a few minutes.'})
        if shutil.disk_usage(WORK.parent).free < MIN_FREE_BYTES:
            return self.reply(507, {'error': 'The server is low on disk space. Try again in 30 minutes.'})
        job_id = secrets.token_urlsafe(16)
        jobs[job_id] = {'status': 'queued', 'cobalt': use_cobalt}
        worker.submit(run, job_id, url, fmt)
        self.reply(202, {'id': job_id})

    def do_GET(self):
        match = re.fullmatch(r'/api/download/([\w-]+)(/file)?', self.path, re.ASCII)
        job = jobs.get(match[1]) if match else None
        if not job or (match[2] and job['status'] != 'done'):
            return self.reply(404, {'error': 'This download has expired. Start it again.'})
        if not match[2]:
            return self.reply(200, {key: job[key] for key in ('status', 'error') if key in job})
        try:
            file = job['file'].open('rb')
        except FileNotFoundError:
            return self.reply(404, {'error': 'This download has expired. Start it again.'})
        with file:
            self.send_response(200)
            self.send_header('Content-Type', TYPES.get(job['file'].suffix.lower(), 'application/octet-stream'))
            self.send_header('Content-Length', str(os.fstat(file.fileno()).st_size))
            self.send_header('Content-Disposition', f"attachment; filename*=UTF-8''{quote(job['file'].name)}")
            self.send_header('Cache-Control', 'no-store')
            self.end_headers()
            try:
                shutil.copyfileobj(file, self.wfile)
            except ConnectionError:
                pass  # The user cancelled the save.


if __name__ == '__main__':
    shutil.rmtree(WORK, ignore_errors=True)
    ThreadingHTTPServer(('', 8080), Handler).serve_forever()
