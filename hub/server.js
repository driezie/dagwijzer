// Dagwijzer-hub — draait op Coolify.
// • Tablet: hartslag (elke minuut), opdrachten ophalen, screenshot uploaden, agenda ophalen
// • Jij: beheerpagina met wachtwoord, e-mail als de tablet offline gaat, scherm live overnemen (VNC)
import http from 'node:http';
import net from 'node:net';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import ICAL from 'ical.js';

const HIER = path.dirname(fileURLToPath(import.meta.url));

// ── Instellingen (allemaal via omgevingsvariabelen in Coolify) ─────────
const CFG = {
  poort: Number(process.env.PORT || 3000),
  vncPoort: Number(process.env.VNC_POORT || 5500),
  data: process.env.DATA_MAP || path.join(HIER, 'data'),
  tabletToken: process.env.TABLET_TOKEN || '',
  wachtwoord: process.env.BEHEER_WACHTWOORD || '',
  ical: process.env.AGENDA_ICAL_URL || '',
  agendaDagen: Number(process.env.AGENDA_DAGEN || 14),
  offlineMinuten: Number(process.env.OFFLINE_MINUTEN || 10),
  resendKey: process.env.RESEND_API_KEY || '',
  meldingAan: process.env.MELDING_AAN || '',
  meldingVan: process.env.MELDING_VAN || 'Dagwijzer <onboarding@resend.dev>',
  // STORINGSMAILS=uit: no mail for the screen going offline or back online (oma's answers still mail)
  storingsmails: (process.env.STORINGSMAILS || 'aan').toLowerCase() !== 'uit',
  vncId: process.env.VNC_ID || 'dagwijzer',
  vncWachtwoord: process.env.VNC_WACHTWOORD || '',
  // Sleutel voor kiosk/publiceer.py: mag alleen updates klaarzetten en de status lezen
  updateToken: process.env.UPDATE_TOKEN || '',
  // Key for other screens (the photo frame): may only fetch their own updates, never oma's commands
  lijstToken: process.env.LIJST_TOKEN || '',
  // A second frame to test on: sees the same as the photo frame, but changes nothing and takes no commands
  lijstTestToken: process.env.LIJST_TEST_TOKEN || '',
  // Optional: one fixed pairing code for App Review (only on a demo hub, never on a family's own hub). Reusable,
  // gives a normal phone key (not the owner); 8 characters from the code alphabet, e.g. REVIEW_CODE=TEST-2345
  reviewCode: process.env.REVIEW_CODE || '',
  tijdzone: process.env.TIJDZONE || 'Europe/Amsterdam',
  // Inloggen met Google en Google Agenda koppelen
  publiekeUrl: (process.env.PUBLIEKE_URL || '').replace(/\/$/, ''),
  // Optional: where the app can be installed (TestFlight invite, later the App Store); only https links
  appDownload: /^https:\/\//.test(process.env.APP_DOWNLOAD_URL || '') ? process.env.APP_DOWNLOAD_URL : '',
  googleId: process.env.GOOGLE_CLIENT_ID || '',
  googleGeheim: process.env.GOOGLE_CLIENT_SECRET || '',
  toegestaan: (process.env.TOEGESTANE_EMAILS || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean),
  // App for family phones: push via Expo; APP_DEV=aan also allows exp:// (Expo Go) as the Google return address
  expoToken: process.env.EXPO_ACCESS_TOKEN || '',
  expoPushUrl: process.env.EXPO_PUSH_URL || 'https://exp.host/--/api/v2/push/send',  // only changed by the tests
  appDev: (process.env.APP_DEV || '').toLowerCase() === 'aan',
};
const GOOGLE_AAN = !!(CFG.googleId && CFG.googleGeheim && CFG.publiekeUrl);

if (CFG.tabletToken.length < 16) { console.error('TABLET_TOKEN (min. 16 tekens) is verplicht.'); process.exit(1); }
if (CFG.wachtwoord && CFG.wachtwoord.length < 8) { console.error('BEHEER_WACHTWOORD moet min. 8 tekens zijn.'); process.exit(1); }
if (!CFG.wachtwoord && !(GOOGLE_AAN && CFG.toegestaan.length)) {
  console.error('Stel BEHEER_WACHTWOORD in, of Google-inlog (GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, PUBLIEKE_URL, TOEGESTANE_EMAILS).');
  process.exit(1);
}
const SESSIE_GEHEIM = crypto.createHash('sha256').update('dagwijzer-sessie:' + CFG.tabletToken + CFG.wachtwoord).digest();
fs.mkdirSync(CFG.data, { recursive: true });

// ── Opgeslagen toestand ───────────────────────────────────────────────
const STAAT_BESTAND = path.join(CFG.data, 'staat.json');
const SCREENSHOT = path.join(CFG.data, 'screenshot.png');
// Batterijgeschiedenis: om te zien of de tablet sneller leegloopt dan hij oplaadt
const BATTERIJ_BESTAND = path.join(CFG.data, 'batterij.json');
let batterijLog = [];
try { batterijLog = JSON.parse(fs.readFileSync(BATTERIJ_BESTAND, 'utf8')); } catch { /* nog leeg */ }
function noteerBatterij(info) {
  if (typeof info.batterij !== 'number') return;
  const nu = Date.now(), vorige = batterijLog[batterijLog.length - 1];
  if (vorige && nu - vorige.t < 2 * 60e3) return;
  const d = info.batterijDetails || {};
  batterijLog.push({ t: nu, b: info.batterij, laadt: !!info.laadt, lader: d.lader || null, status: d.status || null,
    temp: d.temp ?? null, mV: d.mV ?? null, mA: d.mA ?? null, helder: d.helderheid ?? null });
  batterijLog = batterijLog.filter((x) => nu - x.t < 4 * 24 * 3600e3);
  fs.writeFile(BATTERIJ_BESTAND, JSON.stringify(batterijLog), () => {});
}
let staat = { laatsteHartslag: 0, tablet: {}, opdrachten: [], offlineGemeld: false, batterijGemeld: false, log: [], screenshotTijd: 0 };
try { staat = { ...staat, ...JSON.parse(fs.readFileSync(STAAT_BESTAND, 'utf8')) }; } catch { /* eerste start */ }
let opslaanTimer = null;
function bewaar() {
  clearTimeout(opslaanTimer);
  opslaanTimer = setTimeout(() => fs.writeFile(STAAT_BESTAND, JSON.stringify(staat), () => {}), 300);
}
function log(tekst) {
  staat.log.unshift({ tijd: Date.now(), tekst });
  staat.log = staat.log.slice(0, 100);
  bewaar();
  console.log(new Date().toISOString(), tekst);
}

// ── Changes for the screens: one rising version, plus per part the version of its last change ──
// The screen and the photo frame wait at /api/tablet/wacht (long poll, at most 25 s, under the Traefik timeout)
// and are woken at once by any change; then they fetch only the part that changed.
// Starts at the clock, so after a restart every waiting screen sees a higher version and catches up.
const DELEN = ['bericht', 'fotos', 'profiel', 'ritme', 'agenda', 'thema', 'opdrachten'];
const wijziging = { versie: Date.now(), delen: Object.fromEntries(DELEN.map((d) => [d, 0])) };
const wachtende = new Set();  // { res, timer }
const wachtAntwoord = () => ({ versie: wijziging.versie, delen: wijziging.delen });
// Open WebSockets on /stroom (see "Live stream" below); ws.rol is 'scherm', 'fotolijst' or 'app'
const stroom = new Set();
function naarStroom(rollen, data) {
  const tekst = JSON.stringify(data);
  for (const ws of stroom) if (rollen.includes(ws.rol) && ws.readyState === ws.OPEN && ws.bufferedAmount < 1e6) ws.send(tekst);
}
const APP_DELEN = ['fotos', 'profiel', 'ritme', 'agenda', 'thema'];  // parts the app hears about ('opdrachten' is for the screens)
function gewijzigd(...delen) {
  wijziging.versie = Math.max(wijziging.versie + 1, Date.now());
  for (const d of delen) wijziging.delen[d] = wijziging.versie;
  for (const w of wachtende) { clearTimeout(w.timer); w.res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); w.res.end(JSON.stringify(wachtAntwoord())); }
  wachtende.clear();
  naarStroom(['scherm', 'fotolijst', 'testlijst'], { type: 'wijziging', ...wachtAntwoord() });
  for (const d of delen) if (APP_DELEN.includes(d)) naarStroom(['app'], { type: 'gewijzigd', deel: d, versie: wijziging.versie });
  if (delen.includes('bericht')) meldBericht();
}

// ── Hulpfuncties ──────────────────────────────────────────────────────
const gelijk = (a, b) => {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};
function stuur(res, status, data, type = 'application/json; charset=utf-8') {
  res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
  res.end(type.startsWith('application/json') ? JSON.stringify(data) : data);
}
function leesBody(req, max = 6 * 1024 * 1024) {
  return new Promise((ok, fout) => {
    const delen = []; let n = 0;
    req.on('data', (d) => { n += d.length; if (n > max) { fout(new Error('te groot')); req.destroy(); } else delen.push(d); });
    req.on('end', () => ok(Buffer.concat(delen)));
    req.on('error', fout);
  });
}
const tabletMag = (req) => gelijk((req.headers.authorization || '').replace(/^Bearer\s+/i, ''), CFG.tabletToken);
// The photo frame: its built-in key, or a screen that signed itself up and was set up with the app (see aangemeldScherm)
const lijstMag = (req) => (CFG.lijstToken.length >= 16 && gelijk(bearer(req), CFG.lijstToken)) || !!aangemeldScherm(bearer(req));
const testlijstMag = (req) => CFG.lijstTestToken.length >= 16 && gelijk((req.headers.authorization || '').replace(/^Bearer\s+/i, ''), CFG.lijstTestToken);

// Sessiecookie: "<vervaltijd>.<handtekening>"
function maakSessie() {
  const exp = String(Date.now() + 30 * 24 * 3600e3);
  return exp + '.' + crypto.createHmac('sha256', SESSIE_GEHEIM).update(exp).digest('base64url');
}
function sessieGeldig(req) {
  const m = /(?:^|;\s*)dw_sessie=([^;]+)/.exec(req.headers.cookie || '');
  if (!m) return false;
  const [exp, sig] = m[1].split('.');
  const juist = crypto.createHmac('sha256', SESSIE_GEHEIM).update(exp || '').digest('base64url');
  return !!sig && gelijk(sig, juist) && Number(exp) > Date.now();
}

// The client's address. Traefik (Coolify) appends the real address as the LAST value of X-Forwarded-For;
// earlier values come from the client itself and could be anything, so a brake must never use them.
function klantIp(req) {
  const delen = String(req.headers['x-forwarded-for'] || '').split(',').map((s) => s.trim()).filter(Boolean);
  return delen.length ? delen[delen.length - 1] : String(req.socket.remoteAddress || '');
}

// Eenvoudige rem op inlogpogingen: max. 5 per 10 minuten per IP
const pogingen = new Map();
const koppelPogingen = new Map();  // same brake for pairing a phone, counted apart from the password login
function teVeelPogingen(ip, teller = pogingen) {
  const nu = Date.now(), p = teller.get(ip) || { n: 0, sinds: nu };
  if (nu - p.sinds > 10 * 60e3) { p.n = 0; p.sinds = nu; }
  p.n += 1; teller.set(ip, p);
  return p.n > 5;
}
// A brake over all addresses together, so switching addresses does not help either
function venster(teller, duur) {
  const nu = Date.now();
  if (nu - teller.sinds > duur) { teller.n = 0; teller.sinds = nu; }
  return teller;
}
const koppelFouten = { n: 0, sinds: 0 };  // wrong pairing attempts: max 30 per 10 minutes in total
const koppelcodesGemaakt = { n: 0, sinds: 0 };  // pairing codes made: max 20 per hour in total

