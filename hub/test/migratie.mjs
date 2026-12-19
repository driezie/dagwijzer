// The one-time move of oma's single-household data into household 1, and the way back.
// Builds a data folder in the old layout, starts the hub on it, and checks that oma's devices keep working
// with their existing keys. Run: node hub/test/migratie.mjs
import { spawn, spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { convertLegacyState, toLegacyState, migrateLegacyData } from '../src/households/migrate.js';

const HUB = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const freePort = () => new Promise((ok) => { const s = net.createServer().listen(0, () => { const p = s.address().port; s.close(() => ok(p)); }); });
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');

let failed = 0, passed = 0;
function check(name, ok, extra = '') {
  if (ok) { passed++; console.log(`  ok    ${name}`); } else { failed++; console.log(`  FOUT  ${name} ${extra}`); }
}

// ── A data folder as the live hub has it today ──
const PHONE_KEY = 'dwa_' + 'p'.repeat(43), SCREEN_KEY = 'dws_' + 's'.repeat(43), FRAME = 'test-lijst-token-1234567890';
const now = Date.now();
const jpg = Buffer.concat([Buffer.from([0xFF, 0xD8, 0xFF, 0xE0]), Buffer.alloc(2000, 9)]);
const legacyState = {
  laatsteHartslag: now - 3600e3, tablet: { nu: 'ochtend', pagina: 'index.html', hartslag: now - 3600e3 }, opdrachten: [{ type: 'herladen', waarde: null, tijd: now }],
  offlineGemeld: false, screenshotTijd: 0,
  log: [{ tijd: now - 1000, tekst: 'Foto ontvangen van Sanne' }, { tijd: now - 2000, tekst: 'Naam van oma aangepast: Oma Truus' }],
  apparaten: [
    { id: 'aaaa1111', naam: 'Sanne', platform: 'ios', hash: sha(PHONE_KEY), gemaakt: now - 864e5, laatst: now - 60e3, door: 'koppelcode',
      push: 'ExponentPushToken[sanne]', meldingen: { antwoord: true, gelezen: false, storing: true, batterij: true, foto: true } },
    { id: 'bbbb2222', naam: 'Jelte', platform: 'android', hash: sha('dwa_other'), gemaakt: now - 864e5, laatst: now, door: 'eigenaar', push: null,
      meldingen: { antwoord: true }, eigenaar: true },
  ],
  schermen: [
    { id: 'scr00001', hash: sha(SCREEN_KEY), gemaakt: now - 864e5, gekoppeld: now - 800e5, door: 'Jelte', model: 'Denver', apparaat: 'bbbb2222', ingesteld: now - 799e5 },
    { id: 'scr00002', hash: sha('dws_waiting'), gemaakt: now - 1000, gekoppeld: 0, door: null, model: 'Nieuw' },
  ],
  fotos: [{ id: 'mf1a2b3c4d', tekst: 'Kerst', van: 'Sanne', tijd: now - 5000, door: 'familie' }],
  familieToken: 'familie-token-van-oma-123456',
  profiel: { naam: 'Oma Truus', foto: 'image/jpeg', versie: now - 10000 },
  verstopt: [{ id: '0123456789abcdef', titel: 'Kapper', datum: '2099-01-01', tijd: '10:00', heleDag: false, op: now, door: 'fotolijst' }],
  ritme: [{ tijd: '12:30', duur: 30, titel: 'Lunch', icoon: '', hint: '', dagen: [], melding: false }], dagdelen: { ochtend: 7, middag: 12, avond: 18, nacht: 22 },
  lijst: { laatst: now - 10e3, versie: '1.2', nu: 'middag', pagina: 'wit.html', hartslag: now - 10e3, offlineGemeld: false },
  lijstOpdrachten: [{ type: 'fotos', waarde: null, tijd: now }],
  antwoord: { id: '1700000000000', tekst: 'Ja', tijd: now - 7000, door: 'fotolijst' },
  laatsteBericht: { van: 'Sanne', tekst: 'Kom je eten?', opties: ['Ja', 'Nee'], id: '1700000000000', tijd: now - 9000, afgeleverd: { fotolijst: now - 8000 }, gelezen: { tijd: now - 7500, door: 'fotolijst' } },
  thema: 'bos',
};
const legacyGoogle = { email: 'oma@voorbeeld.nl', refresh_token: 'r', access_token: 'a', verloopt: now, agendas: ['primary', 'feestdagen'], kanaalToken: 'k',
  kanalen: [{ agenda: 'primary', id: 'c1', resourceId: 'r1', verloopt: now + 1e6 }] };
function legacyFolder() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nuenzo-migratie-'));
  fs.writeFileSync(path.join(dir, 'staat.json'), JSON.stringify(legacyState));
  fs.writeFileSync(path.join(dir, 'google.json'), JSON.stringify(legacyGoogle));
  fs.writeFileSync(path.join(dir, 'batterij.json'), JSON.stringify([{ t: now, b: 80 }]));
  fs.writeFileSync(path.join(dir, 'profiel.img'), jpg);
  fs.mkdirSync(path.join(dir, 'fotos'));
  fs.writeFileSync(path.join(dir, 'fotos', 'mf1a2b3c4d.jpg'), jpg);
  fs.mkdirSync(path.join(dir, 'updates', 'lijst'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'updates', 'lijst', 'www.json'), JSON.stringify({ versie: 'v9' }));
  return dir;
}

