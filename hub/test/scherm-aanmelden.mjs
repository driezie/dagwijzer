// Test for a new screen that signs itself up and is set up from the app; the first phone becomes the owner.
// Starts the hub locally without a photo frame key. Run: node hub/test/scherm-aanmelden.mjs
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HUB = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const vrijePoort = () => new Promise((ok) => { const s = net.createServer().listen(0, () => { const p = s.address().port; s.close(() => ok(p)); }); });
const [poort, vncPoort] = [await vrijePoort(), await vrijePoort()];
const data = fs.mkdtempSync(path.join(os.tmpdir(), 'dagwijzer-aanmelden-'));
const BASIS = `http://127.0.0.1:${poort}`;
const wacht = (ms) => new Promise((ok) => setTimeout(ok, ms));

const env = { ...process.env, PORT: String(poort), VNC_POORT: String(vncPoort), DATA_MAP: data, TABLET_TOKEN: 'test-tablet-token-1234567890',
  BEHEER_WACHTWOORD: 'testwachtwoord', LIJST_TOKEN: '', LIJST_TEST_TOKEN: '', RESEND_API_KEY: '', AGENDA_ICAL_URL: '',
  PUBLIEKE_URL: BASIS, GOOGLE_CLIENT_ID: '', APP_DEV: '', NIEUWE_SCHERMEN: 'aan' };
const start = () => {
  const h = spawn(process.execPath, ['server.js'], { cwd: HUB, env, stdio: ['ignore', 'pipe', 'pipe'] });
  h.stdout.on('data', (d) => { uitvoer += d; });
  h.stderr.on('data', (d) => { uitvoer += d; });
  return h;
};
let uitvoer = '';
let hub = start();

let fouten = 0, geslaagd = 0;
function check(naam, ok, extra = '') {
  if (ok) { geslaagd++; console.log(`  ok    ${naam}`); } else { fouten++; console.log(`  FOUT  ${naam} ${extra}`); }
}
const json = async (r) => ({ status: r.status, j: await r.json().catch(() => null) });
const post = (pad, body, headers = {}) => fetch(BASIS + pad, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body || {}) });
const bij = (sleutel) => ({ Authorization: `Bearer ${sleutel}` });
const omhoog = async () => { for (let i = 0; i < 50; i++) { try { if ((await fetch(BASIS + '/health')).ok) return; } catch { /* not up yet */ } await wacht(100); } };

