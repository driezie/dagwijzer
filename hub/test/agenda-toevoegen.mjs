// Test for adding and deleting appointments from the app (without Google: the hub keeps them next to the iCal link),
// and hiding an iCal appointment from the app. Run: node hub/test/agenda-toevoegen.mjs
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HUB = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const vrijePoort = () => new Promise((ok) => { const s = net.createServer().listen(0, () => { const p = s.address().port; s.close(() => ok(p)); }); });
const [poort, vncPoort, icalPoort, expoPoort] = [await vrijePoort(), await vrijePoort(), await vrijePoort(), await vrijePoort()];
const data = fs.mkdtempSync(path.join(os.tmpdir(), 'dagwijzer-toevoegen-'));
const BASIS = `http://127.0.0.1:${poort}`;
const wacht = (ms) => new Promise((ok) => setTimeout(ok, ms));

// Two appointments today and one tomorrow, in local time (floating)
const dag = (n) => { const d = new Date(Date.now() + n * 864e5); return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`; };
const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Dagwijzer test//NL',
  'BEGIN:VEVENT', 'UID:kapper@test', `DTSTART:${dag(0)}T150000`, `DTEND:${dag(0)}T153000`, 'SUMMARY:Kapper', 'END:VEVENT',
  'BEGIN:VEVENT', 'UID:koffie@test', `DTSTART:${dag(0)}T100000`, `DTEND:${dag(0)}T110000`, 'SUMMARY:Koffie met Ans', 'END:VEVENT',
  'BEGIN:VEVENT', 'UID:dokter@test', `DTSTART:${dag(1)}T090000`, `DTEND:${dag(1)}T093000`, 'SUMMARY:Dokter', 'END:VEVENT',
  'END:VCALENDAR'].join('\r\n');
const icalServer = http.createServer((req, res) => { res.writeHead(200, { 'Content-Type': 'text/calendar' }); res.end(ics); }).listen(icalPoort);
const pushes = [];
const expo = http.createServer((req, res) => {
  let body = ''; req.on('data', (d) => { body += d; });
  req.on('end', () => { const b = JSON.parse(body); pushes.push(...b); res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ data: b.map(() => ({ status: 'ok' })) })); });
}).listen(expoPoort);

const hub = spawn(process.execPath, ['server.js'], {
  cwd: HUB,
  env: { ...process.env, PORT: String(poort), VNC_POORT: String(vncPoort), DATA_MAP: data, TABLET_TOKEN: 'test-tablet-token-1234567890',
    BEHEER_WACHTWOORD: 'testwachtwoord', LIJST_TOKEN: 'test-lijst-token-1234567890', LIJST_TEST_TOKEN: 'test-testlijst-token-1234567890',
    RESEND_API_KEY: '', AGENDA_ICAL_URL: `http://127.0.0.1:${icalPoort}/agenda.ics`, PUBLIEKE_URL: BASIS, GOOGLE_CLIENT_ID: '',
    EXPO_PUSH_URL: `http://127.0.0.1:${expoPoort}/push`, APP_DEV: '' },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let uitvoer = '';
hub.stdout.on('data', (d) => { uitvoer += d; });
hub.stderr.on('data', (d) => { uitvoer += d; });

let fouten = 0, geslaagd = 0;
function check(naam, ok, extra = '') {
  if (ok) { geslaagd++; console.log(`  ok    ${naam}`); } else { fouten++; console.log(`  FOUT  ${naam} ${extra}`); }
}
const LIJST = { Authorization: 'Bearer test-lijst-token-1234567890' };
const TEST = { Authorization: 'Bearer test-testlijst-token-1234567890' };
const TABLET = { Authorization: 'Bearer test-tablet-token-1234567890' };
const json = async (r) => ({ status: r.status, j: await r.json().catch(() => null) });

