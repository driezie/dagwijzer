// Test for an own photo per birthday (features/birthdays.js): which titles count as a birthday, the list for
// the app, choosing, replacing and removing a photo, the routes for the screens, and after a restart.
// Starts the hub locally with an iCal agenda around today. Run: node hub/test/verjaardagen.mjs
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { birthdayOf } from '../src/features/birthdays.js';

const HUB = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const vrijePoort = () => new Promise((ok) => { const s = net.createServer().listen(0, () => { const p = s.address().port; s.close(() => ok(p)); }); });
const [poort, vncPoort, icalPoort] = [await vrijePoort(), await vrijePoort(), await vrijePoort()];
const data = fs.mkdtempSync(path.join(os.tmpdir(), 'dagwijzer-verjaardag-'));
const BASIS = `http://127.0.0.1:${poort}`;
const wacht = (ms) => new Promise((ok) => setTimeout(ok, ms));

let fouten = 0, geslaagd = 0;
function check(naam, ok, extra = '') {
  if (ok) { geslaagd++; console.log(`  ok    ${naam}`); } else { fouten++; console.log(`  FOUT  ${naam} ${extra}`); }
}

console.log('Welke titels een verjaardag zijn');
const v = (t) => birthdayOf(t);
check('"🎂 Verjaardag Sanne"', v('🎂 Verjaardag Sanne')?.naam === 'Sanne' && v('🎂 Verjaardag Sanne')?.sleutel === 'sanne');
check('"Verjaardag van Opa  Jan" (dubbele spatie)', v('Verjaardag van Opa  Jan')?.naam === 'Opa Jan' && v('Verjaardag van Opa  Jan')?.sleutel === 'opa jan');
check('"Maritza Cost (73)" met leeftijd', v('Maritza Cost (73)')?.naam === 'Maritza Cost' && v('Maritza Cost (73)')?.leeftijd === 73);
check('"Sam (2013)" met geboortejaar', v('Sam (2013)')?.naam === 'Sam' && v('Sam (2013)')?.jaar === 2013 && v('Sam (2013)')?.leeftijd === null);
check('"Ans is jarig"', v('Ans is jarig')?.naam === 'Ans');
check('"Kapper" is geen verjaardag', v('Kapper') === null);
check('"Verjaardag" zonder naam telt niet', v('🎂 Verjaardag') === null);

const dag = (n) => { const d = new Date(Date.now() + n * 864e5); return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`; };
const iso = (n) => { const d = dag(n); return `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6)}`; };
const heleDag = (uid, n, titel) => ['BEGIN:VEVENT', `UID:${uid}@test`, `DTSTART;VALUE=DATE:${dag(n)}`, `DTEND;VALUE=DATE:${dag(n + 1)}`, `SUMMARY:${titel}`, 'END:VEVENT'];
const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Dagwijzer test//NL',
  ...heleDag('piet', -1, 'Verjaardag Piet'),            // yesterday: not in the list any more
  ...heleDag('sanne', 0, '🎂 Verjaardag Sanne'),
  ...heleDag('maritza', 3, 'Maritza Cost (73)'),
  ...heleDag('sam', 5, 'Sam (2013)'),
  ...heleDag('sanne2', 6, 'Sanne is jarig'),             // the same person again: once in the list
  'BEGIN:VEVENT', 'UID:kapper@test', `DTSTART:${dag(1)}T150000`, `DTEND:${dag(1)}T153000`, 'SUMMARY:Kapper', 'END:VEVENT',
  'END:VCALENDAR'].join('\r\n');
const icalServer = http.createServer((req, res) => { res.writeHead(200, { 'Content-Type': 'text/calendar' }); res.end(ics); }).listen(icalPoort);

const env = { ...process.env, PORT: String(poort), VNC_POORT: String(vncPoort), DATA_MAP: data, TABLET_TOKEN: 'test-tablet-token-1234567890',
  BEHEER_WACHTWOORD: 'testwachtwoord', LIJST_TOKEN: 'test-lijst-token-1234567890', RESEND_API_KEY: '', AGENDA_ICAL_URL: `http://127.0.0.1:${icalPoort}/agenda.ics`,
  PUBLIEKE_URL: BASIS, GOOGLE_CLIENT_ID: '', EXPO_PUSH_URL: '', APP_DEV: '' };
