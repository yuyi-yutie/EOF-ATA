#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""EOFATA local dev server.

Serves dev_web3d/ as static files and adds a small save endpoint used by the
editors so a single click writes JSON straight into the repository folders
(maps/, r2d_quest/, r2d_techtree/, r2d_dialogue/) instead of the browser's
download directory.

POST /__save
    {"dir": "maps", "filename": "my_map.json", "text": "<json text>"}

Every other request is handled by SimpleHTTPRequestHandler, so the game and
all editors keep working exactly as before.
"""

import json
import os
import re
import sys
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse

WEB_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SAVE_DIRS = ('maps', 'r2d_quest', 'r2d_techtree', 'r2d_dialogue')
MAX_BODY = 16 * 1024 * 1024
WINDOWS_RESERVED = {
    'CON', 'PRN', 'AUX', 'NUL',
    'COM1', 'COM2', 'COM3', 'COM4', 'COM5', 'COM6', 'COM7', 'COM8', 'COM9',
    'LPT1', 'LPT2', 'LPT3', 'LPT4', 'LPT5', 'LPT6', 'LPT7', 'LPT8', 'LPT9',
}


def safe_filename(raw):
    name = str(raw or '').strip().replace('\\', '/').split('/')[-1].strip()
    name = name.rstrip('. ')
    if not name:
        return ''
    if not name.lower().endswith('.json'):
        name += '.json'
    if len(name) > 150:
        return ''
    if re.search(r'[\\/:*?"<>|\x00-\x1f]', name):
        return ''
    if name.split('.')[0].upper() in WINDOWS_RESERVED:
        return ''
    return name


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=WEB_ROOT, **kwargs)

    def do_POST(self):
        path = urlparse(self.path).path
        if path != '/__save':
            self.send_error(404, 'Not Found')
            return

        try:
            length = int(self.headers.get('Content-Length') or 0)
        except ValueError:
            length = 0
        if length <= 0:
            self._json(400, {'ok': False, 'error': '缺少请求内容'})
            return
        if length > MAX_BODY:
            self._json(413, {'ok': False, 'error': '内容过大'})
            return

        try:
            payload = json.loads(self.rfile.read(length).decode('utf-8'))
        except Exception:
            self._json(400, {'ok': False, 'error': 'JSON 格式错误'})
            return

        folder = str(payload.get('dir') or '').strip()
        name = safe_filename(payload.get('filename') or payload.get('name'))
        text = payload.get('text')
        if folder not in SAVE_DIRS:
            self._json(400, {'ok': False, 'error': '不允许导出到 ' + (folder or '(空)')})
            return
        if not name:
            self._json(400, {'ok': False, 'error': '文件名无效'})
            return
        if not isinstance(text, str) or not text.strip():
            self._json(400, {'ok': False, 'error': '没有可保存的内容'})
            return

        target_dir = os.path.join(WEB_ROOT, folder)
        target = os.path.join(target_dir, name)
        if os.path.commonpath([os.path.abspath(target), os.path.abspath(target_dir)]) != os.path.abspath(target_dir):
            self._json(400, {'ok': False, 'error': '路径无效'})
            return

        try:
            os.makedirs(target_dir, exist_ok=True)
            with open(target, 'w', encoding='utf-8', newline='\n') as f:
                f.write(text)
        except OSError as exc:
            self._json(500, {'ok': False, 'error': '写入失败：' + str(exc)})
            return

        self._json(200, {
            'ok': True,
            'path': folder + '/' + name,
            'bytes': os.path.getsize(target),
        })

    def _json(self, status, data):
        body = json.dumps(data, ensure_ascii=False).encode('utf-8')
        self.send_response(status)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(body)))
        self.send_header('Cache-Control', 'no-store')
        self.end_headers()
        self.wfile.write(body)


def main():
    try:
        sys.stdout.reconfigure(encoding='utf-8')
        sys.stderr.reconfigure(encoding='utf-8')
    except Exception:
        pass

    port = 8765
    if len(sys.argv) > 1:
        try:
            port = int(sys.argv[1])
        except ValueError:
            pass
    elif os.environ.get('EOFATA_PORT'):
        try:
            port = int(os.environ['EOFATA_PORT'])
        except ValueError:
            pass

    server = ThreadingHTTPServer(('127.0.0.1', port), Handler)
    print('EOFATA dev server: http://127.0.0.1:%d/' % port)
    print('Save endpoint: POST /__save (maps, r2d_quest, r2d_techtree, r2d_dialogue)')
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == '__main__':
    main()