try {
  for (let i = 0; i < 50; i++) { try { if ((await fetch(BASIS + '/gezond')).ok) break; } catch { /* not up yet */ } await wacht(100); }
  const login = await fetch(BASIS + '/login', { method: 'POST', redirect: 'manual', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'wachtwoord=testwachtwoord' });
  const cookie = (login.headers.get('set-cookie') || '').split(';')[0];
  const BEHEER = { Cookie: cookie };

  // A phone with push, so the message can be checked
  const kc = await json(await fetch(BASIS + '/api/beheer/koppelcode', { method: 'POST', headers: { ...BEHEER, 'Content-Type': 'application/json' }, body: JSON.stringify({ naam: 'Test' }) }));
  const k = await json(await fetch(BASIS + '/api/app/koppel', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: kc.j.code, naam: 'iPhone', platform: 'ios' }) }));
  const APP = { Authorization: `Bearer ${k.j.sleutel}` };
  await fetch(BASIS + '/api/app/push', { method: 'POST', headers: { ...APP, 'Content-Type': 'application/json' }, body: JSON.stringify({ token: 'ExponentPushToken[test]' }) });

  const datum = (n) => new Date(Date.now() + n * 864e5).toLocaleDateString('en-CA', { timeZone: 'Europe/Amsterdam' });
  const post = (pad, b, h = APP) => fetch(BASIS + pad, { method: 'POST', headers: { ...h, 'Content-Type': 'application/json' }, body: JSON.stringify(b) }).then(json);
  let a = (await json(await fetch(BASIS + '/api/beheer/agenda', { headers: APP }))).j;
  for (let i = 0; i < 30 && !(a.items || []).length; i++) { await wacht(200); a = (await json(await fetch(BASIS + '/api/beheer/agenda', { headers: APP }))).j; }
  check('drie afspraken uit iCal', a.items.length === 3, JSON.stringify(a));
  check('toevoegen kan, in nu en zo', a.toevoegen && a.toevoegen.kan === true && a.toevoegen.waar === 'nu en zo', JSON.stringify(a.toevoegen));
  check('iCal-afspraken zijn niet wisbaar', a.items.every((i) => !i.wisbaar));

  console.log('Toevoegen');
  check('zonder naam: 400', (await post('/api/beheer/agenda/nieuw', { titel: ' ', datum: datum(2), tijd: '10:00' })).status === 400);
  check('ongeldige dag: 400', (await post('/api/beheer/agenda/nieuw', { titel: 'X', datum: '2026-13-40', tijd: '10:00' })).status === 400);
  check('voorbij: 400', (await post('/api/beheer/agenda/nieuw', { titel: 'X', datum: datum(-5), tijd: '10:00' })).status === 400);
  check('eind voor begin: 400', (await post('/api/beheer/agenda/nieuw', { titel: 'X', datum: datum(2), tijd: '10:00', eindTijd: '09:00' })).status === 400);
  check('fotolijst mag niet toevoegen', (await post('/api/beheer/agenda/nieuw', { titel: 'X', datum: datum(2), tijd: '10:00' }, LIJST)).status === 401);
  const n1 = await post('/api/beheer/agenda/nieuw', { titel: 'Pedicure', datum: datum(2), tijd: '14:00', locatie: 'Thuis' });
  check('afspraak toegevoegd', n1.status === 200, JSON.stringify(n1.j));
  const ped = n1.j.items.find((i) => i.titel === 'Pedicure');
  check('met eindtijd een uur later', ped && ped.tijd === '14:00' && ped.eindTijd === '15:00' && ped.duur === 60 && ped.locatie === 'Thuis', JSON.stringify(ped));
  check('eigen en wisbaar', ped && ped.eigen === true && ped.wisbaar === true);
  const n2 = await post('/api/beheer/agenda/nieuw', { titel: 'Verjaardag Ans', datum: datum(3), heleDag: true });
  const verj = n2.j.items.find((i) => i.titel === 'Verjaardag Ans');
  check('hele dag', verj && verj.heleDag && verj.tijd === null && verj.eindDatum === datum(4), JSON.stringify(verj));
  check('op volgorde', n2.j.items.map((i) => i.datum + (i.tijd || '')).join() === [...n2.j.items].map((i) => i.datum + (i.tijd || '')).sort().join());
  const opLijst = (await json(await fetch(BASIS + '/api/tablet/agenda', { headers: LIJST }))).j;
  check('op de fotolijst', opLijst.items.some((i) => i.titel === 'Pedicure') && opLijst.items.some((i) => i.titel === 'Verjaardag Ans'));
  const st = (await json(await fetch(BASIS + '/api/beheer/status', { headers: BEHEER }))).j;
  check('in het logboek', st.log.some((r) => r.tekst.startsWith('Afspraak toegevoegd door iPhone: Pedicure')), JSON.stringify(st.log.slice(0, 4)));

  console.log('Weghalen en verstoppen');
  const kapper = a.items.find((i) => i.titel === 'Kapper');
  check('iCal-afspraak weghalen kan niet', (await post('/api/beheer/agenda/weg', { id: kapper.id })).status === 400);
  check('onbekend weghalen: 404', (await post('/api/beheer/agenda/weg', { id: '0000000000000000' })).status === 404);
  const v = await post('/api/beheer/agenda/verstop', { id: kapper.id });
  check('iCal-afspraak verstoppen vanuit de app', v.status === 200 && v.j.items.find((i) => i.id === kapper.id).verstopt === true);
  check('weg op de fotolijst', !(await json(await fetch(BASIS + '/api/tablet/agenda', { headers: LIJST }))).j.items.some((i) => i.id === kapper.id));
  await wacht(300);
  check('geen melding bij verstoppen vanuit de app', !pushes.some((x) => x.data && x.data.soort === 'agenda'));
  const w = await post('/api/beheer/agenda/weg', { id: ped.id });
  check('eigen afspraak weggehaald', w.status === 200 && !w.j.items.some((i) => i.id === ped.id));
  check('ook van de fotolijst', !(await json(await fetch(BASIS + '/api/tablet/agenda', { headers: LIJST }))).j.items.some((i) => i.id === ped.id));

  console.log('Na een herstart');
  await wacht(500);
  hub.kill(); await wacht(300);
  const hub2 = spawn(process.execPath, ['server.js'], { cwd: HUB, stdio: 'ignore', env: { ...process.env, PORT: String(poort), VNC_POORT: String(vncPoort), DATA_MAP: data,
    TABLET_TOKEN: 'test-tablet-token-1234567890', BEHEER_WACHTWOORD: 'testwachtwoord', LIJST_TOKEN: 'test-lijst-token-1234567890', RESEND_API_KEY: '',
    AGENDA_ICAL_URL: `http://127.0.0.1:${icalPoort}/agenda.ics`, PUBLIEKE_URL: BASIS, GOOGLE_CLIENT_ID: '', EXPO_PUSH_URL: `http://127.0.0.1:${expoPoort}/push`, APP_DEV: '' } });
  try {
    for (let i = 0; i < 50; i++) { try { if ((await fetch(BASIS + '/gezond')).ok) break; } catch { /* not up yet */ } await wacht(100); }
    let n = null;
    for (let i = 0; i < 30; i++) { n = (await json(await fetch(BASIS + '/api/tablet/agenda', { headers: LIJST }))).j; if (n.items.length) break; await wacht(200); }
    check('eigen afspraak blijft na een herstart', n.items.some((i) => i.titel === 'Verjaardag Ans') && !n.items.some((i) => i.titel === 'Pedicure'), JSON.stringify(n.items.map((i) => i.titel)));
  } finally { hub2.kill(); }
} catch (e) {
  fouten++;
  console.error('Test brak af:', e);
} finally {
  hub.kill(); icalServer.close(); expo.close();
  await wacht(300);
  fs.rmSync(data, { recursive: true, force: true });
}

console.log(`\n${geslaagd} geslaagd, ${fouten} fout`);
if (fouten) { console.log('\nUitvoer van de hub:\n' + uitvoer); process.exit(1); }
process.exit(0);
