// Isolation between households: oma's household (built-in frame key, admin page) next to a new household that
// started with a new screen. Nothing of one may be read or changed from the other. Run: node hub/test/huishoudens.mjs
import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import WebSocket from 'ws';
import { message as signedMessage } from '../../kiosk/updatesleutel.mjs';

const HUB = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const freePort = () => new Promise((ok) => { const s = net.createServer().listen(0, () => { const p = s.address().port; s.close(() => ok(p)); }); });
const [port, vncPort, expoPort] = [await freePort(), await freePort(), await freePort()];
const data = fs.mkdtempSync(path.join(os.tmpdir(), 'nuenzo-huishoudens-'));
const BASE = `http://127.0.0.1:${port}`;
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));

const pushes = [];
const expo = http.createServer((req, res) => {
  let body = '';
  req.on('data', (d) => { body += d; });
  req.on('end', () => { const list = JSON.parse(body); pushes.push(...list); res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ data: list.map(() => ({ status: 'ok', id: 'x' })) })); });
}).listen(expoPort);

const FRAME = 'test-lijst-token-1234567890';
const env = { ...process.env, PORT: String(port), VNC_POORT: String(vncPort), DATA_MAP: data, TABLET_TOKEN: 'test-tablet-token-1234567890',
  BEHEER_WACHTWOORD: 'testwachtwoord', LIJST_TOKEN: FRAME, LIJST_TEST_TOKEN: '', RESEND_API_KEY: '', AGENDA_ICAL_URL: '',
  PUBLIEKE_URL: BASE, GOOGLE_CLIENT_ID: '', APP_DEV: '', NIEUWE_SCHERMEN: 'aan', EXPO_PUSH_URL: `http://127.0.0.1:${expoPort}/push`, MAX_HOUSEHOLDS: '3' };
let output = '';
const start = () => {
  const h = spawn(process.execPath, ['server.js'], { cwd: HUB, env, stdio: ['ignore', 'pipe', 'pipe'] });
  h.stdout.on('data', (d) => { output += d; }); h.stderr.on('data', (d) => { output += d; });
  return h;
};
let hub = start();
const up = async () => { for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE + '/gezond')).ok) return; } catch { /* not up yet */ } await wait(100); } };

