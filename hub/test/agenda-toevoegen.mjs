// Adding and removing appointments from the app, straight in Google Agenda (per household).
// A stand-in Google server (GOOGLE_NEP_URL) plays OAuth and Calendar. Run: node hub/test/agenda-toevoegen.mjs
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HUB = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const freePort = () => new Promise((ok) => { const s = net.createServer().listen(0, () => { const p = s.address().port; s.close(() => ok(p)); }); });
const [port, vncPort, googlePort] = [await freePort(), await freePort(), await freePort()];
const data = fs.mkdtempSync(path.join(os.tmpdir(), 'nuenzo-agenda-'));
const BASE = `http://127.0.0.1:${port}`;
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
const FRAME = 'test-lijst-token-1234567890';
const READ = 'https://www.googleapis.com/auth/calendar.readonly', WRITE = 'https://www.googleapis.com/auth/calendar.events';

const day = (n) => new Date(Date.now() + n * 864e5).toLocaleDateString('en-CA', { timeZone: 'Europe/Amsterdam' });
const tomorrow = day(1);

// Stand-in Google. Code "code-<email>" gives tokens for that address; an address starting with "oud" only
// allowed reading (a link from before the app could add). Each account has its main calendar (owner) with one
// appointment tomorrow, and a holiday calendar it may only read.
const calendars = new Map();  // email → { primary: [events], feestdagen: [events] }
const received = [];          // { method, path, body }
function calendarsOf(who) {
  if (!calendars.has(who)) {
    calendars.set(who, {
      primary: [{ id: 'bestaand', status: 'confirmed', summary: `Afspraak van ${who}`, start: { dateTime: `${tomorrow}T10:00:00+01:00` }, end: { dateTime: `${tomorrow}T11:00:00+01:00` } }],
      feestdagen: [{ id: 'kerst', status: 'confirmed', summary: 'Feestdag', start: { date: tomorrow }, end: { date: day(2) } }],
    });
  }
  return calendars.get(who);
}
let nextId = 1;
const google = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  let body = '';
  req.on('data', (d) => { body += d; });
  req.on('end', () => {
    const json = (o, status = 200) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); };
    const who = String(req.headers.authorization || '').replace(/^Bearer access-/, '');
    if (u.pathname === '/token') {
      const f = new URLSearchParams(body);
      const email = f.get('grant_type') === 'refresh_token' ? f.get('refresh_token').replace(/^refresh-/, '') : String(f.get('code')).replace(/^code-/, '');
      return json({ access_token: `access-${email}`, refresh_token: `refresh-${email}`, expires_in: 3600, scope: `openid email ${READ}${email.startsWith('oud') ? '' : ` ${WRITE}`}` });
    }
    if (u.pathname === '/userinfo') return json({ email: who, email_verified: true });
    if (u.pathname === '/revoke') return json({});
    if (u.pathname === '/calendar/v3/users/me/calendarList') {
      const list = [{ id: `${who}`, summary: who, primary: true, accessRole: 'owner' }, { id: 'feestdagen', summary: 'Feestdagen', accessRole: 'reader' }];
      return json({ items: u.searchParams.get('minAccessRole') === 'writer' ? list.filter((c) => c.accessRole === 'owner') : list });
    }
    if (u.pathname.endsWith('/events/watch')) return json({ id: 'kanaal', resourceId: 'bron', expiration: String(Date.now() + 7 * 24 * 3600e3) });
    const m = /^\/calendar\/v3\/calendars\/([^/]+)\/events(?:\/([^/]+))?$/.exec(u.pathname);
    if (m) {
      const calId = decodeURIComponent(m[1]) === who ? 'primary' : decodeURIComponent(m[1]);
      const cal = calendarsOf(who)[calId];
      if (!cal) return json({ error: 'notFound' }, 404);
      const owner = calId === 'primary';
      if (req.method === 'GET') return json({ accessRole: owner ? 'owner' : 'reader', items: cal });
      received.push({ method: req.method, calId, path: u.pathname, body: body ? JSON.parse(body) : null });
      if (!owner) return json({ error: 'forbidden' }, 403);
      if (req.method === 'POST') {
        const ev = { ...JSON.parse(body), id: `nieuw${nextId++}`, status: 'confirmed' };
        // Google answers in the calendar's own time; the stand-in keeps it simple and adds +01:00
        for (const k of ['start', 'end']) if (ev[k].dateTime) ev[k] = { dateTime: `${ev[k].dateTime}+01:00` };
        cal.push(ev);
        return json(ev);
      }
      if (req.method === 'DELETE') {
        const i = cal.findIndex((e) => e.id === decodeURIComponent(m[2] || ''));
        if (i < 0) return json({ error: 'gone' }, 410);
        cal.splice(i, 1);
        res.writeHead(204); return res.end();
      }
    }
    json({});
  });
}).listen(googlePort);

