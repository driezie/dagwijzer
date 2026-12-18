// Test for the app API (app/docs/API.md §8): starts the hub locally with test values in a temporary DATA_MAP.
// Run: node hub/test/app-api.mjs   (first: npm install in hub/)
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import WebSocket from 'ws';

const HUB = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const vrijePoort = () => new Promise((ok) => { const s = net.createServer().listen(0, () => { const p = s.address().port; s.close(() => ok(p)); }); });
const [poort, vncPoort, expoPoort] = [await vrijePoort(), await vrijePoort(), await vrijePoort()];
const data = fs.mkdtempSync(path.join(os.tmpdir(), 'dagwijzer-test-'));
const BASIS = `http://127.0.0.1:${poort}`;

// A stand-in for Expo's push service: remembers what it got, says DeviceNotRegistered for one token
const pushes = [];
const expo = http.createServer((req, res) => {
  let body = '';
  req.on('data', (d) => { body += d; });
  req.on('end', () => {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    // Receipts: ticket 'kapot' was not delivered by Apple (bad credentials), the others were
    if (req.url === '/bewijs') {
      const { ids } = JSON.parse(body);
      return res.end(JSON.stringify({ data: Object.fromEntries(ids.map((id) => [id, id === 'kapot' ? { status: 'error', message: 'Apple weigert', details: { error: 'InvalidCredentials' } } : { status: 'ok' }])) }));
    }
    const berichten = JSON.parse(body);
    pushes.push(...berichten);
    res.end(JSON.stringify({ data: berichten.map((b) => (b.to.includes('Weg') ? { status: 'error', details: { error: 'DeviceNotRegistered' } } : { status: 'ok', id: b.to.includes('Kapot') ? 'kapot' : 'x' })) }));
  });
}).listen(expoPoort);