console.log('Omzetten heen en terug (zonder hub)');
{
  const { state, pending } = convertLegacyState(legacyState);
  check('telefoons, schermen en open schermen apart', state.phones.length === 2 && state.screens.length === 1 && pending.length === 1 && pending[0].id === 'scr00002');
  check('eigenaar blijft eigenaar', state.phones.find((p) => p.id === 'bbbb2222').owner === true && state.phones.find((p) => p.id === 'aaaa1111').owner === false);
  check('elke fotolijst krijgt de wachtende opdrachten', state.screenQueues['main-frame'].length === 1 && state.screenQueues.scr00001.length === 1);
  const back = toLegacyState(state, pending);
  const same = (k) => JSON.stringify(back[k]) === JSON.stringify(legacyState[k]);
  const fields = ['laatsteHartslag', 'tablet', 'opdrachten', 'log', 'apparaten', 'fotos', 'familieToken', 'profiel', 'verstopt', 'ritme', 'dagdelen', 'antwoord', 'laatsteBericht', 'thema', 'lijstOpdrachten'];
  const different = fields.filter((k) => !same(k));
  check('terugzetten geeft dezelfde gegevens', different.length === 0, different.map((k) => `${k}: ${JSON.stringify(back[k])}`).join(' | '));
  check('schermen terug, ook het open scherm', back.schermen.length === 2 && back.schermen[0].hash === sha(SCREEN_KEY));
}

console.log('Halverwege onderbroken');
{
  const dir = legacyFolder();
  // As if the hub stopped after writing state.json, before moving the rest
  fs.mkdirSync(path.join(dir, 'households', '1'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'households', '1', 'state.json'), JSON.stringify(convertLegacyState(legacyState).state));
  fs.mkdirSync(path.join(dir, 'households', '1', 'photos'));
  check('migratie maakt het af', migrateLegacyData(dir) === true);
  check('foto\'s verhuisd, oude map weg', fs.existsSync(path.join(dir, 'households', '1', 'photos', 'mf1a2b3c4d.jpg')) && !fs.existsSync(path.join(dir, 'fotos')));
  check('oude staat.json weg, index geschreven', !fs.existsSync(path.join(dir, 'staat.json')) && fs.existsSync(path.join(dir, 'households.json')));
  check('tweede keer: niets te doen', migrateLegacyData(dir) === false);
  fs.rmSync(dir, { recursive: true, force: true });
}

console.log('Hub start op oma\'s oude gegevens');
const data = legacyFolder();
const port = await freePort();
const BASE = `http://127.0.0.1:${port}`;
const env = { ...process.env, PORT: String(port), VNC_POORT: String(await freePort()), DATA_MAP: data, TABLET_TOKEN: 'test-tablet-token-1234567890',
  BEHEER_WACHTWOORD: 'testwachtwoord', LIJST_TOKEN: FRAME, LIJST_TEST_TOKEN: '', RESEND_API_KEY: '', AGENDA_ICAL_URL: '', PUBLIEKE_URL: BASE,
  GOOGLE_CLIENT_ID: '', APP_DEV: '', NIEUWE_SCHERMEN: 'aan', EXPO_PUSH_URL: 'http://127.0.0.1:9/push' };
