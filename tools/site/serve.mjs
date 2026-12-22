// Serves site/ on this computer with the headers from netlify.toml, so the strict
// Content-Security-Policy applies as it does on the real site.
//
//   node tools/site/serve.mjs [port]     then open http://127.0.0.1:8080
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const site = join(root, 'site');
// upgrade-insecure-requests is left out: there is no https here
const headers = Object.fromEntries([...readFileSync(join(root, 'netlify.toml'), 'utf8').matchAll(/^\s*([A-Z][\w-]+) = "([^"]*)"/gm)]
  .filter(m => /^(Content-Security|X-|Referrer|Permissions)/.test(m[1])).map(m => [m[1], m[2].replace('; upgrade-insecure-requests', '')]));
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.png': 'image/png', '.webp': 'image/webp', '.ico': 'image/x-icon', '.txt': 'text/plain', '.woff2': 'font/woff2' };
const port = Number(process.argv[2] || 8080);
createServer(async (q, r) => {
  let file = join(site, decodeURIComponent(new URL(q.url, 'http://x').pathname));
  if (!file.startsWith(site)) { r.writeHead(403).end(); return; }
  try {
    const is = path => stat(path).then(s => s.isDirectory() ? 'folder' : 'file', () => '');
    if (!extname(file)) file = await is(join(file, 'index.html')) ? join(file, 'index.html') : `${file.replace(/[\\/]+$/, '')}.html`;
    const body = await readFile(file);
    r.writeHead(200, { ...headers, 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream' });
    r.end(body);
  } catch { r.writeHead(404, { ...headers, 'Content-Type': 'text/plain' }).end('Not found'); }
}).listen(port, '127.0.0.1', () => console.log(`http://127.0.0.1:${port}`));
