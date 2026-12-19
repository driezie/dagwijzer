// Taps on the screen land in the log ("Bediening op ..."), the log keeps far more than 100 lines,
// /api/beheer/logboek gives them, and the status for the bell leaves the taps out. Run: node hub/test/bediening.mjs
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HUB = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const freePort = () => new Promise((ok) => { const s = net.createServer().listen(0, () => { const p = s.address().port; s.close(() => ok(p)); }); });
const [port, vncPort] = [await freePort(), await freePort()];
const data = fs.mkdtempSync(path.join(os.tmpdir(), 'nuenzo-bediening-'));
const BASE = `http://127.0.0.1:${port}`;
const FRAME = 'test-lijst-token-1234567890';
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
const hub = spawn(process.execPath, ['server.js'], { cwd: HUB, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, PORT: String(port), VNC_POORT: String(vncPort),
  DATA_MAP: data, TABLET_TOKEN: 'test-tablet-token-1234567890', BEHEER_WACHTWOORD: 'testwachtwoord', LIJST_TOKEN: FRAME, LIJST_TEST_TOKEN: '',
  RESEND_API_KEY: '', AGENDA_ICAL_URL: '', PUBLIEKE_URL: BASE, APP_DEV: '' } });
let output = ''; hub.stdout.on('data', (d) => { output += d; }); hub.stderr.on('data', (d) => { output += d; });
let failed = 0;
const check = (name, ok, extra = '') => { if (!ok) failed++; console.log(`  ${ok ? 'ok  ' : 'FOUT'}  ${name} ${ok ? '' : extra}`); };
try {
  for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE + '/health')).ok) break; } catch { /* not up yet */ } await wait(100); }
  const login = await fetch(BASE + '/login', { method: 'POST', redirect: 'manual', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'wachtwoord=testwachtwoord' });
  const Cookie = (login.headers.get('set-cookie') || '').split(';')[0];
  const tap = (tekst) => fetch(BASE + '/api/tablet/bediening', { method: 'POST', headers: { Authorization: `Bearer ${FRAME}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ tekst }) }).then((r) => r.json());

  check('een tik komt aan', (await tap('Profiel geopend')).ok === true);
  check('lege tekst telt niet', (await tap('  ')).ok === false);
  for (let i = 0; i < 150; i++) await tap(`Week ${i} bekeken`);
  const lb = await (await fetch(BASE + '/api/beheer/logboek?aantal=1000', { headers: { Cookie } })).json();
  check('logboek houdt meer dan 100 regels', lb.totaal > 150, JSON.stringify(lb.totaal));
  check('nieuwste regel bovenaan', lb.log[0].tekst === 'Bediening op Fotolijst: Week 149 bekeken', lb.log[0] && lb.log[0].tekst);
  check('eerste tik staat er nog', lb.log.some((r) => r.tekst === 'Bediening op Fotolijst: Profiel geopend'));
  const deel = await (await fetch(BASE + '/api/beheer/logboek?aantal=20', { headers: { Cookie } })).json();
  check('aantal beperkt de regels', deel.log.length === 20 && deel.totaal === lb.totaal);
  const st = await (await fetch(BASE + '/api/beheer/status', { headers: { Cookie } })).json();
  await tap('Vanzelf terug naar vandaag na een minuut zonder aanraking. Profiel stond open.');
  const st0 = await (await fetch(BASE + '/api/beheer/status', { headers: { Cookie } })).json();
  const laatsteTik = lb.log[0].tijd;
  check('laatste aanraking in de status, zonder het vanzelf teruggaan', st0.laatsteBediening === laatsteTik, `${st0.laatsteBediening} ${laatsteTik}`);
  check('status voor de bel laat tikken weg', st.log.every((r) => !r.tekst.startsWith('Bediening op ')));
  // Sleep mode: the frame says until when its screen is off; the app sees it; a real tap wakes it
  const tot = Date.now() + 6 * 3600e3;
  const slaap = await fetch(BASE + '/api/tablet/slaap', { method: 'POST', headers: { Authorization: `Bearer ${FRAME}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ tot }) });
  check('slaapstand komt aan', slaap.status === 200);
  const st1 = await (await fetch(BASE + '/api/beheer/status', { headers: { Cookie } })).json();
  check('app ziet de slaapstand', st1.lijst.slaapTot === tot, JSON.stringify(st1.lijst.slaapTot));
  await tap('Profiel geopend');
  const st2 = await (await fetch(BASE + '/api/beheer/status', { headers: { Cookie } })).json();
  check('een tik maakt hem wakker', st2.lijst.slaapTot === null, JSON.stringify(st2.lijst.slaapTot));
  await fetch(BASE + '/api/tablet/slaap', { method: 'POST', headers: { Authorization: `Bearer ${FRAME}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ tot: Date.now() + 30 * 3600e3 }) });
  const st3 = await (await fetch(BASE + '/api/beheer/status', { headers: { Cookie } })).json();
  check('te ver vooruit telt niet', st3.lijst.slaapTot === null);
  // Night off from a distance: a command for the frame with 'aan' or 'uit'
  const opdracht = (body) => fetch(BASE + '/api/beheer/lijst/opdracht', { method: 'POST', headers: { Cookie, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  check('nacht aan klaarzetten', (await opdracht({ type: 'nacht', waarde: 'aan' })).status === 200);
  check('nacht met rare waarde weigert', (await opdracht({ type: 'nacht', waarde: 'misschien' })).status === 400);
  const hs = await (await fetch(BASE + '/api/tablet/hartslag', { method: 'POST', headers: { Authorization: `Bearer ${FRAME}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ pagina: 'wit.html' }) })).json();
  check('fotolijst krijgt de opdracht', hs.opdrachten.some((o) => o.type === 'nacht' && o.waarde === 'aan'), JSON.stringify(hs.opdrachten));
  // Glass look: off by default, remembered by the hub for the app, and sent to the screen as a command
  const glasStatus = async () => (await (await fetch(BASE + '/api/beheer/status', { headers: { Cookie } })).json()).glas;
  check('glas staat standaard uit', (await glasStatus()) === false);
  check('glas met rare waarde weigert', (await opdracht({ type: 'glas', waarde: 'half' })).status === 400);
  check('glas aan klaarzetten', (await opdracht({ type: 'glas', waarde: 'aan' })).status === 200);
  check('app ziet glas aan', (await glasStatus()) === true);
  const hsGlas = await (await fetch(BASE + '/api/tablet/hartslag', { method: 'POST', headers: { Authorization: `Bearer ${FRAME}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ pagina: 'wit.html' }) })).json();
  check('fotolijst krijgt glas aan', hsGlas.opdrachten.some((o) => o.type === 'glas' && o.waarde === 'aan'), JSON.stringify(hsGlas.opdrachten));
  check('glas uit klaarzetten', (await opdracht({ type: 'glas', waarde: 'uit' })).status === 200);
  check('app ziet glas uit', (await glasStatus()) === false);
  // One 'sleeps' line per night: sleeping again with the same wake time (after a tap) is no news
  const regels = async () => (await (await fetch(BASE + '/api/beheer/logboek?aantal=50', { headers: { Cookie } })).json()).log.map((r) => r.tekst);
  const nacht = Date.now() + 5 * 3600e3;
  const slaapNu = () => fetch(BASE + '/api/tablet/slaap', { method: 'POST', headers: { Authorization: `Bearer ${FRAME}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ tot: nacht }) });
  const slaapRegels = async () => (await regels()).filter((t) => / slaapt tot /.test(t)).length;
  const voor = await slaapRegels();
  await slaapNu(); await tap('Profiel geopend'); await slaapNu();
  check('een regel voor slapen per nacht', (await slaapRegels()) - voor === 1, JSON.stringify((await regels()).slice(0, 5)));
  // Waking: a sign of life after the wake time. Short wake time to test: sleep until 1.5 s from now
  await fetch(BASE + '/api/tablet/slaap', { method: 'POST', headers: { Authorization: `Bearer ${FRAME}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ tot: Date.now() + 1500 }) });
  await wait(1800);
  await fetch(BASE + '/api/tablet/hartslag', { method: 'POST', headers: { Authorization: `Bearer ${FRAME}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ pagina: 'wit.html' }) });
  await fetch(BASE + '/api/tablet/hartslag', { method: 'POST', headers: { Authorization: `Bearer ${FRAME}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ pagina: 'wit.html' }) });
  check('wakker worden een keer gemeld', (await regels()).filter((t) => / is wakker$/.test(t)).length === 1, JSON.stringify((await regels()).slice(0, 5)));
  const zonder = await fetch(BASE + '/api/beheer/logboek');
  check('logboek vraagt een sessie', zonder.status === 401 || zonder.status === 302 || zonder.status === 403, String(zonder.status));
} catch (e) { failed++; console.log(e, output); }
hub.kill();
console.log(failed ? `${failed} FOUT` : 'Alles goed');
process.exit(failed ? 1 : 0);