// ── App on family phones: one key per phone ("dwa_..."), the hub keeps only its sha256 ──
if (!Array.isArray(staat.apparaten)) staat.apparaten = [];
const sha256 = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');
const bearer = (req) => (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
let apparatenBewaard = 0;
const appApparaat = (req) => appVanSleutel(bearer(req));

// ── New screens set up from the app: no key built in ──
// The screen asks for its own key ("dws_..."), shows a code with a QR code, and works as the photo frame as soon as
// a phone used that code in the app. The first phone that does becomes the owner. The hub keeps only sha256 of the key.
if (!Array.isArray(staat.schermen)) staat.schermen = [];
const schermCodes = new Map();  // screen id → { hash, verloopt }: the code a screen shows, 30 minutes, in memory only
const schermenAangemeld = { n: 0, sinds: 0 };  // new screens: at most 10 per hour in total
function aangemeldScherm(sleutel, ookOpen = false) {
  sleutel = String(sleutel || '');
  if (!sleutel.startsWith('dws_')) return null;
  const h = sha256(sleutel);
  return staat.schermen.find((x) => gelijk(x.hash, h) && (ookOpen || x.gekoppeld)) || null;
}
const heeftEigenaar = () => staat.apparaten.some((a) => a.eigenaar);
function nieuwScherm(model) {
  // Screens nobody set up within a day go, and at most 20 wait at a time
  const nu = Date.now();
  staat.schermen = staat.schermen.filter((x) => x.gekoppeld || nu - x.gemaakt < 864e5);
  const open = staat.schermen.filter((x) => !x.gekoppeld);
  if (open.length >= 20) staat.schermen = staat.schermen.filter((x) => x !== open[0]);
  const sleutel = 'dws_' + crypto.randomBytes(32).toString('base64url');
  staat.schermen.push({ id: crypto.randomBytes(8).toString('hex'), hash: sha256(sleutel), gemaakt: nu, gekoppeld: 0, door: null, model });
  bewaar();
  return sleutel;
}
function schermCode(scherm) {
  const nu = Date.now();
  const code = Array.from({ length: 8 }, () => CODE_TEKENS[crypto.randomInt(CODE_TEKENS.length)]).join('');
  const k = { hash: sha256(code), verloopt: nu + 30 * 60e3 };
  schermCodes.set(scherm.id, k);
  return { code: `${code.slice(0, 4)}-${code.slice(4)}`, kaal: code, verloopt: k.verloopt };
}
// The screen whose open code this is (not set up yet), or null
function schermVanCode(invoer) {
  const h = sha256(normaliseerCode(invoer));
  for (const [id, k] of schermCodes) {
    if (k.verloopt > Date.now() && gelijk(k.hash, h)) return staat.schermen.find((x) => x.id === id && !x.gekoppeld) || null;
  }
  return null;
}
// naam: who set it up, shown on the screen; null when the phone gave none yet (the app asks it after pairing).
// apparaatId: that phone. klaar false: the app still walks through its setup steps, and the screen keeps
// showing the onboarding until that phone calls POST /api/beheer/scherm/klaar.
function koppelScherm(scherm, naam, apparaatId = null, klaar = true) {
  scherm.gekoppeld = Date.now(); scherm.door = naam || null;
  scherm.apparaat = apparaatId; scherm.ingesteld = klaar ? Date.now() : 0;
  schermCodes.delete(scherm.id);
  bewaar(); gewijzigd('opdrachten');
  log(`Nieuw scherm ${klaar ? 'ingesteld' : 'gekoppeld'}${naam ? ` door ${naam}` : ''}`);
}
// Screens set up before this step existed have no 'ingesteld': they count as ready
const schermKlaar = (s) => s.ingesteld !== 0;
// Name the screen shows: the phone's current name (the app asks it after pairing), else who set it up
function schermDoor(s) {
  const a = s.apparaat && staat.apparaten.find((x) => x.id === s.apparaat);
  return (a && a.naam !== 'Telefoon' ? a.naam : s.door) || null;
}
function appVanSleutel(sleutel) {
  sleutel = String(sleutel || '');
  if (!sleutel.startsWith('dwa_')) return null;
  const h = sha256(sleutel);
  const a = staat.apparaten.find((x) => gelijk(x.hash, h));
  if (!a) return null;
  a.laatst = Date.now();
  if (a.laatst - apparatenBewaard > 60e3) { apparatenBewaard = a.laatst; bewaar(); }  // write at most once a minute
  return a;
}
function nieuwApparaat(naam, platform, door, eigenaar = false) {
  const sleutel = 'dwa_' + crypto.randomBytes(32).toString('base64url');
  const a = { id: crypto.randomBytes(8).toString('hex'), naam, platform, hash: sha256(sleutel), gemaakt: Date.now(), laatst: Date.now(), door,
    push: null, meldingen: { antwoord: true, gelezen: true, storing: true, batterij: true, foto: true }, ...(eigenaar ? { eigenaar: true } : {}) };
  staat.apparaten.push(a);
  bewaar();
  log(`Telefoon gekoppeld: ${naam} (${platform})`);
  return { sleutel, apparaat: { id: a.id, naam: a.naam, eigenaar: !!a.eigenaar } };
}
// Pairing codes: 8 characters without look-alikes (0/O, 1/I/L), 10 minutes, once. Kept in memory as a hash.
const CODE_TEKENS = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
const normaliseerCode = (c) => String(c || '').toUpperCase().replace(/[\s-]/g, '');
let koppelcodes = [];  // { hash, verloopt }
function maakKoppelcode() {
  const nu = Date.now();
  koppelcodes = koppelcodes.filter((k) => k.verloopt > nu);
  while (koppelcodes.length >= 5) koppelcodes.shift();  // at most 5 open; the oldest goes
  const code = Array.from({ length: 8 }, () => CODE_TEKENS[crypto.randomInt(CODE_TEKENS.length)]).join('');
  const k = { hash: sha256(code), verloopt: nu + 10 * 60e3 };
  koppelcodes.push(k);
  return { code: `${code.slice(0, 4)}-${code.slice(4)}`, verloopt: k.verloopt };
}
// Used codes, for 10 minutes: hash → { naam, tot }. So the photo frame can show "Gekoppeld met Sanne"; never the code itself.
const gebruikteCodes = new Map();
function gebruikKoppelcode(invoer, naam) {
  const h = sha256(normaliseerCode(invoer));
  const k = koppelcodes.find((x) => gelijk(x.hash, h) && x.verloopt > Date.now());
  if (k) {
    koppelcodes = koppelcodes.filter((x) => x !== k);
    ruimOp(gebruikteCodes);
    gebruikteCodes.set(h, { naam: naam || 'Telefoon', verloopt: Date.now() + 10 * 60e3 });
  }
  return !!k;
}
// State of a code for the photo frame that shows it: used (by whom), still open, or expired/unknown
function koppelcodeStatus(invoer) {
  const h = sha256(normaliseerCode(invoer));
  ruimOp(gebruikteCodes);
  const g = gebruikteCodes.get(h);
  if (g) return { gebruikt: true, naam: g.naam, verlopen: false };
  const open = koppelcodes.some((x) => gelijk(x.hash, h) && x.verloopt > Date.now());
  return { gebruikt: false, verlopen: !open };
}
// The App Review code (CFG.reviewCode): only when it has a valid form, so an empty or short value never matches
function reviewCodeKlopt(invoer) {
  const r = normaliseerCode(CFG.reviewCode);
  return codeGeldigVorm(r) && gelijk(sha256(normaliseerCode(invoer)), sha256(r));
}
const codeGeldigVorm = (c) => c.length === 8 && [...c].every((t) => CODE_TEKENS.includes(t));
// The hub's public address: PUBLIEKE_URL, otherwise from the request (behind Traefik: X-Forwarded-Proto)
function publiekAdres(req) {
  if (CFG.publiekeUrl) return CFG.publiekeUrl;
  const proto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim() || 'http';
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim().replace(/[^A-Za-z0-9.:\[\]-]/g, '');
  return `${proto === 'https' ? 'https' : 'http'}://${host}`;
}
const escHtml = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// /k/<CODE>: what the phone camera opens after scanning the QR code on the photo frame. It tries the app at once;
// it never says whether the code is valid (no oracle), the app checks that when pairing.
function koppelPagina(code, hub) {
  const app = `dagwijzer://koppelen?koppel=${code}&hub=${encodeURIComponent(hub)}`;
  const leesbaar = `${code.slice(0, 4)}-${code.slice(4)}`;
  return `<!doctype html>
<html lang="nl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>Dagwijzer koppelen</title>
<style>
  body { margin: 0; font-family: system-ui, -apple-system, "Segoe UI", sans-serif; background: #F4F7FA; color: #0B2A3F; }
  main { max-width: 28rem; margin: 0 auto; padding: 48px 24px; display: flex; flex-direction: column; gap: 24px; text-align: center; }
  h1 { font-size: 28px; line-height: 1.2; margin: 0; text-wrap: balance; }
  p { font-size: 18px; line-height: 1.5; margin: 0; text-wrap: pretty; }
  .knop { display: flex; align-items: center; justify-content: center; min-height: 56px; padding: 0 24px; border-radius: 28px;
          background: #0B2A3F; color: #fff; font-size: 20px; font-weight: 600; text-decoration: none; }
  .knop.tweede { background: transparent; color: #0B2A3F; box-shadow: inset 0 0 0 2px #0B2A3F; }
  .code { font-size: 40px; font-weight: 700; letter-spacing: 0.08em; font-variant-numeric: tabular-nums; user-select: all; }
</style>
</head>
<body>
<main>
  <h1>Koppel je telefoon aan Dagwijzer</h1>
  <a class="knop" href="${escHtml(app)}">Open de Dagwijzer-app</a>
${CFG.appDownload
    ? `  <a class="knop tweede" href="${escHtml(CFG.appDownload)}">Installeer de app eerst</a>
  <p>Typ daarna deze code in de app.</p>`
    : '  <p>Heb je de app nog niet? Vraag iemand van de familie om een uitnodiging.</p>'}
  <p class="code">${leesbaar}</p>
</main>
<script>location.href = ${JSON.stringify(app).replace(/</g, '\\u003c')};</script>
</body>
</html>`;
}
// Google for the app (PKCE): the state remembers where to return to; after Google a 2-minute exchange code
const appStates = new Map();  // state → { terug, uitdaging, verloopt }
const wisselcodes = new Map(); // sha256(code) → { email, uitdaging, verloopt }
const ruimOp = (m) => { const nu = Date.now(); for (const [k, v] of m) if (v.verloopt < nu) m.delete(k); };
const appTerugMag = (t) => t.startsWith('dagwijzer://') || (CFG.appDev && t.startsWith('exp://'));
const metVraag = (adres, q) => `${adres}${adres.includes('?') ? '&' : '?'}${new URLSearchParams(q)}`;
const PLATFORMS = new Set(['ios', 'android', 'web']);
// Notification types; a type missing on an older phone counts as on (see push())
const MELDINGSOORTEN = ['antwoord', 'gelezen', 'storing', 'batterij', 'foto', 'agenda'];
const meldingenVan = (a) => Object.fromEntries(MELDINGSOORTEN.map((s) => [s, !a.meldingen || a.meldingen[s] !== false]));
const apparaatVoorApp = (a) => ({ id: a.id, naam: a.naam, platform: a.platform, gemaakt: a.gemaakt, door: a.door, eigenaar: !!a.eigenaar, meldingen: meldingenVan(a), push: !!a.push });

// ── E-mail via Resend ─────────────────────────────────────────────────
async function mail(onderwerp, tekst) {
  if (!CFG.resendKey || !CFG.meldingAan) { log(`(geen e-mail ingesteld) ${onderwerp}`); return; }
  try {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${CFG.resendKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: CFG.meldingVan, to: CFG.meldingAan.split(',').map((s) => s.trim()), subject: onderwerp, text: tekst }),
    });
    log(r.ok ? `E-mail verstuurd: ${onderwerp}` : `E-mail mislukt (${r.status}): ${onderwerp}`);
  } catch (e) { log(`E-mail mislukt: ${e.message}`); }
}
// Mail about the screen's health (offline, back online); can be switched off on its own
function storingsmail(onderwerp, tekst) {
  if (!CFG.storingsmails) { log(`(storingsmails uit) ${onderwerp}`); return; }
  return mail(onderwerp, tekst);
}
// ── Push to the family phones (Expo), next to the mails. soort: antwoord, storing or foto
// ('batterij' still exists in a phone's settings for older app versions, but nothing sends it: the screen has no battery) ──
async function push(soort, title, body, url = '/') {
  const doel = staat.apparaten.filter((a) => a.push && (!a.meldingen || a.meldingen[soort] !== false));
  for (let i = 0; i < doel.length; i += 100) {
    const deel = doel.slice(i, i + 100);
    try {
      const r = await fetch(CFG.expoPushUrl, {
        method: 'POST', signal: AbortSignal.timeout(15000),
        headers: { 'Content-Type': 'application/json', Accept: 'application/json', ...(CFG.expoToken ? { Authorization: `Bearer ${CFG.expoToken}` } : {}) },
        body: JSON.stringify(deel.map((a) => ({ to: a.push, title, body, data: { url, soort }, sound: 'default', priority: 'high', channelId: 'standaard' }))),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { log(`Pushmelding mislukt (${r.status}): ${title}`); continue; }
      (Array.isArray(j.data) ? j.data : []).forEach((t, n) => {
        if (t && t.status === 'error' && t.details && t.details.error === 'DeviceNotRegistered' && deel[n]) {
          deel[n].push = null; bewaar();
          log(`Pushmelding: ${deel[n].naam} krijgt geen meldingen meer (app weg of meldingen uit)`);
        }
      });
      log(`Pushmelding verstuurd: ${title} (${deel.length} telefoon${deel.length === 1 ? '' : 's'})`);
    } catch (e) { log(`Pushmelding mislukt: ${e.message}`); }
  }
}
const klok = (t) => new Intl.DateTimeFormat('nl-NL', { timeZone: CFG.tijdzone, weekday: 'long', hour: '2-digit', minute: '2-digit' }).format(new Date(t));

// ── Watchdog: is the photo frame still alive? (the old tablet is retired, it no longer sends mails) ──
setInterval(() => {
  const l = staat.lijst;
  if (!l || !l.laatst) return;
  if (Date.now() - l.laatst > CFG.offlineMinuten * 60e3 && !l.offlineGemeld) {
    l.offlineGemeld = true; bewaar();
    log('Fotolijst offline');
    storingsmail('Dagwijzer: de fotolijst is offline',
      `De fotolijst heeft zich sinds ${klok(l.laatst)} niet meer gemeld.\n\n` +
      `Mogelijke oorzaken: wifi of internet weg, stekker eruit, of de fotolijst staat uit.\n` +
      `Dagwijzer blijft op de fotolijst zelf gewoon werken met de laatst bekende gegevens.`);
    push('storing', 'Fotolijst offline', `Sinds ${klok(l.laatst)} geen contact.`);
    meldStatus();
  }
}, 60e3);
// The app on the frame still checks in (live long poll, stream, wait), but the page itself sends no heartbeat:
// log it once, it is not "offline". Not right after a restart: the page needs a moment.
const HUB_START = Date.now();
const PAGINA_STIL = Number(process.env.PAGINA_STIL_SEC || 180) * 1000;  // the page sends a heartbeat every 10 s; env only for the tests
setInterval(() => {
  const l = staat.lijst, nu = Date.now();
  if (!l || !l.laatst || l.paginaStilGemeld) return;
  if (nu - l.laatst < PAGINA_STIL && nu - (l.hartslag || 0) > PAGINA_STIL && nu - HUB_START > PAGINA_STIL) {
    l.paginaStilGemeld = true; bewaar(); log('Fotolijst: pagina meldt zich niet (app wel)');
  }
}, Math.min(60e3, PAGINA_STIL / 4));
// A heartbeat whose page does not fit the key (e.g. wit.html with the screen key): log once per combination
const verkeerdePagina = new Set();
function controleerPagina(rol, pagina) {
  if (!pagina) return;
  const past = rol === 'fotolijst' ? pagina === 'wit.html' : pagina !== 'wit.html';
  const sleutel = `${rol}:${pagina}`;
  if (past || verkeerdePagina.has(sleutel)) return;
  verkeerdePagina.add(sleutel);
  log(`Hartslag van ${pagina} met de sleutel van ${rol === 'fotolijst' ? 'de fotolijst' : 'het scherm'}: pagina en sleutel passen niet`);
}

// ── Google (OAuth): inloggen en agenda ─────────────────────────────────
const GOOGLE_BESTAND = path.join(CFG.data, 'google.json');
let google = null; // { email, refresh_token, access_token, verloopt, agendas: [...] }
try { google = JSON.parse(fs.readFileSync(GOOGLE_BESTAND, 'utf8')); } catch { google = null; }
const bewaarGoogle = () => (google ? fs.writeFileSync(GOOGLE_BESTAND, JSON.stringify(google)) : fs.rmSync(GOOGLE_BESTAND, { force: true }));

async function googleToken(form) {
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: CFG.googleId, client_secret: CFG.googleGeheim, ...form }),
  });
  const j = await r.json();
  if (!r.ok) throw new Error(j.error_description || j.error || `HTTP ${r.status}`);
  return j;
}
async function googleToegang() {
  if (!google || !google.refresh_token) throw new Error('Google Agenda niet gekoppeld');
  if (google.access_token && google.verloopt > Date.now() + 60e3) return google.access_token;
  const t = await googleToken({ grant_type: 'refresh_token', refresh_token: google.refresh_token });
  google.access_token = t.access_token;
  google.verloopt = Date.now() + (t.expires_in || 3600) * 1000;
  bewaarGoogle();
  return google.access_token;
}
async function googleApi(pad) {
  const r = await fetch('https://www.googleapis.com/calendar/v3' + pad, { headers: { Authorization: `Bearer ${await googleToegang()}` }, signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error(`Google Agenda: HTTP ${r.status}`);
  return r.json();
}

// A stable id per appointment (one occurrence of a repeating one), so it can be hidden on the screens
const agendaId = (sleutel) => crypto.createHash('sha256').update(sleutel).digest('hex').slice(0, 16);
// Afspraken uit Google Agenda; Google rekent herhalingen en uitzonderingen zelf uit (singleEvents)
async function haalGoogleAgenda() {
  const van = new Date(Date.now() - 24 * 3600e3).toISOString();
  const tot = new Date(Date.now() + CFG.agendaDagen * 24 * 3600e3).toISOString();
  const items = [];
  for (const id of (google.agendas && google.agendas.length ? google.agendas : ['primary'])) {
    const q = new URLSearchParams({ singleEvents: 'true', orderBy: 'startTime', timeMin: van, timeMax: tot, timeZone: CFG.tijdzone, maxResults: '250' });
    const j = await googleApi(`/calendars/${encodeURIComponent(id)}/events?${q}`);
    for (const e of j.items || []) {
      if (e.status === 'cancelled' || !e.start) continue;
      const heleDag = !!e.start.date;
      // Met timeZone=Europe/Amsterdam komt dateTime al in Nederlandse tijd terug, bv. 2026-12-03T10:00:00+01:00
      const s = heleDag ? e.start.date : e.start.dateTime, eind = heleDag ? e.end.date : e.end.dateTime;
      items.push({
        id: agendaId(`g|${id}|${e.id}`),
        titel: e.summary || '(zonder titel)', locatie: e.location || '', beschrijving: String(e.description || '').replace(/<[^>]+>/g, ' ').slice(0, 400),
        heleDag, datum: s.slice(0, 10), tijd: heleDag ? null : s.slice(11, 16),
        eindDatum: eind.slice(0, 10), eindTijd: heleDag ? null : eind.slice(11, 16),
        duur: heleDag ? 0 : Math.max(5, Math.round((new Date(eind) - new Date(s)) / 60e3)),
      });
    }
  }
  items.sort((a, b) => (a.datum + (a.tijd || '00:00')).localeCompare(b.datum + (b.tijd || '00:00')));
  return items;
}

// ── Google push: Google calls the hub as soon as an appointment changes, so the screens update within seconds.
// A channel lasts at most a week; the hub renews it a day before it ends. The minute check stays as a backup.
const KANAAL_DUUR = 7 * 24 * 3600e3;
async function stopKanaal(k) {
  try {
    await fetch('https://www.googleapis.com/calendar/v3/channels/stop', {
      method: 'POST', headers: { Authorization: `Bearer ${await googleToegang()}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: k.id, resourceId: k.resourceId }), signal: AbortSignal.timeout(10000),
    });
  } catch { /* the channel ends by itself within a week */ }
}
async function stopKanalen() {
  if (!google || !Array.isArray(google.kanalen)) return;
  for (const k of google.kanalen) await stopKanaal(k);
  google.kanalen = []; bewaarGoogle();
}
let kanalenBezig = false;
const zonderPush = new Set();  // calendars Google cannot push for (holidays, birthdays): the minute check covers them
async function houdKanalenBij() {
  if (kanalenBezig || !google || !google.refresh_token || !/^https:\/\//.test(CFG.publiekeUrl)) return;
  kanalenBezig = true;
  try {
    if (!google.kanaalToken) google.kanaalToken = crypto.randomBytes(24).toString('base64url');
    const ids = google.agendas && google.agendas.length ? google.agendas : ['primary'];
    const nu = Date.now(), houden = [];
    for (const k of google.kanalen || []) {
      if (ids.includes(k.agenda) && k.verloopt > nu + 24 * 3600e3) houden.push(k); else await stopKanaal(k);
    }
    for (const id of ids) {
      if (houden.some((k) => k.agenda === id) || zonderPush.has(id)) continue;
      try {
        const r = await fetch(`https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(id)}/events/watch`, {
          method: 'POST', headers: { Authorization: `Bearer ${await googleToegang()}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: crypto.randomUUID(), type: 'web_hook', address: `${CFG.publiekeUrl}/google/agenda-melding`,
            token: google.kanaalToken, params: { ttl: String(KANAAL_DUUR / 1000) } }),
          signal: AbortSignal.timeout(20000),
        });
        const j = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error((j.error && j.error.message) || `HTTP ${r.status}`);
        houden.push({ agenda: id, id: j.id, resourceId: j.resourceId, verloopt: Number(j.expiration) || nu + KANAAL_DUUR });
      } catch (e) {
        if (/not supported/i.test(e.message)) zonderPush.add(id);
        else log(`Directe agenda-meldingen niet gelukt voor ${id}: ${e.message}`);
      }
    }
    google.kanalen = houden; bewaarGoogle();
  } finally { kanalenBezig = false; }
}

