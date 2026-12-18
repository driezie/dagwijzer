// Usage: node app/scripts/scherm-lokaal.mjs   (together with dev-hub.mjs)
// Serves the screen pages on 5622 and gives every page a stand-in for the kiosk bridge (window.Kiosk), so wit.html
// talks to the local hub (the CORS proxy of dev-hub.mjs on 5264) with the frame key, like the frame does.
// Only for testing on this pc; the bridge does nothing but hand over the hub address.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const PORT = Number(process.env.SCHERM_POORT || 5622);
const HUB_URL = process.env.SCHERM_HUB || 'http://localhost:5264';
const TOKEN = process.env.SCHERM_SLEUTEL || 'rooktest-lijst-1234567890';  // LIJST_TOKEN of dev-hub.mjs
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.woff': 'font/woff' };

const shim = `<script>
window.Kiosk = new Proxy({ config: () => JSON.stringify({ hubUrl: ${JSON.stringify(HUB_URL)}, token: ${JSON.stringify(TOKEN)}, versie: 'lokaal' }) },
  { get: (t, k) => (k in t ? t[k] : () => null) });
</script>`;

http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p === '/') p = '/wit.html';
  if (!path.extname(p) && fs.existsSync(path.join(ROOT, p + '.html'))) p += '.html';
  const file = path.join(ROOT, p);
  if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end('Niet gevonden'); }
  const ext = path.extname(file);
  res.writeHead(200, { 'Content-Type': TYPES[ext] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  if (ext !== '.html') return fs.createReadStream(file).pipe(res);
  res.end(fs.readFileSync(file, 'utf8').replace(/<head[^>]*>/i, (m) => m + shim));
}).listen(PORT, () => console.log(`Schermen op http://localhost:${PORT}/wit.html, hub ${HUB_URL}`));
