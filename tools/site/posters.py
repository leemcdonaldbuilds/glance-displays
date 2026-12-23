"""Stills for the help guide drawings: site/img/anim/guide-NAME-poster.webp.

The site shows the still until the drawing starts, and keeps it when the visitor asks for
less motion. Each still is the standalone page site/anim/guide-NAME.html held at one second
(?t=), screenshot by headless Edge at 1440 x 900 and saved as WebP with Pillow.
The full renderer in tools/anim (render.mjs) also writes into docs/, which these do not need.

    python tools/site/posters.py               every guide
    python tools/site/posters.py pair-tv kvm   only these"""
import http.server, pathlib, subprocess, sys, tempfile, threading, functools, os
from PIL import Image

ROOT = pathlib.Path(__file__).resolve().parents[2]
SITE = ROOT / 'site'
# guide: the second shown in its still
STILLS = {'first-scene': 11.7, 'switch-monitor': 7.6, 'kvm': 7.6, 'pair-tv': 8.9, 'phone-remote': 6.6, 'link-computers': 6.6, 'backup': 3.8}
EDGE = next((p for p in [os.environ.get('EDGE_PATH', ''), r'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe', r'C:\Program Files\Microsoft\Edge\Application\msedge.exe'] if p and os.path.exists(p)), None)

names = sys.argv[1:] or list(STILLS)
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass
handler = functools.partial(Quiet, directory=str(SITE))
server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), handler)
threading.Thread(target=server.serve_forever, daemon=True).start()
port = server.server_address[1]
try:
    with tempfile.TemporaryDirectory() as tmp:
        for name in names:
            png = pathlib.Path(tmp) / f'{name}.png'
            url = f'http://127.0.0.1:{port}/anim/guide-{name}.html?t={STILLS[name]}'
            subprocess.run([EDGE, '--headless', '--disable-gpu', '--hide-scrollbars', '--force-color-profile=srgb', f'--user-data-dir={tmp}/profile',
                            '--window-size=720,450', '--force-device-scale-factor=2', '--virtual-time-budget=3000', f'--screenshot={png}', url],
                           check=True, capture_output=True, timeout=120)
            out = SITE / 'img' / 'anim' / f'guide-{name}-poster.webp'
            Image.open(png).convert('RGB').resize((1440, 900), Image.LANCZOS).save(out, 'WEBP', quality=82, method=6)
            print('wrote', out.relative_to(ROOT), out.stat().st_size // 1024, 'KB')
finally:
    server.shutdown()
