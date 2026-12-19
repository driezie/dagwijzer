// A redeploy runs the old and the new hub side by side for a few seconds. The old one must not write its older
// state over the new one's (lease.js). Run: node hub/test/twee-hubs.mjs
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HUB = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const freePort = () => new Promise((ok) => { const s = net.createServer().listen(0, () => { const p = s.address().port; s.close(() => ok(p)); }); });
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
let failed = 0;
const check = (name, ok, extra = '') => { if (!ok) failed++; console.log(`  ${ok ? 'ok  ' : 'FOUT'}  ${name} ${ok ? '' : extra}`); };

const data = fs.mkdtempSync(path.join(os.tmpdir(), 'nuenzo-twee-hubs-'));
const stateFile = path.join(data, 'households', '1', 'state.json');
const glassOnDisk = () => JSON.parse(fs.readFileSync(stateFile, 'utf8')).glass;

async function start() {
  const port = await freePort();
  const BASE = `http://127.0.0.1:${port}`;
  let out = '';
  const proc = spawn(process.execPath, ['server.js'], { cwd: HUB, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, PORT: String(port),
    VNC_POORT: String(await freePort()), DATA_MAP: data, TABLET_TOKEN: 'test-tablet-token-1234567890', BEHEER_WACHTWOORD: 'testwachtwoord',
    RESEND_API_KEY: '', AGENDA_ICAL_URL: '', PUBLIEKE_URL: BASE, APP_DEV: '' } });
  proc.stdout.on('data', (d) => { out += d; });
  proc.stderr.on('data', (d) => { out += d; });
  for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE + '/health')).ok) break; } catch { /* not up yet */ } await wait(100); }
  const login = await fetch(BASE + '/login', { method: 'POST', redirect: 'manual', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'wachtwoord=testwachtwoord' });
  const Cookie = (login.headers.get('set-cookie') || '').split(';')[0];
  const glass = async (waarde) => (await fetch(BASE + '/api/beheer/lijst/opdracht', { method: 'POST', headers: { Cookie, 'Content-Type': 'application/json' },
    body: JSON.stringify({ type: 'glas', waarde }) })).status;
  return { proc, glass, output: () => out };
}

const oud = await start();
let nieuw = null;
try {
  console.log('Oude hub alleen');
  check('glas aanzetten', (await oud.glass('aan')) === 200);
  await wait(600);  // saves are debounced by 300 ms
  check('oude hub schrijft weg zolang hij de enige is', glassOnDisk() === true);

  console.log('Nieuwe hub start ernaast (een deploy)');
  nieuw = await start();
  check('nieuwe hub zet glas uit', (await nieuw.glass('uit')) === 200);
  await wait(600);
  check('stand van de nieuwe hub staat op schijf', glassOnDisk() === false);

  console.log('Oude hub doet nog iets voordat hij stopt');
  await oud.glass('aan');
  await wait(600);
  check('oude hub schrijft niet over de nieuwe heen', glassOnDisk() === false);
  check('oude hub meldt dat hij niets meer wegschrijft', /nieuwere hub heeft de datamap overgenomen/.test(oud.output()), oud.output().slice(-300));
  check('nieuwe hub blijft gewoon wegschrijven', (await nieuw.glass('aan')) === 200 && (await wait(600), glassOnDisk() === true));
} finally {
  oud.proc.kill();
  if (nieuw) nieuw.proc.kill();
  await wait(300);
  fs.rmSync(data, { recursive: true, force: true });
}

console.log(failed ? `\n${failed} fout` : '\nAlles in orde');
process.exit(failed ? 1 : 0);
