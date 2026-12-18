// Test for BEHEER_ALLEEN_TAILSCALE=aan (TAILSCALE.md): admin login and admin session only from the tailnet,
// phones, screens and the publisher from anywhere. Starts the hub locally with test values in a temporary DATA_MAP.
// Without Traefik in front, the test itself plays Traefik: the last X-Forwarded-For value is the client's address.
// Run: node hub/test/tailscale.mjs   (first: npm install in hub/)
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import WebSocket from 'ws';
import { isTailnetAddress } from '../src/tailnet.js';

const HUB = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const vrijePoort = () => new Promise((ok) => { const s = net.createServer().listen(0, () => { const p = s.address().port; s.close(() => ok(p)); }); });
const [poort, vncPoort] = [await vrijePoort(), await vrijePoort()];
const data = fs.mkdtempSync(path.join(os.tmpdir(), 'dagwijzer-test-'));
const BASIS = `http://127.0.0.1:${poort}`;
const UPDATE_TOKEN = 'test-update-token-1234567890abcdef';

const hub = spawn(process.execPath, ['server.js'], {
  cwd: HUB,
  env: { ...process.env, PORT: String(poort), VNC_POORT: String(vncPoort), DATA_MAP: data, TABLET_TOKEN: 'test-tablet-token-1234567890',
    BEHEER_WACHTWOORD: 'testwachtwoord', LIJST_TOKEN: 'test-lijst-token-1234567890', UPDATE_TOKEN, RESEND_API_KEY: '', AGENDA_ICAL_URL: '',
    PUBLIEKE_URL: BASIS, GOOGLE_CLIENT_ID: 'test-id', GOOGLE_CLIENT_SECRET: 'test-geheim', TOEGESTANE_EMAILS: 'test@voorbeeld.nl',
    EXPO_PUSH_URL: 'http://127.0.0.1:9/push', APP_DEV: '', BEHEER_ALLEEN_TAILSCALE: 'aan' },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let uitvoer = '';
hub.stdout.on('data', (d) => { uitvoer += d; });
hub.stderr.on('data', (d) => { uitvoer += d; });

let fouten = 0, geslaagd = 0;
function check(naam, ok, extra = '') {
  if (ok) { geslaagd++; console.log(`  ok    ${naam}`); } else { fouten++; console.log(`  FOUT  ${naam} ${extra}`); }
}
const wacht = (ms) => new Promise((r) => setTimeout(r, ms));

const TAILNET = '100.101.102.103';
const BUITEN = '203.0.113.7';
// `van`: the address Traefik would append; without it the hub sees 127.0.0.1 (outside the tailnet)
async function vraag(pad, { methode, body, cookie, sleutel, van, vooraf } = {}) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (cookie) headers.Cookie = cookie;
  if (sleutel) headers.Authorization = `Bearer ${sleutel}`;
  if (van) headers['X-Forwarded-For'] = vooraf ? `${vooraf}, ${van}` : van;
  const r = await fetch(BASIS + pad, { method: methode || (body !== undefined ? 'POST' : 'GET'), headers, redirect: 'manual',
    body: body === undefined ? undefined : JSON.stringify(body) });
  const tekst = await r.text();
  let json = null; try { json = JSON.parse(tekst); } catch { /* not json */ }
  return { status: r.status, json, tekst, headers: r.headers };
}
async function inloggen(van, vooraf) {
  const headers = { 'Content-Type': 'application/x-www-form-urlencoded' };
  if (van) headers['X-Forwarded-For'] = vooraf ? `${vooraf}, ${van}` : van;
  const r = await fetch(BASIS + '/login', { method: 'POST', redirect: 'manual', headers, body: 'wachtwoord=testwachtwoord' });
  return { location: r.headers.get('location'), cookie: (r.headers.get('set-cookie') || '').split(';')[0] };
}
function wsOpen(pad, { cookie, van } = {}) {
  return new Promise((ok) => {
    const headers = {};
    if (cookie) headers.Cookie = cookie;
    if (van) headers['X-Forwarded-For'] = van;
    const ws = new WebSocket(`ws://127.0.0.1:${poort}${pad}`, { headers });
    ws.on('open', () => { ws.close(); ok(true); });
    ws.on('error', () => ok(false));
  });
}

try {
  console.log('Tailnet-adressen herkennen');
  for (const a of ['100.64.0.1', '100.127.255.254', TAILNET, '::ffff:100.70.1.2', 'fd7a:115c:a1e0::1', 'FD7A:115C:A1E0:AB12:4843:CD96:6258:B240']) {
    check(`${a} is tailnet`, isTailnetAddress(a));
  }
  for (const a of ['100.63.255.255', '100.128.0.1', '10.0.0.1', '127.0.0.1', '::1', '', BUITEN, '100.64.0.256', 'fd7a:115c:a1e1::1', '2a01:4f8::1']) {
    check(`${a || '(leeg)'} is geen tailnet`, !isTailnetAddress(a));
  }

  for (let i = 0; i < 50; i++) { try { if ((await fetch(BASIS + '/gezond')).ok) break; } catch { /* not up yet */ } await wacht(100); }
  check('hub meldt bij het starten dat beheer alleen via Tailscale gaat', uitvoer.includes('BEHEER_ALLEEN_TAILSCALE=aan'));

  console.log('Inlog-opties');
  const optBuiten = (await vraag('/api/inlog-opties', { van: BUITEN })).json;
  check('buiten: alleenTailscale true, viaTailscale false', optBuiten.alleenTailscale === true && optBuiten.viaTailscale === false, JSON.stringify(optBuiten));
  check('inlog-opties houdt app: true en google voor de app', optBuiten.app === true && optBuiten.google === true);
  const optBinnen = (await vraag('/api/inlog-opties', { van: TAILNET })).json;
  check('via tailnet: viaTailscale true', optBinnen.viaTailscale === true, JSON.stringify(optBinnen));

  console.log('Inloggen met wachtwoord');
  const buiten = await inloggen(BUITEN);
  check('inloggen van buiten geweigerd, zonder cookie', buiten.location === '/?fout=tailscale' && !buiten.cookie, JSON.stringify(buiten));
  const zonderKop = await inloggen(null);
  check('inloggen zonder doorgestuurd adres (127.0.0.1) geweigerd', zonderKop.location === '/?fout=tailscale' && !zonderKop.cookie);
  const nep = await inloggen(BUITEN, TAILNET);
  check('tailnet-adres vooraan in X-Forwarded-For telt niet', nep.location === '/?fout=tailscale' && !nep.cookie, JSON.stringify(nep));
  const binnen = await inloggen(TAILNET, BUITEN);
  check('inloggen via tailnet geeft sessiecookie', binnen.cookie.startsWith('dw_sessie='), JSON.stringify(binnen));
  const binnen6 = await inloggen('fd7a:115c:a1e0::42');
  check('inloggen via tailnet over IPv6 geeft sessiecookie', binnen6.cookie.startsWith('dw_sessie='));
  const cookie = binnen.cookie;
  const fout = await inloggen(TAILNET);
  check('fout wachtwoord via tailnet blijft geweigerd', (await fetch(BASIS + '/login', { method: 'POST', redirect: 'manual',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'X-Forwarded-For': TAILNET }, body: 'wachtwoord=fout' })).headers.get('location') === '/?fout=1' && fout.cookie);

  console.log('De sessiecookie');
  check('cookie via tailnet: status 200', (await vraag('/api/beheer/status', { cookie, van: TAILNET })).status === 200);
  check('cookie via tailnet: beheerpagina', (await vraag('/', { cookie, van: TAILNET })).tekst.includes('beheer'));
  check('cookie van buiten: status 401', (await vraag('/api/beheer/status', { cookie, van: BUITEN })).status === 401);
  check('cookie van buiten: inlogpagina in plaats van beheer', (await vraag('/', { cookie, van: BUITEN })).tekst.includes('action="/login"'));
  check('cookie van buiten: geen bestanden achter de inlog', (await vraag('/beheer.html', { cookie, van: BUITEN })).tekst.includes('action="/login"'));
  check('cookie van buiten: koppelcode maken geweigerd', (await vraag('/api/beheer/koppelcode', { body: { naam: 'X' }, cookie, van: BUITEN })).status === 401);
  check('cookie via tailnet: live meekijken open', await wsOpen('/live', { cookie, van: TAILNET }));
  check('cookie van buiten: live meekijken dicht', !(await wsOpen('/live', { cookie, van: BUITEN })));
  check('cookie van buiten: scherm op afstand dicht', !(await wsOpen('/vnc', { cookie, van: BUITEN })));

  console.log('Google');
  const gBuiten = await vraag('/auth/google', { van: BUITEN });
  check('Google-inlog van buiten geweigerd', gBuiten.status === 303 && gBuiten.headers.get('location') === '/?fout=tailscale');
  const gBinnen = await vraag('/auth/google', { van: TAILNET });
  check('Google-inlog via tailnet gaat naar Google', gBinnen.status === 303 && gBinnen.headers.get('location').startsWith('https://accounts.google.com/'));
  const uitdaging = 'a'.repeat(43);
  const gApp = await vraag(`/auth/google?doel=app&terug=${encodeURIComponent('dagwijzer://google')}&uitdaging=${uitdaging}`, { van: BUITEN });
  check('Google voor de app werkt van buiten', gApp.status === 303 && gApp.headers.get('location').startsWith('https://accounts.google.com/'));
  const gAgenda = await vraag('/auth/google?doel=agenda', { cookie, van: BUITEN });
  check('agenda koppelen met cookie van buiten geweigerd', gAgenda.status === 303 && gAgenda.headers.get('location') === '/');

  console.log('Telefoons, schermen en publiceren werken overal');
  const kc = await vraag('/api/beheer/koppelcode', { body: { naam: 'Sanne' }, cookie, van: TAILNET });
  check('koppelcode maken via tailnet', kc.status === 200 && !!kc.json.code, JSON.stringify(kc.json));
  const kop = await vraag('/api/app/koppel', { body: { code: kc.json.code, naam: 'Sanne', platform: 'ios' }, van: BUITEN });
  check('telefoon koppelt van buiten', kop.status === 200 && kop.json.sleutel.startsWith('dwa_'), JSON.stringify(kop.json));
  const sleutel = kop.json.sleutel;
  check('app-sleutel van buiten: /api/beheer/status', (await vraag('/api/beheer/status', { sleutel, van: BUITEN })).status === 200);
  check('app-sleutel van buiten: /api/beheer/profiel', (await vraag('/api/beheer/profiel', { sleutel, van: BUITEN })).status === 200);
  check('app-sleutel van buiten: /api/app/ik', (await vraag('/api/app/ik', { sleutel, van: BUITEN })).status === 200);
  const liveTel = await new Promise((ok) => {
    const ws = new WebSocket(`ws://127.0.0.1:${poort}/live`, { headers: { Authorization: `Bearer ${sleutel}`, 'X-Forwarded-For': BUITEN } });
    ws.on('open', () => { ws.close(); ok(true); }); ws.on('error', () => ok(false));
  });
  check('app-sleutel van buiten: live meekijken open', liveTel);
  check('publiceren (UPDATE_TOKEN) van buiten: status', (await vraag('/api/beheer/status', { sleutel: UPDATE_TOKEN, van: BUITEN })).status === 200);
  check('scherm van buiten: profiel', (await vraag('/api/tablet/profiel', { sleutel: 'test-lijst-token-1234567890', van: BUITEN })).status === 200);
} catch (e) {
  fouten++;
  console.error('Test brak af:', e);
} finally {
  hub.kill();
  await wacht(200);
  fs.rmSync(data, { recursive: true, force: true });
}

console.log(`\n${geslaagd} geslaagd, ${fouten} fout`);
if (fouten) { console.log('\nUitvoer van de hub:\n' + uitvoer); process.exit(1); }
process.exit(0);