const env = { ...process.env, PORT: String(port), VNC_POORT: String(vncPort), DATA_MAP: data, TABLET_TOKEN: 'test-tablet-token-1234567890',
  BEHEER_WACHTWOORD: 'testwachtwoord', LIJST_TOKEN: FRAME, LIJST_TEST_TOKEN: '', RESEND_API_KEY: '', AGENDA_ICAL_URL: '',
  PUBLIEKE_URL: BASE, GOOGLE_CLIENT_ID: 'test-client', GOOGLE_CLIENT_SECRET: 'test-geheim', GOOGLE_NEP_URL: `http://127.0.0.1:${googlePort}`,
  APP_DEV: '', NIEUWE_SCHERMEN: 'aan', TOEGESTANE_EMAILS: 'beheer@example.com' };
let output = '';
const hub = spawn(process.execPath, ['server.js'], { cwd: HUB, env, stdio: ['ignore', 'pipe', 'pipe'] });
hub.stdout.on('data', (d) => { output += d; }); hub.stderr.on('data', (d) => { output += d; });
const up = async () => { for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE + '/health')).ok) return; } catch { /* not up yet */ } await wait(100); } };

let failed = 0, passed = 0;
function check(name, ok, extra = '') {
  if (ok) { passed++; console.log(`  ok    ${name}`); } else { failed++; console.log(`  FOUT  ${name} ${extra}`); }
}
async function call(pathName, { method, body, key } = {}) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (key) headers.Authorization = `Bearer ${key}`;
  const r = await fetch(BASE + pathName, { method: method || (body !== undefined ? 'POST' : 'GET'), headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await r.text();
  let json = null; try { json = JSON.parse(text); } catch { /* not json */ }
  return { status: r.status, json };
}
async function linkGoogle(phone, email) {
  const address = (await call('/api/beheer/google/koppel', { body: { terug: 'dagwijzer://agenda' }, key: phone })).json.adres;
  const r1 = await fetch(address, { redirect: 'manual' });
  const state = (/dw_state=([^;]+)/.exec(r1.headers.get('set-cookie') || '') || [])[1];
  const q = new URL(r1.headers.get('location')).searchParams;
  await fetch(`${BASE}/auth/google/terug?${new URLSearchParams({ state: q.get('state'), code: `code-${email}` })}`, { redirect: 'manual', headers: { Cookie: `dw_state=${state}` } });
  await wait(300);
  return q.get('scope');
}
async function newHousehold(name) {
  const screen = (await call('/api/tablet/aanmelden', { body: { model: 'Test' } })).json.sleutel;
  const code = (await call('/api/tablet/aanmelden/code', { method: 'POST', key: screen })).json.code;
  const paired = (await call('/api/app/koppel', { body: { code, naam: name, platform: 'ios' } })).json;
  await call('/api/beheer/scherm/klaar', { body: {}, key: paired.sleutel });
  return { screen, phone: paired.sleutel };
}
const screenItems = async (key) => (await call('/api/tablet/agenda', { key })).json.items;

try {
  await up();
  const jelte = await newHousehold('Jelte');
  const kees = await newHousehold('Kees');
  const oud = await newHousehold('Oud');

  console.log('Zonder Google');
  let a = (await call('/api/beheer/agenda', { key: kees.phone })).json;
  check('app hoort: eerst Google koppelen', a.toevoegen && a.toevoegen.kan === false && a.toevoegen.reden === 'geen-google', JSON.stringify(a.toevoegen));
  let r = await call('/api/beheer/agenda/nieuw', { body: { titel: 'Kapper', datum: tomorrow }, key: kees.phone });
  check('toevoegen zonder Google: 409 met uitleg', r.status === 409 && /Koppel eerst/.test(r.json.fout), JSON.stringify(r));

  console.log('Koppelen vraagt ook om afspraken te mogen maken');
  const scope = await linkGoogle(jelte.phone, 'jelte@example.com');
  check('scope bevat lezen en calendar.events', scope.includes(READ) && scope.includes(WRITE), scope);
  a = (await call('/api/beheer/agenda', { key: jelte.phone })).json;
  check('app mag toevoegen', a.toevoegen.kan === true, JSON.stringify(a.toevoegen));
  const existing = a.items.find((i) => i.titel === 'Afspraak van jelte@example.com');
  check('bestaande afspraak mag weg', existing && existing.weghalen === true, JSON.stringify(existing));

  console.log('Afspraak met tijd');
  r = await call('/api/beheer/agenda/nieuw', { body: { titel: '  Kapper  ', datum: tomorrow, tijd: '14:30', locatie: 'Dorpsstraat 1' }, key: jelte.phone });
  check('toevoegen: 200 met id', r.status === 200 && typeof r.json.id === 'string', JSON.stringify(r));
  const sent = received.at(-1);
  check('Google krijgt titel, plaats, tijdzone en een uur', sent && sent.method === 'POST' && sent.body.summary === 'Kapper' && sent.body.location === 'Dorpsstraat 1'
    && sent.body.start.dateTime === `${tomorrow}T14:30:00` && sent.body.end.dateTime === `${tomorrow}T15:30:00` && sent.body.start.timeZone === 'Europe/Amsterdam', JSON.stringify(sent));
  check('in de hoofdagenda', sent && sent.calId === 'primary', sent && sent.calId);
  const kapper = r.json.items.find((i) => i.id === r.json.id);
  check('staat meteen in het antwoord, met tijd', kapper && kapper.titel === 'Kapper' && kapper.tijd === '14:30' && kapper.eindTijd === '15:30' && kapper.weghalen === true, JSON.stringify(kapper));
  check('gemarkeerd als via de app', kapper && kapper.viaApp === true, JSON.stringify(kapper));
  check('bestaande afspraak niet via de app', !r.json.items.find((i) => i.titel === 'Afspraak van jelte@example.com').viaApp);
  check('staat meteen op het scherm', (await screenItems(jelte.screen)).some((i) => i.titel === 'Kapper'));
  check('niet bij Kees', !(await screenItems(kees.screen)).some((i) => i.titel === 'Kapper'));
  check('niet op de fotolijst van oma', !(await screenItems(FRAME)).some((i) => i.titel === 'Kapper'));
  check('zonder beschrijving: Google krijgt er geen', sent && !('description' in sent.body) && kapper && kapper.beschrijving === '', JSON.stringify(sent && sent.body));

  console.log('Afspraak met beschrijving');
  r = await call('/api/beheer/agenda/nieuw', { body: { titel: 'Tandarts', datum: tomorrow, tijd: '11:00',
    beschrijving: '  Neem je   pasje mee.  \r\n\r\n\r\n\r\n  Jelte rijdt  ' }, key: jelte.phone });
  check('Google krijgt de beschrijving, met regels en opgeruimd', r.status === 200 && received.at(-1).body.description === 'Neem je pasje mee.\n\nJelte rijdt', JSON.stringify(received.at(-1).body));
  const tandarts = r.json.items.find((i) => i.id === r.json.id);
  check('beschrijving staat in de app', tandarts && tandarts.beschrijving === 'Neem je pasje mee.\n\nJelte rijdt', JSON.stringify(tandarts));
  check('beschrijving staat op het scherm', (await screenItems(jelte.screen)).some((i) => i.titel === 'Tandarts' && i.beschrijving === 'Neem je pasje mee.\n\nJelte rijdt'));
  // Typed on Google's website: HTML, which becomes plain text with its line breaks
  calendarsOf('jelte@example.com').primary.push({ id: 'website', status: 'confirmed', summary: 'Bingo', start: { dateTime: `${tomorrow}T15:00:00+01:00` },
    end: { dateTime: `${tomorrow}T16:00:00+01:00` }, description: '<b>Eerst</b> koffie<br>Daarna&nbsp;de bus &amp; terug<br><br><br>Tot &#39;s avonds' });
  a = (await call('/api/beheer/agenda/vernieuw', { body: {}, key: jelte.phone })).json;
  const bingo = a.items.find((i) => i.titel === 'Bingo');
  check('beschrijving van de website van Google: gewone tekst met regels', bingo && bingo.beschrijving === 'Eerst koffie\nDaarna de bus & terug\n\nTot \'s avonds', JSON.stringify(bingo));
  const lang = 'Naar de verjaardag van tante Riek in het buurthuis aan de Kerkstraat, met koffie en taart en daarna samen eten bij Anna';
  r = await call('/api/beheer/agenda/nieuw', { body: { titel: lang, datum: tomorrow, tijd: '17:00' }, key: jelte.phone });
  check('lange naam blijft heel, in de app en op het scherm', r.status === 200 && r.json.items.some((i) => i.titel === lang)
    && (await screenItems(jelte.screen)).some((i) => i.titel === lang), String(lang.length));

  console.log('Afspraak met eindtijd en hele dag');
  r = await call('/api/beheer/agenda/nieuw', { body: { titel: 'Dagbesteding', datum: tomorrow, tijd: '09:00', eindTijd: '12:15' }, key: jelte.phone });
  check('eindtijd gaat mee', r.status === 200 && received.at(-1).body.end.dateTime === `${tomorrow}T12:15:00`, JSON.stringify(received.at(-1)));
  r = await call('/api/beheer/agenda/nieuw', { body: { titel: 'Verjaardag Anna', datum: day(3) }, key: jelte.phone });
  const allDay = received.at(-1).body;
  check('zonder tijd: hele dag tot de volgende dag', r.status === 200 && allDay.start.date === day(3) && allDay.end.date === day(4) && !allDay.start.dateTime, JSON.stringify(allDay));
  check('hele dag staat zo op het scherm', (await screenItems(jelte.screen)).some((i) => i.titel === 'Verjaardag Anna' && i.heleDag === true));
  r = await call('/api/beheer/agenda/nieuw', { body: { titel: 'Laat', datum: tomorrow, tijd: '23:30' }, key: jelte.phone });
  check('zonder eindtijd laat op de avond: tot middernacht', r.status === 200 && received.at(-1).body.end.dateTime === `${tomorrow}T23:59:00`, JSON.stringify(received.at(-1).body.end));

  console.log('Wat niet mag');
  const bad = async (body, re, name) => {
    const n = received.length;
    const x = await call('/api/beheer/agenda/nieuw', { body, key: jelte.phone });
    check(name, x.status === 400 && re.test(x.json.fout) && received.length === n, JSON.stringify(x));
  };
  await bad({ titel: '   ', datum: tomorrow }, /naam/, 'zonder naam');
  await bad({ titel: 'x'.repeat(121), datum: tomorrow }, /te lang/, 'te lange naam');
  await bad({ titel: 'Iets', datum: tomorrow, beschrijving: 'x'.repeat(401) }, /beschrijving is te lang/, 'te lange beschrijving');
  await bad({ titel: 'Iets', datum: '2026-02-30' }, /Kies een dag/, 'datum die niet bestaat');
  await bad({ titel: 'Iets', datum: day(-2) }, /voorbij/, 'dag in het verleden');
  await bad({ titel: 'Iets', datum: day(400) }, /binnen een jaar/, 'meer dan een jaar vooruit');
  await bad({ titel: 'Iets', datum: tomorrow, tijd: '25:00' }, /begintijd/, 'begintijd die niet bestaat');
  await bad({ titel: 'Iets', datum: tomorrow, eindTijd: '10:00' }, /eindtijd/, 'eindtijd zonder begintijd');
  await bad({ titel: 'Iets', datum: tomorrow, tijd: '10:00', eindTijd: '09:00' }, /na de begintijd/, 'eindtijd voor de begintijd');
  check('zonder sleutel: 401', (await call('/api/beheer/agenda/nieuw', { body: { titel: 'Iets', datum: tomorrow } })).status === 401);

  console.log('Agenda die alleen gelezen mag worden');
  await call('/api/beheer/google/agendas', { body: { ids: ['primary', 'feestdagen'] }, key: jelte.phone });
  a = (await call('/api/beheer/agenda', { key: jelte.phone })).json;
  const holiday = a.items.find((i) => i.titel === 'Feestdag');
  check('feestdag staat erin, maar mag niet weg', holiday && !holiday.weghalen, JSON.stringify(holiday));
  r = await call('/api/beheer/agenda/weg', { body: { id: holiday.id }, key: jelte.phone });
  check('feestdag weghalen: 404, Google niet gevraagd', r.status === 404 && !received.some((x) => x.calId === 'feestdagen'), JSON.stringify(r));
  r = await call('/api/beheer/agenda/nieuw', { body: { titel: 'Nog een', datum: tomorrow }, key: jelte.phone });
  check('nieuwe afspraak gaat nog steeds naar de hoofdagenda', r.status === 200 && received.at(-1).calId === 'primary');

  console.log('Weghalen');
  r = await call('/api/beheer/agenda/weg', { body: { id: kapper.id }, key: kees.phone });
  check('Kees kan de afspraak van Jelte niet weghalen', r.status === 409 || r.status === 404, JSON.stringify(r));
  check('Kapper staat er nog', calendars.get('jelte@example.com').primary.some((e) => e.summary === 'Kapper'));
  r = await call('/api/beheer/agenda/weg', { body: { id: kapper.id }, key: jelte.phone });
  check('weghalen: 200', r.status === 200, JSON.stringify(r));
  check('weg uit Google', !calendars.get('jelte@example.com').primary.some((e) => e.summary === 'Kapper'));
  check('weg van het scherm', !(await screenItems(jelte.screen)).some((i) => i.titel === 'Kapper'));
  check('nog een keer: 404', (await call('/api/beheer/agenda/weg', { body: { id: kapper.id }, key: jelte.phone })).status === 404);
  // Removed in Google in the meantime (someone else did it): still fine
  const gone = (await call('/api/beheer/agenda', { key: jelte.phone })).json.items.find((i) => i.titel === 'Dagbesteding');
  calendars.get('jelte@example.com').primary = calendars.get('jelte@example.com').primary.filter((e) => e.summary !== 'Dagbesteding');
  r = await call('/api/beheer/agenda/weg', { body: { id: gone.id }, key: jelte.phone });
  check('al weg in Google: toch 200 en weg van het scherm', r.status === 200 && !(await screenItems(jelte.screen)).some((i) => i.titel === 'Dagbesteding'), JSON.stringify(r));
  const log = (await call('/api/beheer/status', { key: jelte.phone })).json.log.map((l) => l.tekst);
  check('logboek noemt wie het deed', log.some((t) => /Afspraak toegevoegd door Jelte: Kapper/.test(t)) && log.some((t) => /Afspraak weggehaald door Jelte: Kapper/.test(t)), JSON.stringify(log.slice(0, 8)));

  console.log('Oude koppeling (alleen lezen)');
  await linkGoogle(oud.phone, 'oud@example.com');
  a = (await call('/api/beheer/agenda', { key: oud.phone })).json;
  check('app hoort: opnieuw koppelen', a.toevoegen.kan === false && a.toevoegen.reden === 'opnieuw-koppelen', JSON.stringify(a.toevoegen));
  check('niets mag weg', a.items.length > 0 && a.items.every((i) => !i.weghalen), JSON.stringify(a.items));
  r = await call('/api/beheer/agenda/nieuw', { body: { titel: 'Kapper', datum: tomorrow }, key: oud.phone });
  check('toevoegen: 409 met uitleg', r.status === 409 && /opnieuw/.test(r.json.fout), JSON.stringify(r));
} catch (e) {
  failed++;
  console.log('  FOUT  onverwacht:', e.stack);
} finally {
  hub.kill(); google.close();
  if (failed) console.log(output.slice(-3000));
  console.log(`\n${passed} geslaagd, ${failed} mislukt`);
  process.exit(failed ? 1 : 0);
}
