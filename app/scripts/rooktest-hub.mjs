// Usage: node app/scripts/rooktest-hub.mjs <path to hub/> <a JPEG file>   (needs the hub with the app API, see docs/API.md)
// Smoke test: the calls the Dagwijzer app makes, against a local hub from the hub-app-api branch.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const [, , HUB, FOTO] = process.argv;
const require = createRequire(path.join(HUB, 'package.json'));
const WebSocket = require('ws');
const POORT = Number(process.env.ROOK_POORT || 5262), BASIS = `http://127.0.0.1:${POORT}`;
const data = fs.mkdtempSync(path.join(os.tmpdir(), 'dw-rook-'));
const hub = spawn(process.execPath, ['server.js'], { cwd: HUB, env: { ...process.env, PORT: String(POORT), VNC_POORT: String(POORT + 1), DATA_MAP: data,
  TABLET_TOKEN: 'rooktest-tablet-1234567890', BEHEER_WACHTWOORD: 'rooktest-wachtwoord', LIJST_TOKEN: 'rooktest-lijst-1234567890', APP_DEV: 'aan' }, stdio: 'ignore' });
let ok = 0, mis = 0;
const check = (naam, v) => { v ? ok++ : mis++; console.log(`${v ? 'ok ' : 'MIS'} ${naam}`); };
const wacht = (ms) => new Promise((r) => setTimeout(r, ms));
try {
  for (let i = 0; i < 50; i++) { try { if ((await fetch(BASIS + '/gezond')).ok) break; } catch {} await wacht(100); }
  const login = await fetch(BASIS + '/login', { method: 'POST', redirect: 'manual', body: 'wachtwoord=rooktest-wachtwoord', headers: { 'Content-Type': 'application/x-www-form-urlencoded' } });
  const cookie = login.headers.get('set-cookie').split(';')[0];
  const kc = await (await fetch(BASIS + '/api/beheer/koppelcode', { method: 'POST', headers: { Cookie: cookie, 'Content-Type': 'application/json' }, body: JSON.stringify({ naam: 'Sanne' }) })).json();
  check('koppelcode XXXX-XXXX', /^[2-9A-Z]{4}-[2-9A-Z]{4}$/.test(kc.code));
  // App: code without the dash, like koppelen.tsx sends it
  const k = await (await fetch(BASIS + '/api/app/koppel', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: kc.code.replace('-', ''), naam: 'Sanne', platform: 'ios' }) })).json();
  check('koppelen geeft sleutel', k.sleutel?.startsWith('dwa_'));
  const H = { Authorization: `Bearer ${k.sleutel}`, 'Content-Type': 'application/json' };
  const api = async (p, body) => { const r = await fetch(BASIS + p, { method: body === undefined ? 'GET' : 'POST', headers: H, body: body === undefined ? undefined : JSON.stringify(body) }); return { s: r.status, j: await r.json().catch(() => null) }; };
  const st = await api('/api/beheer/status'); check('status', st.s === 200 && 'lijst' in st.j && Array.isArray(st.j.log));
  check('bericht', (await api('/api/beheer/opdracht', { type: 'bericht', waarde: { van: 'Sanne', tekst: 'Hoi oma', tot: '2026-12-13', opties: ['Ja', 'Nee'] } })).s === 200);
  check('laatsteBericht', (await api('/api/beheer/status')).j.laatsteBericht?.tekst === 'Hoi oma');
  check('thema', (await api('/api/beheer/opdracht', { type: 'thema', waarde: 'natuur' })).s === 200);
  check('volume', (await api('/api/beheer/opdracht', { type: 'volume', waarde: 60 })).s === 200);
  check('lijst herladen', (await api('/api/beheer/lijst/opdracht', { type: 'herladen' })).s === 200);
  const r0 = await api('/api/beheer/ritme'); check('ritme lezen', r0.j.standaard === true && r0.j.ritme.length === 2);
  const r1 = await api('/api/beheer/ritme', { ritme: [...r0.j.ritme, { tijd: '12:30', duur: 45, titel: 'Lunch', icoon: '🍞', hint: '', dagen: [1, 3] }], dagdelen: { ...r0.j.dagdelen, ochtend: 8 } });
  check('ritme bewaren', r1.s === 200);
  const r2 = await api('/api/beheer/ritme'); check('ritme terug', r2.j.ritme.some((m) => m.titel === 'Lunch' && m.dagen.join() === '1,3') && r2.j.dagdelen.ochtend === 8);
  const jpg = fs.readFileSync(FOTO).toString('base64');
  const f = await api('/api/beheer/fotos', { data: `data:image/jpeg;base64,${jpg}`, tekst: '', van: 'Sanne' }); check('foto sturen', f.s === 200 && f.j.foto?.id);
  const fl = await api('/api/beheer/fotos'); check('fotos + familielink', fl.j.fotos.length === 1 && !!fl.j.familieToken);
  const fb = await fetch(`${BASIS}/api/beheer/foto/${f.j.foto.id}.jpg`, { headers: H }); check('foto ophalen met sleutel', fb.status === 200);
  check('foto weg', (await api('/api/beheer/fotos/weg', { id: f.j.foto.id })).s === 200);
  check('agenda', (await api('/api/beheer/agenda')).s === 200);
  const ik = await api('/api/app/ik'); check('ik', ik.j.apparaat?.naam === 'Sanne' && ik.j.apparaat.meldingen.antwoord === true);
  check('push aan', (await api('/api/app/push', { token: 'ExponentPushToken[abcDEF123]', meldingen: { antwoord: true, storing: false, batterij: true, foto: true } })).j?.meldingen?.storing === false);
  check('push uit', (await api('/api/app/push', { token: null, meldingen: { antwoord: true, storing: true, batterij: true, foto: true } })).s === 200);
  const ap = await api('/api/beheer/apparaten'); check('apparaten, ikzelf', ap.j.apparaten.length === 1 && ap.j.apparaten[0].ikzelf && !('hash' in ap.j.apparaten[0]));
  const kc2 = await api('/api/beheer/koppelcode', { naam: '' }); check('koppelcode vanuit app', !!kc2.j.code);
  check('vnc geweigerd', (await api('/api/beheer/vnc')).s === 403);
  // Live: WebSocket with the key in the header (like live.tsx), and a picture from the "frame"
  const ws = new WebSocket(BASIS.replace('http', 'ws') + '/live', { headers: { Authorization: `Bearer ${k.sleutel}` } });
  const open = await new Promise((r) => { ws.on('open', () => r(true)); ws.on('error', () => r(false)); ws.on('close', () => r(false)); });
  check('live: verbinding open', open);
  const beeld = new Promise((r) => { ws.on('message', (d, bin) => r(bin)); setTimeout(() => r(false), 4000); });
  const LH = { Authorization: 'Bearer rooktest-lijst-1234567890' };
  const lb = await (await fetch(BASIS + '/api/tablet/live/beeld', { method: 'POST', headers: LH, body: fs.readFileSync(FOTO) })).json();
  check('live: beeld komt binnen (binair)', await beeld);
  ws.send(JSON.stringify({ soort: 'tik', x: 0.5, y: 0.25 }));
  await wacht(200);
  const lb2 = await (await fetch(BASIS + '/api/tablet/live/beeld', { method: 'POST', headers: LH, body: fs.readFileSync(FOTO) })).json();
  check('live: tik komt bij de lijst', lb.doorgaan === true && lb2.invoer?.[0]?.soort === 'tik' && lb2.invoer[0].x === 0.5);
  ws.close();
  // Live stream (lib/stroom.ts): sign in with the key in the first message, like the app does
  const ev = [];
  const sw = new WebSocket(BASIS.replace('http', 'ws') + '/stroom');
  sw.on('open', () => sw.send(JSON.stringify({ type: 'hallo', sleutel: k.sleutel })));
  sw.on('message', (m) => ev.push(JSON.parse(String(m))));
  const komt = async (f, ms = 2000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { const e = ev.find(f); if (e) return Date.now() - t0; await wacht(20); } return -1; };
  check('stroom hallo', (await komt((e) => e.type === 'hallo')) >= 0);
  await api('/api/beheer/opdracht', { type: 'bericht', waarde: { van: 'Sanne', tekst: 'Stroomtest', tot: null, opties: ['Ja'] } });
  const tb = await komt((e) => e.type === 'bericht' && e.bericht?.tekst === 'Stroomtest');
  const bid = ev.find((e) => e.type === 'bericht' && e.bericht?.tekst === 'Stroomtest')?.bericht?.id;
  await fetch(BASIS + '/api/tablet/hartslag', { method: 'POST', headers: { Authorization: 'Bearer rooktest-tablet-1234567890', 'Content-Type': 'application/json' }, body: JSON.stringify({ versie: 'rook', berichtOntvangen: bid }) });
  const ta = await komt((e) => e.type === 'bericht' && e.bericht?.afgeleverd?.scherm);
  await fetch(BASIS + '/api/tablet/hartslag', { method: 'POST', headers: { Authorization: 'Bearer rooktest-tablet-1234567890', 'Content-Type': 'application/json' }, body: JSON.stringify({ versie: 'rook', berichtOntvangen: bid, antwoord: { id: bid, tekst: 'Ja', tijd: Date.now() } }) });
  const tw = await komt((e) => e.type === 'bericht' && e.bericht?.antwoord?.tekst === 'Ja');
  await api('/api/beheer/fotos', { data: `data:image/jpeg;base64,${jpg}`, tekst: '', van: 'Sanne' });
  const tf = await komt((e) => e.type === 'gewijzigd' && e.deel === 'fotos');
  console.log(`   stroom ms: bericht ${tb}, afgeleverd ${ta}, antwoord ${tw}, foto ${tf}`);
  check('stroom bericht', tb >= 0); check('stroom afgeleverd', ta >= 0); check('stroom antwoord', tw >= 0); check('stroom foto', tf >= 0);
  sw.close();
  // Oma's profile (lib/profiel.ts, app/profiel.tsx)
  const p0 = await api('/api/beheer/profiel'); check('profiel lezen', p0.s === 200 && p0.j.naam === 'Oma' && p0.j.foto === false);
  const p1 = await api('/api/beheer/profiel', { naam: 'Mien' }); check('profiel naam', p1.j?.naam === 'Mien');
  const p2 = await api('/api/beheer/profiel', { foto: `data:image/jpeg;base64,${jpg}` });
  const pf = await fetch(BASIS + `/api/beheer/profiel.jpg?v=${p2.j?.versie}`, { headers: H });
  check('profiel foto', p2.j?.foto === true && pf.status === 200 && (pf.headers.get('content-type') || '').startsWith('image/'));
  const p3 = await api('/api/beheer/profiel', { foto: null }); check('profiel standaardfoto', p3.j?.foto === false);
  // An own photo per birthday (app/verjaardagen.tsx, app/verjaardag.tsx)
  const v0 = await api('/api/beheer/verjaardagen'); check('verjaardagen lezen', v0.s === 200 && Array.isArray(v0.j.verjaardagen) && v0.j.dagen > 0);
  const v1 = await api('/api/beheer/verjaardagen/foto', { naam: 'Sanne', data: `data:image/jpeg;base64,${jpg}` });
  const vf = v1.j?.verjaardagen?.find((x) => x.sleutel === 'sanne')?.foto;
  const vb = vf ? await fetch(BASIS + `/api/beheer/verjaardag/${vf.id}.jpg`, { headers: H }) : null;
  check('verjaardagsfoto kiezen en ophalen', v1.s === 200 && vb?.status === 200);
  check('verjaardagsfoto weg', (await api('/api/beheer/verjaardagen/weg', { sleutel: 'sanne' })).j?.verjaardagen?.length === 0);
  check('uitloggen', (await api('/api/app/uitloggen', {})).s === 200);
  check('daarna 401', (await api('/api/beheer/status')).s === 401);
} catch (e) { mis++; console.log('MIS', e); }
finally { hub.kill(); fs.rmSync(data, { recursive: true, force: true }); console.log(`\n${ok} goed, ${mis} mis`); process.exit(mis ? 1 : 0); }
