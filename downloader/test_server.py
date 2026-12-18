import http.client
import json
import ssl
import sys
import tempfile
import threading
import time
import unittest
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from unittest import mock

import server

YT = 'https://www.youtube.com/watch?v=aqz-KE-bpKQ'

# Stands in for yt-dlp: the video id picks the outcome.
FAKE = r'''
import pathlib, sys, time
url, folder = sys.argv[-1], pathlib.Path(sys.argv[sys.argv.index('-P') + 1])
if 'error' in url: sys.exit('WARNING: x\nERROR: [youtube] This video is unavailable')
if 'other' in url: sys.exit('ERROR: No suitable extractor found for URL http://127.0.0.1/')
if 'slow' in url: time.sleep(30)
if 'skip' in url: sys.exit(0)
out = folder / 'Çığ "ses" 🎬 [id].mp4'
out.write_bytes(b'video')
print(out)
'''


class LinkTest(unittest.TestCase):
    def test_share_links_become_one_clean_video_address(self):
        for link in [
            'https://www.youtube.com/watch?v=aqz-KE-bpKQ',
            'https://www.youtube.com/watch?app=desktop&v=aqz-KE-bpKQ&list=PL123&index=2',
            'https://youtu.be/aqz-KE-bpKQ?si=abc',
            'youtube.com/shorts/aqz-KE-bpKQ',
            ' https://music.youtube.com/watch?v=aqz-KE-bpKQ ',
            'https://m.youtube.com/live/aqz-KE-bpKQ?feature=share',
        ]:
            self.assertEqual(server.video_url(link), YT, link)
        for link in ['https://x.com/user/status/123?s=20', 'https://twitter.com/i/web/status/123', 'mobile.twitter.com/a_b/status/123/photo/1']:
            self.assertEqual(server.video_url(link), 'https://x.com/i/status/123', link)
        self.assertEqual(server.video_url('https://x.com/u/status/123/video/2'), 'https://x.com/i/status/123/video/2')

    def test_everything_else_is_refused(self):
        for link in [
            '', 'hello', 'http://127.0.0.1:8088/', 'file:///etc/passwd', '--exec=id',
            'https://youtube.com.evil.test/watch?v=aqz-KE-bpKQ', 'https://evil.test/youtu.be/aqz-KE-bpKQ',
            'https://evil.test/?u=https://youtu.be/aqz-KE-bpKQ', 'https://youtube.com@evil.test/watch?v=aqz-KE-bpKQ',
            'https://notx.com/u/status/123', 'https://www.youtube.com/playlist?list=PL123', 'https://x.com/user',
            'https://youtu.be/aqz-KE-bpKQextra', 'https://www.instagram.com/reel/abc/', None, 5,
        ]:
            self.assertIsNone(server.video_url(link), link)

    def test_yt_dlp_is_limited_to_the_two_sites(self):
        command = server.yt_dlp(YT, 'mp3', '/tmp/x')
        self.assertEqual(command[command.index('--use-extractors') + 1], 'youtube,twitter')
        self.assertEqual(command[-2:], ['--', YT])

    def test_cobalt_url_accepts_supported_sites(self):
        cases = [
            (' https://www.instagram.com/reel/abc/?igsh=x#frag ', 'https://www.instagram.com/reel/abc/?igsh=x'),
            ('https://vm.tiktok.com/ZMabc/', 'https://vm.tiktok.com/ZMabc/'),
            ('https://www.tiktok.com/@a.b/video/123', 'https://www.tiktok.com/@a.b/video/123'),
            ('https://www.reddit.com/r/python/comments/abc123/title/', 'https://www.reddit.com/r/python/comments/abc123/title/'),
            ('http://vimeo.com./123', 'https://vimeo.com/123'),
            ('https://pin.it/abc', 'https://pin.it/abc'),
            ('https://bsky.app/profile/alice.bsky.social/post/3k2', 'https://bsky.app/profile/alice.bsky.social/post/3k2'),
            ('https://v.redd.it/abc123', 'https://v.redd.it/abc123'),
            ('https://fb.watch/abc123/', 'https://fb.watch/abc123/'),
            ('https://b23.tv/abc123', 'https://b23.tv/abc123'),
            ('instagram.com/reel/abc/', 'https://instagram.com/reel/abc/'),
            ('www.tiktok.com/@a/video/1', 'https://www.tiktok.com/@a/video/1'),
            ('https://pinterest.ca/pin/1/', 'https://pinterest.ca/pin/1/'),
            ('https://www.pinterest.co.uk/pin/1/', 'https://www.pinterest.co.uk/pin/1/'),
            ('https://pinterest.com.tr/pin/1/', 'https://pinterest.com.tr/pin/1/'),
        ]
        for raw, expected in cases:
            self.assertEqual(server.cobalt_url(raw), expected, raw)

    def test_cobalt_url_refuses_unsafe_or_yt_dlp_links(self):
        for link in [
            'instagram.com.evil.test/reel/x',
            'https://instagram.com.evil.test/reel/x',
            'https://tiktok.com@evil.test/x',
            'https://evil.test/?u=https://vm.tiktok.com/x',
            'https://www.instagram.com:8443/reel/x',
            'file:///etc/passwd',
            'http://127.0.0.1/',
            'https://notinstagram.com/reel/x',
            'evil.test/instagram.com',
            'https://pinterest.evil.test.com/pin/1/',
            'https://notpinterest.ca/pin/1/',
            YT,
            'https://youtu.be/aqz-KE-bpKQ',
            'https://x.com/user/status/123',
            'https://twitter.com/user/status/123',
            None,
            5,
        ]:
            self.assertIsNone(server.cobalt_url(link), link)


