"""Downloads YouTube and X videos with yt-dlp for the Video Downloader tool.

There is no login here: Caddy is the only way in, and Cloudflare Access guards Caddy.
"""

import json
import os
import re
import secrets
import shutil
import signal
import subprocess
import sys
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import quote

WORK = Path('/tmp/downloads')
YT_DLP = ['yt-dlp']
MAX_JOBS = 10
# Room for one 2 GB video while its parts are merged.
MIN_FREE_BYTES = 4 * 1024**3
JOB_SECONDS = 30 * 60
KEEP_SECONDS = 30 * 60
UPDATE_SECONDS = 24 * 60 * 60

FORMATS = {
    'mp4': ['-S', 'vcodec:h264,res:1080,acodec:aac', '--merge-output-format', 'mp4', '--remux-video', 'mp4'],
    'mp3': ['-x', '--audio-format', 'mp3', '--audio-quality', '192K'],
}
TYPES = {'.mp4': 'video/mp4', '.mp3': 'audio/mpeg'}

YOUTUBE = re.compile(
    r'(?:https?://)?(?:(?:(?:www|m|music)\.)?youtube\.com/(?:watch\?(?:\S*&)?v=|shorts/|live/|embed/)|youtu\.be/)'
    r'([\w-]{11})(?:[?&#/]\S*)?',
    re.ASCII | re.IGNORECASE,
)
X = re.compile(
    r'(?:https?://)?(?:(?:www|m|mobile)\.)?(?:x|twitter)\.com/(?:i/web|\w+)/status/(\d+)(/video/\d)?(?:[?#/]\S*)?',
    re.ASCII | re.IGNORECASE,
)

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


def yt_dlp(url, fmt, folder):
    return [
        *YT_DLP, '--ignore-config', '--no-playlist', '--playlist-items', '1',
        # A post on X can point anywhere; without this yt-dlp would follow it, even into the home network.
        '--use-extractors', 'youtube,twitter',
        '--match-filters', '!is_live & duration<=?7200', '--max-filesize', '2G',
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


def run(job_id, url, fmt):
    job = jobs[job_id]
    folder = WORK / job_id
    job['status'] = 'running'
    try:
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
            url, fmt = video_url(data['url']), data['format']
        except (ValueError, TypeError, KeyError):
            return self.reply(400, {'error': 'Invalid request.'})
        if not url or fmt not in ('mp4', 'mp3'):
            return self.reply(400, {'error': 'Paste a link to a single YouTube or X video.'})
        if sum(job['status'] in ('queued', 'running') for job in list(jobs.values())) >= MAX_JOBS:
            return self.reply(429, {'error': 'Too many downloads right now. Try again in a few minutes.'})
        if shutil.disk_usage(WORK.parent).free < MIN_FREE_BYTES:
            return self.reply(507, {'error': 'The server is low on disk space. Try again in 30 minutes.'})
        job_id = secrets.token_urlsafe(16)
        jobs[job_id] = {'status': 'queued'}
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
            self.send_header('Content-Type', TYPES.get(job['file'].suffix, 'application/octet-stream'))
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
