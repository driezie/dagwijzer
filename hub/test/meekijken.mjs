// While someone watches a frame live, the person at the screen sees who: the hub tells the frame's page
// ("meekijken" over /stroom, and with every heartbeat), and the page shows a calm bar. Run: node hub/test/meekijken.mjs
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import WebSocket from 'ws';

const HUB = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const freePort = () => new Promise((ok) => { const s = net.createServer().listen(0, () => { const p = s.address().port; s.close(() => ok(p)); }); });
const [port, vncPort] = [await freePort(), await freePort()];
const data = fs.mkdtempSync(path.join(os.tmpdir(), 'nuenzo-meekijken-'));
const BASE = `http://127.0.0.1:${port}`;
const FRAME = 'test-lijst-token-1234567890';
const TEST_FRAME = 'test-testlijst-token-1234567890';
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
const hub = spawn(process.execPath, ['server.js'], { cwd: HUB, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, PORT: String(port), VNC_POORT: String(vncPort),
  DATA_MAP: data, TABLET_TOKEN: 'test-tablet-token-1234567890', BEHEER_WACHTWOORD: 'testwachtwoord', LIJST_TOKEN: FRAME, LIJST_TEST_TOKEN: TEST_FRAME,
  RESEND_API_KEY: '', AGENDA_ICAL_URL: '', PUBLIEKE_URL: BASE, APP_DEV: '', EXPO_PUSH_URL: 'http://127.0.0.1:9/push' } });
let output = ''; hub.stdout.on('data', (d) => { output += d; }); hub.stderr.on('data', (d) => { output += d; });
let failed = 0;
const check = (name, ok, extra = '') => { if (!ok) failed++; console.log(`  ${ok ? 'ok  ' : 'FOUT'}  ${name} ${ok ? '' : extra}`); };

// A stream client that keeps the "meekijken" messages it gets
function streamClient(key) {
  return new Promise((ok) => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}/stroom`, { headers: { Authorization: `Bearer ${key}` } });
    ws.seen = [];
    ws.on('message', (d) => { const j = JSON.parse(d.toString()); if (j.type === 'meekijken') ws.seen.push(j.tekst); });
    ws.on('open', () => ok(ws));
    ws.on('error', () => ok(ws));
  });
}
// Waits until the last "meekijken" message is the given text (or null)
async function lastText(ws, want, ms = 2000) {
  for (const end = Date.now() + ms; Date.now() < end; await wait(10)) if (ws.seen.length && ws.seen[ws.seen.length - 1] === want) return want;
  return ws.seen.length ? ws.seen[ws.seen.length - 1] : 'niets';
}
function viewer(headers) {
  const ws = new WebSocket(`ws://127.0.0.1:${port}/live`, { headers });
  ws.opened = new Promise((ok) => { ws.on('open', () => ok(true)); ws.on('error', () => ok(false)); });
  ws.closed = new Promise((ok) => ws.on('close', () => ok(true)));
  return ws;
}
const heartbeat = (key) => fetch(BASE + '/api/tablet/hartslag', { method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
  body: JSON.stringify({ pagina: 'wit.html' }) }).then((r) => r.json());
const frameWaits = (key) => fetch(BASE + '/api/tablet/live/wacht', { headers: { Authorization: `Bearer ${key}` } }).then((r) => r.json());