let failed = 0, passed = 0;
function check(name, ok, extra = '') {
  if (ok) { passed++; console.log(`  ok    ${name}`); } else { failed++; console.log(`  FOUT  ${name} ${extra}`); }
}
async function call(pathName, { method, body, key, cookie } = {}) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (key) headers.Authorization = `Bearer ${key}`;
  if (cookie) headers.Cookie = cookie;
  const r = await fetch(BASE + pathName, { method: method || (body !== undefined ? 'POST' : 'GET'), headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await r.text();
  let json = null; try { json = JSON.parse(text); } catch { /* not json */ }
  return { status: r.status, json };
}
const jpeg = (fill) => 'data:image/jpeg;base64,' + Buffer.concat([Buffer.from([0xFF, 0xD8, 0xFF, 0xE0]), Buffer.alloc(2000, fill)]).toString('base64');
const heartbeat = async (key, body = {}) => (await call('/api/tablet/hartslag', { body, key })).json;

// A new screen signs up and a phone sets it up: a new household with that phone as owner
async function newHousehold(name, model) {
  const screenKey = (await call('/api/tablet/aanmelden', { body: { model } })).json.sleutel;
  const code = (await call('/api/tablet/aanmelden/code', { method: 'POST', key: screenKey })).json.code;
  const paired = await call('/api/app/koppel', { body: { code, naam: name, platform: 'ios' } });
  await call('/api/beheer/scherm/klaar', { body: {}, key: paired.json.sleutel });
  return { screen: screenKey, phone: paired.json.sleutel, phoneId: paired.json.apparaat.id, paired };
}

try {
  await up();
  const login = await fetch(BASE + '/login', { method: 'POST', redirect: 'manual', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'wachtwoord=testwachtwoord' });
  const cookie = (login.headers.get('set-cookie') || '').split(';')[0];

  console.log("Oma's huishouden");
  await call('/api/beheer/profiel', { body: { naam: 'Oma Truus' }, cookie });
  const omaPhoto = (await call('/api/beheer/fotos', { body: { data: jpeg(1), van: 'Sanne' }, cookie })).json.foto;
  const pc = (await call('/api/beheer/koppelcode', { body: {}, cookie })).json.code;
  const sanne = (await call('/api/app/koppel', { body: { code: pc, naam: 'Sanne', platform: 'android' } })).json;
  await call('/api/app/push', { body: { token: 'ExponentPushToken[sanne]' }, key: sanne.sleutel });
  await call('/api/beheer/ritme', { body: { ritme: [{ tijd: '12:30', duur: 30, titel: 'Lunch bij oma' }], dagdelen: { ochtend: 7, nacht: 22 } }, cookie });
  await heartbeat(FRAME, { pagina: 'wit.html', nu: 'oma-scherm' });
  check('oma heeft haar telefoon en foto', sanne.sleutel && omaPhoto && omaPhoto.id);

  console.log('Een nieuw scherm maakt een nieuw huishouden');
  const jelte = await newHousehold('Jelte', 'Testlijst');
  check('eerste telefoon van het nieuwe scherm is eigenaar', jelte.paired.status === 200 && jelte.paired.json.apparaat.eigenaar === true && jelte.paired.json.nieuwScherm === true, JSON.stringify(jelte.paired.json));
  const hh = await call('/api/beheer/huishoudens', { cookie });
  check('beheerpagina ziet twee huishoudens', hh.status === 200 && hh.json.huishoudens.length === 2, JSON.stringify(hh.json));
  check('app mag de lijst met huishoudens niet zien', (await call('/api/beheer/huishoudens', { key: jelte.phone })).status === 403);

  console.log('Profiel');
  check('nieuw huishouden begint met het standaardprofiel', (await call('/api/beheer/profiel', { key: jelte.phone })).json.naam === 'Oma');
  await call('/api/beheer/profiel', { body: { naam: 'Jelte' }, key: jelte.phone });
  check('oma heet nog Oma Truus (beheer)', (await call('/api/beheer/profiel', { cookie })).json.naam === 'Oma Truus');
  check('oma heet nog Oma Truus (haar telefoon)', (await call('/api/beheer/profiel', { key: sanne.sleutel })).json.naam === 'Oma Truus');
  check('oma heet nog Oma Truus (haar fotolijst)', (await call('/api/tablet/profiel', { key: FRAME })).json.naam === 'Oma Truus');
  check('het nieuwe scherm ziet zijn eigen profiel', (await call('/api/tablet/profiel', { key: jelte.screen })).json.naam === 'Jelte');

  console.log("Foto's");
  check('nieuw huishouden heeft geen foto\'s', (await call('/api/beheer/fotos', { key: jelte.phone })).json.fotos.length === 0);
  check('nieuw scherm ziet geen foto\'s van oma', (await call('/api/tablet/fotos', { key: jelte.screen })).json.fotos.length === 0);
  check('foto van oma ophalen met de andere telefoon: 404', (await call(`/api/beheer/foto/${omaPhoto.id}.jpg`, { key: jelte.phone })).status === 404);
  check('foto van oma ophalen met het andere scherm: 404', (await call(`/api/tablet/foto/${omaPhoto.id}.jpg`, { key: jelte.screen })).status === 404);
  check('foto van oma weghalen met de andere telefoon: 404', (await call('/api/beheer/fotos/weg', { body: { id: omaPhoto.id }, key: jelte.phone })).status === 404);
  check('foto van oma weghalen met het andere scherm: 404', (await call('/api/tablet/foto/weg', { body: { id: omaPhoto.id }, key: jelte.screen })).status === 404);
  check('oma heeft haar foto nog', (await call('/api/tablet/fotos', { key: FRAME })).json.fotos.some((f) => f.id === omaPhoto.id));
  const jPhoto = (await call('/api/beheer/fotos', { body: { data: jpeg(2) }, key: jelte.phone })).json.foto;
  check('oma ziet de foto van het andere huishouden niet', !(await call('/api/beheer/fotos', { key: sanne.sleutel })).json.fotos.some((f) => f.id === jPhoto.id));
  const omaFamily = (await call('/api/beheer/fotos', { cookie })).json.familieToken;
  const jFamily = (await call('/api/beheer/fotos', { key: jelte.phone })).json.familieToken;
  check('elk huishouden een eigen familielink', omaFamily && jFamily && omaFamily !== jFamily);
  check('familielink van oma ziet alleen oma\'s foto\'s', (await call('/api/familie/fotos', { key: omaFamily })).json.fotos.every((f) => f.id !== jPhoto.id));
  check('familielink van oma haalt geen foto van een ander weg', (await call('/api/familie/fotos/weg', { body: { id: jPhoto.id }, key: omaFamily })).status === 404);
  await call('/api/familie/foto', { body: { data: jpeg(3), van: 'Kees' }, key: jFamily });
  await wait(300);
  check('pushmelding van een familiefoto gaat niet naar oma\'s telefoon', !pushes.some((x) => x.to === 'ExponentPushToken[sanne]' && x.data.soort === 'foto'), JSON.stringify(pushes));

  console.log('Telefoons');
  const list = (await call('/api/beheer/apparaten', { key: jelte.phone })).json.apparaten;
  check('telefoonlijst toont alleen het eigen huishouden', list.length === 1 && list[0].naam === 'Jelte', JSON.stringify(list));
  check('telefoon van oma ontkoppelen vanuit een ander huishouden: 404', (await call('/api/beheer/apparaten/weg', { body: { id: sanne.apparaat.id }, key: jelte.phone })).status === 404);
  check('oma\'s telefoon werkt nog', (await call('/api/app/ik', { key: sanne.sleutel })).status === 200);
  check('eigenaar maken van een telefoon van een ander: 404', (await call('/api/beheer/apparaten/eigenaar', { body: { id: sanne.apparaat.id, eigenaar: true }, key: jelte.phone })).status === 404);
  // A pairing code of the new household brings a phone into that household
  const jc = (await call('/api/beheer/koppelcode', { body: {}, key: jelte.phone })).json.code;
  const lisa = (await call('/api/app/koppel', { body: { code: jc, naam: 'Lisa', platform: 'ios' } })).json;
  check('koppelcode brengt de telefoon in het eigen huishouden', (await call('/api/beheer/profiel', { key: lisa.sleutel })).json.naam === 'Jelte' &&
    (await call('/api/beheer/apparaten', { key: sanne.sleutel })).json.apparaten.every((a) => a.naam !== 'Lisa'));
  // ... also when the code is shown on the new screen
  const fc = (await call('/api/tablet/koppelcode', { method: 'POST', key: jelte.screen })).json.code;
  const piet = (await call('/api/app/koppel', { body: { code: fc, naam: 'Piet', platform: 'android' } })).json;
  check('code op het nieuwe scherm koppelt aan dat huishouden', (await call('/api/beheer/profiel', { key: piet.sleutel })).json.naam === 'Jelte');
  check('oma\'s fotolijst ziet die code niet als gebruikt', (await call(`/api/tablet/koppelcode/status?code=${fc.replace('-', '')}`, { key: FRAME })).json.gebruikt === false);

  console.log('Berichten en opdrachten');
  await heartbeat(FRAME); await heartbeat(jelte.screen);  // empty both queues
  await call('/api/beheer/opdracht', { body: { type: 'bericht', waarde: { van: 'Jelte', tekst: 'Alleen voor mijn scherm' } }, key: jelte.phone });
  const omaQueue = (await heartbeat(FRAME)).opdrachten;
  const jQueue = (await heartbeat(jelte.screen)).opdrachten;
  check('bericht komt op het eigen scherm', jQueue.some((o) => o.type === 'bericht' && o.waarde.tekst === 'Alleen voor mijn scherm'), JSON.stringify(jQueue));
  check('bericht komt niet op oma\'s fotolijst', !omaQueue.some((o) => o.type === 'bericht'), JSON.stringify(omaQueue));
  check('oma\'s status kent het bericht niet', (await call('/api/beheer/status', { cookie })).json.laatsteBericht === null);
  await call('/api/beheer/opdracht', { body: { type: 'thema', waarde: 'bos' }, cookie });
  check('thema van oma komt niet op het andere scherm', !(await heartbeat(jelte.screen)).opdrachten.some((o) => o.type === 'thema'));
  check('lijst-opdracht van de andere telefoon voor oma\'s fotolijst: 404', (await call('/api/beheer/lijst/opdracht', { body: { type: 'herladen', scherm: 'main-frame' }, key: jelte.phone })).status === 404);
  // An answer on the new screen stays in that household
  const jMsgId = jQueue.find((o) => o.type === 'bericht').tijd;
  pushes.length = 0;
  await heartbeat(jelte.screen, { antwoord: { id: String(jMsgId), tekst: 'Ja', tijd: Date.now() } });
  await wait(300);
  check('antwoord staat bij het eigen huishouden', (await call('/api/beheer/status', { key: jelte.phone })).json.antwoord?.tekst === 'Ja');
  check('antwoord staat niet bij oma', (await call('/api/beheer/status', { cookie })).json.antwoord === null);
  check('melding over het antwoord alleen naar het eigen huishouden', pushes.every((x) => x.to !== 'ExponentPushToken[sanne]'), JSON.stringify(pushes));

  console.log('Ritme, agenda, logboek, status');
  check('ritme van oma niet bij het andere huishouden', (await call('/api/beheer/ritme', { key: jelte.phone })).json.standaard === true);
  check('agenda voor het nieuwe scherm zonder oma\'s ritme', (await call('/api/tablet/agenda', { key: jelte.screen })).json.ritme === null);
  check('oma\'s fotolijst houdt haar ritme', (await call('/api/tablet/agenda', { key: FRAME })).json.ritme?.[0]?.titel === 'Lunch bij oma');
  const jStatus = (await call('/api/beheer/status', { key: jelte.phone })).json;
  check('logboek van het nieuwe huishouden zonder oma\'s regels', !jStatus.log.some((r) => /Oma Truus|Sanne/.test(r.tekst)), JSON.stringify(jStatus.log));
  check('logboek van oma zonder regels van het andere huishouden', !(await call('/api/beheer/status', { cookie })).json.log.some((r) => /Jelte|Lisa|Piet/.test(r.tekst)));
  await heartbeat(FRAME, { pagina: 'wit.html', nu: 'oma-scherm' });
  await heartbeat(jelte.screen, { pagina: 'wit.html', nu: 'jelte-scherm' });
  check('status van oma\'s fotolijst blijft van oma', (await call('/api/beheer/status', { cookie })).json.lijst.nu === 'oma-scherm');
  check('status van het nieuwe scherm in het eigen huishouden', (await call('/api/beheer/status', { key: jelte.phone })).json.lijst.nu === 'jelte-scherm');

  console.log('Wachten en stroom');
  const omaVersion = (await call('/api/tablet/wacht?sinds=0', { key: FRAME })).json.versie;
  const omaWaits = fetch(`${BASE}/api/tablet/wacht?sinds=${omaVersion}`, { headers: { Authorization: `Bearer ${FRAME}` }, signal: AbortSignal.timeout(1500) })
    .then(() => 'wakker', () => 'wacht nog');
  await wait(200);
  await call('/api/beheer/profiel', { body: { naam: 'Jelte C' }, key: jelte.phone });
  check('wijziging bij een ander maakt oma\'s fotolijst niet wakker', (await omaWaits) === 'wacht nog');
  const omaApp = new WebSocket(`ws://127.0.0.1:${port}/stroom`, { headers: { Authorization: `Bearer ${sanne.sleutel}` } });
  const heard = [];
  omaApp.on('message', (d) => heard.push(JSON.parse(d.toString())));
  await new Promise((ok) => omaApp.on('open', ok));
  await wait(200);
  await call('/api/beheer/fotos', { body: { data: jpeg(4) }, key: jelte.phone });
  await call('/api/beheer/opdracht', { body: { type: 'bericht', waarde: { van: 'Jelte', tekst: 'Geheim' } }, key: jelte.phone });
  await wait(400);
  check('oma\'s app hoort niets van het andere huishouden', !heard.some((m) => m.type === 'gewijzigd' || m.type === 'bericht'), JSON.stringify(heard));
  check('hallo aan oma\'s app gaat over oma', heard[0]?.type === 'hallo' && heard[0].bericht === null);
  omaApp.close();

  console.log('Live meekijken');
  const viewer = new WebSocket(`ws://127.0.0.1:${port}/live`, { headers: { Authorization: `Bearer ${jelte.phone}` } });
  await new Promise((ok) => viewer.on('open', ok));
  const omaLive = await fetch(`${BASE}/api/tablet/live/wacht`, { headers: { Authorization: `Bearer ${FRAME}` }, signal: AbortSignal.timeout(1500) })
    .then((r) => r.json(), () => ({ live: 'wacht nog' }));
  check('meekijken bij een ander zet oma\'s fotolijst niet live', omaLive.live !== true, JSON.stringify(omaLive));
  const jLive = await (await fetch(`${BASE}/api/tablet/live/wacht`, { headers: { Authorization: `Bearer ${jelte.screen}` } })).json();
  check('het eigen scherm gaat wel live', jLive.live === true);
  viewer.close();

  console.log('Twee schermen in één huishouden');
  const second = (await call('/api/tablet/aanmelden', { body: { model: 'Tweede' } })).json.sleutel;
  const code2 = (await call('/api/tablet/aanmelden/code', { method: 'POST', key: second })).json.code;
  check('familielid kan geen scherm toevoegen', (await call('/api/beheer/scherm/koppelen', { body: { code: code2 }, key: lisa.sleutel })).status === 403);
  check('eigenaar voegt een tweede scherm toe', (await call('/api/beheer/scherm/koppelen', { body: { code: code2 }, key: jelte.phone })).status === 200);
  await heartbeat(second); await heartbeat(jelte.screen);
  await call('/api/beheer/lijst/opdracht', { body: { type: 'herladen' }, key: jelte.phone });
  const q1 = (await heartbeat(jelte.screen)).opdrachten, q2 = (await heartbeat(second)).opdrachten;
  check('elk scherm krijgt de opdracht, ook als het andere hem al ophaalde', q1.some((o) => o.type === 'herladen') && q2.some((o) => o.type === 'herladen'), JSON.stringify({ q1, q2 }));
  check('tweede scherm ziet de foto\'s van het eigen huishouden', (await call('/api/tablet/fotos', { key: second })).json.fotos.length >= 2);
  const st = (await call('/api/beheer/status', { key: jelte.phone })).json;
  check('status noemt beide schermen apart', st.schermen?.length === 2, JSON.stringify(st.schermen));
  check('oma\'s status noemt alleen haar fotolijst', (await call('/api/beheer/status', { cookie })).json.schermen.length === 1);

  console.log("Updates: nooit oma's kiosk-app voor een ander scherm");
  const apk = Buffer.concat([Buffer.from('PK'), Buffer.alloc(100, 5)]);
  const publish = (channel, code) => fetch(`${BASE}/api/beheer/update/apk?kanaal=${channel}`, { method: 'POST', headers: { Cookie: cookie, 'X-Versie-Code': String(code) }, body: apk });
  check('kiosk-app voor oma\'s fotolijst klaargezet', (await publish('lijst', 7)).status === 200);
  check('oma\'s fotolijst ziet haar kiosk-app', (await call('/api/tablet/update', { key: FRAME })).json.apk?.versieCode === 7);
  const upd = (await call('/api/tablet/update', { key: jelte.screen })).json;
  check('nieuw scherm krijgt het kanaal "nieuw", zonder oma\'s kiosk-app', upd.kanaal === 'nieuw' && upd.apk === null, JSON.stringify(upd));
  check('nieuw scherm kan oma\'s kiosk-app niet downloaden', (await fetch(`${BASE}/api/tablet/update/kiosk.apk`, { headers: { Authorization: `Bearer ${jelte.screen}` } })).status === 404);
  check('oma\'s update zet geen opdracht klaar voor andere schermen', !(await heartbeat(jelte.screen)).opdrachten.some((o) => o.type === 'update'));
  check('kiosk-app voor nieuwe schermen klaargezet', (await publish('nieuw', 8)).status === 200);
  check('nieuw scherm krijgt de update als opdracht', (await heartbeat(jelte.screen)).opdrachten.some((o) => o.type === 'update'));
  check('nieuw scherm ziet de kiosk-app voor nieuwe schermen', (await call('/api/tablet/update', { key: jelte.screen })).json.apk?.versieCode === 8);
  check('oma\'s fotolijst houdt haar eigen kiosk-app', (await call('/api/tablet/update', { key: FRAME })).json.apk?.versieCode === 7);

  console.log('Updates: ondertekende pagina (de hub geeft de handtekening door, maakt er zelf geen)');
  const zip = Buffer.concat([Buffer.from('PK'), Buffer.alloc(200, 9)]);
  const zipSha = crypto.createHash('sha256').update(zip).digest('hex');
  const keys = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const signature = crypto.sign('sha256', signedMessage('20261218-abcdef12', zipSha), { key: keys.privateKey, dsaEncoding: 'der' }).toString('hex');
  const publishWww = (channel, version, sig) => fetch(`${BASE}/api/beheer/update/www?kanaal=${channel}`, { method: 'POST',
    headers: { Cookie: cookie, 'X-Versie': version, ...(sig !== undefined && { 'X-Handtekening': sig }) }, body: zip });
  check('ondertekende pagina voor nieuwe schermen klaargezet', (await publishWww('nieuw', '20261218-abcdef12', signature)).status === 200);
  const signedInfo = (await call('/api/tablet/update', { key: jelte.screen })).json.www;
  check('nieuw scherm krijgt de handtekening mee', signedInfo?.handtekening === signature, JSON.stringify(signedInfo));
  check('handtekening klopt bij versie en controlesom van de hub', signedInfo && crypto.verify('sha256', signedMessage(signedInfo.versie, signedInfo.sha256),
    { key: keys.publicKey, dsaEncoding: 'der' }, Buffer.from(signedInfo.handtekening, 'hex')));
  check('oma\'s fotolijst ziet de pagina van "nieuw" niet', (await call('/api/tablet/update', { key: FRAME })).json.www?.versie !== '20261218-abcdef12');
  check('handtekening met vreemde tekens geweigerd', (await publishWww('nieuw', '20261218-abcdef13', 'niet-hex<script>')).status === 400);
  check('geweigerde pagina vervangt de oude niet', (await call('/api/tablet/update', { key: jelte.screen })).json.www?.versie === '20261218-abcdef12');
  check('pagina zonder handtekening klaargezet', (await publishWww('nieuw', '20261218-abcdef14')).status === 200);
  const unsignedInfo = (await call('/api/tablet/update', { key: jelte.screen })).json.www;
  check('zonder handtekening blijft er geen oude handtekening staan', unsignedInfo?.versie === '20261218-abcdef14' && !('handtekening' in unsignedInfo), JSON.stringify(unsignedInfo));
  check('ondertekende pagina voor oma\'s fotolijst', (await publishWww('lijst', '20261218-abcdef12', signature.toUpperCase())).status === 200
    && (await call('/api/tablet/update', { key: FRAME })).json.www?.handtekening === signature);

  console.log('Scherm weghalen');
  const screens = (await call('/api/beheer/status', { key: jelte.phone })).json.schermen;
  const secondId = screens.find((x) => x.id !== 'main-frame' && x.naam.includes('Tweede'))?.id;
  check('familielid kan geen scherm weghalen', (await call('/api/beheer/scherm/weg', { body: { id: secondId }, key: lisa.sleutel })).status === 403);
  check('scherm van een ander huishouden weghalen: 404', (await call('/api/beheer/scherm/weg', { body: { id: secondId }, cookie })).status === 404);
  check('eigenaar haalt het tweede scherm weg', (await call('/api/beheer/scherm/weg', { body: { id: secondId }, key: jelte.phone })).status === 200);
  check('weggehaald scherm komt er niet meer in', (await call('/api/tablet/fotos', { key: second })).status === 401);
  check('het andere scherm werkt nog', (await call('/api/tablet/fotos', { key: jelte.screen })).status === 200);

  console.log('Grens op het aantal huishoudens');
  const third = await newHousehold('Derde', 'Derde');
  check('derde huishouden kan nog (MAX_HOUSEHOLDS=3)', third.paired.status === 200);
  const fourthKey = (await call('/api/tablet/aanmelden', { body: {} })).json.sleutel;
  const fourthCode = (await call('/api/tablet/aanmelden/code', { method: 'POST', key: fourthKey })).json.code;
  const fourth = await call('/api/app/koppel', { body: { code: fourthCode, naam: 'Vierde', platform: 'ios' } });
  check('daarboven geen nieuw huishouden', fourth.status === 503, JSON.stringify(fourth));

  console.log('Na een herstart');
  hub.kill(); await wait(500);
  hub = start(); await up();
  check('nieuw scherm werkt nog en ziet het eigen profiel', (await call('/api/tablet/profiel', { key: jelte.screen })).json.naam === 'Jelte C');
  check('oma\'s fotolijst ziet nog haar profiel', (await call('/api/tablet/profiel', { key: FRAME })).json.naam === 'Oma Truus');
  check('telefoons blijven in hun huishouden', (await call('/api/beheer/apparaten', { key: sanne.sleutel })).json.apparaten.map((a) => a.naam).join() === 'Sanne' &&
    (await call('/api/beheer/apparaten', { key: jelte.phone })).json.apparaten.map((a) => a.naam).sort().join() === 'Jelte,Lisa,Piet');
  const stored = fs.readdirSync(path.join(data, 'households')).map((id) => fs.readFileSync(path.join(data, 'households', id, 'state.json'), 'utf8')).join();
  check('geen sleutels leesbaar in de opslag', ![jelte.screen, jelte.phone, sanne.sleutel, second].some((k) => stored.includes(k)));
} catch (e) {
  failed++;
  console.error('Test brak af:', e);
} finally {
  hub.kill();
  expo.close();
  await wait(300);
  fs.rmSync(data, { recursive: true, force: true });
}

console.log(`\n${passed} geslaagd, ${failed} fout`);
if (failed) { console.log('\nUitvoer van de hub:\n' + output); process.exit(1); }
process.exit(0);
