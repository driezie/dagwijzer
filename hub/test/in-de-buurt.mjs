// Test for pairing nearby: a phone on the same network finds a screen that waits, asks to pair, and only a tap on the
// screen pairs it. A new screen (becomes a new household) and a frame with "Telefoon koppelen" open.
// Starts the hub locally. Run: node hub/test/in-de-buurt.mjs
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { localAddress, sameNetwork } from '../src/features/nearby.js';

const HUB = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const vrijePoort = () => new Promise((ok) => { const s = net.createServer().listen(0, () => { const p = s.address().port; s.close(() => ok(p)); }); });
const [poort, vncPoort] = [await vrijePoort(), await vrijePoort()];
const data = fs.mkdtempSync(path.join(os.tmpdir(), 'dagwijzer-buurt-'));
const BASIS = `http://127.0.0.1:${poort}`;
const wacht = (ms) => new Promise((ok) => setTimeout(ok, ms));

const env = { ...process.env, PORT: String(poort), VNC_POORT: String(vncPoort), DATA_MAP: data, TABLET_TOKEN: 'test-tablet-token-1234567890',
  BEHEER_WACHTWOORD: 'testwachtwoord', LIJST_TOKEN: '', LIJST_TEST_TOKEN: '', RESEND_API_KEY: '', AGENDA_ICAL_URL: '',
  PUBLIEKE_URL: BASIS, GOOGLE_CLIENT_ID: '', APP_DEV: '', NIEUWE_SCHERMEN: 'aan' };
let uitvoer = '';
const hub = spawn(process.execPath, ['server.js'], { cwd: HUB, env, stdio: ['ignore', 'pipe', 'pipe'] });
hub.stdout.on('data', (d) => { uitvoer += d; });
hub.stderr.on('data', (d) => { uitvoer += d; });

let fouten = 0, geslaagd = 0;
function check(naam, ok, extra = '') {
  if (ok) { geslaagd++; console.log(`  ok    ${naam}`); } else { fouten++; console.log(`  FOUT  ${naam} ${extra}`); }
}
const json = async (r) => ({ status: r.status, j: await r.json().catch(() => null) });
const post = (pad, body, headers = {}) => fetch(BASIS + pad, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body || {}) });
const get = (pad, headers = {}) => fetch(BASIS + pad, { headers });
const bij = (sleutel) => ({ Authorization: `Bearer ${sleutel}` });
// Another network: the hub takes the last X-Forwarded-For address as the client (behind its proxy)
const elders = { 'X-Forwarded-For': '203.0.113.7' };
const omhoog = async () => { for (let i = 0; i < 50; i++) { try { if ((await fetch(BASIS + '/gezond')).ok) return; } catch { /* not up yet */ } await wacht(100); } };