try {
  // The text itself, without a hub
  const { watchText } = await import('../src/realtime/live.js');
  check('een naam', watchText(['Jelte']) === 'Jelte kijkt mee');
  check('twee namen', watchText(['Jelte', 'Sanne']) === 'Jelte en Sanne kijken mee');
  check('drie namen', watchText(['Jelte', 'Sanne', 'Piet']) === 'Jelte, Sanne en Piet kijken mee');
  check('dezelfde naam een keer', watchText(['Jelte', 'Jelte']) === 'Jelte kijkt mee');
  check('alleen de beheerpagina', watchText([], 1) === 'Er wordt meegekeken');
  check('naam en de beheerpagina', watchText(['Jelte'], 1) === 'Jelte en iemand anders kijken mee');
  check('niemand', watchText([], 0) === null);

  for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE + '/health')).ok) break; } catch { /* not up yet */ } await wait(100); }
  const login = await fetch(BASE + '/login', { method: 'POST', redirect: 'manual', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'wachtwoord=testwachtwoord' });
  const Cookie = (login.headers.get('set-cookie') || '').split(';')[0];
  const pair = async (naam) => {
    const kc = await (await fetch(BASE + '/api/beheer/koppelcode', { method: 'POST', headers: { Cookie, 'Content-Type': 'application/json' }, body: JSON.stringify({ naam }) })).json();
    return (await (await fetch(BASE + '/api/app/koppel', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: kc.code, naam, platform: 'ios' }) })).json()).sleutel;
  };
  const sanne = await pair('Sanne'), piet = await pair('Piet');
  check('twee telefoons gekoppeld', sanne && piet && sanne.startsWith('dwa_'));

  const frame = await streamClient(FRAME);
  const testFrame = await streamClient(TEST_FRAME);
  check('bij aanmelden: niemand kijkt mee', (await lastText(frame, null)) === null, JSON.stringify(frame.seen));
  check('hartslag zonder meekijken', (await heartbeat(FRAME)).meekijken === null);

  // Sanne starts watching; the frame was not waiting yet, so it is not the source until it asks
  const v1 = viewer({ Authorization: `Bearer ${sanne}` });
  check('Sanne kijkt live', await v1.opened);
  await wait(100);
  check('nog geen balk zolang de lijst geen beeld stuurt', frame.seen[frame.seen.length - 1] === null && (await heartbeat(FRAME)).meekijken === null);
  check('lijst hoort dat er iemand kijkt', (await frameWaits(FRAME)).live === true);
  check('stroom: "Sanne kijkt mee"', (await lastText(frame, 'Sanne kijkt mee')) === 'Sanne kijkt mee', JSON.stringify(frame.seen));
  check('hartslag: "Sanne kijkt mee"', (await heartbeat(FRAME)).meekijken === 'Sanne kijkt mee');
  check('hartslag van de testlijst: geen balk', !(await heartbeat(TEST_FRAME)).meekijken);
  check('testlijst krijgt geen balk over de stroom', !testFrame.seen.some((t) => t));

  // A page that comes back while someone watches gets the bar at once
  const again = await streamClient(FRAME);
  check('nieuwe verbinding van de pagina krijgt de balk meteen', (await lastText(again, 'Sanne kijkt mee')) === 'Sanne kijkt mee', JSON.stringify(again.seen));
  again.close();

  // Piet joins, then the admin page
  const v2 = viewer({ Authorization: `Bearer ${piet}` });
  await v2.opened;
  check('stroom: "Sanne en Piet kijken mee"', (await lastText(frame, 'Sanne en Piet kijken mee')) === 'Sanne en Piet kijken mee', JSON.stringify(frame.seen));
  const v3 = viewer({ Cookie });
  await v3.opened;
  check('met de beheerpagina erbij', (await lastText(frame, 'Sanne, Piet en iemand anders kijken mee')) === 'Sanne, Piet en iemand anders kijken mee', JSON.stringify(frame.seen));
  const before = frame.seen.length;
  const pic = await fetch(BASE + '/api/tablet/live/beeld', { method: 'POST', headers: { Authorization: `Bearer ${FRAME}`, 'Content-Type': 'image/jpeg' }, body: Buffer.from([0xff, 0xd8, 0xff, 0xd9]) });
  check('beeld sturen', pic.status === 200);
  await wait(100);
  check('een beeld stuurt de balk niet opnieuw', frame.seen.length === before, JSON.stringify(frame.seen.slice(before)));

  // Everyone stops: the bar goes away
  v2.close(); await v2.closed;
  check('Piet stopt', (await lastText(frame, 'Sanne en iemand anders kijken mee')) === 'Sanne en iemand anders kijken mee', JSON.stringify(frame.seen));
  v1.close(); v3.close(); await v1.closed; await v3.closed;
  check('iedereen stopt: balk weg', (await lastText(frame, null)) === null, JSON.stringify(frame.seen));
  check('hartslag na stoppen: geen balk', (await heartbeat(FRAME)).meekijken === null);

  // Only the admin page: no name
  const v4 = viewer({ Cookie });
  await v4.opened;
  await frameWaits(FRAME);
  check('alleen de beheerpagina: "Er wordt meegekeken"', (await lastText(frame, 'Er wordt meegekeken')) === 'Er wordt meegekeken', JSON.stringify(frame.seen));
  v4.close(); await v4.closed;
  check('en weer weg', (await lastText(frame, null)) === null);
  frame.close(); testFrame.close();
} catch (e) { failed++; console.log(e, output); }
hub.kill();
console.log(failed ? `${failed} FOUT` : 'Alles goed');
process.exit(failed ? 1 : 0);