// ── Google Agenda (geheime iCal-link, als reserve als Google niet gekoppeld is) ──
let agenda = { items: [], bijgewerkt: 0, fout: null };

// ── Daily routine, edited on the admin page; the tablet and the photo frame get it with the agenda ──
// null = the built-in routine of shared/dagwijzer.js
const STANDAARD_RITME = [
  { tijd: '17:00', duur: 45, titel: 'Avondeten', icoon: '🍲', hint: 'Een boterham of soep', dagen: [] },
  { tijd: '22:00', duur: 30, titel: 'Bedtijd', icoon: '🛏️', hint: 'Fijn om te gaan slapen als je moe bent', dagen: [] },
];
const STANDAARD_DAGDELEN = { ochtend: 7, middag: 12, avond: 18, nacht: 22 };
const tekstVeld = (v, max) => String(v ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max);
function controleerRitme(invoer) {
  if (!Array.isArray(invoer) || invoer.length > 40) throw new Error('ongeldig dagritme');
  return invoer.map((i) => {
    const m = String(i.tijd || '').match(/^(\d{1,2}):(\d{2})$/);
    if (!m || +m[1] > 23 || +m[2] > 59) throw new Error(`ongeldige tijd: ${i.tijd}`);
    const titel = tekstVeld(i.titel, 60);
    if (!titel) throw new Error('elk moment heeft een naam nodig');
    const dagen = Array.isArray(i.dagen) ? [...new Set(i.dagen.map(Number).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))].sort() : [];
    return { tijd: `${m[1].padStart(2, '0')}:${m[2]}`, duur: Math.max(5, Math.min(600, Math.round(Number(i.duur) || 30))),
      titel, icoon: tekstVeld(i.icoon, 8), hint: tekstVeld(i.hint, 120), dagen: dagen.length === 7 ? [] : dagen,
      melding: !!i.melding };
  }).sort((a, b) => a.tijd.localeCompare(b.tijd));
}
function controleerDagdelen(d) {
  const uur = (v, min, max) => { const n = Math.round(Number(v)); if (!(n >= min && n <= max)) throw new Error('ongeldig tijdstip'); return n; };
  const ochtend = uur(d.ochtend, 4, 11), nacht = uur(d.nacht, 19, 23);
  return { ochtend, middag: 12, avond: 18, nacht };
}
// ── Photos for the slideshow on the photo frame. Sent from the admin page or by family through their own link.
// The browser makes each photo a JPEG of at most 1600 px before sending, so the hub needs no image library.
const FOTOS = path.join(CFG.data, 'fotos');
fs.mkdirSync(FOTOS, { recursive: true });
const MAX_FOTOS = 500;
if (!Array.isArray(staat.fotos)) staat.fotos = [];
// The family link's key lives in the saved state; "nieuwe link" on the admin page replaces it (the old link stops working)
if (!staat.familieToken) { staat.familieToken = crypto.randomBytes(24).toString('base64url'); bewaar(); }
const familieMag = (req) => gelijk((req.headers.authorization || '').replace(/^Bearer\s+/i, ''), staat.familieToken);
const fotoPad = (id) => path.join(FOTOS, `${id}.jpg`);
function bewaarFoto(body, door) {
  const { data, tekst, van } = JSON.parse(body.toString() || '{}');
  const m = /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(String(data || ''));
  const jpg = m && Buffer.from(m[1], 'base64');
  if (!jpg || jpg.length < 1000 || jpg[0] !== 0xFF || jpg[1] !== 0xD8 || jpg[2] !== 0xFF) throw new Error('geen geldige foto');
  if (staat.fotos.length >= MAX_FOTOS) throw new Error(`er staan al ${MAX_FOTOS} foto's; haal er eerst een paar weg`);
  const id = `${Date.now().toString(36)}${crypto.randomBytes(4).toString('hex')}`;
  fs.writeFileSync(fotoPad(id), jpg);
  const foto = { id, tekst: tekstVeld(tekst, 80), van: tekstVeld(van, 40), tijd: Date.now(), door };
  staat.fotos.unshift(foto);
  naarLijst('fotos');
  bewaar(); gewijzigd('fotos', 'opdrachten');
  log(`Foto ontvangen${foto.van ? ` van ${foto.van}` : ''}${door === 'familie' ? ' (familielink)' : ''}`);
  if (door === 'familie') push('foto', 'Nieuwe foto', foto.van ? `${foto.van} stuurde een foto` : 'Er is een foto ingestuurd', '/fotos');
  return foto;
}
// Remove a photo; the same for the admin page, the family link and the photo frame (hold a photo 2 s)
function verwijderFoto(id, door) {
  const voor = staat.fotos.length;
  staat.fotos = staat.fotos.filter((f) => f.id !== id);
  if (staat.fotos.length === voor) return false;
  fs.rm(fotoPad(id), { force: true }, () => {});
  naarLijst('fotos');
  bewaar(); gewijzigd('fotos', 'opdrachten');
  log(`Foto weggehaald${door === 'familie' ? ' (familielink)' : door === 'fotolijst' ? ' op de fotolijst' : ''}`);
  return true;
}
function stuurFoto(res, id) {
  if (!/^[a-z0-9]{8,40}$/.test(id) || !staat.fotos.some((f) => f.id === id) || !fs.existsSync(fotoPad(id))) return stuur(res, 404, { fout: 'geen foto' });
  // A photo never changes (a new one gets a new id), so the frame may keep it as long as it likes
  res.writeHead(200, { 'Content-Type': 'image/jpeg', 'Content-Length': fs.statSync(fotoPad(id)).size, 'Cache-Control': 'private, max-age=31536000, immutable' });
  fs.createReadStream(fotoPad(id)).pipe(res);
}
// Family link: at most 40 photos per hour per address, so a leaked link cannot fill the disk
const familieTeller = new Map();
function familieTeVeel(ip) {
  const nu = Date.now(), t = familieTeller.get(ip) || { n: 0, sinds: nu };
  if (nu - t.sinds > 3600e3) { t.n = 0; t.sinds = nu; }
  t.n += 1; familieTeller.set(ip, t);
  return t.n > 40;
}
// Forget addresses whose window has passed, so these counters do not grow forever
setInterval(() => {
  const nu = Date.now();
  for (const [teller, duur] of [[pogingen, 10 * 60e3], [koppelPogingen, 10 * 60e3], [familieTeller, 3600e3]]) {
    for (const [ip, t] of teller) if (nu - t.sinds > duur) teller.delete(ip);
  }
}, 10 * 60e3);
// ── Oma's profile (name and picture) for the photo frame; without one the screens keep 'Oma' and their own picture ──
const PROFIELFOTO = path.join(CFG.data, 'profiel.img');
const profielNu = () => ({ naam: (staat.profiel && staat.profiel.naam) || 'Oma', foto: !!(staat.profiel && staat.profiel.foto && fs.existsSync(PROFIELFOTO)),
  versie: (staat.profiel && staat.profiel.versie) || 0 });