try {
  await omhoog();

  console.log('Scherm meldt zich aan');
  const aan = await json(await post('/api/tablet/aanmelden', { model: 'Denver PFF-1015' }));
  const sleutel = aan.j?.sleutel;
  check('nieuw scherm krijgt een eigen sleutel', aan.status === 200 && /^dws_/.test(sleutel || ''), JSON.stringify(aan));
  check('CORS staat open voor het scherm', (await fetch(BASIS + '/api/tablet/aanmelden', { method: 'OPTIONS' })).headers.get('access-control-allow-origin') === '*');
  check('nog niet ingesteld: geen foto\'s', (await fetch(BASIS + '/api/tablet/fotos', { headers: bij(sleutel) })).status === 401);
  check('nog niet ingesteld: geen hartslag', (await post('/api/tablet/hartslag', {}, bij(sleutel))).status === 401);
  const st0 = await json(await fetch(BASIS + '/api/tablet/aanmelden/status', { headers: bij(sleutel) }));
  check('status: nog niet gekoppeld', st0.status === 200 && st0.j.gekoppeld === false, JSON.stringify(st0.j));
  check('onbekende sleutel geweigerd', (await post('/api/tablet/aanmelden/code', {}, bij('dws_onzin'))).status === 401);
  const code = await json(await post('/api/tablet/aanmelden/code', {}, bij(sleutel)));
  check('scherm krijgt een code met link', code.status === 200 && /^[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(code.j.code) && code.j.link.endsWith(code.j.code.replace('-', '')), JSON.stringify(code.j));
  check('code 30 minuten geldig', code.j.verloopt - Date.now() > 29 * 60e3);

  console.log('Eerste telefoon stelt het scherm in');
  const fout = await json(await post('/api/app/koppel', { code: 'AAAA-BBBB', naam: 'Jelte', platform: 'ios' }));
  check('verkeerde code geweigerd', fout.status === 401);
  const kop = await json(await post('/api/app/koppel', { code: code.j.code.toLowerCase(), naam: 'Jelte', platform: 'ios' }));
  check('code van het scherm koppelt de telefoon', kop.status === 200 && /^dwa_/.test(kop.j.sleutel || ''), JSON.stringify(kop));
  check('eerste telefoon is eigenaar van een nieuw scherm', kop.j.nieuwScherm === true && kop.j.apparaat.eigenaar === true, JSON.stringify(kop.j));
  check('app hoort welk scherm hij vond', kop.j.scherm?.model === 'Denver PFF-1015', JSON.stringify(kop.j));
  const app = bij(kop.j.sleutel);
  const st1 = await json(await fetch(BASIS + '/api/tablet/aanmelden/status', { headers: bij(sleutel) }));
  check('scherm ziet dat het gekoppeld is, en door wie', st1.j.gekoppeld === true && st1.j.naam === 'Jelte', JSON.stringify(st1.j));
  check('scherm ziet met wat voor telefoon', st1.j.platform === 'ios', JSON.stringify(st1.j));
  check('scherm wacht tot de app klaar is met instellen', st1.j.klaar === false, JSON.stringify(st1.j));
  check('nog niet gezegd voor wie het scherm is', st1.j.voor === null, JSON.stringify(st1.j));
  await post('/api/beheer/profiel', { naam: 'Oma Truus' }, app);
  const stVoor = (await json(await fetch(BASIS + '/api/tablet/aanmelden/status', { headers: bij(sleutel) }))).j;
  check('scherm toont meteen voor wie het is, terwijl de app verder gaat', stVoor.voor === 'Oma Truus' && stVoor.klaar === false, JSON.stringify(stVoor));
  const cd1 = await json(await post('/api/tablet/aanmelden/code', {}, bij(sleutel)));
  check('ook na herladen blijft het scherm wachten', cd1.j.gekoppeld === true && cd1.j.klaar === false, JSON.stringify(cd1.j));
  // Without a name (the app asks it after pairing) the screen shows no stand-in name like "Telefoon"
  const zonder = (await json(await post('/api/tablet/aanmelden', {}))).j.sleutel;
  const codeZ = (await json(await post('/api/tablet/aanmelden/code', {}, bij(zonder)))).j.code;
  check('code werkt maar één keer', (await post('/api/app/koppel', { code: code.j.code, naam: 'Ander', platform: 'android' })).status === 401);
  const hs = await json(await post('/api/tablet/hartslag', { versie: 'test', pagina: 'wit.html' }, bij(sleutel)));
  check('ingesteld scherm werkt als de fotolijst', hs.status === 200 && Array.isArray(hs.j.opdrachten), JSON.stringify(hs));
  check('ingesteld scherm leest foto\'s', (await fetch(BASIS + '/api/tablet/fotos', { headers: bij(sleutel) })).status === 200);
  const status = await json(await fetch(BASIS + '/api/beheer/status', { headers: app }));
  check('app ziet het scherm aan staan', status.j?.lijst?.online === true, JSON.stringify(status.j?.lijst));
  check('zonder sleutel kan niemand het scherm klaarmelden', (await post('/api/beheer/scherm/klaar', {})).status === 401);
  check('nog niet klaar: het scherm wacht nog', (await json(await fetch(BASIS + '/api/tablet/aanmelden/status', { headers: bij(sleutel) }))).j.klaar === false);
  await post('/api/app/naam', { naam: 'Jelte C' }, app);
  const kl = await json(await post('/api/beheer/scherm/klaar', {}, app));
  const st2 = (await json(await fetch(BASIS + '/api/tablet/aanmelden/status', { headers: bij(sleutel) }))).j;
  check('na de laatste stap in de app is het scherm klaar', kl.j?.schermen === 1 && st2.klaar === true, JSON.stringify({ kl: kl.j, st2 }));
  check('scherm toont de naam die in de app is gekozen', st2.naam === 'Jelte C', JSON.stringify(st2));
  check('nog een keer klaarmelden verandert niets', (await json(await post('/api/beheer/scherm/klaar', {}, app))).j?.schermen === 0);
  await post('/api/app/naam', { naam: 'Jelte' }, app);
  const ik = await json(await fetch(BASIS + '/api/app/ik', { headers: app }));
  check('app weet dat hij eigenaar is', ik.j?.apparaat?.eigenaar === true, JSON.stringify(ik.j));

  console.log('Familie en een tweede scherm');
  const kc = await json(await post('/api/beheer/koppelcode', { naam: 'Sanne' }, app));
  const fam = await json(await post('/api/app/koppel', { code: kc.j.code, naam: 'Sanne', platform: 'android' }));
  check('familie koppelt met een gewone code, zonder eigenaar te worden', fam.status === 200 && !fam.j.apparaat.eigenaar && !fam.j.nieuwScherm, JSON.stringify(fam.j));
  check('familie hoort voor wie het scherm is', fam.j.voor === 'Oma Truus', JSON.stringify(fam.j));
  const lijstCode = await json(await post('/api/tablet/koppelcode', {}, bij(sleutel)));
  const viaLijst = await json(await post('/api/app/koppel', { code: lijstCode.j.code, naam: '', platform: 'android' }));
  check('code op dit scherm: app hoort welk scherm en voor wie', viaLijst.j.scherm?.model === 'Denver PFF-1015' && viaLijst.j.voor === 'Oma Truus', JSON.stringify(viaLijst.j));
  await post('/api/app/uitloggen', {}, bij(viaLijst.j.sleutel));
  const zKop = await json(await post('/api/beheer/scherm/koppelen', { code: codeZ }, app));
  const stZ = (await json(await fetch(BASIS + '/api/tablet/aanmelden/status', { headers: bij(zonder) }))).j;
  check('door de eigenaar toegevoegd: het scherm toont de naam van de eigenaar', zKop.status === 200 && stZ.naam === 'Jelte', JSON.stringify(stZ));
  check('door de eigenaar toegevoegd: meteen klaar, zonder app-stappen', stZ.klaar === true, JSON.stringify(stZ));
  const lijst = await json(await fetch(BASIS + '/api/beheer/apparaten', { headers: app }));
  check('lijst met telefoons toont de eigenaar', lijst.j.apparaten.filter((a) => a.eigenaar).map((a) => a.naam).join() === 'Jelte', JSON.stringify(lijst.j));
  const tweede = (await json(await post('/api/tablet/aanmelden', {}))).j.sleutel;
  const code2 = (await json(await post('/api/tablet/aanmelden/code', {}, bij(tweede)))).j.code;
  check('familielid kan geen scherm toevoegen', (await post('/api/beheer/scherm/koppelen', { code: code2 }, bij(fam.j.sleutel))).status === 403);
  const erbij = await json(await post('/api/beheer/scherm/koppelen', { code: code2 }, app));
  check('eigenaar voegt een tweede scherm toe', erbij.status === 200, JSON.stringify(erbij));
  check('tweede scherm werkt daarna', (await fetch(BASIS + '/api/tablet/fotos', { headers: bij(tweede) })).status === 200);

  console.log('Na een herstart');
  hub.kill(); await wacht(500);
  hub = start(); await omhoog();
  check('ingesteld scherm blijft werken', (await fetch(BASIS + '/api/tablet/fotos', { headers: bij(sleutel) })).status === 200);
  check('eigenaar blijft eigenaar', (await json(await fetch(BASIS + '/api/app/ik', { headers: app }))).j?.apparaat?.eigenaar === true);
  const staat = fs.readdirSync(path.join(data, 'households')).map((id) => fs.readFileSync(path.join(data, 'households', id, 'state.json'), 'utf8')).join();
  check('sleutel van het scherm staat niet leesbaar in de opslag', !staat.includes(sleutel) && !staat.includes(tweede));
} catch (e) {
  fouten++;
  console.error('Test brak af:', e);
} finally {
  hub.kill();
  await wacht(300);
  fs.rmSync(data, { recursive: true, force: true });
}

console.log(`\n${geslaagd} geslaagd, ${fouten} fout`);
if (fouten) { console.log('\nUitvoer van de hub:\n' + uitvoer); process.exit(1); }
process.exit(0);
