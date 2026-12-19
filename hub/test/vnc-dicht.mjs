// The VNC relay for the old tablet is off unless VNC_DOORGEEFLUIK=aan: then no tcp port is open,
// /vnc is refused and the admin page gets no VNC password. Run: node hub/test/vnc-dicht.mjs
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HUB = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const freePort = () => new Promise((ok) => { const s = net.createServer().listen(0, () => { const p = s.address().port; s.close(() => ok(p)); }); });
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
let failed = 0;
const check = (name, ok, extra = '') => { if (!ok) failed++; console.log(`  ${ok ? 'ok  ' : 'FOUT'}  ${name} ${ok ? '' : extra}`); };

const portOpen = (port) => new Promise((ok) => {
  const s = net.connect(port, '127.0.0.1');
  s.on('connect', () => { s.destroy(); ok(true); });
  s.on('error', () => ok(false));
});

// Answers true when the hub accepts the WebSocket upgrade on /vnc
const vncUpgrade = (port, Cookie) => new Promise((ok) => {
  const req = http.request({ host: '127.0.0.1', port, path: '/vnc', headers: {
    Cookie, Connection: 'Upgrade', Upgrade: 'websocket', 'Sec-WebSocket-Version': '13',
    'Sec-WebSocket-Key': Buffer.from('0123456789abcdef').toString('base64'), 'Sec-WebSocket-Protocol': 'binary' } });
  req.on('upgrade', (res, sock) => { sock.destroy(); ok(true); });
  req.on('response', () => ok(false));
  req.on('error', () => ok(false));
  req.end();
});

async function withHub(extraEnv, run) {
  const [port, vncPort] = [await freePort(), await freePort()];
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'nuenzo-vnc-'));
  const BASE = `http://127.0.0.1:${port}`;
  const hub = spawn(process.execPath, ['server.js'], { cwd: HUB, stdio: 'ignore', env: { ...process.env, PORT: String(port), VNC_POORT: String(vncPort),
    DATA_MAP: data, TABLET_TOKEN: 'test-tablet-token-1234567890', BEHEER_WACHTWOORD: 'testwachtwoord', VNC_WACHTWOORD: 'geheim-vnc',
    VNC_DOORGEEFLUIK: '', RESEND_API_KEY: '', AGENDA_ICAL_URL: '', PUBLIEKE_URL: BASE, APP_DEV: '', ...extraEnv } });
  try {
    for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE + '/health')).ok) break; } catch { /* not up yet */ } await wait(100); }
    await wait(200);  // the relay starts listening right after the http server
    const login = await fetch(BASE + '/login', { method: 'POST', redirect: 'manual', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'wachtwoord=testwachtwoord' });
    const Cookie = (login.headers.get('set-cookie') || '').split(';')[0];
    await run({ BASE, port, vncPort, Cookie });
  } finally {
    hub.kill();
    fs.rmSync(data, { recursive: true, force: true });
  }
}

console.log('Standaard (uit):');
await withHub({}, async ({ BASE, port, vncPort, Cookie }) => {
  check('geen tcp-poort voor VNC open', !(await portOpen(vncPort)));
  const v = await (await fetch(BASE + '/api/beheer/vnc', { headers: { Cookie } })).json();
  check('beheerpagina hoort dat het uit staat', v.aan === false, JSON.stringify(v));
  check('geen VNC-wachtwoord meegegeven', v.wachtwoord === '', JSON.stringify(v));
  check('/vnc geweigerd, ook met sessie', !(await vncUpgrade(port, Cookie)));
});

console.log('Met VNC_DOORGEEFLUIK=aan:');
await withHub({ VNC_DOORGEEFLUIK: 'aan' }, async ({ BASE, port, vncPort, Cookie }) => {
  check('tcp-poort voor VNC open', await portOpen(vncPort));
  const v = await (await fetch(BASE + '/api/beheer/vnc', { headers: { Cookie } })).json();
  check('beheerpagina hoort dat het aan staat', v.aan === true && v.wachtwoord === 'geheim-vnc');
  check('/vnc zonder sessie geweigerd', !(await vncUpgrade(port, '')));
  check('/vnc met sessie aangenomen', await vncUpgrade(port, Cookie));
});

console.log(failed ? `\n${failed} fout(en)` : '\nAlles goed');
process.exit(failed ? 1 : 0);
