// Linking Google Agenda per household: from the app (one-time address) and from the admin page (main household).
// A stand-in Google server (GOOGLE_NEP_URL) plays OAuth and Calendar. Run: node hub/test/google-koppelen.mjs
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HUB = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const freePort = () => new Promise((ok) => { const s = net.createServer().listen(0, () => { const p = s.address().port; s.close(() => ok(p)); }); });
const [port, vncPort, googlePort] = [await freePort(), await freePort(), await freePort()];
const data = fs.mkdtempSync(path.join(os.tmpdir(), 'nuenzo-google-'));
const BASE = `http://127.0.0.1:${port}`;
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
const FRAME = 'test-lijst-token-1234567890';

// Stand-in Google: code "code-<email>" gives tokens for that address; each address has one appointment tomorrow
const revoked = [];
const tomorrow = new Date(Date.now() + 24 * 3600e3).toISOString().slice(0, 10);
const google = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  let body = '';
  req.on('data', (d) => { body += d; });
  req.on('end', () => {
    const json = (o, status = 200) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); };
    const who = String(req.headers.authorization || '').replace(/^Bearer access-/, '');
    if (u.pathname === '/token') {
      const f = new URLSearchParams(body);
      const email = f.get('grant_type') === 'refresh_token' ? f.get('refresh_token').replace(/^refresh-/, '') : String(f.get('code')).replace(/^code-/, '');
      return json({ access_token: `access-${email}`, refresh_token: `refresh-${email}`, expires_in: 3600 });
    }
    if (u.pathname === '/userinfo') return json({ email: who, email_verified: true });
    if (u.pathname === '/revoke') { revoked.push(u.searchParams.get('token')); return json({}); }
    if (u.pathname === '/calendar/v3/users/me/calendarList') return json({ items: [{ id: 'primary', summary: who, primary: true }] });
    if (u.pathname.endsWith('/events/watch')) return json({ id: 'kanaal', resourceId: 'bron', expiration: String(Date.now() + 7 * 24 * 3600e3) });
    if (u.pathname.endsWith('/events')) return json({ items: [{ id: `e-${who}`, status: 'confirmed', summary: `Afspraak van ${who}`,
      start: { dateTime: `${tomorrow}T10:00:00+01:00` }, end: { dateTime: `${tomorrow}T11:00:00+01:00` } }] });
    json({});
  });
}).listen(googlePort);

const env = { ...process.env, PORT: String(port), VNC_POORT: String(vncPort), DATA_MAP: data, TABLET_TOKEN: 'test-tablet-token-1234567890',
  BEHEER_WACHTWOORD: 'testwachtwoord', LIJST_TOKEN: FRAME, LIJST_TEST_TOKEN: '', RESEND_API_KEY: '', AGENDA_ICAL_URL: '',
  PUBLIEKE_URL: BASE, GOOGLE_CLIENT_ID: 'test-client', GOOGLE_CLIENT_SECRET: 'test-geheim', GOOGLE_NEP_URL: `http://127.0.0.1:${googlePort}`,
  APP_DEV: '', NIEUWE_SCHERMEN: 'aan', TOEGESTANE_EMAILS: 'beheer@example.com' };
let output = '';
const hub = spawn(process.execPath, ['server.js'], { cwd: HUB, env, stdio: ['ignore', 'pipe', 'pipe'] });
hub.stdout.on('data', (d) => { output += d; }); hub.stderr.on('data', (d) => { output += d; });
const up = async () => { for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE + '/health')).ok) return; } catch { /* not up yet */ } await wait(100); } };

