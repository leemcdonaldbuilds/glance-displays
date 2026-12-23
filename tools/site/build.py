"""Builds the site's extra pages (feature pages, help guides, comparisons, FAQ) from the
header and footer of site/features.html, so every page shares one look and one nav.

Run it from anywhere: python tools/site/build.py . It writes into site/ and also puts the
same nav into site/index.html and site/features.html. Page text lives in pages.py."""
import re, pathlib, html
from pages import PAGES, NAV

ROOT = pathlib.Path(__file__).resolve().parents[2] / 'site'
BASE = 'https://glancedisplays.com'
# One robot per page at most: pointing on help, waving on comparisons, cheering on the FAQ.
MASCOT = {'/help/': 'point', '/compare/': 'wave', '/faq.html': 'cheer'}

# Each part of the site has its own sharing picture. Pages not listed use the main one. tools/anim/og.py draws them.
CARDS = {'/features.html': 'og-features', '/features/remote.html': 'og-connect', '/help/': 'og-help', '/compare/': 'og-compare'}

def read(name):
    return (ROOT / name).read_text(encoding='utf-8')

src = read('features.html')

def absolute(block):
    """Local links and pictures become root-relative, so they work from a page in a folder."""
    block = re.sub(r'(href|src|srcset)="(?!https?:|#|/|mailto:|data:)', r'\1="/', block)
    block = re.sub(r'(srcset="[^"]*?), (?!/|https?:)', r'\1, /', block)
    block = block.replace('href="/index.html"', 'href="/"')
    return block

header = re.search(r'<header class="site-header".*?</header>', src, re.S).group(0)
footer = re.search(r'<footer class="site-footer">.*?</dialog>', src, re.S).group(0)
figures = {}
# A feature's media is everything from its feature-media opener to the end of the article,
# so the tabbed cables block comes along whole.
for m in re.finditer(r'(<(?:figure|div) class="feature-media".*?)\s*</article>', src, re.S):
    anim = re.search(r'data-anim="([a-z]+)"', m.group(1))
    if anim:  # a plain screenshot has no drawing to borrow
        figures.setdefault(anim.group(1), m.group(1))
# The devices drawing sits in its own figure; dress it as a feature-media one.
m = re.search(r'<figure class="devices-media"[^>]*>.*?</figure>', src, re.S)
figures['devices'] = re.sub(r'^<figure class="devices-media"[^>]*>', '<figure class="feature-media">', m.group(0))

def nav_html(current):
    links = []
    for href, label in NAV:
        if href == '/#build':  # the header has a Download button instead
            continue
        here = ' aria-current="page"' if href == current else ''
        links.append(f'      <a href="{href}"{here}>{label}</a>')
    return '<nav class="nav" aria-label="Site">\n' + '\n'.join(links) + '\n    </nav>'

def footer_html():
    items = ''.join(f'\n        <li><a href="{h}">{l}</a></li>' for h, l in NAV)
    gh = 'https://github.com/leemcdonaldbuilds/glance-displays'
    items += f'\n        <li><a href="/whats-new.html">What\'s new</a></li>\n        <li><a href="{gh}">GitHub</a></li>\n        <li><a href="{gh}/issues">Issues</a></li>\n        <li><a href="{gh}/blob/main/CONTRIBUTING.md">Contributing guide</a></li>\n        <li><a href="{gh}/blob/main/LICENSE">MIT licence</a></li>\n        <li><a href="/privacy.html">Privacy</a></li>'
    return re.sub(r'<ul class="footer-links" role="list">.*?</ul>', f'<ul class="footer-links" role="list">{items}\n      </ul>', absolute(footer), flags=re.S)

def closing():
    """Pages end with the download, except privacy and the help guides, whose readers have Glance already. site.js swaps the button to suit the computer."""
    return '''
  <section class="section" id="get">
    <div class="wrap">
      <div class="oss" data-reveal>
        <h2>Try it on your own desk</h2>
        <p>Free, with no account. If a layout is wrong, do nothing and your screens go back.</p>
        <div class="actions">
          <a class="btn btn-primary" href="/download/windows" data-download>
            <svg viewBox="0 0 16 16" width="18" height="18" aria-hidden="true"><path d="M8 2v8.5M4.2 7 8 10.8 11.800 7M2.500 13.500h11" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>
            <span data-download-label>Download for Windows</span>
          </a>
          <a class="btn btn-ghost" href="/#build">Mac, Linux and what to expect</a>
        </div>
      </div>
    </div>
  </section>'''

def with_nav(block, current):
    return re.sub(r'<nav class="nav" aria-label="[^"]*">.*?</nav>', nav_html(current), block, flags=re.S)