class FakeCobalt(BaseHTTPRequestHandler):
    def log_message(self, format, *args):
        pass

    def send_json(self, status, data):
        body = json.dumps(data).encode()
        self.send_response(status)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self):
        assert self.headers.get('Accept') == 'application/json'
        assert self.headers.get('Content-Type') == 'application/json'
        body = json.loads(self.rfile.read(int(self.headers['Content-Length'])))
        self.server.last_request = body
        host, port = self.server.server_address
        base = f'http://{host}:{port}'
        url = body['url']
        cdn = getattr(self.server, 'cdn_base', base)
        if 'tunnel-ssrf' in url:
            return self.send_json(200, {'status': 'tunnel', 'url': f'{cdn}/reel.mp4', 'filename': 'reel.mp4'})
        if 'tunnel-empty' in url:
            return self.send_json(200, {'status': 'tunnel', 'url': f'{base}/empty', 'filename': 'clip.mp3'})
        if 'tunnel-jpg' in url:
            return self.send_json(200, {'status': 'tunnel', 'url': f'{base}/media', 'filename': 'x.jpg'})
        if 'tunnel-webm' in url:
            return self.send_json(200, {'status': 'tunnel', 'url': f'{base}/media', 'filename': 'clip.webm'})
        if 'tunnel' in url:
            return self.send_json(200, {'status': 'tunnel', 'url': f'{base}/media', 'filename': '../reel.mp4'})
        if 'picker-ssrf' in url:
            return self.send_json(200, {
                'status': 'picker',
                'picker': [{'type': 'video', 'url': f'{cdn}/clip.mp4'}],
            })
        if 'picker-audio' in url:
            return self.send_json(200, {
                'status': 'picker',
                'url': f'{base}/audio',
                'picker': [{'type': 'photo', 'url': f'{base}/photo.jpg'}],
            })
        if 'picker-video' in url:
            return self.send_json(200, {
                'status': 'picker',
                'picker': [
                    {'type': 'photo', 'url': f'{cdn}/photo.jpg'},
                    {'type': 'video', 'url': f'{cdn}/clip.mp4'},
                ],
            })
        if 'picker-photo' in url:
            return self.send_json(200, {
                'status': 'picker',
                'picker': [{'type': 'photo', 'url': f'{base}/photo.jpg'}],
            })
        if 'private' in url:
            return self.send_json(400, {'status': 'error', 'error': {'code': 'error.api.content.post.private'}})
        if 'slow' in url:
            return self.send_json(200, {'status': 'tunnel', 'url': f'{base}/slow', 'filename': 'slow.mp4'})
        return self.send_json(400, {'status': 'error', 'error': {'code': 'error.api.unknown'}})

    def do_GET(self):
        if self.path == '/slow':
            time.sleep(2)
        payload = b'' if self.path == '/empty' else b'cobalt-video'
        try:
            self.send_response(200)
            self.send_header('Content-Length', str(len(payload)))
            self.end_headers()
            self.wfile.write(payload)
        except ConnectionError:
            pass