function bewaarProfiel(body) {
  const invoer = JSON.parse(body.toString() || '{}');
  const p = { naam: 'Oma', foto: null, versie: 0, ...(staat.profiel || {}) };
  const wat = [];
  if ('naam' in invoer) {
    const naam = tekstVeld(invoer.naam, 40);
    if (!naam) throw new Error('de naam mag niet leeg zijn');
    if (naam !== p.naam) wat.push('naam');
    p.naam = naam;
  }
  if ('foto' in invoer) {
    if (invoer.foto === null) { fs.rmSync(PROFIELFOTO, { force: true }); p.foto = null; wat.push('fotoweg'); }
    else {
      const m = /^data:image\/(jpeg|png);base64,([A-Za-z0-9+/=]+)$/.exec(String(invoer.foto || ''));
      const beeld = m && Buffer.from(m[2], 'base64');
      const jpeg = beeld && beeld[0] === 0xFF && beeld[1] === 0xD8 && beeld[2] === 0xFF;
      const png = beeld && beeld.subarray(0, 4).toString('latin1') === '\x89PNG';
      if (!beeld || beeld.length < 100 || !(jpeg || png)) throw new Error('geen geldige foto (JPEG of PNG)');
      if (beeld.length > 3 * 1024 * 1024) throw new Error('de foto is te groot (max. 3 MB)');
      fs.writeFileSync(PROFIELFOTO, beeld);
      p.foto = jpeg ? 'image/jpeg' : 'image/png';
      wat.push('foto');
    }
  }
  p.versie = Date.now();
  staat.profiel = p;
  naarLijst('profiel');
  bewaar(); gewijzigd('profiel', 'opdrachten');
  if (wat.includes('naam')) log(`Naam van oma aangepast: ${p.naam}`);
  if (wat.includes('foto')) log('Profielfoto van oma aangepast');
  if (wat.includes('fotoweg')) log('Profielfoto van oma terug naar de standaardfoto');
  return profielNu();
}
function stuurProfielFoto(res) {
  if (!profielNu().foto) return stuur(res, 404, { fout: 'geen eigen profielfoto' });
  res.writeHead(200, { 'Content-Type': staat.profiel.foto, 'Content-Length': fs.statSync(PROFIELFOTO).size, 'Cache-Control': 'no-cache' });
  fs.createReadStream(PROFIELFOTO).pipe(res);
}
const fotoLijst = () => staat.fotos.map(({ id, tekst, van, tijd }) => ({ id, tekst, van, tijd }));

// What the tablet and the frame get: the agenda plus the routine (null fields = built-in)
// Hidden appointments (held on the photo frame): only off the screens, they stay in the agenda itself
if (!Array.isArray(staat.verstopt)) staat.verstopt = [];
const verstoptIds = () => new Set(staat.verstopt.map((v) => v.id));
const agendaVoorScherm = () => {
  const weg = verstoptIds();
  return { ...agenda, items: agenda.items.filter((i) => !weg.has(i.id)), ritme: staat.ritme || null, dagdelen: staat.dagdelen || null };
};
// For the app: every appointment, the hidden ones marked, so they can be put back
const agendaVoorApp = () => {
  const weg = verstoptIds();
  return { ...agenda, items: agenda.items.map((i) => (weg.has(i.id) ? { ...i, verstopt: true } : i)) };
};
function verstopAfspraak(id, door) {
  const i = agenda.items.find((x) => x.id === id);
  if (!i) return null;
  if (!staat.verstopt.some((v) => v.id === id)) {
    staat.verstopt.push({ id, titel: i.titel, datum: i.datum, tijd: i.tijd, heleDag: i.heleDag, op: Date.now(), door });
    bewaar(); gewijzigd('agenda');
    log(`Afspraak verstopt${door === 'fotolijst' ? ' op de fotolijst' : ''}: ${i.titel}`);
    push('agenda', 'Afspraak verstopt', `"${i.titel}" staat niet meer op de fotolijst. In de app kun je hem terugzetten bij Afspraken.`, '/agenda');
  }
  return i;
}
function zetAfspraakTerug(id) {
  const v = staat.verstopt.find((x) => x.id === id);
  if (!v) return false;
  staat.verstopt = staat.verstopt.filter((x) => x.id !== id);
  bewaar(); gewijzigd('agenda');
  log(`Afspraak teruggezet: ${v.titel}`);
  return true;
}
// Hidden appointments that are over (older than yesterday) are forgotten
function ruimVerstoptOp() {
  const gisteren = new Date(Date.now() - 24 * 3600e3).toLocaleDateString('en-CA', { timeZone: CFG.tijdzone });
  const voor = staat.verstopt.length;
  staat.verstopt = staat.verstopt.filter((v) => (v.datum || '') >= gisteren);
  if (staat.verstopt.length !== voor) bewaar();
}
const tweeCijfers = (n) => String(n).padStart(2, '0');
function lokaal(t) {
  if (t.isDate) return { datum: `${t.year}-${tweeCijfers(t.month)}-${tweeCijfers(t.day)}`, tijd: null };
  if (!t.zone || t.zone.tzid === 'floating') {
    return { datum: `${t.year}-${tweeCijfers(t.month)}-${tweeCijfers(t.day)}`, tijd: `${tweeCijfers(t.hour)}:${tweeCijfers(t.minute)}` };
  }
  const delen = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone: CFG.tijdzone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(t.toJSDate()).map((p) => [p.type, p.value]));
  return { datum: `${delen.year}-${delen.month}-${delen.day}`, tijd: `${delen.hour}:${delen.minute}` };
}

// Fetch the agenda; the screens hear it at once when the appointments changed
// One fetch at a time; a request during a fetch runs once more right after it, so nobody gets stale data.
let agendaBezig = null, agendaNogEens = false, laatsteAgenda = 0;
async function haalAgenda() {
  if (agendaBezig) { agendaNogEens = true; return agendaBezig; }
  agendaBezig = (async () => {
    do {
      agendaNogEens = false;
      const voor = JSON.stringify(agenda.items);
      await haalAgendaNu();
      ruimVerstoptOp();
      laatsteAgenda = Date.now();
      if (JSON.stringify(agenda.items) !== voor) gewijzigd('agenda');
    } while (agendaNogEens);
  })();
  try { await agendaBezig; } finally { agendaBezig = null; }
}
async function haalAgendaNu() {
  if (google && google.refresh_token) {
    try { agenda = { items: await haalGoogleAgenda(), bijgewerkt: Date.now(), fout: null, bron: `Google (${google.email})` }; }
    catch (e) { agenda = { ...agenda, fout: e.message }; log(e.message); }
    return;
  }
  if (!CFG.ical) { agenda = { items: [], bijgewerkt: Date.now(), fout: 'Nog geen agenda gekoppeld' }; return; }
  try {
    const r = await fetch(CFG.ical, { signal: AbortSignal.timeout(20000) });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const comp = new ICAL.Component(ICAL.parse(await r.text()));
    for (const tz of comp.getAllSubcomponents('vtimezone')) ICAL.TimezoneService.register(tz);

    const van = ICAL.Time.fromJSDate(new Date(Date.now() - 24 * 3600e3), true);
    const tot = ICAL.Time.fromJSDate(new Date(Date.now() + CFG.agendaDagen * 24 * 3600e3), true);

    // Herhalende afspraken met uitzonderingen (één keer verzet/geschrapt) aan elkaar koppelen
    const perUid = new Map();
    for (const v of comp.getAllSubcomponents('vevent')) {
      const uid = v.getFirstPropertyValue('uid') || crypto.randomUUID();
      if (!perUid.has(uid)) perUid.set(uid, { hoofd: null, uitzonderingen: [] });
      const groep = perUid.get(uid);
      if (v.hasProperty('recurrence-id')) groep.uitzonderingen.push(v);
      else groep.hoofd = v;
    }

    const items = [];
    const voegToe = (item, start, eind) => {
      if (String(item.component.getFirstPropertyValue('status') || '').toUpperCase() === 'CANCELLED') return;
      const s = lokaal(start), e = lokaal(eind || start);
      items.push({
        id: agendaId(`i|${item.uid || item.summary}|${s.datum}T${s.tijd || 'dag'}`),
        titel: item.summary || '(zonder titel)',
        locatie: item.location || '',
        beschrijving: String(item.description || '').slice(0, 400),
        heleDag: !!start.isDate,
        datum: s.datum, tijd: s.tijd,
        eindDatum: e.datum, eindTijd: e.tijd,
        duur: start.isDate ? 0 : Math.max(5, Math.round((eind ? eind.toJSDate() - start.toJSDate() : 30 * 60e3) / 60e3)),
      });
    };

    for (const { hoofd, uitzonderingen } of perUid.values()) {
      if (!hoofd) { for (const u of uitzonderingen) { const ev = new ICAL.Event(u); voegToe(ev, ev.startDate, ev.endDate); } continue; }
      const ev = new ICAL.Event(hoofd);
      for (const u of uitzonderingen) ev.relateException(u);
      if (ev.isRecurring()) {
        const it = ev.iterator(); let volgende, veiligheid = 0;
        while ((volgende = it.next()) && veiligheid++ < 2000) {
          if (volgende.compare(tot) > 0) break;
          const d = ev.getOccurrenceDetails(volgende);
          if (d.endDate.compare(van) < 0) continue;
          voegToe(d.item, d.startDate, d.endDate);
        }
      } else if (ev.startDate && ev.startDate.compare(tot) <= 0 && (ev.endDate || ev.startDate).compare(van) >= 0) {
        voegToe(ev, ev.startDate, ev.endDate);
      }
    }
    items.sort((a, b) => (a.datum + (a.tijd || '00:00')).localeCompare(b.datum + (b.tijd || '00:00')));
    agenda = { items, bijgewerkt: Date.now(), fout: null, bron: 'iCal-link' };
  } catch (e) {
    agenda = { ...agenda, fout: `Agenda ophalen mislukt: ${e.message}` };
    log(agenda.fout);
  }
}
haalAgenda();
// Google is asked every minute (push makes it faster still); the iCal link every 5 minutes, since Google refreshes that link slowly anyway
setInterval(() => { if ((google && google.refresh_token) || Date.now() - laatsteAgenda >= 5 * 60e3 - 5000) haalAgenda(); }, 60e3);
houdKanalenBij();
setInterval(houdKanalenBij, 3600e3);

// ── Scherm op afstand: doorgeefluik tussen tablet (droidVNC-NG) en jouw browser (noVNC) ──
// De tablet verbindt zelf naar buiten ("repeater"-modus van droidVNC-NG), dus er hoeft bij oma niets open in de router.
let tabletVnc = null; // { socket, rest }
net.createServer((sock) => {
  sock.setNoDelay(true);
  sock.on('error', () => {});
  let buf = Buffer.alloc(0);
  const timer = setTimeout(() => sock.destroy(), 15000);
  const opData = (d) => {
    buf = Buffer.concat([buf, d]);
    if (buf.length < 250) return;
    clearTimeout(timer);
    sock.off('data', opData);
    sock.pause();
    const id = buf.subarray(0, 250).toString('latin1').replace(/\0[\s\S]*$/, '');
    if (!gelijk(id, `ID:${CFG.vncId}`)) { sock.destroy(); return; }
    if (tabletVnc) tabletVnc.socket.destroy();
    tabletVnc = { socket: sock, rest: buf.subarray(250) };
    sock.on('close', () => { if (tabletVnc && tabletVnc.socket === sock) tabletVnc = null; });
    log('Scherm klaar om op afstand te bedienen');
  };
  sock.on('data', opData);
}).listen(CFG.vncPoort, () => console.log(`VNC-doorgeefluik op poort ${CFG.vncPoort}`));

// ── Photo frame live ("scherm live overnemen"): the frame calls out, so nothing has to be opened at home ──
// The frame waits at /api/tablet/live/wacht until someone watches, then sends a JPEG at a time to /live/beeld and
// gets the taps back in the answer. Viewers on the admin page get the pictures over a WebSocket (/live).
const live = { kijkers: new Set(), wachters: new Set(), invoer: [], beeld: null, beeldTijd: 0, beelden: 0 };
if (!staat.lijst) staat.lijst = { laatst: 0 };
if (!Array.isArray(staat.lijstOpdrachten)) staat.lijstOpdrachten = [];
// Queue a command for the photo frame; it shows a small notice bottom right. The caller wakes the screens with
// gewijzigd(..., 'opdrachten'), so the frame fetches it at once (live stream or long poll), at the latest with its heartbeat.
function naarLijst(type, waarde = null) {
  staat.lijstOpdrachten.push({ type, waarde, tijd: Date.now() });
  if (staat.lijstOpdrachten.length > 30) staat.lijstOpdrachten.splice(0, staat.lijstOpdrachten.length - 30);
}
function lijstGezien() {
  staat.lijst.laatst = Date.now();
  if (staat.lijst.offlineGemeld) {
    staat.lijst.offlineGemeld = false; bewaar();
    log('Fotolijst weer online');
    storingsmail('Dagwijzer: de fotolijst is weer online', `De fotolijst meldt zich weer sinds ${klok(Date.now())}.`);
    push('storing', 'Fotolijst weer online', `De fotolijst heeft weer contact sinds ${klok(Date.now())}.`);
  }
  meldStatus();
}
function lijstWacht(res) {
  lijstGezien();
  if (live.kijkers.size) return stuur(res, 200, { live: true });
  const w = { res, timer: null };
  w.timer = setTimeout(() => { live.wachters.delete(w); stuur(res, 200, { live: false }); }, 25000);
  live.wachters.add(w);
  res.on('close', () => { clearTimeout(w.timer); live.wachters.delete(w); });
}
function lijstBeeld(res, jpg) {
  lijstGezien();
  live.beeld = jpg; live.beeldTijd = Date.now(); live.beelden++;
  if (staat.lijst.fout) { staat.lijst.fout = null; bewaar(); }
  for (const ws of live.kijkers) if (ws.readyState === ws.OPEN && ws.bufferedAmount < 2e6) ws.send(jpg);  // a slow viewer skips frames
  const invoer = live.invoer.splice(0);
  stuur(res, 200, { doorgaan: live.kijkers.size > 0, invoer });
}
const liveWss = new WebSocketServer({ noServer: true, maxPayload: 4096 });
// A phone that is unpaired or logs out stops watching at once
function sluitLive(apparaatId) {
  for (const ws of live.kijkers) if (ws.apparaatId === apparaatId) ws.close(4001, 'Telefoon ontkoppeld');
  for (const ws of stroom) if (ws.apparaatId === apparaatId) ws.close(4001, 'Telefoon ontkoppeld');
}
liveWss.on('connection', (ws) => {
  live.kijkers.add(ws);
  if (live.kijkers.size === 1) { log('Fotolijst: live meekijken gestart'); live.beelden = 0; }
  for (const w of live.wachters) { clearTimeout(w.timer); stuur(w.res, 200, { live: true }); }
  live.wachters.clear();
  if (live.beeld && Date.now() - live.beeldTijd < 3000) ws.send(live.beeld);
  ws.on('message', (d) => {
    try {
      const o = JSON.parse(d.toString());
      if (!['tik', 'veeg', 'toets'].includes(o.soort)) return;
      const getal = (v) => (typeof v === 'number' && isFinite(v) ? v : undefined);
      live.invoer.push({ soort: o.soort, x: getal(o.x), y: getal(o.y), x2: getal(o.x2), y2: getal(o.y2), ms: getal(o.ms), code: getal(o.code) });
      if (live.invoer.length > 20) live.invoer.shift();
    } catch { /* ignore */ }
  });
  ws.on('close', () => {
    live.kijkers.delete(ws);
    if (!live.kijkers.size) { live.invoer = []; log('Fotolijst: live meekijken gestopt'); }
  });
});