let failed = 0, passed = 0;
function check(name, ok, extra = '') {
  if (ok) { passed++; console.log(`  ok    ${name}`); } else { failed++; console.log(`  FOUT  ${name} ${extra}`); }
}
async function call(pathName, { method, body, key, cookie } = {}) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (key) headers.Authorization = `Bearer ${key}`;
  if (cookie) headers.Cookie = cookie;
  const r = await fetch(BASE + pathName, { method: method || (body !== undefined ? 'POST' : 'GET'), headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await r.text();
  let json = null; try { json = JSON.parse(text); } catch { /* not json */ }
  return { status: r.status, json };
}
// The browser part: open the address, "sign in" at Google as email, follow the way back
async function browser(address, email, { cookie = '', tamper = false } = {}) {
  const r1 = await fetch(address, { redirect: 'manual', headers: cookie ? { Cookie: cookie } : {} });
  const toGoogle = r1.headers.get('location') || '';
  const state = (/dw_state=([^;]+)/.exec(r1.headers.get('set-cookie') || '') || [])[1];
  if (r1.status !== 303 || !state) return { status: r1.status, toGoogle };
  const q = new URL(toGoogle).searchParams;
  const back = `${BASE}/auth/google/terug?${new URLSearchParams({ state: tamper ? 'verkeerd' : q.get('state'), code: `code-${email}` })}`;
  const r2 = await fetch(back, { redirect: 'manual', headers: { Cookie: [`dw_state=${state}`, cookie].filter(Boolean).join('; ') } });
  return { status: r1.status, toGoogle, scope: q.get('scope'), offline: q.get('access_type'), back: r2.headers.get('location') || '' };
}
async function newHousehold(name) {
  const screen = (await call('/api/tablet/aanmelden', { body: { model: 'Test' } })).json.sleutel;
  const code = (await call('/api/tablet/aanmelden/code', { method: 'POST', key: screen })).json.code;
  const paired = (await call('/api/app/koppel', { body: { code, naam: name, platform: 'ios' } })).json;
  await call('/api/beheer/scherm/klaar', { body: {}, key: paired.sleutel });
  return { screen, phone: paired.sleutel };
}
const householdDirs = () => fs.readdirSync(path.join(data, 'households'));

try {
  await up();
  const login = await fetch(BASE + '/login', { method: 'POST', redirect: 'manual', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'wachtwoord=testwachtwoord' });
  const cookie = (login.headers.get('set-cookie') || '').split(';')[0];
  const pc = (await call('/api/beheer/koppelcode', { body: {}, cookie })).json.code;
  const sanne = (await call('/api/app/koppel', { body: { code: pc, naam: 'Sanne', platform: 'android' } })).json.sleutel;
  const jelte = await newHousehold('Jelte');
  const kees = await newHousehold('Kees');

  console.log('Koppelen vanuit de app');
  check('nieuw huishouden heeft nog geen Google', (await call('/api/beheer/google', { key: jelte.phone })).json.gekoppeld === false);
  check('zonder terugadres: 400', (await call('/api/beheer/google/koppel', { body: {}, key: jelte.phone })).status === 400);
  check('vreemd terugadres: 400', (await call('/api/beheer/google/koppel', { body: { terug: 'https://elders.example/' }, key: jelte.phone })).status === 400);
  check('zonder sleutel: 401', (await call('/api/beheer/google/koppel', { body: { terug: 'dagwijzer://agenda' } })).status === 401);
  const link = await call('/api/beheer/google/koppel', { body: { terug: 'dagwijzer://agenda' }, key: jelte.phone });
  const address = link.json && link.json.adres;
  check('app krijgt een adres om te openen', link.status === 200 && typeof address === 'string' && address.startsWith(`${BASE}/auth/google?`), JSON.stringify(link.json));
  check('de sleutel van de telefoon staat niet in het adres', address && !address.includes(jelte.phone));
  const done = await browser(address, 'jelte@example.com');
  check('door naar Google met agenda-toegang en blijvende toegang', done.toGoogle.startsWith(`http://127.0.0.1:${googlePort}/auth?`) && /calendar\.readonly/.test(done.scope) && done.offline === 'offline', JSON.stringify(done));
  check('terug naar de app met agenda=gekoppeld', done.back === 'dagwijzer://agenda?agenda=gekoppeld', done.back);
  check('hetzelfde adres werkt maar één keer', (await browser(address, 'jelte@example.com')).status === 400);
  await wait(500);
  const g = (await call('/api/beheer/google', { key: jelte.phone })).json;
  check('huishouden van Jelte is gekoppeld met zijn adres', g.gekoppeld === true && g.email === 'jelte@example.com', JSON.stringify(g));
  check('scherm van Jelte toont zijn afspraak', (await call('/api/tablet/agenda', { key: jelte.screen })).json.items.some((i) => i.titel === 'Afspraak van jelte@example.com'));

  console.log('Andere huishoudens merken er niets van');
  check('oma (beheerpagina) heeft geen Google', (await call('/api/beheer/google', { cookie })).json.gekoppeld === false);
  check("oma's telefoon ziet geen Google", (await call('/api/beheer/google', { key: sanne })).json.gekoppeld === false);
  check("oma's fotolijst ziet de afspraak van Jelte niet", !(await call('/api/tablet/agenda', { key: FRAME })).json.items.some((i) => /jelte/.test(i.titel)));
  check('Kees heeft geen Google', (await call('/api/beheer/google', { key: kees.phone })).json.gekoppeld === false);
  check('scherm van Kees ziet de afspraak van Jelte niet', (await call('/api/tablet/agenda', { key: kees.screen })).json.items.length === 0);
  const jelteDir = householdDirs().find((d) => fs.existsSync(path.join(data, 'households', d, 'google.json')));
  check('Google-gegevens alleen in de map van Jelte', jelteDir && jelteDir !== '1' && householdDirs().filter((d) => fs.existsSync(path.join(data, 'households', d, 'google.json'))).length === 1);

  console.log('Koppelen vanaf de beheerpagina (oma)');
  check('zonder inlog en zonder adres uit de app: terug naar de inlog', (await fetch(`${BASE}/auth/google?doel=agenda`, { redirect: 'manual' })).headers.get('location') === '/');
  check('verlopen of verzonnen adres: 400', (await fetch(`${BASE}/auth/google?doel=agenda&kaartje=verzonnen`, { redirect: 'manual' })).status === 400);
  const admin = await browser(`${BASE}/auth/google?doel=agenda`, 'oma@example.com', { cookie });
  check('beheerpagina komt terug op /?agenda=gekoppeld', admin.back === '/?agenda=gekoppeld', admin.back);
  await wait(500);
  check('oma is gekoppeld met haar eigen adres', (await call('/api/beheer/google', { cookie })).json.email === 'oma@example.com');
  check('Jelte houdt zijn eigen koppeling', (await call('/api/beheer/google', { key: jelte.phone })).json.email === 'jelte@example.com');
  check("oma's fotolijst toont haar afspraak", (await call('/api/tablet/agenda', { key: FRAME })).json.items.some((i) => i.titel === 'Afspraak van oma@example.com'));

  console.log('Fouten');
  const link2 = (await call('/api/beheer/google/koppel', { body: { terug: 'dagwijzer://agenda' }, key: kees.phone })).json.adres;
  const tampered = await browser(link2, 'kees@example.com', { tamper: true });
  check('verkeerde state: geen koppeling', !(await call('/api/beheer/google', { key: kees.phone })).json.gekoppeld, JSON.stringify(tampered));

  console.log('Ontkoppelen');
  await call('/api/beheer/google/ontkoppel', { body: {}, key: jelte.phone });
  await wait(200);
  check('Jelte is ontkoppeld', (await call('/api/beheer/google', { key: jelte.phone })).json.gekoppeld === false);
  check('alleen de toegang van Jelte is ingetrokken', revoked.length === 1 && revoked[0] === 'refresh-jelte@example.com', JSON.stringify(revoked));
  check('oma blijft gekoppeld', (await call('/api/beheer/google', { cookie })).json.email === 'oma@example.com');
  check('scherm van Jelte toont geen afspraak meer', (await call('/api/tablet/agenda', { key: jelte.screen })).json.items.length === 0);
} catch (e) {
  failed++;
  console.log('  FOUT  onverwacht:', e.stack);
} finally {
  hub.kill(); google.close();
  if (failed) console.log(output.slice(-3000));
  console.log(`\n${passed} geslaagd, ${failed} mislukt`);
  process.exit(failed ? 1 : 0);
}