class ApiTest(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        fake = Path(folder.name, 'fake.py')
        fake.write_text(FAKE)
        for name, value in {'WORK': Path(folder.name, 'work'), 'YT_DLP': [sys.executable, str(fake)], 'update': lambda: None}.items():
            patch = mock.patch.object(server, name, value)
            patch.start()
            self.addCleanup(patch.stop)
        server.jobs.clear()
        self.http = ThreadingHTTPServer(('127.0.0.1', 0), server.Handler)
        threading.Thread(target=self.http.serve_forever, daemon=True).start()
        self.addCleanup(self.http.server_close)
        self.addCleanup(self.http.shutdown)

    def call(self, method, path, body=None, kind='application/json'):
        connection = http.client.HTTPConnection(*self.http.server_address, timeout=10)
        self.addCleanup(connection.close)
        connection.request(method, path, body, {'Content-Type': kind} if body else {})
        response = connection.getresponse()
        return response, response.read()

    def start(self, link, fmt='mp4'):
        response, body = self.call('POST', '/api/download', json.dumps({'url': link, 'format': fmt}))
        self.assertEqual(response.status, 202, body)
        return '/api/download/' + json.loads(body)['id']

    def finish(self, link, fmt='mp4'):
        path = self.start(link, fmt)
        for _ in range(200):
            state = json.loads(self.call('GET', path)[1])
            if state['status'] in ('done', 'error'):
                return path, state
            time.sleep(0.05)
        self.fail('job did not finish')

    def test_finished_file_keeps_its_name(self):
        path, state = self.finish(YT)
        self.assertEqual(state, {'status': 'done'})
        response, body = self.call('GET', path + '/file')
        self.assertEqual((response.status, body), (200, b'video'))
        self.assertEqual(response.headers['Content-Type'], 'video/mp4')
        self.assertIn("filename*=UTF-8''%C3%87%C4%B1%C4%9F%20%22ses%22", response.headers['Content-Disposition'])

    def test_failures_say_why_and_leave_no_files(self):
        path, state = self.finish('https://youtu.be/error-error')
        self.assertEqual(state, {'status': 'error', 'error': '[youtube] This video is unavailable'})
        self.assertEqual(self.call('GET', path + '/file')[0].status, 404)
        self.assertIn('2 hours', self.finish('https://youtu.be/skip-skip-s')[1]['error'])
        self.assertIn('another site', self.finish('https://youtu.be/other-other')[1]['error'])
        with mock.patch.object(server, 'JOB_SECONDS', 0.5):
            self.assertIn('too long', self.finish('https://youtu.be/slow-slow-s')[1]['error'])
        self.assertEqual(list(server.WORK.iterdir()), [])

    def test_files_expire(self):
        with mock.patch.object(server, 'KEEP_SECONDS', 0.3):
            path, _ = self.finish(YT)
            time.sleep(0.8)
        self.assertEqual(self.call('GET', path)[0].status, 404)
        self.assertEqual(list(server.WORK.iterdir()), [])

    def test_bad_requests(self):
        for body in ['{"url": "http://127.0.0.1/", "format": "mp4"}', json.dumps({'url': YT, 'format': 'exe'}), '[]', 'nope']:
            self.assertEqual(self.call('POST', '/api/download', body)[0].status, 400, body)
        # A form on another site can only send these types, so refusing them stops cross-site requests.
        self.assertEqual(self.call('POST', '/api/download', json.dumps({'url': YT, 'format': 'mp4'}), 'text/plain')[0].status, 415)
        self.assertEqual(self.call('GET', '/api/download/../../etc/passwd')[0].status, 404)

    def test_full_queue_is_refused(self):
        body = json.dumps({'url': YT, 'format': 'mp3'})
        with mock.patch.object(server, 'MAX_JOBS', 1), mock.patch.object(server, 'JOB_SECONDS', 1):
            self.start('https://youtu.be/slow-slow-s')
            self.assertEqual(self.call('POST', '/api/download', body)[0].status, 429)
            time.sleep(1.5)
            self.finish(YT)
            self.finish(YT)  # A finished download must not take a place in the queue.

    def test_low_disk_space_is_refused(self):
        with mock.patch.object(server, 'MIN_FREE_BYTES', 2**62):
            response, body = self.call('POST', '/api/download', json.dumps({'url': YT, 'format': 'mp4'}))
        self.assertEqual(response.status, 507)
        self.assertIn('disk space', body.decode())

    def start_cobalt(self):
        cobalt = ThreadingHTTPServer(('127.0.0.1', 0), FakeCobalt)
        cdn = ThreadingHTTPServer(('127.0.0.1', 0), FakeCobalt)
        for srv in (cobalt, cdn):
            threading.Thread(target=srv.serve_forever, daemon=True).start()
            self.addCleanup(srv.server_close)
            self.addCleanup(srv.shutdown)
        cobalt.cdn_base = f'http://{cdn.server_address[0]}:{cdn.server_address[1]}'
        host, port = cobalt.server_address
        patch = mock.patch.object(server, 'COBALT', f'http://{host}:{port}/')
        patch.start()
        self.addCleanup(patch.stop)
        return cobalt

    def test_cobalt_tunnel_and_picker_downloads(self):
        cobalt = self.start_cobalt()
        update_mock = mock.Mock()
        with mock.patch.object(server, 'update', update_mock):
            path, state = self.finish('https://www.instagram.com/reel/tunnel/?igsh=x')
            self.assertEqual(state, {'status': 'done'})
            response, body = self.call('GET', path + '/file')
            self.assertEqual((response.status, body), (200, b'cobalt-video'))
            self.assertEqual(response.headers['Content-Type'], 'video/mp4')
            self.assertIn("filename*=UTF-8''reel.mp4", response.headers['Content-Disposition'])
            self.assertEqual(cobalt.last_request['downloadMode'], 'auto')
            self.assertIs(cobalt.last_request['alwaysProxy'], True)

            path, state = self.finish('https://www.instagram.com/reel/tunnel-webm/')
            self.assertEqual(state, {'status': 'done'})
            response, body = self.call('GET', path + '/file')
            self.assertEqual((response.status, body), (200, b'cobalt-video'))
            self.assertEqual(response.headers['Content-Type'], 'video/webm')

            with mock.patch.object(server, 'is_public_https', return_value=True):
                path, state = self.finish('https://www.instagram.com/p/picker-video/')
            self.assertEqual(state, {'status': 'done'})
            response, body = self.call('GET', path + '/file')
            self.assertEqual((response.status, body), (200, b'cobalt-video'))
            self.assertIn("filename*=UTF-8''clip.mp4", response.headers['Content-Disposition'])

            path, state = self.finish('https://www.tiktok.com/@a.b/video/picker-audio', 'mp3')
            self.assertEqual(state, {'status': 'done'})
            self.assertEqual(cobalt.last_request['downloadMode'], 'audio')
            response, body = self.call('GET', path + '/file')
            self.assertEqual((response.status, body), (200, b'cobalt-video'))
            self.assertEqual(response.headers['Content-Type'], 'audio/mpeg')

            update_mock.assert_not_called()

    def test_cobalt_errors_and_limits(self):
        self.start_cobalt()
        _, state = self.finish('https://www.instagram.com/reel/tunnel-empty/', 'mp3')
        self.assertEqual(state, {'status': 'error', 'error': 'The site sent an empty file. Try again later.'})

        _, state = self.finish('https://www.instagram.com/reel/tunnel-jpg/')
        self.assertEqual(state, {'status': 'error', 'error': 'This post has no video.'})

        _, state = self.finish('https://www.instagram.com/p/picker-photo/')
        self.assertEqual(state, {'status': 'error', 'error': 'This post has no video.'})

        _, state = self.finish('https://www.instagram.com/p/picker-video/', 'mp3')
        self.assertEqual(state, {'status': 'error', 'error': 'This post has several items. Download it as MP4.'})

        _, state = self.finish('https://www.instagram.com/p/picker-ssrf/')
        self.assertEqual(state, {'status': 'error', 'error': 'The download service is not answering. Try again later.'})
        self.assertFalse(server.is_public_https('https://127.0.0.1/clip.mp4'))

        _, state = self.finish('https://www.instagram.com/reel/tunnel-ssrf/')
        self.assertEqual(state, {'status': 'error', 'error': 'The download service is not answering. Try again later.'})

        _, state = self.finish('https://www.instagram.com/p/private/')
        self.assertEqual(state['status'], 'error')
        self.assertIn('private', state['error'].lower())

        _, state = self.finish('https://www.instagram.com/p/unknown/')
        self.assertEqual(state, {'status': 'error', 'error': 'The site refused this link.'})

        with mock.patch.object(server, 'MAX_BYTES', 4):
            _, state = self.finish('https://www.instagram.com/reel/tunnel/')
        self.assertEqual(state['status'], 'error')
        self.assertIn('2 GB', state['error'])

        with mock.patch.object(server, 'JOB_SECONDS', 0.3):
            _, state = self.finish('https://www.instagram.com/reel/slow/')
        self.assertEqual(state['status'], 'error')
        self.assertIn('too long', state['error'])

        real_urlopen = server.urlopen
        def ssl_on_media(req, *args, **kwargs):
            if isinstance(req, str):
                raise ssl.SSLError('[SSL: CERTIFICATE_VERIFY_FAILED] cert failed')
            return real_urlopen(req, *args, **kwargs)
        with mock.patch.object(server, 'urlopen', ssl_on_media):
            _, state = self.finish('https://www.instagram.com/reel/tunnel/')
        self.assertEqual(state, {'status': 'error', 'error': 'The download service is not answering. Try again later.'})

        self.assertEqual(list(server.WORK.iterdir()), [])

    def test_bad_request_error_mentions_supported_site(self):
        response, body = self.call('POST', '/api/download', '{"url": "http://127.0.0.1/", "format": "mp4"}')
        self.assertEqual(response.status, 400)
        self.assertEqual(json.loads(body)['error'], 'Paste a link to a single video from a supported site.')


if __name__ == '__main__':
    unittest.main()