const wss = new WebSocketServer({ noServer: true, handleProtocols: (p) => (p.has('binary') ? 'binary' : false) });
wss.on('connection', (ws) => {
  if (!tabletVnc) { ws.close(4004, 'Scherm niet verbonden voor bediening op afstand'); return; }
  const { socket, rest } = tabletVnc;
  tabletVnc = null;
  log('Scherm delen gestart');
  if (rest.length) ws.send(rest);
  socket.on('data', (d) => { if (ws.readyState === ws.OPEN) ws.send(d); });
  socket.on('close', () => ws.close());
  ws.on('message', (d) => socket.write(d));
  ws.on('close', () => { socket.destroy(); log('Scherm delen gestopt'); });
  socket.resume();
});

// Oma's answer to a message (yes/no/…), from the screen or the photo frame: reported once, also when it comes in late.
// Every screen sends its last answer with every heartbeat, so only an answer newer than the last one counts;
// otherwise two screens with different last answers would take turns and mail every few seconds.
function verwerkAntwoord(a, door) {
  if (!a || !a.id || !a.tekst) return;
  const tijd = Number(a.tijd) || 0;
  if (staat.antwoord && (tijd <= staat.antwoord.tijd || (staat.antwoord.id === String(a.id) && staat.antwoord.tijd === tijd))) return;
  staat.antwoord = { id: String(a.id), tekst: String(a.tekst).slice(0, 80), tijd: tijd || Date.now(), door };
  const lb = staat.laatsteBericht && staat.laatsteBericht.id === staat.antwoord.id ? staat.laatsteBericht : null;
  log(`Oma antwoordde: ${staat.antwoord.tekst}`);
  mail(`Dagwijzer: oma antwoordde "${staat.antwoord.tekst}"`,
    `Oma tikte om ${klok(staat.antwoord.tijd)} op "${staat.antwoord.tekst}"` +
    (lb ? `\n\nOp het bericht van ${lb.van}: "${lb.tekst}"` : '') + '\n');
  push('antwoord', 'Oma antwoordde', `"${staat.antwoord.tekst}"${lb ? ` op: ${String(lb.tekst || '').slice(0, 60)}` : ''}`);
  bewaar(); gewijzigd('bericht');
}
// The screens report which message they have (received) and which one oma has seen (read), with every heartbeat
function verwerkBerichtStatus(info, door) {
  const b = staat.laatsteBericht;
  if (!b || !b.id) return;
  let anders = false;
  if (info.berichtOntvangen && String(info.berichtOntvangen) === b.id && !(b.afgeleverd && b.afgeleverd[door])) {
    b.afgeleverd = { ...(b.afgeleverd || {}), [door]: Date.now() }; anders = true;
  }
  const g = info.berichtGelezen;
  if (g && String(g.id) === b.id && !b.gelezen) {
    b.gelezen = { tijd: Math.min(Number(g.tijd) || Date.now(), Date.now()), door }; anders = true;
    // Once per message (b.gelezen is set only once); an answer already in goes first, it had its own notification
    if (!(staat.antwoord && staat.antwoord.id === b.id)) push('gelezen', 'Oma heeft je bericht gelezen', `"${String(b.tekst || '').slice(0, 60)}"`, '/');
  }
  if (anders) { bewaar(); meldBericht(); }
}

// ── Live stream (WebSocket /stroom): changes to the screens, events to the app, within a second ──
// The key comes in the first message, {"type":"hallo","sleutel":"..."}: a browser cannot set headers on a WebSocket,
// and a key in the address would end up in proxy logs. A header (Authorization: Bearer ...) works too.
// Screens get {"type":"wijziging",...} (as /api/tablet/wacht) at every change; phones get status, bericht and gewijzigd.
// Every 25 seconds a ping, under the Traefik timeout; a connection that misses a ping is closed.
const stroomWss = new WebSocketServer({ noServer: true, maxPayload: 4096 });
const stroomMax = { scherm: 4, fotolijst: 4, testlijst: 2, app: 100 };
let stroomWachtend = 0;  // connections that have not said who they are yet (at most 20)
function rolVan(sleutel) {
  sleutel = String(sleutel || '');
  if (!sleutel) return null;
  if (gelijk(sleutel, CFG.tabletToken)) return { rol: 'scherm' };
  if (CFG.lijstToken.length >= 16 && gelijk(sleutel, CFG.lijstToken)) return { rol: 'fotolijst' };
  if (CFG.lijstTestToken.length >= 16 && gelijk(sleutel, CFG.lijstTestToken)) return { rol: 'testlijst' };
  if (aangemeldScherm(sleutel)) return { rol: 'fotolijst' };
  const apparaat = appVanSleutel(sleutel);
  return apparaat ? { rol: 'app', apparaat } : null;
}
function welkom(ws, wie) {
  ws.rol = wie.rol;
  if (wie.apparaat) ws.apparaatId = wie.apparaat.id;
  const zelfde = [...stroom].filter((x) => x.rol === ws.rol);
  if (zelfde.length >= stroomMax[ws.rol]) zelfde[0].close(4002, 'Te veel verbindingen');  // the oldest goes
  stroom.add(ws);
  if (ws.rol === 'app') ws.send(JSON.stringify({ type: 'hallo', versie: wijziging.versie, status: statusVoorApp(), bericht: berichtVoorApp() }));
  else ws.send(JSON.stringify({ type: 'wijziging', ...wachtAntwoord() }));
  if (ws.rol === 'fotolijst') lijstGezien();
  meldStatus();
}
stroomWss.on('connection', (ws, req, wie) => {
  ws.levend = true;
  ws.on('pong', () => { ws.levend = true; });
  let wachtKlok = null;
  if (wie) welkom(ws, wie);
  else {
    stroomWachtend++; ws.wacht = true;
    wachtKlok = setTimeout(() => ws.close(4001, 'Niet aangemeld'), 5000);
  }
  const klaarMetWachten = () => { if (ws.wacht) { ws.wacht = false; stroomWachtend--; clearTimeout(wachtKlok); } };
  ws.on('message', (d) => {
    if (ws.rol || !ws.wacht) return;  // after "hallo" the stream only goes one way
    let o = null;
    try { o = JSON.parse(d.toString()); } catch { /* not JSON */ }
    const nieuw = o && o.type === 'hallo' ? rolVan(o.sleutel) : null;
    klaarMetWachten();
    if (nieuw) welkom(ws, nieuw);
    else setTimeout(() => ws.close(4001, 'Onbekende sleutel'), 1000);  // a wrong key: slowly
  });
  ws.on('close', () => { klaarMetWachten(); if (stroom.delete(ws)) meldStatus(); });
  ws.on('error', () => {});
});
setInterval(() => {
  for (const ws of stroom) {
    if (!ws.levend) { ws.terminate(); continue; }
    ws.levend = false;
    try { ws.ping(); ws.send('{"type":"ping"}'); } catch { /* closing */ }
  }
}, 25000);
// What the app sees: is each screen online, connected right now, and what is on it
function statusVoorApp() {
  const nu = Date.now(), verbonden = (rol) => [...stroom].some((ws) => ws.rol === rol);
  const t = staat.tablet || {}, l = staat.lijst || {};
  return {
    scherm: { online: verbonden('scherm') || nu - (staat.laatsteHartslag || 0) < CFG.offlineMinuten * 60e3, verbonden: verbonden('scherm'),
      laatst: staat.laatsteHartslag || null, nu: t.nu || null, pagina: t.pagina || null, thema: t.thema || null },
    fotolijst: { online: verbonden('fotolijst') || nu - (l.laatst || 0) < 3 * 60e3, verbonden: verbonden('fotolijst'),
      laatst: l.laatst || null, nu: l.nu || null },
  };
}
let laatsteStatus = '';
function meldStatus() {
  const s = statusVoorApp();
  const sleutel = JSON.stringify([s.scherm.online, s.scherm.verbonden, s.scherm.nu, s.scherm.pagina, s.scherm.thema,
    s.fotolijst.online, s.fotolijst.verbonden, s.fotolijst.nu]);  // not 'laatst': that changes with every heartbeat
  if (sleutel === laatsteStatus) return;
  laatsteStatus = sleutel;
  naarStroom(['app'], { type: 'status', ...s });
}
setInterval(meldStatus, 5000);  // online turns to offline by the clock
function berichtVoorApp() {
  const b = staat.laatsteBericht;
  if (!b || !b.id) return null;
  const a = staat.antwoord && staat.antwoord.id === b.id ? staat.antwoord : null;
  return { id: b.id, van: b.van || '', tekst: b.tekst || '', tijd: b.tijd || null, opties: Array.isArray(b.opties) ? b.opties : [],
    afgeleverd: b.afgeleverd || {}, gelezen: b.gelezen || null, antwoord: a ? { tekst: a.tekst, tijd: a.tijd, door: a.door || null } : null };
}
function meldBericht() { naarStroom(['app'], { type: 'bericht', bericht: berichtVoorApp() }); }

// ── Statische bestanden ───────────────────────────────────────────────
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json' };
function statisch(res, map, rel) {
  const vol = path.normalize(path.join(map, rel));
  if (!vol.startsWith(map) || !fs.existsSync(vol) || fs.statSync(vol).isDirectory()) return stuur(res, 404, { fout: 'niet gevonden' });
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(vol)] || 'application/octet-stream', 'Cache-Control': vol.endsWith('.html') ? 'no-cache' : 'public, max-age=3600' });
  fs.createReadStream(vol).pipe(res);
}
const NOVNC = path.join(HIER, 'node_modules', '@novnc', 'novnc');
const PUBLIEK = path.join(HIER, 'publiek');

// ── Routes ────────────────────────────────────────────────────────────
const OPDRACHTEN = new Set(['herladen', 'bericht', 'bericht-weg', 'volume', 'testtijd', 'thema', 'geluid', 'instellingen', 'screenshot', 'helderheid', 'scherm-delen', 'onderhoud', 'kiosk-opheffen', 'update']);