try {
  console.log('Zelfde netwerk');
  check('zelfde publieke adres', sameNetwork('84.10.20.30', '84.10.20.30'));
  check('ander publiek adres', !sameNetwork('84.10.20.30', '84.10.20.31'));
  check('thuisnetwerk: zelfde /24', sameNetwork('192.168.0.158', '::ffff:192.168.0.21'));
  check('thuisnetwerk: ander /24', !sameNetwork('192.168.0.158', '192.168.1.21'));
  check('lokaal en publiek nooit', !sameNetwork('192.168.0.158', '84.10.20.30'));
  check('IPv6: zelfde /64', sameNetwork('2a02:a46:1:2:aaaa::1', '2a02:a46:1:2:bbbb:cccc:dddd:1'));
  check('IPv6: ander /64', !sameNetwork('2a02:a46:1:2::1', '2a02:a46:1:3::1'));
  check('IPv4 en IPv6 nooit', !sameNetwork('84.10.20.30', '2a02:a46:1:2::1'));
  check('leeg adres nooit', !sameNetwork('', ''));
  check('thuisadres van een scherm', localAddress(' 192.168.0.158:8467 ') === '192.168.0.158:8467');
  check('thuisadres: geen publiek adres', localAddress('84.10.20.30:8467') === null);
  check('thuisadres: geen eigen toestel', localAddress('127.0.0.1:8467') === null);
  check('thuisadres: geen onzin', [null, '', '192.168.0.300:8467', '192.168.0.158', '192.168.0.158:80', 'nuenzo.nl:8467', '10.0.0.1:99999'].every((x) => localAddress(x) === null));

  await omhoog();

  console.log('Een nieuw scherm wacht');
  const sleutel = (await json(await post('/api/tablet/aanmelden', { model: 'denver PFF-1081' }))).j.sleutel;
  check('telefoon ziet nog niets', (await json(await post('/api/app/zoek', { platform: 'ios' }))).j?.schermen?.length === 0);
  const st0 = await json(await get('/api/tablet/aanmelden/status', bij(sleutel)));
  check('scherm wacht: nog geen telefoon', st0.status === 200 && st0.j.telefoon === false && st0.j.verzoek === null, JSON.stringify(st0.j));
  check('zoeken zonder platform geweigerd', (await post('/api/app/zoek', {})).status === 400);
  const ver = await json(await post('/api/app/zoek', { platform: 'ios' }, elders));
  check('telefoon op een ander netwerk ziet het scherm niet', ver.status === 200 && ver.j.schermen.length === 0, JSON.stringify(ver.j));
  const zoek = await json(await post('/api/app/zoek', { platform: 'ios' }));
  const gevonden = zoek.j?.schermen?.[0];
  check('telefoon op hetzelfde netwerk vindt het scherm', zoek.status === 200 && zoek.j.schermen.length === 1, JSON.stringify(zoek.j));
  check('met model en soort, zonder namen', gevonden?.model === 'denver PFF-1081' && gevonden?.soort === 'nieuw' && !('voor' in gevonden), JSON.stringify(gevonden));
  check('oudere lijst zonder thuisadres', gevonden?.lokaal === null, JSON.stringify(gevonden));
  check('scherm krijgt het id dat de telefoon op de wifi vraagt', st0.j.buurt === gevonden?.id, JSON.stringify(st0.j));
  await get('/api/tablet/aanmelden/status?lokaal=192.168.0.158%3A8467', bij(sleutel));
  const thuis = (await json(await post('/api/app/zoek', { platform: 'ios' }))).j?.schermen?.[0];
  check('telefoon krijgt het thuisadres van het scherm', thuis?.lokaal === '192.168.0.158:8467' && thuis?.id === gevonden?.id, JSON.stringify(thuis));
  await get('/api/tablet/aanmelden/status?lokaal=84.10.20.30%3A8467', bij(sleutel));
  check('een publiek adres gaat niet door', (await json(await post('/api/app/zoek', { platform: 'ios' }))).j?.schermen?.[0]?.lokaal === null);
  const st1 = await json(await get('/api/tablet/aanmelden/status', bij(sleutel)));
  check('scherm ziet dat er een telefoon in de buurt is', st1.j.telefoon === true && st1.j.verzoek === null, JSON.stringify(st1.j));

  console.log('Telefoon vraagt, scherm zegt nee');
  check('vragen vanaf een ander netwerk kan niet', (await post('/api/app/verzoek', { scherm: gevonden.id, platform: 'ios' }, elders)).status === 404);
  check('vragen om een onbekend scherm kan niet', (await post('/api/app/verzoek', { scherm: 'onzin', platform: 'ios' })).status === 404);
  const v1 = await json(await post('/api/app/verzoek', { scherm: gevonden.id, platform: 'ios' }));
  check('telefoon krijgt een verzoek met geheim', v1.status === 200 && v1.j.verzoek && v1.j.geheim, JSON.stringify(v1.j));
  const st2 = await json(await get('/api/tablet/aanmelden/status', bij(sleutel)));
  check('scherm toont het verzoek met soort telefoon', st2.j.verzoek?.id === v1.j.verzoek && st2.j.verzoek.platform === 'ios', JSON.stringify(st2.j));
  check('verzoek wacht', (await json(await post('/api/app/verzoek/status', { verzoek: v1.j.verzoek, geheim: v1.j.geheim, platform: 'ios' }))).j.status === 'wacht');
  check('zonder het juiste geheim niets', (await post('/api/app/verzoek/status', { verzoek: v1.j.verzoek, geheim: 'fout', platform: 'ios' })).status === 404);
  check('antwoord op een ander verzoek geweigerd', (await post('/api/tablet/aanmelden/antwoord', { verzoek: 'onzin', ja: true }, bij(sleutel))).status === 404);
  check('scherm tikt nee', (await post('/api/tablet/aanmelden/antwoord', { verzoek: v1.j.verzoek, ja: false }, bij(sleutel))).status === 200);
  const nee = await json(await post('/api/app/verzoek/status', { verzoek: v1.j.verzoek, geheim: v1.j.geheim, platform: 'ios' }));
  check('telefoon hoort nee, zonder sleutel', nee.j.status === 'nee' && !nee.j.sleutel, JSON.stringify(nee.j));

  console.log('Opnieuw: scherm zegt ja');
  const st3 = await json(await get('/api/tablet/aanmelden/status', bij(sleutel)));
  check('scherm wacht weer, zonder verzoek', st3.j.gekoppeld === false && st3.j.verzoek === null, JSON.stringify(st3.j));
  const zoek2 = (await json(await post('/api/app/zoek', { platform: 'android' }))).j.schermen[0];
  check('na nee een nieuwe id', zoek2 && zoek2.id !== gevonden.id);
  const v2 = await json(await post('/api/app/verzoek', { scherm: zoek2.id, platform: 'android', naam: 'Sanne' }));
  const st4 = await json(await get('/api/tablet/aanmelden/status', bij(sleutel)));
  check('scherm toont naam en Android', st4.j.verzoek?.naam === 'Sanne' && st4.j.verzoek.platform === 'android', JSON.stringify(st4.j));
  check('scherm tikt ja', (await post('/api/tablet/aanmelden/antwoord', { verzoek: v2.j.verzoek, ja: true }, bij(sleutel))).status === 200);
  check('daarna geen verzoek meer op het scherm', (await json(await get('/api/tablet/aanmelden/status', bij(sleutel)))).j.verzoek === null);
  const ja = await json(await post('/api/app/verzoek/status', { verzoek: v2.j.verzoek, geheim: v2.j.geheim, platform: 'android' }));
  check('telefoon is gekoppeld als eigenaar van een nieuw scherm', ja.status === 200 && ja.j.status === 'gekoppeld' && /^dwa_/.test(ja.j.sleutel || '') &&
    ja.j.nieuwScherm === true && ja.j.apparaat.eigenaar === true && ja.j.scherm?.model === 'denver PFF-1081', JSON.stringify(ja.j));
  const app = bij(ja.j.sleutel);
  check('sleutel van de telefoon werkt', (await json(await get('/api/app/ik', app))).j?.apparaat?.naam === 'Sanne');
  check('antwoord één keer op te halen', (await post('/api/app/verzoek/status', { verzoek: v2.j.verzoek, geheim: v2.j.geheim, platform: 'android' })).status === 404);
  const st5 = await json(await get('/api/tablet/aanmelden/status', bij(sleutel)));
  check('scherm is gekoppeld en volgt de app', st5.j.gekoppeld === true && st5.j.klaar === false && st5.j.naam === 'Sanne' && st5.j.platform === 'android', JSON.stringify(st5.j));
  check('gekoppeld scherm wacht niet meer', (await json(await post('/api/app/zoek', { platform: 'ios' }))).j.schermen.length === 0);
  check('instellen afronden', (await post('/api/beheer/scherm/klaar', {}, app)).status === 200);
  await post('/api/beheer/profiel', { naam: 'Oma Truus' }, app);

  console.log('Telefoon koppelen op een fotolijst');
  check('lijst zonder open koppelscherm wordt niet gevonden', (await json(await post('/api/app/zoek', { platform: 'ios' }))).j.schermen.length === 0);
  const kc = await json(await post('/api/tablet/koppelcode', {}, bij(sleutel)));
  check('lijst maakt een koppelcode', kc.status === 200 && kc.j.code, JSON.stringify(kc.j));
  const ks0 = await json(await get(`/api/tablet/koppelcode/status?code=${kc.j.code}&lokaal=10.0.0.12%3A8467`, bij(sleutel)));
  check('lijst wacht met de code open', ks0.j.gebruikt === false && ks0.j.telefoon === false && ks0.j.verzoek === null, JSON.stringify(ks0.j));
  const zoek3 = (await json(await post('/api/app/zoek', { platform: 'ios' }))).j.schermen;
  check('telefoon vindt de lijst, soort lijst, zonder naam van oma', zoek3.length === 1 && zoek3[0].soort === 'lijst' && zoek3[0].model === 'denver PFF-1081', JSON.stringify(zoek3));
  check('lijst geeft zijn thuisadres en id mee', zoek3[0]?.lokaal === '10.0.0.12:8467' && ks0.j.buurt === zoek3[0]?.id, JSON.stringify([ks0.j, zoek3]));
  const v3 = await json(await post('/api/app/verzoek', { scherm: zoek3[0].id, platform: 'ios' }));
  const ks1 = await json(await get(`/api/tablet/koppelcode/status?code=${kc.j.code}`, bij(sleutel)));
  check('lijst toont het verzoek', ks1.j.verzoek?.id === v3.j.verzoek && ks1.j.verzoek.naam === null && ks1.j.telefoon === true, JSON.stringify(ks1.j));
  check('antwoord via het aanmeldpad telt niet voor een lijst', (await post('/api/tablet/aanmelden/antwoord', { verzoek: v3.j.verzoek, ja: true }, bij(sleutel))).status === 200 &&
    (await json(await post('/api/app/verzoek/status', { verzoek: v3.j.verzoek, geheim: v3.j.geheim, platform: 'ios' }))).j.status === 'wacht');
  check('lijst tikt ja', (await post('/api/tablet/koppel/antwoord', { verzoek: v3.j.verzoek, ja: true }, bij(sleutel))).status === 200);
  const ja3 = await json(await post('/api/app/verzoek/status', { verzoek: v3.j.verzoek, geheim: v3.j.geheim, platform: 'ios' }));
  check('telefoon komt bij het gezin van de lijst', ja3.j.status === 'gekoppeld' && /^dwa_/.test(ja3.j.sleutel || '') && !ja3.j.nieuwScherm &&
    ja3.j.apparaat.eigenaar === false && ja3.j.voor === 'Oma Truus' && ja3.j.scherm?.model === 'denver PFF-1081', JSON.stringify(ja3.j));
  const ks2 = await json(await get(`/api/tablet/koppelcode/status?code=${kc.j.code}`, bij(sleutel)));
  check('code op de lijst telt als gebruikt door deze telefoon', ks2.j.gebruikt === true && ks2.j.platform === 'ios' && ks2.j.naam === null && ks2.j.verzoek === null, JSON.stringify(ks2.j));
  await post('/api/app/naam', { naam: 'Piet' }, bij(ja3.j.sleutel));
  check('lijst toont daarna de naam', (await json(await get(`/api/tablet/koppelcode/status?code=${kc.j.code}`, bij(sleutel)))).j.naam === 'Piet');
  check('de code zelf werkt niet meer', (await post('/api/app/koppel', { code: kc.j.code, naam: 'X', platform: 'ios' })).status === 401);
  check('lijst wacht niet meer', (await json(await post('/api/app/zoek', { platform: 'ios' }))).j.schermen.length === 0);

  console.log('Remmen');
  let laatste = 200;
  for (let i = 0; i < 12; i++) laatste = (await post('/api/app/verzoek', { scherm: 'onzin', platform: 'ios' }, { 'X-Forwarded-For': '198.51.100.9' })).status;
  check('hoogstens 10 verzoeken per 10 minuten per adres', laatste === 429);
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
