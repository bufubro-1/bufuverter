import http.client
import json
import sys
import tempfile
import threading
import time
import unittest
from http.server import ThreadingHTTPServer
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

    def finish(self, link):
        path = self.start(link)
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


if __name__ == '__main__':
    unittest.main()