// ── Updates zonder USB: de laatst gepubliceerde Dagwijzer (www.zip) en kiosk-app (kiosk.apk) ──
// Channel "tablet" (oma's tablet) lives in updates/, channel "lijst" (the photo frame) in updates/lijst/
const UPDATES = path.join(CFG.data, 'updates');
// testlijst: only its own kiosk.apk (built with the test key); its page comes from the photo frame's channel
const KANALEN = { tablet: UPDATES, lijst: path.join(UPDATES, 'lijst'), testlijst: path.join(UPDATES, 'testlijst') };
for (const m of Object.values(KANALEN)) fs.mkdirSync(m, { recursive: true });
const kanaalVan = (url) => ({ lijst: 'lijst', testlijst: 'testlijst' })[url.searchParams.get('kanaal')] || 'tablet';
const updateInfo = (kanaal = 'tablet') => {
  const lees = (n) => { try { return JSON.parse(fs.readFileSync(path.join(KANALEN[kanaal], n), 'utf8')); } catch { return null; } };
  return { kanaal, www: lees('www.json'), apk: lees('kiosk.json') };
};
async function bewaarUpdate(req, soort, kanaal = 'tablet') {
  const UPDATES = KANALEN[kanaal];
  const data = await leesBody(req, 60 * 1024 * 1024);
  const sha256 = crypto.createHash('sha256').update(data).digest('hex');
  if (soort === 'www' && kanaal === 'testlijst') throw new Error('de testlijst krijgt de pagina van de fotolijst, alleen een apk hier');
  if (soort === 'www') {
    const versie = String(req.headers['x-versie'] || '').replace(/[^A-Za-z0-9._-]/g, '');
    if (!versie || data.subarray(0, 2).toString() !== 'PK') throw new Error('versie of zip ontbreekt');
    fs.writeFileSync(path.join(UPDATES, 'www.zip'), data);
    fs.writeFileSync(path.join(UPDATES, 'www.json'), JSON.stringify({ versie, sha256, grootte: data.length, tijd: Date.now() }));
    log(`Nieuwe Dagwijzer-versie klaargezet (${kanaal}): ${versie}`);
  } else {
    const versieCode = Number(req.headers['x-versie-code']);
    if (!Number.isInteger(versieCode) || versieCode < 1 || data.subarray(0, 2).toString() !== 'PK') throw new Error('versiecode of apk ontbreekt');
    fs.writeFileSync(path.join(UPDATES, 'kiosk.apk'), data);
    fs.writeFileSync(path.join(UPDATES, 'kiosk.json'), JSON.stringify({ versieCode, versie: String(req.headers['x-versie'] || ''), sha256, grootte: data.length, tijd: Date.now() }));
    log(`Nieuwe kiosk-app klaargezet (${kanaal}): ${versieCode}`);
  }
  if (kanaal === 'tablet') { staat.opdrachten.push({ type: 'update', waarde: null, tijd: Date.now() }); bewaar(); gewijzigd('opdrachten'); }
  if (kanaal === 'lijst') { naarLijst('update'); bewaar(); gewijzigd('opdrachten'); }
  return updateInfo(kanaal);
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const p = url.pathname;
  try {
    // Open to every page (a new screen checks here whether it reaches the hub); it says nothing else
    if (p === '/gezond') { res.setHeader('Access-Control-Allow-Origin', '*'); return stuur(res, 200, { ok: true }); }
    // The QR code on the photo frame leads here (public, never indexed)
    if (p.startsWith('/k/') && req.method === 'GET') {
      const code = p.slice(3);
      if (!codeGeldigVorm(code)) return stuur(res, 404, 'Niet gevonden', 'text/plain; charset=utf-8');
      res.setHeader('X-Robots-Tag', 'noindex, nofollow');
      res.setHeader('Referrer-Policy', 'no-referrer');
      return stuur(res, 200, koppelPagina(code, publiekAdres(req)), 'text/html; charset=utf-8');
    }

    // CORS voor de tablet (de kiosk-app laadt Dagwijzer lokaal)
    if (p.startsWith('/api/tablet/')) {
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }
      // A new screen signs itself up: it gets its own key, which works once a phone has set the screen up
      if (p === '/api/tablet/aanmelden' && req.method === 'POST') {
        if (venster(schermenAangemeld, 3600e3).n >= 10) return stuur(res, 429, { fout: 'Even te veel nieuwe schermen. Probeer het over een uur opnieuw.' });
        schermenAangemeld.n++;
        const info = JSON.parse((await leesBody(req, 2000)).toString() || '{}');
        log('Nieuw scherm meldt zich aan');
        return stuur(res, 200, { sleutel: nieuwScherm(tekstVeld(info.model, 60)) });
      }
      // The new screen: a code with QR to show (POST), and whether a phone used it (GET)
      if (p === '/api/tablet/aanmelden/code' || p === '/api/tablet/aanmelden/status') {
        const scherm = aangemeldScherm(bearer(req), true);
        if (!scherm) return stuur(res, 401, { fout: 'onbekend scherm' });
        if (scherm.gekoppeld) return stuur(res, 200, { gekoppeld: true, klaar: schermKlaar(scherm), naam: schermDoor(scherm) });
        if (p.endsWith('/status')) return stuur(res, 200, { gekoppeld: false, verlopen: !(schermCodes.get(scherm.id)?.verloopt > Date.now()) });
        if (req.method !== 'POST') return stuur(res, 405, { fout: 'alleen POST' });
        const k = schermCode(scherm);
        return stuur(res, 200, { gekoppeld: false, code: k.code, verloopt: k.verloopt, link: `${publiekAdres(req)}/k/${k.kaal}` });
      }
      // The photo frame removes a photo: hold it 2 seconds in the slideshow and confirm
      if (p === '/api/tablet/foto/weg' && req.method === 'POST') {
        if (!lijstMag(req) && !tabletMag(req)) return stuur(res, 401, { fout: 'onbekend scherm' });
        const { id } = JSON.parse((await leesBody(req, 2000)).toString() || '{}');
        return verwijderFoto(String(id || ''), 'fotolijst') ? stuur(res, 200, { ok: true }) : stuur(res, 404, { fout: 'geen foto' });
      }
      // Hide an appointment on the screens (held on the photo frame). The test frame may not: it changes nothing.
      if (p === '/api/tablet/agenda/verstop' && req.method === 'POST') {
        if (testlijstMag(req)) return stuur(res, 403, { fout: 'Op de testlijst kan dit niet. Verstoppen kan op de fotolijst zelf.' });
        if (!lijstMag(req) && !tabletMag(req)) return stuur(res, 401, { fout: 'onbekend scherm' });
        const { id } = JSON.parse((await leesBody(req, 2000)).toString() || '{}');
        return verstopAfspraak(String(id || ''), lijstMag(req) ? 'fotolijst' : 'scherm') ? stuur(res, 200, { ok: true }) : stuur(res, 404, { fout: 'geen afspraak' });
      }
      // Photos for the slideshow: the photo frame and the tablet may both read them
      if ((p === '/api/tablet/fotos' || p.startsWith('/api/tablet/foto/')) && req.method === 'GET') {
        if (!lijstMag(req) && !tabletMag(req) && !testlijstMag(req)) return stuur(res, 401, { fout: 'onbekend scherm' });
        if (p === '/api/tablet/fotos') return stuur(res, 200, { fotos: fotoLijst() });
        return stuurFoto(res, path.basename(p, '.jpg'));
      }
      // Oma's profile: the photo frame and the tablet may both read it
      if ((p === '/api/tablet/profiel' || p === '/api/tablet/profiel.jpg') && req.method === 'GET') {
        if (!lijstMag(req) && !tabletMag(req) && !testlijstMag(req)) return stuur(res, 401, { fout: 'onbekend scherm' });
        return p.endsWith('.jpg') ? stuurProfielFoto(res) : stuur(res, 200, profielNu());
      }
      // Both screens: wait for a change (long poll). Answers at once when there is a newer version than ?sinds=,
      // otherwise after at most 25 seconds with the same version. The screen then fetches only what changed.
      if (p === '/api/tablet/wacht' && req.method === 'GET') {
        if (!lijstMag(req) && !tabletMag(req) && !testlijstMag(req)) return stuur(res, 401, { fout: 'onbekend scherm' });
        if (lijstMag(req)) lijstGezien();
        const sinds = Number(url.searchParams.get('sinds')) || 0;
        if (wijziging.versie > sinds || wachtende.size >= 20) return stuur(res, 200, wachtAntwoord());
        const w = { res, timer: null };
        w.timer = setTimeout(() => { wachtende.delete(w); stuur(res, 200, wachtAntwoord()); }, 25000);
        wachtende.add(w);
        res.on('close', () => { clearTimeout(w.timer); wachtende.delete(w); });
        return;
      }
      // The test frame: reads like the photo frame, but never changes anything. No status, no commands
      // (those stay for oma's frame), no removing photos, no pairing, no live viewing. Its page comes from
      // the photo frame's channel; its app from its own channel "testlijst" (oma's kiosk.apk carries her key).
      if (testlijstMag(req)) {
        if (p === '/api/tablet/hartslag' && req.method === 'POST') { await leesBody(req, 20000); return stuur(res, 200, { opdrachten: [], serverTijd: Date.now() }); }
        if (p === '/api/tablet/agenda' && req.method === 'GET') return stuur(res, 200, agendaVoorScherm());
        if (p === '/api/tablet/update' && req.method === 'GET') return stuur(res, 200, { kanaal: 'testlijst', www: updateInfo('lijst').www, apk: updateInfo('testlijst').apk });
        if ((p === '/api/tablet/update/www.zip' || p === '/api/tablet/update/kiosk.apk') && req.method === 'GET') {
          const f = path.join(p.endsWith('.zip') ? KANALEN.lijst : KANALEN.testlijst, path.basename(p));
          if (!fs.existsSync(f)) return stuur(res, 404, { fout: 'geen update' });
          res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Length': fs.statSync(f).size, 'Cache-Control': 'no-store' });
          return fs.createReadStream(f).pipe(res);
        }
        if (p === '/api/tablet/live/wacht' && req.method === 'GET') return stuur(res, 200, { live: false });
        if (p === '/api/tablet/live/fout' && req.method === 'POST') { await leesBody(req, 4000); return stuur(res, 200, { ok: true }); }
        return stuur(res, 403, { fout: 'Dit is de testlijst: die mag hier niets veranderen.' });
      }
      // The photo frame: only its own update channel, nothing else (no heartbeat, no commands)
      if (lijstMag(req)) {
        const lijst = KANALEN.lijst;
        if (p === '/api/tablet/hartslag' && req.method === 'POST') {
          // Status for the admin page (online, version), and the few commands the frame accepts
          const info = JSON.parse((await leesBody(req, 20000)).toString() || '{}');
          const pagina = tekstVeld(info.pagina, 60);
          controleerPagina('fotolijst', pagina);
          // 'hartslag' proves the page itself runs; 'laatst' is also set by the app's long polls and the stream
          staat.lijst = { ...staat.lijst, versie: tekstVeld(info.versie, 60), nu: tekstVeld(info.nu, 60), pagina, hartslag: Date.now() };
          if (staat.lijst.paginaStilGemeld) { staat.lijst.paginaStilGemeld = false; log('Fotolijst: pagina meldt zich weer'); }
          lijstGezien();
          verwerkAntwoord(info.antwoord, 'fotolijst');  // oma can answer a message on the frame too
          verwerkBerichtStatus(info, 'fotolijst');
          const opdrachten = staat.lijstOpdrachten.splice(0);
          bewaar();
          return stuur(res, 200, { opdrachten, serverTijd: Date.now() });
        }
        // Pairing a phone from the photo frame: it shows the code and a QR code (link to /k/<code>)
        if (p === '/api/tablet/koppelcode' && req.method === 'POST') {
          if (venster(koppelcodesGemaakt, 3600e3).n >= 20) return stuur(res, 429, { fout: 'Even genoeg koppelcodes. Probeer het over een uur opnieuw.' });
          koppelcodesGemaakt.n++;
          const k = maakKoppelcode();
          log('Koppelcode getoond op de fotolijst');
          return stuur(res, 200, { ...k, link: `${publiekAdres(req)}/k/${normaliseerCode(k.code)}` });
        }
        if (p === '/api/tablet/koppelcode/status' && req.method === 'GET') {
          const code = normaliseerCode(url.searchParams.get('code'));
          if (!codeGeldigVorm(code)) return stuur(res, 400, { fout: 'ongeldige code' });
          return stuur(res, 200, koppelcodeStatus(code));
        }
        if (p === '/api/tablet/live/wacht' && req.method === 'GET') return lijstWacht(res);
        // The frame reports what went wrong with live viewing, so it shows on the admin page and in the log
        if (p === '/api/tablet/live/fout' && req.method === 'POST') {
          const fout = tekstVeld((await leesBody(req, 4000)).toString(), 200);
          if (fout !== staat.lijst.fout) log(`Fotolijst live: ${fout}`);
          staat.lijst.fout = fout; staat.lijst.foutTijd = Date.now(); bewaar();
          return stuur(res, 200, { ok: true });
        }
        if (p === '/api/tablet/live/beeld' && req.method === 'POST') return lijstBeeld(res, await leesBody(req, 2 * 1024 * 1024));
        if (p === '/api/tablet/update' && req.method === 'GET') return stuur(res, 200, updateInfo('lijst'));
        // The photo frame shows the same Google Agenda (read only)
        if (p === '/api/tablet/agenda' && req.method === 'GET') return stuur(res, 200, agendaVoorScherm());
        if ((p === '/api/tablet/update/www.zip' || p === '/api/tablet/update/kiosk.apk') && req.method === 'GET') {
          const f = path.join(lijst, path.basename(p));
          if (!fs.existsSync(f)) return stuur(res, 404, { fout: 'geen update' });
          res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Length': fs.statSync(f).size, 'Cache-Control': 'no-store' });
          return fs.createReadStream(f).pipe(res);
        }
        return stuur(res, 404, { fout: 'onbekend' });
      }
      if (!tabletMag(req)) return stuur(res, 401, { fout: 'onbekende tablet' });

      if (p === '/api/tablet/hartslag' && req.method === 'POST') {
        const info = JSON.parse((await leesBody(req)).toString() || '{}');
        const wasOffline = staat.offlineGemeld;
        staat.laatsteHartslag = Date.now();
        controleerPagina('scherm', tekstVeld(info.pagina, 60));
        staat.tablet = { ...info, hartslag: staat.laatsteHartslag, ip: req.headers['x-forwarded-for'] || req.socket.remoteAddress };
        noteerBatterij(info);
        verwerkAntwoord(info.antwoord, 'scherm');
        verwerkBerichtStatus(info, 'scherm');
        if (wasOffline) { staat.offlineGemeld = false; log('Scherm weer online'); }
        meldStatus();
        const opdrachten = staat.opdrachten; staat.opdrachten = [];
        bewaar();
        return stuur(res, 200, { opdrachten, serverTijd: Date.now() });
      }
      if (p === '/api/tablet/screenshot' && req.method === 'POST') {
        const { png } = JSON.parse((await leesBody(req)).toString());
        const data = Buffer.from(String(png).replace(/^data:image\/png;base64,/, ''), 'base64');
        if (data.subarray(1, 4).toString() !== 'PNG') return stuur(res, 400, { fout: 'geen png' });
        fs.writeFileSync(SCREENSHOT, data);
        staat.screenshotTijd = Date.now(); bewaar();
        return stuur(res, 200, { ok: true });
      }
      if (p === '/api/tablet/agenda' && req.method === 'GET') return stuur(res, 200, agendaVoorScherm());
      if (p === '/api/tablet/update' && req.method === 'GET') return stuur(res, 200, updateInfo());
      if ((p === '/api/tablet/update/www.zip' || p === '/api/tablet/update/kiosk.apk') && req.method === 'GET') {
        const f = path.join(UPDATES, path.basename(p));
        if (!fs.existsSync(f)) return stuur(res, 404, { fout: 'geen update' });
        res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Length': fs.statSync(f).size, 'Cache-Control': 'no-store' });
        return fs.createReadStream(f).pipe(res);
      }
      return stuur(res, 404, { fout: 'onbekend' });
    }

    // noVNC-bibliotheek voor de beheerpagina
    if (p.startsWith('/novnc/')) return statisch(res, NOVNC, p.slice('/novnc/'.length));

    // Inloggen
    if (p === '/login' && req.method === 'POST') {
      const ip = klantIp(req);
      const form = new URLSearchParams((await leesBody(req, 10000)).toString());
      if (!CFG.wachtwoord || teVeelPogingen(ip) || !gelijk(form.get('wachtwoord') || '', CFG.wachtwoord)) {
        await new Promise((r) => setTimeout(r, 1000));
        res.writeHead(303, { Location: '/?fout=1' }); return res.end();
      }
      pogingen.delete(ip);
      const veilig = (req.headers['x-forwarded-proto'] || '').includes('https') ? '; Secure' : '';
      res.writeHead(303, { Location: '/', 'Set-Cookie': `dw_sessie=${maakSessie()}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${30 * 24 * 3600}${veilig}` });
      return res.end();
    }
    // Family: a page to send photos with their own link (/stuur#<key>), without the admin login
    if (p === '/stuur' || p === '/stuur.html') return statisch(res, PUBLIEK, 'stuur.html');
    if (p === '/foto-klaarmaken.js') return statisch(res, PUBLIEK, 'foto-klaarmaken.js');
    if (p === '/api/familie/foto' && req.method === 'POST') {
      const ip = klantIp(req);
      if (!familieMag(req)) { await new Promise((r) => setTimeout(r, 1000)); return stuur(res, 401, { fout: 'Deze link werkt niet meer. Vraag een nieuwe link.' }); }
      if (familieTeVeel(ip)) return stuur(res, 429, { fout: 'Even genoeg foto\'s voor nu. Probeer het over een uur opnieuw.' });
      try { return stuur(res, 200, { ok: true, foto: bewaarFoto(await leesBody(req, 4 * 1024 * 1024), 'familie') }); }
      catch (e) { return stuur(res, 400, { fout: e.message }); }
    }
    // Family link: see the photos and remove one
    if ((p === '/api/familie/fotos' || p.startsWith('/api/familie/foto/') || p === '/api/familie/fotos/weg') && !familieMag(req)) {
      await new Promise((r) => setTimeout(r, 1000)); return stuur(res, 401, { fout: 'Deze link werkt niet meer. Vraag een nieuwe link.' });
    }
    if (p === '/api/familie/fotos' && req.method === 'GET') return stuur(res, 200, { fotos: fotoLijst() });
    if (p.startsWith('/api/familie/foto/') && req.method === 'GET') return stuurFoto(res, path.basename(p, '.jpg'));
    if (p === '/api/familie/fotos/weg' && req.method === 'POST') {
      const { id } = JSON.parse((await leesBody(req, 2000)).toString() || '{}');
      return verwijderFoto(String(id || ''), 'familie') ? stuur(res, 200, { ok: true }) : stuur(res, 404, { fout: 'Deze foto is al weg.' });
    }
    if (p === '/api/familie/check' && req.method === 'GET') return stuur(res, familieMag(req) ? 200 : 401, { ok: familieMag(req) });

    // Openbare privacyverklaring (nodig voor Google-inlog)
    if (p === '/privacy' || p === '/privacy.html') return statisch(res, PUBLIEK, 'privacy.html');

    // Welke manieren van inloggen zijn er (voor de inlogpagina)
    if (p === '/api/inlog-opties') return stuur(res, 200, { google: GOOGLE_AAN, wachtwoord: !!CFG.wachtwoord, app: true });

    // Inloggen met Google, Google Agenda koppelen, of een telefoon koppelen (doel=app): eerst naar Google…
    if (p === '/auth/google' && GOOGLE_AAN) {
      const doel = ['agenda', 'app'].includes(url.searchParams.get('doel')) ? url.searchParams.get('doel') : 'login';
      if (doel === 'agenda' && !sessieGeldig(req)) { res.writeHead(303, { Location: '/' }); return res.end(); }
      const state = crypto.randomBytes(18).toString('base64url');
      if (doel === 'app') {
        const terug = url.searchParams.get('terug') || '', uitdaging = url.searchParams.get('uitdaging') || '';
        if (!appTerugMag(terug) || !/^[A-Za-z0-9_-]{43}$/.test(uitdaging)) return stuur(res, 400, { fout: 'ongeldig terugadres of uitdaging' });
        ruimOp(appStates);
        appStates.set(state, { terug, uitdaging, verloopt: Date.now() + 10 * 60e3 });
      }
      const scope = doel === 'agenda' ? 'openid email https://www.googleapis.com/auth/calendar.readonly' : 'openid email';
      const q = new URLSearchParams({
        client_id: CFG.googleId, redirect_uri: `${CFG.publiekeUrl}/auth/google/terug`, response_type: 'code', scope, state,
        ...(doel === 'agenda' ? { access_type: 'offline', prompt: 'consent' } : { prompt: 'select_account' }),
      });
      const veilig = CFG.publiekeUrl.startsWith('https') ? '; Secure' : '';
      res.writeHead(303, { Location: `https://accounts.google.com/o/oauth2/v2/auth?${q}`,
        'Set-Cookie': `dw_state=${state}.${doel}; HttpOnly; SameSite=Lax; Path=/auth; Max-Age=600${veilig}` });
      return res.end();
    }
    // Google says an appointment changed: fetch the agenda again. Always 200, so Google does not keep retrying.
    if (p === '/google/agenda-melding' && req.method === 'POST') {
      const kanaal = String(req.headers['x-goog-channel-id'] || '');
      const echt = google && google.kanaalToken && gelijk(req.headers['x-goog-channel-token'] || '', google.kanaalToken)
        && (google.kanalen || []).some((k) => k.id === kanaal);
      if (echt && req.headers['x-goog-resource-state'] !== 'sync') haalAgenda();
      res.writeHead(200); return res.end();
    }
    // …en weer terug van Google
    if (p === '/auth/google/terug' && GOOGLE_AAN) {
      const m = /(?:^|;\s*)dw_state=([^.;]+)\.(login|agenda|app)/.exec(req.headers.cookie || '');
      // For the app, every outcome goes back to the app's own address
      const app = m && m[2] === 'app' ? appStates.get(m[1]) : null;
      if (app) appStates.delete(m[1]);
      const naarApp = app && app.verloopt > Date.now() ? (q) => { res.writeHead(303, { Location: metVraag(app.terug, q), 'Set-Cookie': 'dw_state=; Path=/auth; Max-Age=0' }); return res.end(); } : null;
      if (!m || !gelijk(m[1], url.searchParams.get('state') || '') || !url.searchParams.get('code') || (m[2] === 'app' && !naarApp)) {
        if (naarApp) return naarApp({ fout: 'google' });
        res.writeHead(303, { Location: '/?fout=google' }); return res.end();
      }
      const doel = m[2];
      try {
        const t = await googleToken({ grant_type: 'authorization_code', code: url.searchParams.get('code'), redirect_uri: `${CFG.publiekeUrl}/auth/google/terug` });
        const wie = await (await fetch('https://openidconnect.googleapis.com/v1/userinfo', { headers: { Authorization: `Bearer ${t.access_token}` } })).json();
        const email = String(wie.email || '').toLowerCase();
        const veilig = CFG.publiekeUrl.startsWith('https') ? '; Secure' : '';
        const wisState = `dw_state=; Path=/auth; Max-Age=0`;
        if (doel === 'app') {
          if (!wie.email_verified || !CFG.toegestaan.includes(email)) {
            log(`Telefoon koppelen met Google geweigerd voor ${email || 'onbekend'}`);
            return naarApp({ fout: 'geen-toegang' });
          }
          ruimOp(wisselcodes);
          const code = crypto.randomBytes(24).toString('base64url');
          wisselcodes.set(sha256(code), { email, uitdaging: app.uitdaging, verloopt: Date.now() + 2 * 60e3 });
          return naarApp({ code });
        }
        if (doel === 'login') {
          if (!wie.email_verified || !CFG.toegestaan.includes(email)) {
            log(`Google-inlog geweigerd voor ${email || 'onbekend'}`);
            res.writeHead(303, { Location: '/?fout=geen-toegang', 'Set-Cookie': wisState }); return res.end();
          }
          log(`Ingelogd met Google: ${email}`);
          res.writeHead(303, { Location: '/', 'Set-Cookie': [wisState, `dw_sessie=${maakSessie()}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${30 * 24 * 3600}${veilig}`] });
          return res.end();
        }
        if (!sessieGeldig(req)) { res.writeHead(303, { Location: '/' }); return res.end(); }
        if (!t.refresh_token) throw new Error('Google gaf geen blijvende toegang; probeer opnieuw');
        google = { email, refresh_token: t.refresh_token, access_token: t.access_token, verloopt: Date.now() + (t.expires_in || 3600) * 1000, agendas: ['primary'] };
        bewaarGoogle();
        log(`Google Agenda gekoppeld: ${email}`);
        haalAgenda(); houdKanalenBij();
        res.writeHead(303, { Location: '/?agenda=gekoppeld', 'Set-Cookie': wisState }); return res.end();
      } catch (e) {
        log(`Google mislukt: ${e.message}`);
        if (naarApp) return naarApp({ fout: 'google' });
        res.writeHead(303, { Location: '/?fout=google' }); return res.end();
      }
    }

    if (p === '/uitloggen') { res.writeHead(303, { Location: '/', 'Set-Cookie': 'dw_sessie=; Path=/; Max-Age=0' }); return res.end(); }

    // ── App on a family phone ──
    // Pairing (not logged in): with a pairing code, or with the exchange code from Google plus the PKCE verifier
    if (p === '/api/app/koppel' && req.method === 'POST') {
      const ip = klantIp(req);
      let invoer = {};
      try { invoer = JSON.parse((await leesBody(req, 4000)).toString() || '{}'); } catch { return stuur(res, 400, { fout: 'ongeldig verzoek' }); }
      const platform = String(invoer.platform || '');
      if (!PLATFORMS.has(platform)) return stuur(res, 400, { fout: 'onbekend platform' });
      if (venster(koppelFouten, 10 * 60e3).n >= 30 || teVeelPogingen(ip, koppelPogingen)) {
        return stuur(res, 429, { fout: 'Te veel pogingen. Probeer het over 10 minuten opnieuw.' });
      }
      let door = null, scherm = null;
      if (invoer.google) {
        const w = wisselcodes.get(sha256(invoer.google));
        wisselcodes.delete(sha256(invoer.google));  // once, also when the verifier is wrong
        const uitdaging = crypto.createHash('sha256').update(String(invoer.verifier || '')).digest('base64url');
        if (w && w.verloopt > Date.now() && gelijk(uitdaging, w.uitdaging)) door = `google:${w.email}`;
      } else if (gebruikKoppelcode(invoer.code, tekstVeld(invoer.naam, 40))) door = 'koppelcode';
      else if (reviewCodeKlopt(invoer.code)) door = 'review';
      else if ((scherm = schermVanCode(invoer.code))) {
        // A new screen's code: whoever sets it up first becomes the owner. Once there is one, a new screen
        // is added from the owner's app (POST /api/beheer/scherm/koppelen), never with only the code.
        if (heeftEigenaar()) return stuur(res, 403, { fout: 'Dit scherm kan alleen de eigenaar toevoegen, vanuit de app.' });
        door = 'eigenaar';
      }
      if (!door) {
        if (venster(koppelFouten, 10 * 60e3).n++ === 29) log('Telefoon koppelen: te veel foute pogingen, 10 minuten op slot');
        await new Promise((r) => setTimeout(r, 1000)); return stuur(res, 401, { fout: 'Deze code klopt niet of is verlopen.' });
      }
      koppelPogingen.delete(ip);
      const naam = tekstVeld(invoer.naam, 40) || (door.startsWith('google:') ? door.slice(7).split('@')[0] : 'Telefoon');
      if (scherm) {
        const nieuw = nieuwApparaat(naam, platform, door, true);
        koppelScherm(scherm, tekstVeld(invoer.naam, 40), nieuw.apparaat.id, false);  // ready once the app's setup is done
        return stuur(res, 200, { ...nieuw, nieuwScherm: true });
      }
      return stuur(res, 200, nieuwApparaat(naam, platform, door));
    }
    // The app's key (Bearer dwa_...): its own routes, and the admin API except the VNC password and publishing updates
    const apparaat = appApparaat(req);
    if (p.startsWith('/api/app/')) {
      if (!apparaat) return stuur(res, 401, { fout: 'niet ingelogd' });
      if (p === '/api/app/ik' && req.method === 'GET') return stuur(res, 200, { apparaat: apparaatVoorApp(apparaat) });
      if (p === '/api/app/uitloggen' && req.method === 'POST') {
        staat.apparaten = staat.apparaten.filter((a) => a !== apparaat);
        sluitLive(apparaat.id);
        bewaar(); log(`Telefoon uitgelogd: ${apparaat.naam}`);
        return stuur(res, 200, { ok: true });
      }
      // The app asks for the name after pairing (first-run steps)
      if (p === '/api/app/naam' && req.method === 'POST') {
        let invoer = {};
        try { invoer = JSON.parse((await leesBody(req, 2000)).toString() || '{}'); } catch { return stuur(res, 400, { fout: 'Vul een naam in.' }); }
        const naam = tekstVeld(typeof invoer.naam === 'string' ? invoer.naam : '', 40);
        if (!naam) return stuur(res, 400, { fout: 'Vul een naam in.' });
        apparaat.naam = naam;
        bewaar(); log(`Telefoon heet nu ${naam}`);
        return stuur(res, 200, { ok: true, apparaat: apparaatVoorApp(apparaat) });
      }
      if (p === '/api/app/push' && req.method === 'POST') {
        const { token, meldingen } = JSON.parse((await leesBody(req, 4000)).toString() || '{}');
        if (token !== null && !/^Expo(nent)?PushToken\[[A-Za-z0-9_-]+\]$/.test(String(token))) return stuur(res, 400, { fout: 'ongeldig pushtoken' });
        apparaat.push = token;
        if (meldingen && typeof meldingen === 'object') {
          for (const s of MELDINGSOORTEN) if (typeof meldingen[s] === 'boolean') apparaat.meldingen[s] = meldingen[s];
        }
        bewaar();
        return stuur(res, 200, { ok: true, meldingen: meldingenVan(apparaat) });
      }
      return stuur(res, 404, { fout: 'onbekend' });
    }
    const appMag = !!apparaat && p.startsWith('/api/beheer/');
    if (appMag && (p === '/api/beheer/vnc' || (req.method === 'POST' && p.startsWith('/api/beheer/update/')))) {
      return stuur(res, 403, { fout: 'Dit kan niet vanuit de app.' });
    }

    const publiceert = CFG.updateToken.length >= 24 &&
      gelijk((req.headers.authorization || '').replace(/^Bearer\s+/i, ''), CFG.updateToken) &&
      (p.startsWith('/api/beheer/update') || p === '/api/beheer/status' || p === '/api/beheer/batterij' ||
       (p === '/api/beheer/fotos' && req.method === 'POST'));  // add photos (e.g. test photos), never read or remove
    if (!sessieGeldig(req) && !publiceert && !appMag) {
      if (p.startsWith('/api/')) return stuur(res, 401, { fout: 'niet ingelogd' });
      return statisch(res, PUBLIEK, 'login.html');
    }

    // ── Beheer (alleen ingelogd) ──
    if (p === '/' || p === '/index.html') return statisch(res, PUBLIEK, 'beheer.html');
    if (p === '/api/beheer/batterij') return stuur(res, 200, batterijLog);
    if (p === '/api/beheer/status') {
      return stuur(res, 200, {
        laatsteHartslag: staat.laatsteHartslag,
        online: Date.now() - staat.laatsteHartslag < CFG.offlineMinuten * 60e3,
        offlineMinuten: CFG.offlineMinuten,
        tablet: staat.tablet,
        opdrachtenWachtend: staat.opdrachten,
        screenshotTijd: staat.screenshotTijd,
        vncKlaar: !!tabletVnc,
        lijst: { ...staat.lijst, online: Date.now() - (staat.lijst.laatst || 0) < 3 * 60e3,
          paginaOnline: Date.now() - (staat.lijst.hartslag || 0) < PAGINA_STIL, live: live.kijkers.size > 0,
          beeldTijd: live.beeldTijd, wachtend: staat.lijstOpdrachten.length },
        agenda: { aantal: agenda.items.length, bijgewerkt: agenda.bijgewerkt, fout: agenda.fout, bron: agenda.bron || null },
        email: !!(CFG.resendKey && CFG.meldingAan),
        profiel: { naam: profielNu().naam, versie: profielNu().versie },
        thema: staat.thema || null,
        laatsteBericht: staat.laatsteBericht || null,
        antwoord: staat.antwoord || null,
        log: staat.log.slice(0, 30),
      });
    }
    // Oma's profile (name and picture)
    if (p === '/api/beheer/profiel' && req.method === 'GET') return stuur(res, 200, profielNu());
    if (p === '/api/beheer/profiel' && req.method === 'POST') {
      try { return stuur(res, 200, bewaarProfiel(await leesBody(req, 5 * 1024 * 1024))); }
      catch (e) { return stuur(res, 400, { fout: e.message === 'te groot' ? 'de foto is te groot (max. 3 MB)' : e.message }); }
    }
    if (p === '/api/beheer/profiel.jpg' && req.method === 'GET') return stuurProfielFoto(res);
    // Another screen in the same home: only the owner's app, with the code that screen shows
    if (p === '/api/beheer/scherm/koppelen' && req.method === 'POST') {
      if (!apparaat || !apparaat.eigenaar) return stuur(res, 403, { fout: 'Alleen de eigenaar kan een scherm toevoegen.' });
      const { code } = JSON.parse((await leesBody(req, 2000)).toString() || '{}');
      const scherm = schermVanCode(code);
      if (!scherm) { await new Promise((r) => setTimeout(r, 1000)); return stuur(res, 404, { fout: 'Deze code klopt niet of is verlopen.' }); }
      koppelScherm(scherm, apparaat.naam, apparaat.id, true);
      return stuur(res, 200, { ok: true });
    }
    // The app finished its setup steps: the screens this phone set up leave the onboarding and start Dagwijzer
    if (p === '/api/beheer/scherm/klaar' && req.method === 'POST') {
      if (!apparaat) return stuur(res, 403, { fout: 'Alleen vanuit de app.' });
      const wachtend = staat.schermen.filter((s) => s.gekoppeld && s.ingesteld === 0 && s.apparaat === apparaat.id);
      for (const s of wachtend) s.ingesteld = Date.now();
      if (wachtend.length) { bewaar(); log(`Nieuw scherm klaar, ingesteld door ${apparaat.naam}`); }
      return stuur(res, 200, { ok: true, schermen: wachtend.length });
    }
    // Phones with the app: pairing codes, list, unpair
    if (p === '/api/beheer/koppelcode' && req.method === 'POST') {
      const { naam } = JSON.parse((await leesBody(req, 2000)).toString() || '{}');
      if (venster(koppelcodesGemaakt, 3600e3).n >= 20) return stuur(res, 429, { fout: 'Even genoeg koppelcodes. Probeer het over een uur opnieuw.' });
      koppelcodesGemaakt.n++;
      const voor = tekstVeld(naam, 40);
      log(`Koppelcode gemaakt${voor ? ` voor ${voor}` : ''}`);
      return stuur(res, 200, maakKoppelcode());
    }
    if (p === '/api/beheer/apparaten' && req.method === 'GET') {
      return stuur(res, 200, { apparaten: staat.apparaten.map((a) => ({ id: a.id, naam: a.naam, platform: a.platform, gemaakt: a.gemaakt,
        laatst: a.laatst, door: a.door, eigenaar: !!a.eigenaar, push: !!a.push, ikzelf: a === apparaat })) });
    }
    if (p === '/api/beheer/apparaten/weg' && req.method === 'POST') {
      const { id } = JSON.parse((await leesBody(req, 2000)).toString() || '{}');
      const a = staat.apparaten.find((x) => x.id === id);
      if (!a) return stuur(res, 404, { fout: 'onbekende telefoon' });
      staat.apparaten = staat.apparaten.filter((x) => x !== a);
      sluitLive(a.id);
      bewaar(); log(`Telefoon ontkoppeld: ${a.naam}`);
      return stuur(res, 200, { ok: true });
    }
    if (p === '/api/beheer/opdracht' && req.method === 'POST') {
      const { type, waarde } = JSON.parse((await leesBody(req, 20000)).toString());
      if (!OPDRACHTEN.has(type)) return stuur(res, 400, { fout: 'onbekende opdracht' });
      const tijd = Date.now();
      staat.opdrachten.push({ type, waarde: waarde ?? null, tijd });
      // Messages and the theme also go to the photo frame (it maps the theme to its own colour themes)
      if (type === 'bericht' || type === 'bericht-weg' || type === 'thema') staat.lijstOpdrachten.push({ type, waarde: waarde ?? null, tijd });
      if (type === 'bericht') staat.laatsteBericht = { ...waarde, id: String(tijd), tijd };
      if (type === 'bericht-weg') staat.laatsteBericht = null;
      // Remember the chosen colour theme, so the app can show which one is on the photo frame
      if (type === 'thema' && typeof waarde === 'string') staat.thema = waarde.slice(0, 30);
      gewijzigd('opdrachten', ...(type === 'bericht' || type === 'bericht-weg' ? ['bericht'] : []), ...(type === 'thema' ? ['thema'] : []));
      const kort = waarde == null ? '' : typeof waarde === 'object' ? (waarde.tekst || JSON.stringify(waarde)) : String(waarde);
      log(`Opdracht klaargezet: ${type}${kort ? ` (${kort.slice(0, 40)})` : ''}`);
      return stuur(res, 200, { ok: true });
    }
    if (p === '/api/beheer/fotos' && req.method === 'GET') return stuur(res, 200, { fotos: fotoLijst(), familieToken: staat.familieToken, max: MAX_FOTOS });
    if (p === '/api/beheer/fotos' && req.method === 'POST') {
      try { return stuur(res, 200, { ok: true, foto: bewaarFoto(await leesBody(req, 4 * 1024 * 1024), 'beheer') }); }
      catch (e) { return stuur(res, 400, { fout: e.message }); }
    }
    if (p.startsWith('/api/beheer/foto/') && req.method === 'GET') return stuurFoto(res, path.basename(p, '.jpg'));
    if (p === '/api/beheer/fotos/weg' && req.method === 'POST') {
      const { id } = JSON.parse((await leesBody(req, 2000)).toString() || '{}');
      if (!verwijderFoto(String(id || ''), 'beheer')) return stuur(res, 404, { fout: 'geen foto' });
      return stuur(res, 200, { ok: true });
    }
    if (p === '/api/beheer/familielink/nieuw' && req.method === 'POST') {
      staat.familieToken = crypto.randomBytes(24).toString('base64url');
      bewaar(); log('Nieuwe familielink gemaakt (de oude werkt niet meer)');
      return stuur(res, 200, { familieToken: staat.familieToken });
    }
    if (p === '/api/beheer/ritme' && req.method === 'GET') {
      return stuur(res, 200, { ritme: staat.ritme || STANDAARD_RITME, dagdelen: staat.dagdelen || STANDAARD_DAGDELEN, standaard: !staat.ritme });
    }
    if (p === '/api/beheer/ritme' && req.method === 'POST') {
      const invoer = JSON.parse((await leesBody(req, 50000)).toString() || '{}');
      try {
        if (invoer.standaard) { staat.ritme = null; staat.dagdelen = null; }
        else { staat.ritme = controleerRitme(invoer.ritme); staat.dagdelen = controleerDagdelen(invoer.dagdelen || {}); }
      } catch (e) { return stuur(res, 400, { fout: e.message }); }
      staat.opdrachten.push({ type: 'ritme', waarde: null, tijd: Date.now() });  // the screen fetches it at once
      naarLijst('ritme');
      bewaar(); gewijzigd('ritme', 'opdrachten');
      log(invoer.standaard ? 'Dagritme terug naar het standaardritme' : `Dagritme opgeslagen (${staat.ritme.length} momenten)`);
      return stuur(res, 200, { ok: true });
    }
    // Commands for the photo frame (only these; it picks them up with its next heartbeat, within a minute)
    if (p === '/api/beheer/lijst/opdracht' && req.method === 'POST') {
      const { type, waarde } = JSON.parse((await leesBody(req, 2000)).toString() || '{}');
      if (!['herladen', 'update', 'instellingen'].includes(type)) return stuur(res, 400, { fout: 'onbekende opdracht' });
      // Open Android's settings on the frame (the app keeps the lock open 10 minutes): all of them, or wifi
      if (type === 'instellingen' && !['alles', 'wifi'].includes(waarde)) return stuur(res, 400, { fout: 'onbekende instellingen' });
      naarLijst(type, type === 'instellingen' ? waarde : null);
      bewaar(); gewijzigd('opdrachten'); log(`Fotolijst: opdracht klaargezet (${type}${type === 'instellingen' ? `: ${waarde}` : ''})`);
      return stuur(res, 200, { ok: true });
    }
    if (p === '/api/beheer/screenshot') {
      if (!fs.existsSync(SCREENSHOT)) return stuur(res, 404, { fout: 'nog geen screenshot' });
      res.writeHead(200, { 'Content-Type': 'image/png', 'Cache-Control': 'no-store' });
      return fs.createReadStream(SCREENSHOT).pipe(res);
    }
    if (p === '/api/beheer/agenda') return stuur(res, 200, agendaVoorApp());
    // Put a hidden appointment back on the screens
    if (p === '/api/beheer/agenda/terug' && req.method === 'POST') {
      const { id } = JSON.parse((await leesBody(req, 2000)).toString() || '{}');
      return zetAfspraakTerug(String(id || '')) ? stuur(res, 200, agendaVoorApp()) : stuur(res, 404, { fout: 'niet verstopt' });
    }
    if (p === '/api/beheer/google' && req.method === 'GET') {
      if (!google) return stuur(res, 200, { mogelijk: GOOGLE_AAN, gekoppeld: false });
      let lijst = [];
      try { lijst = ((await googleApi('/users/me/calendarList?minAccessRole=reader')).items || []).map((c) => ({ id: c.id, naam: c.summaryOverride || c.summary, hoofd: !!c.primary })); }
      catch (e) { return stuur(res, 200, { mogelijk: GOOGLE_AAN, gekoppeld: true, email: google.email, agendas: google.agendas, lijst: [], fout: e.message }); }
      return stuur(res, 200, { mogelijk: GOOGLE_AAN, gekoppeld: true, email: google.email, agendas: google.agendas, lijst });
    }
    if (p === '/api/beheer/google/agendas' && req.method === 'POST' && google) {
      const { ids } = JSON.parse((await leesBody(req, 20000)).toString());
      google.agendas = Array.isArray(ids) && ids.length ? ids.map(String).slice(0, 20) : ['primary'];
      bewaarGoogle(); await haalAgenda(); houdKanalenBij();
      return stuur(res, 200, { ok: true, aantal: agenda.items.length });
    }
    if (p === '/api/beheer/google/ontkoppel' && req.method === 'POST') {
      await stopKanalen();
      if (google && google.refresh_token) fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(google.refresh_token)}`, { method: 'POST' }).catch(() => {});
      log(`Google Agenda ontkoppeld${google ? `: ${google.email}` : ''}`);
      google = null; bewaarGoogle(); await haalAgenda();
      return stuur(res, 200, { ok: true });
    }
    // VNC-wachtwoord voor "scherm live overnemen", zodat je het niet steeds hoeft in te typen
    if (p === '/api/beheer/vnc') return stuur(res, 200, { wachtwoord: CFG.vncWachtwoord });
    if (p === '/api/beheer/update' && req.method === 'GET') return stuur(res, 200, updateInfo(kanaalVan(url)));
    if ((p === '/api/beheer/update/www' || p === '/api/beheer/update/apk') && req.method === 'POST') {
      try { return stuur(res, 200, await bewaarUpdate(req, p.endsWith('www') ? 'www' : 'apk', kanaalVan(url))); }
      catch (e) { return stuur(res, 400, { fout: e.message }); }
    }
    if (p === '/api/beheer/agenda/vernieuw' && req.method === 'POST') { await haalAgenda(); return stuur(res, 200, agendaVoorApp()); }
    return statisch(res, PUBLIEK, p.slice(1));
  } catch (e) {
    console.error(e);
    return stuur(res, 500, { fout: 'serverfout' });
  }
});

server.on('upgrade', (req, sock, head) => {
  const pad = new URL(req.url, 'http://x').pathname;
  // The live stream: screens and phones; who it is comes from the header or the first message
  if (pad === '/stroom') {
    const wie = rolVan(bearer(req));
    if (!wie && stroomWachtend >= 20) { sock.destroy(); return; }
    return stroomWss.handleUpgrade(req, sock, head, (ws) => stroomWss.emit('connection', ws, req, wie));
  }
  // Live viewing of the photo frame also takes the app's key (Authorization: Bearer dwa_...); remote control of the tablet does not
  const sessie = sessieGeldig(req);
  const apparaat = !sessie && pad === '/live' ? appApparaat(req) : null;
  const mag = sessie || !!apparaat;
  if (pad === '/live' && !mag) log('Fotolijst live: verbinding geweigerd (niet ingelogd)');
  if (!mag || (pad !== '/vnc' && pad !== '/live')) { sock.destroy(); return; }
  const doel = pad === '/live' ? liveWss : wss;
  doel.handleUpgrade(req, sock, head, (ws) => {
    if (apparaat) ws.apparaatId = apparaat.id;
    doel.emit('connection', ws, req);
  });
});

server.listen(CFG.poort, () => console.log(`Dagwijzer-hub op poort ${CFG.poort}`));