let output = '';
const start = () => {
  const h = spawn(process.execPath, ['server.js'], { cwd: HUB, env, stdio: ['ignore', 'pipe', 'pipe'] });
  h.stdout.on('data', (d) => { output += d; }); h.stderr.on('data', (d) => { output += d; });
  return h;
};
const up = async () => { for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE + '/health')).ok) return; } catch { /* not up yet */ } await wait(100); } };
const get = async (p, key) => { const r = await fetch(BASE + p, { headers: key ? { Authorization: `Bearer ${key}` } : {} }); return { status: r.status, json: await r.json().catch(() => null), r }; };
let hub = start();
try {
  await up();
  const h1 = path.join(data, 'households', '1');
  check('bestanden staan in households/1', ['state.json', 'google.json', 'battery.json', 'profile.img', 'photos/mf1a2b3c4d.jpg'].every((f) => fs.existsSync(path.join(h1, f))));
  check('oude bestanden weg uit de hoofdmap', !['staat.json', 'google.json', 'batterij.json', 'profiel.img', 'fotos'].some((f) => fs.existsSync(path.join(data, f))));
  check('kopie van staat.json en google.json bewaard', JSON.parse(fs.readFileSync(path.join(data, 'backup-before-households', 'staat.json'), 'utf8')).familieToken === legacyState.familieToken &&
    fs.existsSync(path.join(data, 'backup-before-households', 'google.json')));
  check('updates blijven waar ze waren', (await get('/api/tablet/update', FRAME)).json.www?.versie === 'v9');
  check('Google-koppeling omgezet', JSON.parse(fs.readFileSync(path.join(h1, 'google.json'), 'utf8')).calendarIds.join() === 'primary,feestdagen');

  const me = await get('/api/app/ik', PHONE_KEY);
  check('Sanne\'s telefoon werkt zonder opnieuw koppelen', me.status === 200 && me.json.apparaat.naam === 'Sanne' && me.json.apparaat.meldingen.gelezen === true
    && me.json.apparaat.meldingen.storing === false, JSON.stringify(me.json));  // notifications reset to the defaults once (18 December 2026)
  check('oma\'s fotolijst ziet haar profiel', (await get('/api/tablet/profiel', FRAME)).json.naam === 'Oma Truus');
  const pf = await get('/api/tablet/profiel.jpg', FRAME);
  check('profielfoto is er nog', pf.status === 200 && pf.r.headers.get('content-type') === 'image/jpeg');
  check('oma\'s fotolijst ziet haar foto', (await get('/api/tablet/fotos', FRAME)).json.fotos.some((f) => f.id === 'mf1a2b3c4d' && f.tekst === 'Kerst'));
  check('foto zelf ophalen', (await get('/api/tablet/foto/mf1a2b3c4d.jpg', FRAME)).status === 200);
  check('scherm met eigen sleutel werkt nog en hoort bij oma', (await get('/api/tablet/profiel', SCREEN_KEY)).json.naam === 'Oma Truus');
  check('familielink werkt nog', (await get('/api/familie/fotos', legacyState.familieToken)).status === 200);
  const agenda = (await get('/api/tablet/agenda', FRAME)).json;
  check('ritme is er nog', agenda.ritme?.[0]?.titel === 'Lunch');
  const st = (await get('/api/beheer/status', PHONE_KEY)).json;
  check('bericht en antwoord zijn er nog', st.laatsteBericht?.tekst === 'Kom je eten?' && st.laatsteBericht.gelezen?.door === 'fotolijst' && st.antwoord?.tekst === 'Ja', JSON.stringify([st.laatsteBericht, st.antwoord]));
  check('thema en logboek zijn er nog', st.thema === 'bos' && st.log.some((r) => r.tekst === 'Foto ontvangen van Sanne'));
  check('telefoons met eigenaar', JSON.stringify((await get('/api/beheer/apparaten', PHONE_KEY)).json.apparaten.map((a) => [a.naam, a.eigenaar])) === '[["Sanne",false],["Jelte",true]]');
  const hb = await (await fetch(BASE + '/api/tablet/hartslag', { method: 'POST', headers: { Authorization: `Bearer ${FRAME}` }, body: '{}' })).json();
  check('wachtende opdracht komt nog aan', hb.opdrachten.some((o) => o.type === 'fotos'));
  const index = JSON.parse(fs.readFileSync(path.join(data, 'households.json'), 'utf8'));
  check('open scherm staat in de wachtrij van de hub', index.pendingScreens.length === 1 && index.households.length === 1);

  console.log('Tweede start');
  hub.kill(); await wait(500);
  hub = start(); await up();
  check('geen tweede migratie, alles werkt', (await get('/api/app/ik', PHONE_KEY)).status === 200 && (await get('/api/tablet/fotos', FRAME)).json.fotos.length === 1);
  check('migratie maar één keer gelogd', (output.match(/Oude gegevens overgezet/g) || []).length === 1);

  console.log('Terug naar de oude indeling');
  hub.kill(); await wait(500);
  const undo = spawnSync(process.execPath, ['src/households/migrate.js', '--undo', data], { cwd: HUB, encoding: 'utf8' });
  check('migrate.js --undo loopt', undo.status === 0, undo.stderr);
  const back = JSON.parse(fs.readFileSync(path.join(data, 'staat.json'), 'utf8'));
  check('staat.json terug met oma\'s gegevens', back.profiel.naam === 'Oma Truus' && back.apparaten.length === 2 && back.familieToken === legacyState.familieToken &&
    back.laatsteBericht.tekst === 'Kom je eten?');
  check('foto\'s, profielfoto en google.json terug', fs.existsSync(path.join(data, 'fotos', 'mf1a2b3c4d.jpg')) && fs.existsSync(path.join(data, 'profiel.img')) &&
    JSON.parse(fs.readFileSync(path.join(data, 'google.json'), 'utf8')).refresh_token === 'r');
  check('households.json weg', !fs.existsSync(path.join(data, 'households.json')));
  // And forward again: the next start migrates once more
  hub = start(); await up();
  check('opnieuw starten migreert weer', (await get('/api/app/ik', PHONE_KEY)).status === 200 && (await get('/api/tablet/profiel', FRAME)).json.naam === 'Oma Truus');
} catch (e) {
  failed++;
  console.error('Test brak af:', e);
} finally {
  hub.kill();
  await wait(300);
  fs.rmSync(data, { recursive: true, force: true });
}

console.log(`\n${passed} geslaagd, ${failed} fout`);
if (failed) { console.log('\nUitvoer van de hub:\n' + output); process.exit(1); }
process.exit(0);
