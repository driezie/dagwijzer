// Test for hiding appointments on the screens (held on the photo frame) and putting them back from the app.
// Starts the hub locally with an iCal agenda of today and tomorrow. Run: node hub/test/agenda-verstoppen.mjs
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
const data = fs.mkdtempSync(path.join(os.tmpdir(), 'dagwijzer-verstop-'));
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
  for (let i = 0; i < 50; i++) { try { if ((await fetch(BASIS + '/health')).ok) break; } catch { /* not up yet */ } await wacht(100); }
  const login = await fetch(BASIS + '/login', { method: 'POST', redirect: 'manual', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'wachtwoord=testwachtwoord' });
  const cookie = (login.headers.get('set-cookie') || '').split(';')[0];
  const BEHEER = { Cookie: cookie };

  // A phone with push, so the message can be checked
  const kc = await json(await fetch(BASIS + '/api/beheer/koppelcode', { method: 'POST', headers: { ...BEHEER, 'Content-Type': 'application/json' }, body: JSON.stringify({ naam: 'Test' }) }));
  const k = await json(await fetch(BASIS + '/api/app/koppel', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: kc.j.code, naam: 'iPhone', platform: 'ios' }) }));
  const APP = { Authorization: `Bearer ${k.j.sleutel}` };
  await fetch(BASIS + '/api/app/push', { method: 'POST', headers: { ...APP, 'Content-Type': 'application/json' }, body: JSON.stringify({ token: 'ExponentPushToken[test]', meldingen: { agenda: true } }) });  // agenda is off by default

  console.log('Agenda met ids');
  let a = (await json(await fetch(BASIS + '/api/tablet/agenda', { headers: LIJST }))).j;
  for (let i = 0; i < 30 && !(a.items || []).length; i++) { await wacht(200); a = (await json(await fetch(BASIS + '/api/tablet/agenda', { headers: LIJST }))).j; }
  check('drie afspraken', a.items.length === 3, JSON.stringify(a));
  check('elke afspraak heeft een id', a.items.every((i) => /^[0-9a-f]{16}$/.test(i.id)));
  const kapper = a.items.find((i) => i.titel === 'Kapper');

  console.log('Verstoppen');
  check('testlijst mag niet verstoppen', (await fetch(BASIS + '/api/tablet/agenda/verstop', { method: 'POST', headers: TEST, body: JSON.stringify({ id: kapper.id }) })).status === 403);
  check('zonder sleutel niet', (await fetch(BASIS + '/api/tablet/agenda/verstop', { method: 'POST', body: JSON.stringify({ id: kapper.id }) })).status === 401);
  check('onbekende afspraak: 404', (await fetch(BASIS + '/api/tablet/agenda/verstop', { method: 'POST', headers: LIJST, body: JSON.stringify({ id: '0000000000000000' }) })).status === 404);
  check('fotolijst verstopt de kapper', (await fetch(BASIS + '/api/tablet/agenda/verstop', { method: 'POST', headers: LIJST, body: JSON.stringify({ id: kapper.id }) })).status === 200);
  check('nog een keer kan ook', (await fetch(BASIS + '/api/tablet/agenda/verstop', { method: 'POST', headers: LIJST, body: JSON.stringify({ id: kapper.id }) })).status === 200);
  const opLijst = (await json(await fetch(BASIS + '/api/tablet/agenda', { headers: LIJST }))).j;
  check('weg op de fotolijst', opLijst.items.length === 2 && !opLijst.items.some((i) => i.id === kapper.id));
  check('weg op de tablet', !(await json(await fetch(BASIS + '/api/tablet/agenda', { headers: TABLET }))).j.items.some((i) => i.id === kapper.id));
  check('weg op de testlijst', !(await json(await fetch(BASIS + '/api/tablet/agenda', { headers: TEST }))).j.items.some((i) => i.id === kapper.id));
  const app = (await json(await fetch(BASIS + '/api/beheer/agenda', { headers: APP }))).j;
  check('app ziet hem nog, gemarkeerd als verstopt', app.items.length === 3 && app.items.find((i) => i.id === kapper.id).verstopt === true);
  check('app weet dat hij zelf kan verstoppen', app.verstoppen === true);
  await wacht(300);
  check('geen pushmelding bij verstoppen, ook niet als die soort aanstaat', !pushes.some((x) => x.data && x.data.soort === 'agenda'), JSON.stringify(pushes));
  const st = (await json(await fetch(BASIS + '/api/beheer/status', { headers: BEHEER }))).j;
  check('in het logboek', st.log.some((r) => r.tekst === 'Afspraak verstopt op de fotolijst: Kapper'));

  console.log('Verstoppen vanuit de app');
  const bakker = a.items.find((i) => i.id !== kapper.id);
  check('fotolijst mag niet via beheer verstoppen', (await fetch(BASIS + '/api/beheer/agenda/verstop', { method: 'POST', headers: LIJST, body: JSON.stringify({ id: bakker.id }) })).status === 401);
  check('app: onbekende afspraak 404', (await fetch(BASIS + '/api/beheer/agenda/verstop', { method: 'POST', headers: APP, body: JSON.stringify({ id: '0000000000000000' }) })).status === 404);
  const vApp = await json(await fetch(BASIS + '/api/beheer/agenda/verstop', { method: 'POST', headers: APP, body: JSON.stringify({ id: bakker.id }) }));
  check('app verstopt een afspraak', vApp.status === 200 && vApp.j.items.find((i) => i.id === bakker.id).verstopt === true);
  check('weg op de fotolijst na verstoppen in de app', !(await json(await fetch(BASIS + '/api/tablet/agenda', { headers: LIJST }))).j.items.some((i) => i.id === bakker.id));
  check('iCal-afspraken zijn niet via de app', !vApp.j.items.some((i) => i.viaApp));
  await fetch(BASIS + '/api/beheer/agenda/terug', { method: 'POST', headers: APP, body: JSON.stringify({ id: bakker.id }) });

  console.log('Terugzetten');
  check('onbekend terugzetten: 404', (await fetch(BASIS + '/api/beheer/agenda/terug', { method: 'POST', headers: APP, body: JSON.stringify({ id: '0000000000000000' }) })).status === 404);
  const terug = await json(await fetch(BASIS + '/api/beheer/agenda/terug', { method: 'POST', headers: APP, body: JSON.stringify({ id: kapper.id }) }));
  check('app zet hem terug', terug.status === 200 && !terug.j.items.find((i) => i.id === kapper.id).verstopt);
  check('weer op de fotolijst', (await json(await fetch(BASIS + '/api/tablet/agenda', { headers: LIJST }))).j.items.some((i) => i.id === kapper.id));
  check('fotolijst mag niet terugzetten', (await fetch(BASIS + '/api/beheer/agenda/terug', { method: 'POST', headers: LIJST, body: JSON.stringify({ id: kapper.id }) })).status === 401);

  console.log('Na een herstart');
  await fetch(BASIS + '/api/tablet/agenda/verstop', { method: 'POST', headers: LIJST, body: JSON.stringify({ id: kapper.id }) });
  await wacht(500);  // the state is written 300 ms after a change
  hub.kill(); await wacht(300);
  const hub2 = spawn(process.execPath, ['server.js'], { cwd: HUB, stdio: 'ignore', env: { ...process.env, PORT: String(poort), VNC_POORT: String(vncPoort), DATA_MAP: data,
    TABLET_TOKEN: 'test-tablet-token-1234567890', BEHEER_WACHTWOORD: 'testwachtwoord', LIJST_TOKEN: 'test-lijst-token-1234567890', RESEND_API_KEY: '',
    AGENDA_ICAL_URL: `http://127.0.0.1:${icalPoort}/agenda.ics`, PUBLIEKE_URL: BASIS, GOOGLE_CLIENT_ID: '', EXPO_PUSH_URL: `http://127.0.0.1:${expoPoort}/push`, APP_DEV: '' } });
  try {
    for (let i = 0; i < 50; i++) { try { if ((await fetch(BASIS + '/health')).ok) break; } catch { /* not up yet */ } await wacht(100); }
    let n = null;
    for (let i = 0; i < 30; i++) { n = (await json(await fetch(BASIS + '/api/tablet/agenda', { headers: LIJST }))).j; if (n.items.length) break; await wacht(200); }
    check('blijft verstopt na een herstart', n.items.length === 2 && !n.items.some((i) => i.titel === 'Kapper'), JSON.stringify(n.items.map((i) => i.titel)));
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
