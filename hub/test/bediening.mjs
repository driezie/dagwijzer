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
  for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE + '/gezond')).ok) break; } catch { /* not up yet */ } await wait(100); }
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
  check('status voor de bel laat tikken weg', st.log.every((r) => !r.tekst.startsWith('Bediening op ')));
  const zonder = await fetch(BASE + '/api/beheer/logboek');
  check('logboek vraagt een sessie', zonder.status === 401 || zonder.status === 302 || zonder.status === 403, String(zonder.status));
} catch (e) { failed++; console.log(e, output); }
hub.kill();
console.log(failed ? `${failed} FOUT` : 'Alles goed');
process.exit(failed ? 1 : 0);