def page(p):
    url = BASE + p['path'].removesuffix('.html').removesuffix('index')
    body = re.sub(r'\{\{fig:([a-z]+)\}\}', lambda m: absolute(figures[m.group(1)]), p['body'])
    anims = sorted(set(re.findall(r'data-anim="([a-z-]+)"', body)))
    # Every other section gets a tinted band, so long pages have some rhythm.
    n = iter(range(1000))
    body = re.sub(r'<section class="section( section-tight)?"', lambda m: m.group(0)[:-1] + (' band"' if next(n) % 2 else '"'), body)
    scripts = ''
    if anims:
        scripts = '<link rel="stylesheet" href="/anim/anim.css">\n<script src="/anim/anim.js" defer></script>\n' + ''.join(f'<script src="/anim/scenes/{a}.js" defer></script>\n' for a in anims)
    t, d = html.escape(p['title']), html.escape(p['desc'])
    crumbs = ''
    if p.get('crumbs'):
        parts = [f'<a href="{h}">{html.escape(l)}</a>' for h, l in p['crumbs']]
        sep = ' <span aria-hidden="true">/</span> '
        crumbs = f'      <nav class="crumbs" aria-label="You are here">{sep.join(parts)}</nav>\n'
    pose = MASCOT.get(p['nav'])
    mascot = ''
    if pose:
        mascot = f'\n      <picture><source srcset="/img/mascot/{pose}.webp" type="image/webp" media="(prefers-reduced-motion: no-preference)"><img class="mascot hero-sub-mascot" src="/img/mascot/{pose}.png" width="128" height="128" alt="" decoding="async"></picture>'
    return f'''<!DOCTYPE html>
<html lang="en-GB">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{t} | Glance</title>
<meta name="description" content="{d}">
<meta name="color-scheme" content="light dark">
<meta name="theme-color" content="#f3f5f7" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#131518" media="(prefers-color-scheme: dark)">
<link rel="canonical" href="{url}">
<meta property="og:url" content="{url}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Glance">
<meta property="og:title" content="{t}">
<meta property="og:description" content="{d}">
<meta property="og:image" content="{BASE}/img/{CARDS.get(p['nav'], 'og')}.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/favicon.ico" sizes="any">
<link rel="icon" type="image/png" sizes="32x32" href="/img/icon-32.png">
<link rel="apple-touch-icon" href="/img/apple-touch-icon.png">
<link rel="stylesheet" href="/css/site.css">
<script src="/js/theme.js"></script>
{scripts}<script src="/js/site.js" defer></script>
</head>
<body>
<a class="skip" href="#main">Skip to the content</a>

<div class="backdrop" aria-hidden="true">
  <span class="glow glow-blue"></span>
  <span class="glow glow-green"></span>
  <span class="glow glow-amber"></span>
  <span class="glow glow-coral"></span>
</div>

{with_nav(absolute(header), p['nav'])}

<main id="main">
  <section class="hero hero-page hero-sub" id="top">
    <div class="wrap hero-sub-row">
      <div class="hero-sub-text">
{crumbs}      <h1>{html.escape(p['h1'])}</h1>
      <p class="lead">{p['lead']}</p>
      </div>{mascot}
    </div>
  </section>
{body}{'' if p['path'].startswith(('/privacy', '/help/')) else closing()}
</main>

{footer_html()}

</body>
</html>
'''

for p in PAGES:
    out = ROOT / p['path'].lstrip('/')
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(page(p), encoding='utf-8', newline='\n')
    print('wrote', out.relative_to(ROOT))

# The two hand-written pages get the same nav and footer links.
for name, current in (('index.html', ''), ('features.html', '/features.html')):
    s = read(name)
    s = re.sub(r'<nav class="nav" aria-label="[^"]*">.*?</nav>', nav_html(current), s, count=1, flags=re.S)
    s = re.sub(r'<ul class="footer-links" role="list">.*?</ul>', re.search(r'<ul class="footer-links" role="list">.*?</ul>', footer_html(), re.S).group(0), s, count=1, flags=re.S)
    (ROOT / name).write_text(s, encoding='utf-8', newline='\n')
    print('nav updated in', name)

# The sitemap lists the canonical address each page gives itself.
urls = [BASE + '/', BASE + '/features'] + [re.search(r'rel="canonical" href="([^"]+)"', read(p['path'].lstrip('/') + ('index.html' if p['path'].endswith('/') else ''))).group(1) for p in PAGES]
(ROOT / 'sitemap.xml').write_text('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
    + ''.join(f'  <url><loc>{u}</loc></url>\n' for u in dict.fromkeys(urls)) + '</urlset>\n', encoding='utf-8', newline='\n')
print('wrote sitemap.xml')
