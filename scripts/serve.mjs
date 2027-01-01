// Serves the production build under a sub-path, the way GitHub Pages does. Usage: node scripts/serve.mjs [port] [folder]
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
const [port = '4173', dir = 'dist'] = process.argv.slice(2), base = '/gymlogbook/';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (!path.startsWith(base)) { res.writeHead(404).end('Not found'); return; }
  const file = normalize(path.slice(base.length) || 'index.html');
  try {
    if (file.startsWith('..')) throw new Error();
    const body = await readFile(join(dir, file));
    res.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-cache' }).end(body);
  } catch { res.writeHead(404).end('Not found'); }
}).listen(Number(port), '127.0.0.1', () => console.log(`http://localhost:${port}${base}`));