const hub = spawn(process.execPath, ['server.js'], {
  cwd: HUB,
  env: { ...process.env, PORT: String(poort), VNC_POORT: String(vncPoort), DATA_MAP: data, TABLET_TOKEN: 'test-tablet-token-1234567890',
    BEHEER_WACHTWOORD: 'testwachtwoord', LIJST_TOKEN: 'test-lijst-token-1234567890', LIJST_TEST_TOKEN: 'test-testlijst-token-1234567890', RESEND_API_KEY: '', AGENDA_ICAL_URL: '',
    PUBLIEKE_URL: BASIS, GOOGLE_CLIENT_ID: 'test-id', GOOGLE_CLIENT_SECRET: 'test-geheim', TOEGESTANE_EMAILS: 'test@voorbeeld.nl',
    EXPO_PUSH_URL: `http://127.0.0.1:${expoPoort}/push`, EXPO_RECEIPTS_URL: `http://127.0.0.1:${expoPoort}/bewijs`, PUSH_BEWIJS_SEC: '0.3', FOTO_BUNDEL_SEC: '0.5', APP_DEV: '', PAGINA_STIL_SEC: '2' },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let uitvoer = '';
hub.stdout.on('data', (d) => { uitvoer += d; });
hub.stderr.on('data', (d) => { uitvoer += d; });

let fouten = 0, geslaagd = 0;
function check(naam, ok, extra = '') {
  if (ok) { geslaagd++; console.log(`  ok    ${naam}`); } else { fouten++; console.log(`  FOUT  ${naam} ${extra}`); }
}
async function vraag(pad, { methode, body, cookie, sleutel, redirect = 'follow' } = {}) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (cookie) headers.Cookie = cookie;
  if (sleutel) headers.Authorization = `Bearer ${sleutel}`;
  const r = await fetch(BASIS + pad, { method: methode || (body !== undefined ? 'POST' : 'GET'), headers, redirect,
    body: body === undefined ? undefined : JSON.stringify(body) });
  const tekst = await r.text();
  let json = null; try { json = JSON.parse(tekst); } catch { /* not json */ }
  return { status: r.status, json, headers: r.headers };
}
const koppel = (body) => vraag('/api/app/koppel', { body });
function wsOpen(sleutel) {
  return new Promise((ok) => {
    const ws = new WebSocket(`ws://127.0.0.1:${poort}/live`, sleutel ? { headers: { Authorization: `Bearer ${sleutel}` } } : {});
    ws.on('open', () => { ws.close(); ok(true); });
    ws.on('error', () => ok(false));
  });
}
// Keep a live connection open; dicht resolves with the close code
function wsHouden(sleutel) {
  const ws = new WebSocket(`ws://127.0.0.1:${poort}/live`, { headers: { Authorization: `Bearer ${sleutel}` } });
  const open = new Promise((ok) => { ws.on('open', () => ok(true)); ws.on('error', () => ok(false)); });
  const dicht = new Promise((ok) => ws.on('close', (code) => ok(code)));
  return { open, dicht };
}
const binnen = (belofte, ms) => Promise.race([belofte, new Promise((ok) => setTimeout(() => ok('te laat'), ms))]);
const wacht = (ms) => new Promise((r) => setTimeout(r, ms));

try {
  for (let i = 0; i < 50; i++) { try { if ((await fetch(BASIS + '/gezond')).ok) break; } catch { /* not up yet */ } await wacht(100); }

  console.log('Inloggen en koppelcode');
  const login = await fetch(BASIS + '/login', { method: 'POST', redirect: 'manual', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'wachtwoord=testwachtwoord' });
  const cookie = (login.headers.get('set-cookie') || '').split(';')[0];
  check('inloggen met wachtwoord geeft sessiecookie', cookie.startsWith('dw_sessie='));
  check('inlog-opties meldt app: true', (await vraag('/api/inlog-opties')).json.app === true);

  const zonder = await vraag('/api/beheer/koppelcode', { body: {} });
  check('koppelcode maken zonder inlog geeft 401', zonder.status === 401);
  const kc = await vraag('/api/beheer/koppelcode', { body: { naam: 'Sanne' }, cookie });
  check('koppelcode maken met cookie', kc.status === 200 && /^[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{4}$/.test(kc.json.code), JSON.stringify(kc.json));
  check('koppelcode verloopt over 10 minuten', Math.abs(kc.json.verloopt - Date.now() - 10 * 60e3) < 5000);

  console.log('Inwisselen');
  const fout = await koppel({ code: 'AAAA-BBBB', naam: 'Test', platform: 'ios' });
  check('verkeerde code geeft 401', fout.status === 401 && fout.json.fout === 'Deze code klopt niet of is verlopen.');
  check('onbekend platform geeft 400', (await koppel({ code: kc.json.code, naam: 'Test', platform: 'nokia' })).status === 400);
  // Lower case and spaces instead of the dash must work too
  const goed = await koppel({ code: ` ${kc.json.code.toLowerCase().replace('-', ' ')} `, naam: 'Sanne', platform: 'ios' });
  check('code inwisselen geeft sleutel', goed.status === 200 && /^dwa_[A-Za-z0-9_-]{43}$/.test(goed.json.sleutel) && goed.json.apparaat.naam === 'Sanne', JSON.stringify(goed.json));
  const sleutel = goed.json.sleutel;
  check('dubbel inwisselen geeft 401', (await koppel({ code: kc.json.code, naam: 'Nog een', platform: 'android' })).status === 401);

  console.log('Koppelen vanaf de fotolijst (code en QR)');
  var LIJSTK = { Authorization: 'Bearer test-lijst-token-1234567890' };
  var fk = (pad, opties = {}) => fetch(BASIS + pad, opties);
  check('koppelcode op de fotolijst zonder sleutel geeft 401', (await fk('/api/tablet/koppelcode', { method: 'POST' })).status === 401);
  check('koppelcode op de fotolijst met de schermsleutel mag niet', (await fk('/api/tablet/koppelcode', { method: 'POST', headers: { Authorization: 'Bearer test-tablet-token-1234567890' } })).status !== 200);
  const lk = await fk('/api/tablet/koppelcode', { method: 'POST', headers: LIJSTK });
  const lkj = await lk.json();
  const kaal = String(lkj.code).replace('-', '');
  check('fotolijst krijgt code, verlooptijd (half uur) en link', lk.status === 200 && /^[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{4}$/.test(lkj.code) &&
    Math.abs(lkj.verloopt - Date.now() - 30 * 60e3) < 5000 && lkj.link === `${BASIS}/k/${kaal}`, JSON.stringify(lkj));
  check('CORS-kop op de koppelcode van de fotolijst', lk.headers.get('access-control-allow-origin') === '*');
  check('log: koppelcode getoond op de fotolijst', (await vraag('/api/beheer/status', { cookie })).json.log.some((r) => r.tekst === 'Koppelcode getoond op de fotolijst'));
  const kst = async (c) => { const r = await fk(`/api/tablet/koppelcode/status?code=${encodeURIComponent(c)}`, { headers: LIJSTK }); return { status: r.status, json: await r.json() }; };
  let ks = await kst(kaal);
  check('status van een open code', ks.status === 200 && ks.json.gebruikt === false && ks.json.verlopen === false && !('naam' in ks.json), JSON.stringify(ks));
  check('status zonder sleutel geeft 401', (await fk(`/api/tablet/koppelcode/status?code=${kaal}`)).status === 401);
  check('status met een onzincode geeft 400', (await kst('abc')).status === 400);
  ks = await kst('22222222');
  check('status van een onbekende code: verlopen', ks.status === 200 && ks.json.gebruikt === false && ks.json.verlopen === true);
  const kop = await vraag('/api/app/koppel', { body: { code: lkj.code.toLowerCase(), naam: 'Sanne', platform: 'android' } });
  check('telefoon koppelt met de code van de fotolijst', kop.status === 200 && kop.json.sleutel.startsWith('dwa_'), JSON.stringify(kop.json));
  check('app hoort voor wie de lijst is en dat het een lijst was', typeof kop.json.voor === 'string' && kop.json.voor.length > 0 &&
    kop.json.scherm && typeof kop.json.scherm.model === 'string', JSON.stringify(kop.json));
  ks = await kst(lkj.code);
  check('status na koppelen: gebruikt door Sanne', ks.json.gebruikt === true && ks.json.naam === 'Sanne' && ks.json.verlopen === false, JSON.stringify(ks.json));
  check('status na koppelen: soort telefoon', ks.json.platform === 'android', JSON.stringify(ks.json));
  await vraag('/api/app/uitloggen', { methode: 'POST', sleutel: kop.json.sleutel });  // keep the phone list as it was
  // The app pairs without a name and asks it right after: the frame first shows no stand-in name, then the real one
  const lk2 = await (await fk('/api/tablet/koppelcode', { method: 'POST', headers: LIJSTK })).json();
  const kop2 = await vraag('/api/app/koppel', { body: { code: lk2.code, naam: '', platform: 'ios' } });
  ks = await kst(lk2.code);
  check('status zonder naam: gebruikt, geen naam "Telefoon"', ks.json.gebruikt === true && ks.json.naam === null && ks.json.platform === 'ios', JSON.stringify(ks.json));
  await vraag('/api/app/naam', { body: { naam: 'Piet' }, sleutel: kop2.json.sleutel });
  ks = await kst(lk2.code);
  check('status na de naam in de app: de nieuwe naam', ks.json.naam === 'Piet', JSON.stringify(ks.json));
  await vraag('/api/app/uitloggen', { methode: 'POST', sleutel: kop2.json.sleutel });
  check('code uit de app: geen lijst in het antwoord', !('scherm' in goed.json) && typeof goed.json.voor === 'string', JSON.stringify(goed.json));
  // The page the QR code opens
  const qp = await fk(`/k/${kaal}`);
  const qh = await qp.text();
  check('/k/<code> is een openbare pagina', qp.status === 200 && (qp.headers.get('content-type') || '').startsWith('text/html'));
  check('/k/<code> wordt niet geïndexeerd', /noindex/.test(qp.headers.get('x-robots-tag') || '') && qh.includes('<meta name="robots" content="noindex'));
  const diep = `dagwijzer://koppelen?koppel=${kaal}&amp;hub=${encodeURIComponent(BASIS)}`;
  check('/k/<code> heeft de knop naar de app met koppel= en hub=', qh.includes(`href="${diep}"`) && qh.includes('Open de app NuenZo') && !qh.includes('?code='), qh.slice(0, 200));
  check('/k/<code> opent de app meteen', qh.includes(`location.href = "dagwijzer://koppelen?koppel=${kaal}&hub=${encodeURIComponent(BASIS)}"`));
  check('/k/<code> toont de code en vraagt om een uitnodiging zonder APP_DOWNLOAD_URL', qh.includes(lkj.code) &&
    qh.includes('Heb je de app nog niet? Vraag iemand van de familie om een uitnodiging.') && !qh.includes('Installeer de app eerst'));
  {  // A second hub with APP_DOWNLOAD_URL: the page gets an install button
    const p2 = await vrijePoort(), d2 = fs.mkdtempSync(path.join(os.tmpdir(), 'dagwijzer-test-'));
    const hub2 = spawn(process.execPath, ['server.js'], { cwd: HUB, stdio: 'ignore', env: { ...process.env, PORT: String(p2), VNC_POORT: String(await vrijePoort()),
      DATA_MAP: d2, TABLET_TOKEN: 'test-tablet-token-1234567890', LIJST_TOKEN: 'test-lijst-token-1234567890', BEHEER_WACHTWOORD: 'testwachtwoord',
      RESEND_API_KEY: '', AGENDA_ICAL_URL: '', PUBLIEKE_URL: '', GOOGLE_CLIENT_ID: '', APP_DOWNLOAD_URL: 'https://testflight.apple.com/join/abc&def' } });
    let h2 = '';
    for (let i = 0; i < 50 && !h2; i++) { try { const r = await fetch(`http://127.0.0.1:${p2}/k/${kaal}`); if (r.ok) h2 = await r.text(); } catch { /* not up yet */ } if (!h2) await wacht(100); }
    hub2.kill();
    check('/k/<code> met APP_DOWNLOAD_URL: knop "Installeer de app eerst"', h2.includes('<a class="knop tweede" href="https://testflight.apple.com/join/abc&amp;def">Installeer de app eerst</a>') &&
      h2.includes('Typ daarna deze code in de app.') && h2.includes(lkj.code) && !h2.includes('uitnodiging'), h2.slice(0, 300));
    check('/k/<code> zonder PUBLIEKE_URL gebruikt het adres van het verzoek', h2.includes(`hub=${encodeURIComponent(`http://127.0.0.1:${p2}`)}`));
  }
  check('/k/<code> zonder gedachtestreepjes', !/—|--/.test(qh.replace(/<!--[\s\S]*?-->/g, '')));
  const onbekend = await fk('/k/22222222');
  check('/k/ met een onbekende code ziet er hetzelfde uit (geen orakel)', onbekend.status === 200 && (await onbekend.text()).includes('22222222'.slice(0, 4) + '-2222'));
  for (const fout of ['abcdefgh', '2222222', '222222222', 'OOOOOOOO', '%3Cscript%3E', 'K7QM-3XPA']) {
    check(`/k/${fout} geeft 404`, (await fk(`/k/${fout}`)).status === 404);
  }

  console.log('Sleutel gebruiken');
  const st = await vraag('/api/beheer/status', { sleutel });
  check('sleutel werkt op /api/beheer/status', st.status === 200 && 'online' in st.json);
  check('sleutel geweigerd op /api/beheer/vnc (403)', (await vraag('/api/beheer/vnc', { sleutel })).status === 403);
  check('sleutel geweigerd op POST /api/beheer/update/www (403)', (await vraag('/api/beheer/update/www', { methode: 'POST', sleutel })).status === 403);
  check('cookie mag /api/beheer/vnc nog steeds', (await vraag('/api/beheer/vnc', { cookie })).status === 200);
  check('onzin-sleutel geeft 401', (await vraag('/api/beheer/status', { sleutel: 'dwa_onzin' })).status === 401);
  check('sleutel geeft geen beheerpagina', !(await (await fetch(BASIS + '/', { headers: { Authorization: `Bearer ${sleutel}` } })).text()).includes('Telefoons met de app'));

  const ik = await vraag('/api/app/ik', { sleutel });
  check('/api/app/ik', ik.status === 200 && ik.json.apparaat.naam === 'Sanne' && ik.json.apparaat.platform === 'ios' &&
    ik.json.apparaat.door === 'koppelcode' && ik.json.apparaat.push === false && ik.json.apparaat.meldingen.foto === true && !('hash' in ik.json.apparaat), JSON.stringify(ik.json));
  check('/api/app/ik zonder sleutel geeft 401', (await vraag('/api/app/ik')).status === 401);
  // Name after pairing
  check('/api/app/naam zonder sleutel geeft 401', (await vraag('/api/app/naam', { body: { naam: 'Sanne' } })).status === 401);
  for (const fout of [{}, { naam: '' }, { naam: '   ' }, { naam: 42 }]) {
    const r = await vraag('/api/app/naam', { body: fout, sleutel });
    check(`/api/app/naam met ${JSON.stringify(fout)} geeft 400`, r.status === 400 && r.json.fout === 'Vul een naam in.', JSON.stringify(r.json));
  }
  const hernoem = await vraag('/api/app/naam', { body: { naam: '  Sanne de Vries\n' + 'x'.repeat(60) }, sleutel });
  check('/api/app/naam zet de naam (bijgesneden tot 40 tekens)', hernoem.status === 200 && hernoem.json.ok === true &&
    hernoem.json.apparaat.naam === ('Sanne de Vries ' + 'x'.repeat(60)).slice(0, 40) && !('hash' in hernoem.json.apparaat), JSON.stringify(hernoem.json));
  check('/api/app/naam: logregel', (await vraag('/api/beheer/status', { cookie })).json.log.some((r) => r.tekst.startsWith('Telefoon heet nu Sanne de Vries')));
  const terug = await vraag('/api/app/naam', { body: { naam: 'Sanne' }, sleutel });
  check('/api/app/naam terug naar Sanne, /api/app/ik ziet het', terug.status === 200 && (await vraag('/api/app/ik', { sleutel })).json.apparaat.naam === 'Sanne');

  console.log('Profiel van oma');
  const LIJST = 'Bearer test-lijst-token-1234567890', TABLET = 'Bearer test-tablet-token-1234567890';
  const pr0 = await vraag('/api/beheer/profiel', { cookie });
  check('zonder profiel: Oma, geen foto, versie 0', pr0.status === 200 && pr0.json.naam === 'Oma' && pr0.json.foto === false && pr0.json.versie === 0, JSON.stringify(pr0.json));
  check('profiel lezen met app-sleutel', (await vraag('/api/beheer/profiel', { sleutel })).status === 200);
  check('profiel lezen zonder inlog geeft 401', (await vraag('/api/beheer/profiel')).status === 401);
  check('profielfoto zonder eigen foto geeft 404', (await vraag('/api/beheer/profiel.jpg', { cookie })).status === 404);
  check('lege naam geeft 400', (await vraag('/api/beheer/profiel', { body: { naam: '  ' }, sleutel })).status === 400);
  const pr1 = await vraag('/api/beheer/profiel', { body: { naam: 'Oma Truus die een hele lange naam heeft van meer dan veertig tekens' }, sleutel });
  check('naam aanpassen (max 40 tekens)', pr1.status === 200 && pr1.json.naam.length === 40 && pr1.json.naam.startsWith('Oma Truus') && pr1.json.versie > 0, JSON.stringify(pr1.json));
  const naam = pr1.json.naam;
  const jpgProfiel = Buffer.concat([Buffer.from([0xFF, 0xD8, 0xFF, 0xE0]), Buffer.alloc(500, 7)]);
  await wacht(5);
  const pr2 = await vraag('/api/beheer/profiel', { body: { foto: 'data:image/jpeg;base64,' + jpgProfiel.toString('base64') }, sleutel });
  check('foto instellen (JPEG)', pr2.status === 200 && pr2.json.foto === true && pr2.json.naam === naam && pr2.json.versie > pr1.json.versie, JSON.stringify(pr2.json));
  const pf = await fetch(BASIS + '/api/beheer/profiel.jpg', { headers: { Authorization: `Bearer ${sleutel}` } });
  check('profielfoto ophalen met app-sleutel', pf.status === 200 && pf.headers.get('content-type') === 'image/jpeg' && Buffer.from(await pf.arrayBuffer()).equals(jpgProfiel));
  check('ongeldige foto geeft 400', (await vraag('/api/beheer/profiel', { body: { foto: 'data:image/gif;base64,R0lGODlh' }, cookie })).status === 400);
  check('nep-JPEG geeft 400', (await vraag('/api/beheer/profiel', { body: { foto: 'data:image/jpeg;base64,' + Buffer.alloc(500).toString('base64') }, cookie })).status === 400);
  const groot = Buffer.concat([Buffer.from([0xFF, 0xD8, 0xFF, 0xE0]), Buffer.alloc(3 * 1024 * 1024 + 10)]);
  check('foto groter dan 3 MB geeft 400', (await vraag('/api/beheer/profiel', { body: { foto: 'data:image/jpeg;base64,' + groot.toString('base64') }, cookie })).status === 400);
  check('profielfoto nog dezelfde na geweigerde foto', (await vraag('/api/beheer/profiel', { cookie })).json.versie === pr2.json.versie);
  const pngProfiel = Buffer.concat([Buffer.from('\x89PNG\r\n\x1a\n', 'latin1'), Buffer.alloc(500, 1)]);
  const pr3 = await vraag('/api/beheer/profiel', { body: { foto: 'data:image/png;base64,' + pngProfiel.toString('base64') }, cookie });
  check('foto instellen (PNG)', pr3.status === 200 && pr3.json.foto === true);
  const st2 = await vraag('/api/beheer/status', { sleutel });
  check('status bevat profiel', st2.json.profiel && st2.json.profiel.naam === naam && st2.json.profiel.versie === pr3.json.versie, JSON.stringify(st2.json.profiel));
  check('logboek meldt de nieuwe profielfoto', st2.json.log.some((l) => l.tekst === 'Profielfoto van oma aangepast'));
  const tp = await fetch(BASIS + '/api/tablet/profiel', { headers: { Authorization: LIJST } });
  check('fotolijst leest het profiel', tp.status === 200 && (await tp.json()).naam === naam);
  check('tablet leest het profiel', (await fetch(BASIS + '/api/tablet/profiel', { headers: { Authorization: TABLET } })).status === 200);
  const tf = await fetch(BASIS + '/api/tablet/profiel.jpg', { headers: { Authorization: LIJST } });
  check('fotolijst haalt de profielfoto', tf.status === 200 && tf.headers.get('content-type') === 'image/png');
  check('profiel voor schermen zonder sleutel geeft 401', (await fetch(BASIS + '/api/tablet/profiel')).status === 401);
  check('app-sleutel mag niet bij de schermroute', (await fetch(BASIS + '/api/tablet/profiel', { headers: { Authorization: `Bearer ${sleutel}` } })).status === 401);
  const pr4 = await vraag('/api/beheer/profiel', { body: { foto: null }, cookie });
  check('terug naar de standaardfoto', pr4.status === 200 && pr4.json.foto === false && pr4.json.naam === naam);
  check('daarna geeft profiel.jpg 404', (await vraag('/api/beheer/profiel.jpg', { cookie })).status === 404 &&
    (await fetch(BASIS + '/api/tablet/profiel.jpg', { headers: { Authorization: LIJST } })).status === 404);

  console.log('Wachten op wijzigingen (scherm en fotolijst)');
  const wachtVersie = async () => (await (await fetch(BASIS + '/api/tablet/wacht?sinds=0', { headers: { Authorization: LIJST } })).json());
  const w0 = await wachtVersie();
  check('wacht met sinds=0 antwoordt meteen', typeof w0.versie === 'number' && 'bericht' in w0.delen && 'fotos' in w0.delen);
  check('wacht zonder sleutel geeft 401', (await fetch(BASIS + '/api/tablet/wacht?sinds=0')).status === 401);
  check('wacht met app-sleutel geeft 401', (await fetch(BASIS + '/api/tablet/wacht?sinds=0', { headers: { Authorization: `Bearer ${sleutel}` } })).status === 401);
  // A waiting request (one with the screen's key, one with the frame's) must come back within a second of the change
  async function wekTijd(actie) {
    const { versie } = await wachtVersie();
    const wachter = (sleutelKop) => fetch(`${BASIS}/api/tablet/wacht?sinds=${versie}`, { headers: { Authorization: sleutelKop } })
      .then(async (r) => ({ t: Date.now(), j: await r.json() }));
    const scherm = wachter(TABLET), lijstW = wachter(LIJST);
    await wacht(400);
    const t0 = Date.now();
    await actie();
    const [a, b] = await Promise.all([scherm, lijstW]);
    return { ms: Math.max(a.t, b.t) - t0, j: a.j, versie, vroeg: Math.min(a.t, b.t) < t0 };
  }
  const nieuwBericht = await wekTijd(() => vraag('/api/beheer/opdracht', { body: { type: 'bericht', waarde: { van: 'Sanne', tekst: 'Snel bericht', opties: ['Ja', 'Nee'] } }, cookie }));
  check(`nieuw bericht maakt beide wachtenden wakker (${nieuwBericht.ms} ms)`, !nieuwBericht.vroeg && nieuwBericht.ms < 1000 &&
    nieuwBericht.j.delen.bericht > nieuwBericht.versie && nieuwBericht.j.delen.opdrachten > nieuwBericht.versie, JSON.stringify(nieuwBericht));
  // The frame gets the message as a command with its heartbeat (the one way content reaches the screens)
  const lijstHs = await (await fetch(BASIS + '/api/tablet/hartslag', { method: 'POST', headers: { Authorization: LIJST }, body: '{}' })).json();
  const bo = (lijstHs.opdrachten || []).find((o) => o.type === 'bericht');
  check('fotolijst krijgt het bericht als opdracht', bo && bo.waarde.tekst === 'Snel bericht' && bo.waarde.opties.length === 2, JSON.stringify(lijstHs));
  const hb = { bericht: { id: String(bo && bo.tijd) } };
  const fotoW = await wekTijd(() => vraag('/api/beheer/fotos', { body: { data: 'data:image/jpeg;base64,' + Buffer.concat([Buffer.from([0xFF, 0xD8, 0xFF, 0xE0]), Buffer.alloc(2000)]).toString('base64') }, cookie }));
  check(`nieuwe foto maakt wakker (${fotoW.ms} ms)`, !fotoW.vroeg && fotoW.ms < 1000 && fotoW.j.delen.fotos > fotoW.versie);
  const profielW = await wekTijd(() => vraag('/api/beheer/profiel', { body: { naam: 'Oma Truus' }, cookie }));
  check(`profiel maakt wakker (${profielW.ms} ms)`, !profielW.vroeg && profielW.ms < 1000 && profielW.j.delen.profiel > profielW.versie);
  const lijstOpdrachten = (await (await fetch(BASIS + '/api/tablet/hartslag', { method: 'POST', headers: { Authorization: LIJST }, body: '{}' })).json()).opdrachten.map((o) => o.type);
  check("fotolijst krijgt foto's en profiel als opdracht", lijstOpdrachten.includes('fotos') && lijstOpdrachten.includes('profiel'), JSON.stringify(lijstOpdrachten));
  const ritmeW = await wekTijd(() => vraag('/api/beheer/ritme', { body: { ritme: [{ tijd: '12:30', duur: 30, titel: 'Lunch' }], dagdelen: { ochtend: 7, nacht: 22 } }, cookie }));
  check(`dagritme maakt wakker (${ritmeW.ms} ms)`, !ritmeW.vroeg && ritmeW.ms < 1000 && ritmeW.j.delen.ritme > ritmeW.versie);
  const lijstOpdr = await wekTijd(() => vraag('/api/beheer/lijst/opdracht', { body: { type: 'herladen' }, cookie }));
  check(`opdracht voor de fotolijst maakt wakker (${lijstOpdr.ms} ms)`, !lijstOpdr.vroeg && lijstOpdr.ms < 1000 && lijstOpdr.j.delen.opdrachten > lijstOpdr.versie);
  await fetch(BASIS + '/api/tablet/hartslag', { method: 'POST', headers: { Authorization: LIJST }, body: '{}' });  // takes the frame's command away again
  // Opening Android's settings on the frame: only 'alles' or 'wifi', and the frame gets it with that value
  check('instellingen zonder geldige keuze geweigerd', (await vraag('/api/beheer/lijst/opdracht', { body: { type: 'instellingen', waarde: 'iets' }, cookie })).status === 400);
  check('instellingen op de fotolijst klaargezet', (await vraag('/api/beheer/lijst/opdracht', { body: { type: 'instellingen', waarde: 'alles' }, cookie })).status === 200);
  const instOpdr = (await (await fetch(BASIS + '/api/tablet/hartslag', { method: 'POST', headers: { Authorization: LIJST }, body: '{}' })).json()).opdrachten;
  check('fotolijst krijgt instellingen openen als opdracht', instOpdr.some((o) => o.type === 'instellingen' && o.waarde === 'alles'), JSON.stringify(instOpdr));
  // Oma answers on the frame: the hub takes it, and an older answer from the other screen does not replace it
  const weg = await wekTijd(() => fetch(BASIS + '/api/tablet/hartslag', { method: 'POST', headers: { Authorization: LIJST },
    body: JSON.stringify({ antwoord: { id: hb.bericht.id, tekst: 'Ja', tijd: Date.now() } }) }));
  check(`antwoord op de fotolijst komt aan en maakt wakker (${weg.ms} ms)`, !weg.vroeg && weg.ms < 1000 && weg.j.delen.bericht > weg.versie);
  await fetch(BASIS + '/api/tablet/hartslag', { method: 'POST', headers: { Authorization: TABLET }, body: JSON.stringify({ antwoord: { id: 'ouder', tekst: 'Oud', tijd: Date.now() - 3600e3 } }) });
  const stNa = (await vraag('/api/beheer/status', { cookie })).json;
  check('antwoord van de fotolijst blijft staan', stNa.antwoord && stNa.antwoord.tekst === 'Ja' && stNa.antwoord.id === hb.bericht.id, JSON.stringify(stNa.antwoord));
  check('antwoord één keer in het logboek', stNa.log.filter((l) => l.tekst === 'Oma antwoordde: Ja').length === 1 && !stNa.log.some((l) => l.tekst === 'Oma antwoordde: Oud'));
  const wegW = await wekTijd(() => vraag('/api/beheer/opdracht', { body: { type: 'bericht-weg' }, cookie }));
  check(`bericht weghalen maakt wakker (${wegW.ms} ms)`, !wegW.vroeg && wegW.ms < 1000 && wegW.j.delen.bericht > wegW.versie);
  check('daarna geen bericht meer', (await vraag('/api/beheer/status', { cookie })).json.laatsteBericht === null);
  const wegOpdr = (await (await fetch(BASIS + '/api/tablet/hartslag', { method: 'POST', headers: { Authorization: LIJST }, body: '{}' })).json()).opdrachten;
  check('fotolijst krijgt het weghalen als opdracht', wegOpdr.some((o) => o.type === 'bericht-weg'), JSON.stringify(wegOpdr));
  await fetch(BASIS + '/api/tablet/hartslag', { method: 'POST', headers: { Authorization: TABLET }, body: '{}' });  // empty the screen's command queue

  console.log('Testlijst: leest mee, verandert niets');
  const TEST = { Authorization: 'Bearer test-testlijst-token-1234567890' };
  check('testlijst leest de foto\'s', (await fetch(BASIS + '/api/tablet/fotos', { headers: TEST })).status === 200);
  check('testlijst leest het profiel', (await fetch(BASIS + '/api/tablet/profiel', { headers: TEST })).status === 200);
  check('testlijst leest de agenda', (await fetch(BASIS + '/api/tablet/agenda', { headers: TEST })).status === 200);
  const tv = (await (await fetch(BASIS + '/api/tablet/wacht?sinds=0', { headers: TEST })).json()).versie;
  check('testlijst wacht op wijzigingen', typeof tv === 'number' && (await fetch(BASIS + `/api/tablet/wacht?sinds=${tv}`, { headers: TEST, signal: AbortSignal.timeout(500) }).catch(() => ({ status: 'open' }))).status === 'open');
  const upd = await (await fetch(BASIS + '/api/tablet/update', { headers: TEST })).json();
  check('testlijst krijgt nooit de kiosk-app van oma', upd.apk === null);
  check('testlijst: nog geen eigen kiosk.apk', (await fetch(BASIS + '/api/tablet/update/kiosk.apk', { headers: TEST })).status === 404);
  const apkData = Buffer.concat([Buffer.from('PK'), Buffer.alloc(100, 1)]);
  const zet = await fetch(BASIS + '/api/beheer/update/apk?kanaal=testlijst', { method: 'POST', headers: { Cookie: cookie, 'X-Versie-Code': '12', 'X-Versie': '1.11' }, body: apkData });
  check('eigen apk voor de testlijst klaarzetten', zet.status === 200);
  check('geen pagina in het testlijst-kanaal', (await fetch(BASIS + '/api/beheer/update/www?kanaal=testlijst', { method: 'POST', headers: { Cookie: cookie, 'X-Versie': 'x' }, body: apkData })).status === 400);
  const upd2 = await (await fetch(BASIS + '/api/tablet/update', { headers: TEST })).json();
  check('testlijst ziet zijn eigen apk', upd2.apk && upd2.apk.versieCode === 12);
  const dl = await fetch(BASIS + '/api/tablet/update/kiosk.apk', { headers: TEST });
  check('testlijst downloadt zijn eigen apk', dl.status === 200 && Buffer.from(await dl.arrayBuffer()).equals(apkData));
  check('fotolijst krijgt de testlijst-apk niet', ((await (await fetch(BASIS + '/api/tablet/update', { headers: { Authorization: LIJST } })).json()).apk || {}).versieCode !== 12);
  check('testlijst mag geen foto weghalen', [401, 403].includes((await fetch(BASIS + '/api/tablet/foto/weg', { method: 'POST', headers: TEST, body: '{"id":"x"}' })).status));
  check('testlijst kijkt niet live mee', !(await wsOpen('test-testlijst-token-1234567890')));
  check('testlijst mag geen telefoon koppelen', (await fetch(BASIS + '/api/tablet/koppelcode', { method: 'POST', headers: TEST })).status === 403);
  await fetch(BASIS + '/api/beheer/opdracht', { method: 'POST', headers: { Cookie: cookie, 'Content-Type': 'application/json' }, body: JSON.stringify({ type: 'thema', waarde: 'bos' }) });
  const ths = await (await fetch(BASIS + '/api/tablet/hartslag', { method: 'POST', headers: TEST, body: JSON.stringify({ pagina: 'wit.html', versie: 'test' }) })).json();
  check('testlijst neemt geen opdrachten van de fotolijst', Array.isArray(ths.opdrachten) && ths.opdrachten.length === 0);
  const lhs = await (await fetch(BASIS + '/api/tablet/hartslag', { method: 'POST', headers: { Authorization: LIJST }, body: '{}' })).json();
  check('fotolijst krijgt zijn opdracht nog', lhs.opdrachten.some((o) => o.type === 'thema'), JSON.stringify(lhs.opdrachten));
  const tws = new WebSocket(`ws://127.0.0.1:${poort}/stroom`, { headers: TEST });
  const tEerste = await binnen(new Promise((ok) => { tws.on('message', (d) => ok(JSON.parse(d.toString()).type)); tws.on('error', () => ok('fout')); }), 3000);
  tws.close();
  check('testlijst krijgt wijzigingen over de stroom', tEerste === 'wijziging', String(tEerste));

  console.log('Live stroom (WebSocket /stroom)');
  // A client that keeps every JSON message with the moment it came in
  function stroomKlant({ kop, hallo } = {}) {
    return new Promise((ok) => {
      const ws = new WebSocket(`ws://127.0.0.1:${poort}/stroom`, kop ? { headers: { Authorization: kop } } : undefined);
      ws.ontvangen = [];
      ws.dicht = new Promise((d) => ws.on('close', (code) => d(code)));
      ws.on('message', (d) => ws.ontvangen.push({ t: Date.now(), j: JSON.parse(d.toString()) }));
      ws.on('open', () => { if (hallo) ws.send(JSON.stringify({ type: 'hallo', sleutel: hallo })); ok(ws); });
      ws.on('error', () => ok(ws));
    });
  }
  async function eerste(ws, test, na = 0, ms = 2000) {
    for (const eind = Date.now() + ms; Date.now() < eind; await wacht(5)) {
      const m = ws.ontvangen.find((x) => x.t >= na && test(x.j));
      if (m) return m;
    }
    return null;
  }
  const app = await stroomKlant({ kop: `Bearer ${sleutel}` });
  const appHallo = await eerste(app, (j) => j.type === 'hallo');
  check('app met sleutel in de header krijgt hallo met status', appHallo && appHallo.j.status && 'online' in appHallo.j.status.scherm &&
    'verbonden' in appHallo.j.status.fotolijst && 'bericht' in appHallo.j, JSON.stringify(appHallo && appHallo.j));
  const app2 = await stroomKlant({ hallo: sleutel });
  check('app met sleutel in het eerste bericht krijgt hallo', !!(await eerste(app2, (j) => j.type === 'hallo')));
  app2.close();
  const tSchermOpen = Date.now();
  const scherm = await stroomKlant({ hallo: 'test-tablet-token-1234567890' });
  const lijstS = await stroomKlant({ hallo: 'test-lijst-token-1234567890' });
  check('scherm krijgt meteen de versie', !!(await eerste(scherm, (j) => j.type === 'wijziging' && j.delen && 'bericht' in j.delen)));
  check('fotolijst krijgt meteen de versie', !!(await eerste(lijstS, (j) => j.type === 'wijziging')));
  check('app hoort dat scherm en fotolijst verbonden zijn', !!(await eerste(app, (j) => j.type === 'status' && j.scherm.verbonden && j.fotolijst.verbonden && j.fotolijst.online, tSchermOpen)));
  const foutS = await stroomKlant({ hallo: 'dwa_onzin' });
  check('onbekende sleutel wordt gesloten (4001)', (await binnen(foutS.dicht, 3000)) === 4001 && !foutS.ontvangen.length);
  const fout2 = await stroomKlant({ hallo: `Bearer ${sleutel}`.slice(0, 10) });
  check('half sleutel wordt gesloten', (await binnen(fout2.dicht, 3000)) === 4001);
  // A new message: both screens within a second, and the app hears about it
  const tB = Date.now();
  await vraag('/api/beheer/opdracht', { body: { type: 'bericht', waarde: { van: 'Kees', tekst: 'Via de stroom', opties: ['Ja', 'Nee'] } }, cookie });
  const sB = await eerste(scherm, (j) => j.type === 'wijziging' && j.delen.bericht >= tB, tB);
  const lB = await eerste(lijstS, (j) => j.type === 'wijziging' && j.delen.bericht >= tB, tB);
  const aB = await eerste(app, (j) => j.type === 'bericht' && j.bericht && j.bericht.tekst === 'Via de stroom', tB);
  check(`bericht via de stroom op scherm (${sB && sB.t - tB} ms) en fotolijst (${lB && lB.t - tB} ms)`, sB && lB && sB.t - tB < 1000 && lB.t - tB < 1000);
  check(`app krijgt het bericht (${aB && aB.t - tB} ms)`, aB && aB.t - tB < 1000 && aB.j.bericht.gelezen === null && aB.j.bericht.antwoord === null &&
    Object.keys(aB.j.bericht.afgeleverd).length === 0, JSON.stringify(aB && aB.j));
  const id = aB && aB.j.bericht.id;
  // The frame reports it has the message, the screen that oma read it, then she answers on the screen
  let t = Date.now();
  await fetch(BASIS + '/api/tablet/hartslag', { method: 'POST', headers: { Authorization: LIJST }, body: JSON.stringify({ berichtOntvangen: id }) });
  const af = await eerste(app, (j) => j.type === 'bericht' && j.bericht && j.bericht.afgeleverd.fotolijst, t);
  check(`app hoort: afgeleverd op de fotolijst (${af && af.t - t} ms)`, af && af.t - t < 1000 && !af.j.bericht.afgeleverd.scherm);
  t = Date.now();
  await fetch(BASIS + '/api/tablet/hartslag', { method: 'POST', headers: { Authorization: TABLET }, body: JSON.stringify({ berichtOntvangen: id, berichtGelezen: { id, tijd: Date.now() } }) });
  const ge = await eerste(app, (j) => j.type === 'bericht' && j.bericht && j.bericht.gelezen, t);
  check(`app hoort: gelezen op het scherm (${ge && ge.t - t} ms)`, ge && ge.t - t < 1000 && ge.j.bericht.gelezen.door === 'scherm' && ge.j.bericht.afgeleverd.scherm > 0);
  const dubbel = app.ontvangen.length;
  await fetch(BASIS + '/api/tablet/hartslag', { method: 'POST', headers: { Authorization: TABLET }, body: JSON.stringify({ berichtOntvangen: id, berichtGelezen: { id, tijd: Date.now() } }) });
  await wacht(200);
  check('dezelfde hartslag nog eens geeft geen nieuw bericht-event', !app.ontvangen.slice(dubbel).some((m) => m.j.type === 'bericht'));
  t = Date.now();
  await fetch(BASIS + '/api/tablet/hartslag', { method: 'POST', headers: { Authorization: TABLET }, body: JSON.stringify({ antwoord: { id, tekst: 'Nee', tijd: Date.now() } }) });
  const an = await eerste(app, (j) => j.type === 'bericht' && j.bericht && j.bericht.antwoord, t);
  check(`app hoort het antwoord (${an && an.t - t} ms)`, an && an.t - t < 1000 && an.j.bericht.antwoord.tekst === 'Nee' && an.j.bericht.antwoord.door === 'scherm');
  const stS = (await vraag('/api/beheer/status', { cookie })).json;
  check('status op de beheerpagina kent afgeleverd en gelezen', stS.laatsteBericht.afgeleverd.fotolijst > 0 && stS.laatsteBericht.gelezen.door === 'scherm');
  // Photos, profile, routine and theme: the app hears what changed
  async function gewijzigdEvent(deel, actie) {
    const t0 = Date.now();
    await actie();
    const m = await eerste(app, (j) => j.type === 'gewijzigd' && j.deel === deel, t0);
    return m ? m.t - t0 : null;
  }
  let ms = await gewijzigdEvent('profiel', () => vraag('/api/beheer/profiel', { body: { naam: 'Oma Truus' }, cookie }));
  check(`app hoort: profiel veranderd (${ms} ms)`, ms !== null && ms < 1000);
  ms = await gewijzigdEvent('fotos', () => vraag('/api/beheer/fotos', { body: { data: 'data:image/jpeg;base64,' + Buffer.concat([Buffer.from([0xFF, 0xD8, 0xFF, 0xE0]), Buffer.alloc(2000)]).toString('base64') }, cookie }));
  check(`app hoort: foto's veranderd (${ms} ms)`, ms !== null && ms < 1000);
  ms = await gewijzigdEvent('ritme', () => vraag('/api/beheer/ritme', { body: { ritme: [{ tijd: '12:30', duur: 30, titel: 'Lunch' }], dagdelen: { ochtend: 7, nacht: 22 } }, cookie }));
  check(`app hoort: dagritme veranderd (${ms} ms)`, ms !== null && ms < 1000);
  const tThema = Date.now();
  ms = await gewijzigdEvent('thema', () => vraag('/api/beheer/opdracht', { body: { type: 'thema', waarde: 'donker' }, sleutel }));
  check(`app hoort: thema veranderd (${ms} ms)`, ms !== null && ms < 1000);
  check('scherm krijgt het thema als opdracht', !!(await eerste(scherm, (j) => j.type === 'wijziging' && j.delen.opdrachten >= tThema && j.delen.thema >= tThema, tThema)));
  check('app krijgt geen opdrachten-events', !app.ontvangen.some((m) => m.j.type === 'gewijzigd' && m.j.deel === 'opdrachten'));
  // The screen goes away: the app hears it at once
  t = Date.now();
  scherm.close();
  const los = await eerste(app, (j) => j.type === 'status' && !j.scherm.verbonden, t);
  check(`app hoort dat het scherm de verbinding verbrak (${los && los.t - t} ms)`, los && los.t - t < 1000 && los.j.fotolijst.verbonden);
  lijstS.close(); app.close();
  await fetch(BASIS + '/api/tablet/hartslag', { method: 'POST', headers: { Authorization: TABLET }, body: '{}' });  // empty the screen's command queue
  const stil = await stroomKlant({});
  check('stroom zonder aanmelding sluit na 5 seconden', (await binnen(stil.dicht, 7000)) === 4001);

  // A second phone (made with the first phone's key), to unpair later
  const kc2 = await vraag('/api/beheer/koppelcode', { body: {}, sleutel });
  check('koppelcode maken met app-sleutel', kc2.status === 200);
  const tweede = await koppel({ code: kc2.json.code, naam: '', platform: 'android' });
  check('tweede telefoon zonder naam heet "Telefoon"', tweede.status === 200 && tweede.json.apparaat.naam === 'Telefoon');

  const lijst = await vraag('/api/beheer/apparaten', { sleutel });
  const rauw = JSON.stringify(lijst.json);
  check('apparatenlijst', lijst.status === 200 && lijst.json.apparaten.length === 2);
  check('apparatenlijst zonder hash of pushtoken', !rauw.includes('hash') && !rauw.includes(sleutel) && !rauw.includes('PushToken'));
  check('ikzelf klopt', lijst.json.apparaten.find((a) => a.naam === 'Sanne').ikzelf === true && lijst.json.apparaten.find((a) => a.naam === 'Telefoon').ikzelf === false);
  const opgeslagen = await (async () => { await wacht(500); return fs.readFileSync(path.join(data, 'households', '1', 'state.json'), 'utf8'); })();
  check('state.json bevat de sleutel zelf niet', !opgeslagen.includes(sleutel) && !opgeslagen.includes(tweede.json.sleutel));

  console.log('Pushmeldingen');
  check('ongeldig pushtoken geeft 400', (await vraag('/api/app/push', { body: { token: 'geen-token' }, sleutel })).status === 400);
  const pt = await vraag('/api/app/push', { body: { token: 'ExponentPushToken[abc123]', meldingen: { batterij: false, onzin: true } }, sleutel });
  check('pushtoken bewaren', pt.status === 200 && pt.json.meldingen.batterij === false && pt.json.meldingen.foto === true && !('onzin' in pt.json.meldingen), JSON.stringify(pt.json));
  check('/api/app/ik meldt push: true', (await vraag('/api/app/ik', { sleutel })).json.apparaat.push === true);
  // Test notification: delivered, then too soon again, then a token Apple refuses
  const test1 = await vraag('/api/app/push/test', { body: {}, sleutel });
  check('testmelding afgeleverd', test1.status === 200 && test1.json.afgeleverd === true, JSON.stringify(test1.json));
  check('testmelding kwam bij Expo', pushes.some((b) => b.title === 'Testmelding' && b.to === 'ExponentPushToken[abc123]'));
  check('testmelding niet te vaak', (await vraag('/api/app/push/test', { body: {}, sleutel })).status === 429);
  await vraag('/api/app/push', { body: { token: 'ExpoPushToken[Kapot]' }, sleutel });
  await wacht(20500);
  const test2 = await vraag('/api/app/push/test', { body: {}, sleutel });
  check('testmelding die Apple weigert', test2.json.afgeleverd === false && test2.json.reden === 'InvalidCredentials', JSON.stringify(test2.json));
  check('log: niet afgeleverd met reden', (await vraag('/api/beheer/status', { cookie })).json.log.some((r) => /niet afgeleverd bij .*InvalidCredentials/.test(r.tekst)));
  await vraag('/api/app/push', { body: { token: 'ExponentPushToken[abc123]' }, sleutel });
  await vraag('/api/app/push', { body: { token: 'ExpoPushToken[Weg]' }, sleutel: tweede.json.sleutel });
  // A photo through the family link → push to both phones; Expo says the second one is gone
  const familie = (await vraag('/api/beheer/fotos', { cookie })).json.familieToken;
  const jpg = Buffer.concat([Buffer.from([0xFF, 0xD8, 0xFF, 0xE0]), Buffer.alloc(2000)]);
  const foto = await fetch(BASIS + '/api/familie/foto', { method: 'POST', headers: { Authorization: `Bearer ${familie}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ data: 'data:image/jpeg;base64,' + jpg.toString('base64'), van: 'Kees', tekst: 'Op het strand', beschrijving: 'Zondag in Scheveningen, met ijs' }) });
  check('foto via familielink', foto.status === 200);
  // Family link: see and remove photos; the photo frame removes one too
  const famH = { Authorization: `Bearer ${familie}`, 'Content-Type': 'application/json' };
  const famLijst = await (await fetch(BASIS + '/api/familie/fotos', { headers: famH })).json();
  const famId = (await foto.clone().json()).foto.id;
  check('familielink ziet de foto\'s', famLijst.fotos.some((f) => f.id === famId));
  const famFoto = famLijst.fotos.find((f) => f.id === famId) || {};
  check('foto bewaart titel en beschrijving', famFoto.tekst === 'Op het strand' && famFoto.beschrijving === 'Zondag in Scheveningen, met ijs');
  check('familielink haalt een foto op', (await fetch(BASIS + `/api/familie/foto/${famId}.jpg`, { headers: famH })).status === 200);
  check('foto\'s zien zonder sleutel geeft 401', (await fetch(BASIS + '/api/familie/fotos')).status === 401);
  check('weghalen met verkeerde sleutel geeft 401', (await fetch(BASIS + '/api/familie/fotos/weg', { method: 'POST', headers: { Authorization: 'Bearer fout' }, body: JSON.stringify({ id: famId }) })).status === 401);
  const tweedeFoto = await (await fetch(BASIS + '/api/familie/foto', { method: 'POST', headers: famH, body: JSON.stringify({ data: 'data:image/jpeg;base64,' + jpg.toString('base64') }) })).json();
  check('familielink haalt een foto weg', (await fetch(BASIS + '/api/familie/fotos/weg', { method: 'POST', headers: famH, body: JSON.stringify({ id: tweedeFoto.foto.id }) })).status === 200);
  check('nog eens weghalen geeft 404', (await fetch(BASIS + '/api/familie/fotos/weg', { method: 'POST', headers: famH, body: JSON.stringify({ id: tweedeFoto.foto.id }) })).status === 404);
  const derdeFoto = await (await fetch(BASIS + '/api/familie/foto', { method: 'POST', headers: famH, body: JSON.stringify({ data: 'data:image/jpeg;base64,' + jpg.toString('base64') }) })).json();
  check('fotolijst zonder sleutel mag niets weghalen', (await fetch(BASIS + '/api/tablet/foto/weg', { method: 'POST', body: JSON.stringify({ id: derdeFoto.foto.id }) })).status === 401);
  check('fotolijst haalt een foto weg', (await fetch(BASIS + '/api/tablet/foto/weg', { method: 'POST', headers: { Authorization: 'Bearer test-lijst-token-1234567890' }, body: JSON.stringify({ id: derdeFoto.foto.id }) })).status === 200);
  const naWeg = await (await fetch(BASIS + '/api/tablet/fotos', { headers: { Authorization: 'Bearer test-lijst-token-1234567890' } })).json();
  check('weggehaalde foto\'s staan niet meer in de lijst', !naWeg.fotos.some((f) => f.id === tweedeFoto.foto.id || f.id === derdeFoto.foto.id) && naWeg.fotos.some((f) => f.id === famId));
  const fotoPushes = () => pushes.filter((b) => b.title === 'Nieuwe foto');
  for (let i = 0; i < 30 && fotoPushes().length < 2; i++) await wacht(100);
  const p1 = fotoPushes().find((b) => b.to === 'ExponentPushToken[abc123]');
  check('pushmelding nieuwe foto', p1 && p1.title === 'Nieuwe foto' && p1.body === 'Kees stuurde een foto' && p1.data.url === '/fotos' &&
    p1.data.soort === 'foto' && p1.channelId === 'standaard' && p1.priority === 'high' && p1.sound === 'default', JSON.stringify(pushes));
  await wacht(300);
  check('DeviceNotRegistered zet push op null', (await vraag('/api/app/ik', { sleutel: tweede.json.sleutel })).json.apparaat.push === false);
  // The screen has no battery: a low battery in the heartbeat gives no push and no log line, even with 'batterij' on
  const bat = await vraag('/api/app/push', { body: { token: 'ExponentPushToken[abc123]', meldingen: { batterij: true } }, sleutel });
  check('meldingsoort batterij wordt nog aangenomen (oude apps)', bat.status === 200 && bat.json.meldingen.batterij === true);
  const voorBat = pushes.length;
  check('hartslag met batterijveld werkt nog', (await fetch(BASIS + '/api/tablet/hartslag', { method: 'POST', headers: { Authorization: 'Bearer test-tablet-token-1234567890' },
    body: JSON.stringify({ batterij: 5, laadt: false }) })).status === 200);
  await wacht(400);
  check('geen pushmelding over de batterij', pushes.length === voorBat, JSON.stringify(pushes.slice(voorBat)));
  check('geen batterijregel in het logboek', !(await vraag('/api/beheer/status', { cookie })).json.log.some((l) => /batterij/i.test(l.tekst)));
  // 'gelezen': oma read a message → once per message, not when she already answered it, not when switched off
  check('meldingsoort gelezen staat standaard aan', (await vraag('/api/app/ik', { sleutel })).json.apparaat.meldingen.gelezen === true);
  const lijstHart = async (body) => (await (await fetch(BASIS + '/api/tablet/hartslag', { method: 'POST', headers: { Authorization: 'Bearer test-lijst-token-1234567890' }, body: JSON.stringify(body) })).json());
  const nieuwBerichtId = async (tekst) => {
    await vraag('/api/beheer/opdracht', { body: { type: 'bericht', waarde: { van: 'Sanne', tekst } }, cookie });
    const o = ((await lijstHart({})).opdrachten || []).find((x) => x.type === 'bericht');
    await wacht(300);  // the push about the new message itself has arrived before the test counts
    return String(o && o.tijd);
  };
  const wachtOpPush = async (n) => { for (let i = 0; i < 30 && pushes.length <= n; i++) await wacht(100); return pushes.slice(n); };
  const lang = 'Ik kom vanmiddag langs met de kinderen en een taart ' + 'y'.repeat(40);
  let gid = await nieuwBerichtId(lang);
  let voor = pushes.length;
  await lijstHart({ berichtGelezen: { id: gid, tijd: Date.now() } });
  let nieuw = await wachtOpPush(voor);
  const pg = nieuw.find((b) => b.data && b.data.soort === 'gelezen');
  check('pushmelding gelezen', pg && pg.title === 'Oma heeft je bericht gelezen' && pg.body === `"${lang.slice(0, 60)}"` && pg.data.url === '/', JSON.stringify(nieuw));
  voor = pushes.length;
  await fetch(BASIS + '/api/tablet/hartslag', { method: 'POST', headers: { Authorization: 'Bearer test-tablet-token-1234567890' }, body: JSON.stringify({ berichtGelezen: { id: gid, tijd: Date.now() } }) });
  await lijstHart({ berichtGelezen: { id: gid, tijd: Date.now() } });
  await wacht(400);
  check('gelezen maar één keer per bericht (ook als het andere scherm het meldt)', !pushes.slice(voor).some((b) => b.data.soort === 'gelezen'), JSON.stringify(pushes.slice(voor)));
  gid = await nieuwBerichtId('Bel je me even?');
  voor = pushes.length;
  await lijstHart({ antwoord: { id: gid, tekst: 'Ja', tijd: Date.now() }, berichtGelezen: { id: gid, tijd: Date.now() } });
  nieuw = await wachtOpPush(voor); await wacht(300); nieuw = pushes.slice(voor);
  check('al beantwoord: alleen de melding antwoord, geen gelezen', nieuw.some((b) => b.data.soort === 'antwoord') && !nieuw.some((b) => b.data.soort === 'gelezen'), JSON.stringify(nieuw));
  const uit = await vraag('/api/app/push', { body: { token: 'ExponentPushToken[abc123]', meldingen: { gelezen: false } }, sleutel });
  check('meldingsoort gelezen uitzetten', uit.status === 200 && uit.json.meldingen.gelezen === false && uit.json.meldingen.antwoord === true, JSON.stringify(uit.json));
  check('/api/app/ik geeft gelezen: false terug', (await vraag('/api/app/ik', { sleutel })).json.apparaat.meldingen.gelezen === false);
  gid = await nieuwBerichtId('Tot straks');
  voor = pushes.length;
  await lijstHart({ berichtGelezen: { id: gid, tijd: Date.now() } });
  await wacht(400);
  check('gelezen uit: geen melding', !pushes.slice(voor).some((b) => b.data.soort === 'gelezen'), JSON.stringify(pushes.slice(voor)));
  await vraag('/api/app/push', { body: { token: 'ExponentPushToken[abc123]', meldingen: { gelezen: true } }, sleutel });

  // What one phone does, the other phones hear (feedback 17 December 2026): photos, a message, watching along
  console.log('Meldingen naar de andere telefoons');
  // meekijken is off by default since 18 December 2026; this phone switches it on
  await vraag('/api/app/push', { body: { token: 'ExponentPushToken[twee]', meldingen: { meekijken: true } }, sleutel: tweede.json.sleutel });
  const naar = (lijst, token) => lijst.filter((b) => b.to === token);
  voor = pushes.length;
  for (let i = 0; i < 3; i++) await vraag('/api/beheer/fotos', { body: { data: 'data:image/jpeg;base64,' + jpg.toString('base64'), van: 'Sanne' }, sleutel });
  await wacht(1200);
  nieuw = pushes.slice(voor).filter((b) => b.data.soort === 'foto');
  check('drie foto\'s uit de app: één melding naar de andere telefoon', naar(nieuw, 'ExponentPushToken[twee]').length === 1 &&
    naar(nieuw, 'ExponentPushToken[twee]')[0].body === "Sanne stuurde 3 foto's" && naar(nieuw, 'ExponentPushToken[twee]')[0].data.url === '/fotos', JSON.stringify(nieuw));
  check('geen fotomelding naar de telefoon die ze stuurde', naar(nieuw, 'ExponentPushToken[abc123]').length === 0, JSON.stringify(nieuw));
  voor = pushes.length;
  await vraag('/api/beheer/opdracht', { body: { type: 'bericht', waarde: { van: 'Sanne', tekst: 'Ik kom om drie uur' } }, sleutel });
  await wacht(400);
  nieuw = pushes.slice(voor).filter((b) => b.data.soort === 'bericht');
  check('bericht uit de app: melding naar de andere telefoon', naar(nieuw, 'ExponentPushToken[twee]').length === 1 &&
    naar(nieuw, 'ExponentPushToken[twee]')[0].title === 'Sanne stuurde een bericht' && naar(nieuw, 'ExponentPushToken[twee]')[0].body === 'Ik kom om drie uur', JSON.stringify(nieuw));
  check('geen berichtmelding naar de telefoon die het stuurde', naar(nieuw, 'ExponentPushToken[abc123]').length === 0, JSON.stringify(nieuw));
  voor = pushes.length;
  const kijker = wsHouden(sleutel);
  await kijker.open;
  await wacht(400);
  nieuw = pushes.slice(voor).filter((b) => b.data.soort === 'meekijken');
  check('meekijken: melding naar de andere telefoon', naar(nieuw, 'ExponentPushToken[twee]').length === 1 && naar(nieuw, 'ExponentPushToken[twee]')[0].title === 'Sanne kijkt mee', JSON.stringify(nieuw));
  check('geen meekijkmelding naar de kijker zelf', naar(nieuw, 'ExponentPushToken[abc123]').length === 0, JSON.stringify(nieuw));
  voor = pushes.length;
  check('nog eens meekijken binnen 10 minuten: geen tweede melding', await wsOpen(sleutel) && (await wacht(400), !pushes.slice(voor).some((b) => b.data.soort === 'meekijken')));
  const luister = await stroomKlant({ kop: `Bearer ${tweede.json.sleutel}` });
  const t0 = Date.now();
  await vraag('/api/app/naam', { body: { naam: 'Sanne' }, sleutel });
  check('de stroom meldt dat het logboek groeide', !!(await eerste(luister, (j) => j.type === 'logboek', t0, 2500)));
  luister.close();
  await vraag('/api/app/push', { body: { token: null }, sleutel: tweede.json.sleutel });

  check('push: null zet meldingen uit', (await vraag('/api/app/push', { body: { token: null }, sleutel })).status === 200 &&
    (await vraag('/api/app/ik', { sleutel })).json.apparaat.push === false);

  console.log('Live meekijken');
  check('WebSocket /live met sleutel gaat open', await wsOpen(sleutel));
  check('WebSocket /live zonder sleutel blijft dicht', !(await wsOpen(null)));
  check('WebSocket /live met onzin-sleutel blijft dicht', !(await wsOpen('dwa_onzin')));

  console.log('Ontkoppelen en uitloggen');
  check('ontkoppelen onbekend id geeft 404', (await vraag('/api/beheer/apparaten/weg', { body: { id: 'bestaatniet' }, cookie })).status === 404);
  const live2 = wsHouden(tweede.json.sleutel), live1 = wsHouden(sleutel);
  const stroom2 = await stroomKlant({ hallo: tweede.json.sleutel });
  check('beide telefoons kijken live mee', (await live2.open) && (await live1.open));
  check('ontkoppelen tweede telefoon', (await vraag('/api/beheer/apparaten/weg', { body: { id: tweede.json.apparaat.id }, cookie })).status === 200);
  check('ontkoppelen sluit zijn live-verbinding', (await binnen(live2.dicht, 2000)) === 4001);
  check('ontkoppelen sluit zijn stroom', (await binnen(stroom2.dicht, 2000)) === 4001);
  check('live-verbinding van de andere telefoon blijft open', (await binnen(live1.dicht, 300)) === 'te laat');
  check('ontkoppelde sleutel geeft 401', (await vraag('/api/beheer/status', { sleutel: tweede.json.sleutel })).status === 401);
  check('uitloggen', (await vraag('/api/app/uitloggen', { body: {}, sleutel })).json?.ok === true);
  check('uitloggen sluit de eigen live-verbinding', (await binnen(live1.dicht, 2000)) === 4001);
  check('na uitloggen geeft sleutel 401', (await vraag('/api/app/ik', { sleutel })).status === 401);
  check('na uitloggen geen WebSocket meer', !(await wsOpen(sleutel)));

  console.log('Google voor de app');
  const uitdaging = 'a'.repeat(43);
  const g1 = await vraag(`/auth/google?doel=app&terug=${encodeURIComponent('https://kwaad.nl/')}&uitdaging=${uitdaging}`, { redirect: 'manual' });
  check('terug-adres buiten dagwijzer:// geeft 400', g1.status === 400);
  const g2 = await vraag(`/auth/google?doel=app&terug=${encodeURIComponent('exp://192.168.1.2:8081/--/koppel')}&uitdaging=${uitdaging}`, { redirect: 'manual' });
  check('exp:// zonder APP_DEV geeft 400', g2.status === 400);
  const g3 = await vraag(`/auth/google?doel=app&terug=${encodeURIComponent('dagwijzer://koppel')}&uitdaging=kort`, { redirect: 'manual' });
  check('ongeldige uitdaging geeft 400', g3.status === 400);
  const g4 = await vraag(`/auth/google?doel=app&terug=${encodeURIComponent('dagwijzer://koppel')}&uitdaging=${uitdaging}`, { redirect: 'manual' });
  check('dagwijzer:// gaat door naar Google', g4.status === 303 && (g4.headers.get('location') || '').startsWith('https://accounts.google.com/') &&
    /dw_state=[^;]+\.app/.test(g4.headers.get('set-cookie') || ''));
  // Back from Google without a code (for example cancelled): the app gets fout=google on its own address
  const state = /dw_state=([^.;]+)\.app/.exec(g4.headers.get('set-cookie'))[1];
  const g5 = await fetch(`${BASIS}/auth/google/terug?state=${state}&error=access_denied`, { redirect: 'manual', headers: { Cookie: `dw_state=${state}.app` } });
  check('afgebroken Google gaat terug naar de app met fout=google', g5.status === 303 && g5.headers.get('location') === 'dagwijzer://koppel?fout=google', g5.headers.get('location'));
  check('onbekende wisselcode geeft 401', (await koppel({ google: 'onzin', verifier: 'x'.repeat(43), naam: 'X', platform: 'ios' })).status === 401);

  console.log('Rem op pogingen');
  let laatste = null;
  for (let i = 0; i < 6; i++) laatste = await koppel({ code: 'ZZZZ-ZZZZ', naam: 'X', platform: 'web' });
  check('na 5 foute pogingen 429', laatste.status === 429 && laatste.json.fout === 'Te veel pogingen. Probeer het over 10 minuten opnieuw.');
  // The proxy appends the real address last; a made-up first value must not give a fresh counter
  const viaProxy = (eerste, echt) => fetch(BASIS + '/api/app/koppel', { method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': `${eerste}, ${echt}` }, body: JSON.stringify({ code: 'ZZZZ-ZZZZ', platform: 'web' }) });
  const geroteerd = await Promise.all(Array.from({ length: 6 }, (_, i) => viaProxy(`10.9.9.${i}`, '203.0.113.9')));
  check('andere eerste X-Forwarded-For omzeilt de rem niet', geroteerd.filter((r) => r.status === 429).length === 1);
  // Over all addresses together: at most 30 wrong attempts per 10 minutes
  const verspreid = await Promise.all(Array.from({ length: 31 }, (_, i) => viaProxy('1.1.1.1', `198.51.100.${i}`)));
  check('rem over alle adressen samen', verspreid.some((r) => r.status === 429));
  check('daarna ook 429 vanaf een nieuw adres', (await viaProxy('1.1.1.1', '192.0.2.77')).status === 429);

  console.log('Rem op koppelcodes');
  let codes = [];
  for (let i = 0; i < 18; i++) codes.push(await vraag('/api/beheer/koppelcode', { body: {}, cookie }));
  // Earlier in this test 4 codes were made (2 in the app, 2 on the frame): 16 more fit in the 20 per hour
  check('tot 20 koppelcodes per uur (ook die van de fotolijst tellen mee)', codes.slice(0, 16).every((r) => r.status === 200) && codes[16].status === 429, JSON.stringify(codes.map((r) => r.status)));
  check('daarboven 429', codes[17].status === 429 && codes[17].json.fout === 'Even genoeg koppelcodes. Probeer het over een uur opnieuw.', JSON.stringify(codes.map((r) => r.status)));
  check('daarboven ook 429 op de fotolijst', (await fk('/api/tablet/koppelcode', { method: 'POST', headers: LIJSTK })).status === 429);

  console.log('Hartslag van de pagina op de fotolijst');
  const LIJSTH = { Authorization: 'Bearer test-lijst-token-1234567890' };
  const hartslagMet = (sleutel, body) => fetch(BASIS + '/api/tablet/hartslag', { method: 'POST', headers: { Authorization: sleutel }, body: JSON.stringify(body) });
  const statusNu = async () => (await vraag('/api/beheer/status', { cookie })).json;
  const logSinds = async (t0, tekst) => (await statusNu()).log.filter((r) => r.tijd >= t0 && r.tekst.includes(tekst)).length;
  const pg0 = Date.now();
  await hartslagMet(LIJSTH.Authorization, { pagina: 'wit.html', versie: 'web test' });
  let sp = await statusNu();
  check('hartslag van de pagina zet lijst.hartslag', sp.lijst.hartslag >= pg0 && sp.lijst.paginaOnline === true && sp.lijst.pagina === 'wit.html');
  check('wit.html met de fotolijstsleutel geeft geen meldingslog', await logSinds(pg0, 'passen niet') === 0);
  // Only the app's own requests (wait, live long poll) for longer than the window: online, but the page is silent
  const pollTot = Date.now() + 3500;
  while (Date.now() < pollTot) {
    await fetch(BASIS + '/api/tablet/wacht?sinds=999999999', { headers: LIJSTH, signal: AbortSignal.timeout(400) }).catch(() => {});
  }
  sp = await statusNu();
  check('alleen de app: fotolijst blijft online', sp.lijst.online === true && !sp.lijst.offlineGemeld);
  check('alleen de app: pagina niet meer gezien', sp.lijst.paginaOnline === false && sp.lijst.hartslag < Date.now() - 2000);
  check('log meldt één keer dat de pagina zich niet meldt', await logSinds(pg0, 'Fotolijst: pagina meldt zich niet (app wel)') === 1,
    JSON.stringify(sp.log.slice(0, 5)));
  check('geen offline-melding door een stille pagina', await logSinds(pg0, 'Fotolijst offline') === 0);
  await hartslagMet(LIJSTH.Authorization, { pagina: 'wit.html' });
  sp = await statusNu();
  check('pagina weer gezien na een hartslag', sp.lijst.paginaOnline === true && await logSinds(pg0, 'Fotolijst: pagina meldt zich weer') === 1);
  // Page and key do not fit: log once per combination
  const pg1 = Date.now();
  await hartslagMet('Bearer test-tablet-token-1234567890', { pagina: 'wit.html' });
  await hartslagMet('Bearer test-tablet-token-1234567890', { pagina: 'wit.html' });
  await hartslagMet(LIJSTH.Authorization, { pagina: 'dagritme.html' });
  await hartslagMet(LIJSTH.Authorization, { pagina: 'wit.html' });
  await hartslagMet('Bearer test-tablet-token-1234567890', { pagina: 'dagritme.html' });
  check('wit.html met de schermsleutel: één keer gelogd', await logSinds(pg1, 'Hartslag van wit.html met de sleutel van het scherm') === 1);
  check('dagritme.html met de fotolijstsleutel: één keer gelogd', await logSinds(pg1, 'Hartslag van dagritme.html met de sleutel van de fotolijst') === 1);
  check('passende pagina en sleutel: geen log', await logSinds(pg1, 'passen niet') === 2);
  sp = await statusNu();
  check('scherm heeft een eigen hartslagtijd', sp.tablet.hartslag >= pg1);
  const beheerHtml = await (await fetch(BASIS + '/', { headers: { Cookie: cookie } })).text();
  check('beheerpagina toont "pagina gezien"', beheerHtml.includes('pagina gezien'));

  console.log('Google agenda-melding');
  const gm = await fetch(BASIS + '/google/agenda-melding', { method: 'POST', headers: { 'X-Goog-Channel-Id': 'onbekend', 'X-Goog-Channel-Token': 'fout', 'X-Goog-Resource-State': 'exists' } });
  check('onbekende agenda-melding krijgt 200 en verder niets', gm.status === 200);
  check('hub draait door na een agenda-melding', (await fetch(BASIS + '/api/inlog-opties')).status === 200);

  console.log('Bestaand gedrag');
  check('tablet-hartslag werkt nog', (await fetch(BASIS + '/api/tablet/hartslag', { method: 'POST', headers: { Authorization: 'Bearer test-tablet-token-1234567890' }, body: '{}' })).status === 200);
  check('fotolijst-hartslag werkt nog', (await fetch(BASIS + '/api/tablet/hartslag', { method: 'POST', headers: { Authorization: 'Bearer test-lijst-token-1234567890' }, body: '{}' })).status === 200);
  const pagina = await (await fetch(BASIS + '/', { headers: { Cookie: cookie } })).text();
  check('beheerpagina met cookie', pagina.includes('Telefoons met de app'));
  check('beheerpagina zegt scherm, niet tablet, en toont geen batterij', pagina.includes('Oud scherm') && !/tablet|batterij|🔋/i.test(pagina.replace(/s\.tablet/g, '')));
  check('WebSocket /live met cookie', await new Promise((ok) => {
    const ws = new WebSocket(`ws://127.0.0.1:${poort}/live`, { headers: { Cookie: cookie } });
    ws.on('open', () => { ws.close(); ok(true); }); ws.on('error', () => ok(false));
  }));
} catch (e) {
  fouten++;
  console.error('Test brak af:', e);
} finally {
  hub.kill();
  expo.close();
  await wacht(200);
  fs.rmSync(data, { recursive: true, force: true });
}

console.log(`\n${geslaagd} geslaagd, ${fouten} fout`);
if (fouten) { console.log('\nUitvoer van de hub:\n' + uitvoer); process.exit(1); }
process.exit(0);