let hub = spawn(process.execPath, ['server.js'], { cwd: HUB, env, stdio: ['ignore', 'pipe', 'pipe'] });
let uitvoer = '';
hub.stdout.on('data', (d) => { uitvoer += d; });
hub.stderr.on('data', (d) => { uitvoer += d; });

const LIJST = { Authorization: 'Bearer test-lijst-token-1234567890' };
const json = async (r) => ({ status: r.status, j: await r.json().catch(() => null) });
const omaJpg = fs.readFileSync(path.join(HUB, '..', 'img', 'profiel', 'oma.jpg'));
const foto = `data:image/jpeg;base64,${omaJpg.toString('base64')}`;
const waitUntilHealthy = async () => { for (let i = 0; i < 50; i++) { try { if ((await fetch(BASIS + '/health')).ok) return; } catch { /* not up yet */ } await wacht(100); } };

try {
  await waitUntilHealthy();
  const login = await fetch(BASIS + '/login', { method: 'POST', redirect: 'manual', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'wachtwoord=testwachtwoord' });
  const BEHEER = { Cookie: (login.headers.get('set-cookie') || '').split(';')[0] };
  const kc = await json(await fetch(BASIS + '/api/beheer/koppelcode', { method: 'POST', headers: { ...BEHEER, 'Content-Type': 'application/json' }, body: JSON.stringify({ naam: 'Test' }) }));
  const k = await json(await fetch(BASIS + '/api/app/koppel', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: kc.j.code, naam: 'iPhone', platform: 'ios' }) }));
  const APP = { Authorization: `Bearer ${k.j.sleutel}`, 'Content-Type': 'application/json' };
  const lijst = async () => (await json(await fetch(BASIS + '/api/beheer/verjaardagen', { headers: APP }))).j;
  const zet = (body) => fetch(BASIS + '/api/beheer/verjaardagen/foto', { method: 'POST', headers: APP, body: JSON.stringify(body) });

  console.log('Lijst voor de app');
  let l = await lijst();
  for (let i = 0; i < 30 && !l.verjaardagen.length; i++) { await wacht(200); l = await lijst(); }
  const namen = l.verjaardagen.map((x) => x.naam);
  check('drie verjaardagen op volgorde, gisteren niet, Sanne één keer', JSON.stringify(namen) === JSON.stringify(['Sanne', 'Maritza Cost', 'Sam']), JSON.stringify(namen));
  check('met datum', l.verjaardagen[0].datum === iso(0) && l.verjaardagen[1].datum === iso(3));
  check('leeftijd uit de haakjes en uit het geboortejaar', l.verjaardagen[1].leeftijd === 73 && l.verjaardagen[2].leeftijd === Number(iso(5).slice(0, 4)) - 2013);
  check('nog geen foto', l.verjaardagen.every((x) => x.foto === null));
  check('zegt hoe ver de agenda vooruit kijkt', l.dagen === 14 && l.max === 200);
  check('zonder sleutel niet', (await fetch(BASIS + '/api/beheer/verjaardagen')).status === 401);

  console.log('Foto kiezen');
  check('geen foto: 400', (await zet({ naam: 'Sanne', data: 'data:image/png;base64,AAAA' })).status === 400);
  const zonderNaam = await json(await zet({ naam: '  ', data: foto }));
  check('geen naam: 400 met uitleg', zonderNaam.status === 400 && /voor wie/.test(zonderNaam.j.fout), JSON.stringify(zonderNaam));
  const z = await json(await zet({ naam: 'Sanne', data: foto }));
  const sanne = z.j?.verjaardagen?.find((x) => x.sleutel === 'sanne');
  check('foto voor Sanne bewaard', z.status === 200 && !!sanne?.foto?.id && sanne.foto.door === 'iPhone', JSON.stringify(z));
  const eerste = sanne.foto.id;
  const b = await fetch(BASIS + `/api/beheer/verjaardag/${eerste}.jpg`, { headers: APP });
  check('de app haalt de foto op', b.ok && b.headers.get('content-type') === 'image/jpeg' && (await b.arrayBuffer()).byteLength === omaJpg.length);

  console.log('Voor de schermen');
  const s = (await json(await fetch(BASIS + '/api/tablet/verjaardagen', { headers: LIJST }))).j;
  check('fotolijst ziet Sanne', s.fotos.length === 1 && s.fotos[0].sleutel === 'sanne' && s.fotos[0].id === eerste, JSON.stringify(s));
  check('fotolijst haalt de foto op', (await fetch(BASIS + `/api/tablet/verjaardag/${eerste}.jpg`, { headers: LIJST })).ok);
  check('zonder sleutel geen foto', (await fetch(BASIS + `/api/tablet/verjaardag/${eerste}.jpg`)).status === 401);

  console.log('Vervangen, iemand buiten de agenda, weghalen');
  const v2 = await json(await zet({ naam: 'sanne', data: foto }));
  const nieuw = v2.j.verjaardagen.find((x) => x.sleutel === 'sanne').foto.id;
  check('vervangen geeft een nieuwe foto', nieuw !== eerste && v2.j.verjaardagen.filter((x) => x.sleutel === 'sanne').length === 1);
  check('de oude foto is weg', (await fetch(BASIS + `/api/beheer/verjaardag/${eerste}.jpg`, { headers: APP })).status === 404);
  const opa = await json(await zet({ naam: 'Opa Jan', data: foto }));
  const laatste = opa.j.verjaardagen.at(-1);
  check('Opa Jan staat onderaan, zonder datum', laatste.naam === 'Opa Jan' && laatste.datum === null && !!laatste.foto, JSON.stringify(laatste));
  const weg = await json(await fetch(BASIS + '/api/beheer/verjaardagen/weg', { method: 'POST', headers: APP, body: JSON.stringify({ sleutel: 'opa jan' }) }));
  check('Opa Jan weghalen', weg.status === 200 && !weg.j.verjaardagen.some((x) => x.sleutel === 'opa jan'));
  check('nog een keer: 404', (await fetch(BASIS + '/api/beheer/verjaardagen/weg', { method: 'POST', headers: APP, body: JSON.stringify({ sleutel: 'opa jan' }) })).status === 404);
  const log = (await json(await fetch(BASIS + '/api/beheer/logboek', { headers: APP }))).j.log.map((r) => r.tekst);
  check('in het logboek', log.includes('Verjaardagsfoto gekozen voor Sanne door iPhone') && log.includes('Verjaardagsfoto vervangen voor sanne door iPhone')
    && log.includes('Verjaardagsfoto weggehaald voor Opa Jan door iPhone'), JSON.stringify(log.slice(0, 6)));

  console.log('Na een herstart');
  await wacht(500);  // the state is written 300 ms after a change
  hub.kill(); await wacht(300);
  hub = spawn(process.execPath, ['server.js'], { cwd: HUB, env, stdio: 'ignore' });
  await waitUntilHealthy();
  let n = await lijst();
  for (let i = 0; i < 30 && !n.verjaardagen.length; i++) { await wacht(200); n = await lijst(); }
  check('de foto van Sanne staat er nog', n.verjaardagen.find((x) => x.sleutel === 'sanne')?.foto?.id === nieuw, JSON.stringify(n.verjaardagen));
  check('en is op te halen', (await fetch(BASIS + `/api/beheer/verjaardag/${nieuw}.jpg`, { headers: APP })).ok);
} catch (e) {
  fouten++;
  console.error('Test brak af:', e);
} finally {
  hub.kill(); icalServer.close();
  await wacht(300);
  fs.rmSync(data, { recursive: true, force: true });
}

console.log(`\n${geslaagd} geslaagd, ${fouten} fout`);
if (fouten) { console.log('\nUitvoer van de hub:\n' + uitvoer); process.exit(1); }
process.exit(0);
