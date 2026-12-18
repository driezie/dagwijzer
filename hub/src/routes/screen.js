// /api/tablet/*: the screens (old tablet, photo frames, test frame). The key decides the household;
// a screen only ever reaches its own household and its own command queue.
import { config } from '../config.js';
import { bearer, clientIp, publicAddress, readBody, readJson, sendJson, sha256, textField } from '../http.js';
import { screensSignedUp, windowOf, pairingCodesMade } from '../limits.js';
import { screenOf } from '../auth.js';
import { FILES, MAIN_FRAME_ID } from '../households/household.js';
import { findScreen } from '../households/registry.js';
import { findPendingScreen, isCodeShape, linkedScreenStatus, makePairingCode, makeScreenCode, normalizeCode, pairingCodeStatus,
  screenCodeOpen, signUpScreen } from '../features/pairing.js';
import { answerRequest, screenStopsWaiting, screenWaits } from '../features/nearby.js';
import { checkPage, frameName, frameSeen, frameSleeps, frameStatus, noteBattery, reportStatus, takeFrameCommands, wireSource } from '../features/screens.js';
import { photoList, removePhoto, sendPhoto } from '../features/photos.js';
import { birthdaysForScreens, sendBirthdayPhoto } from '../features/birthdays.js';
import { profileView, sendProfilePhoto } from '../features/profile.js';
import { calendarForScreens, hideAppointment } from '../features/calendar.js';
import { handleAnswer, handleMessageStatus } from '../features/messages.js';
import { CHANNELS, sendUpdateFile, updateInfo } from '../features/updates.js';
import { frameSendsPicture, frameWaitsForLive, watchTextFor } from '../realtime/live.js';
import fs from 'node:fs';
import path from 'node:path';

// Taps logged per household this hour (POST /api/tablet/bediening)
const tapsLogged = new Map();

const MAX_WAITERS = 20;  // long polls per household

export async function screenRoutes(req, res, url) {
  const p = url.pathname, method = req.method;
  const reply = (status, data) => { sendJson(res, status, data); return true; };

  // The screens load their page locally (kiosk app), so these routes are open to every origin
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  if (method === 'OPTIONS') { res.writeHead(204); res.end(); return true; }

  // ── A new screen signs itself up: it gets its own key, which works once a phone has set the screen up ──
  if (p === '/api/tablet/aanmelden' && method === 'POST') {
    if (!config.newScreensAllowed) return reply(403, { fout: 'Nieuwe schermen aanmelden staat uit.' });
    if (windowOf(screensSignedUp, 3600e3).n >= 10) return reply(429, { fout: 'Even te veel nieuwe schermen. Probeer het over een uur opnieuw.' });
    screensSignedUp.n++;
    const info = await readJson(req, 2000);
    console.log(new Date().toISOString(), 'Nieuw scherm meldt zich aan');
    return reply(200, { sleutel: signUpScreen(textField(info.model, 60)) });
  }
  // The new screen: a code with QR to show (POST), whether a phone used it or asks nearby (GET status),
  // and its answer to a phone nearby, a tap on Ja or Nee (POST antwoord)
  if (p === '/api/tablet/aanmelden/code' || p === '/api/tablet/aanmelden/status' || p === '/api/tablet/aanmelden/antwoord') {
    const linked = findScreen(bearer(req));
    if (linked) return reply(200, linkedScreenStatus(linked.household, linked.screen));
    // With sign-up off, a screen nobody set up counts as unknown: it gets no code (the page signs up again and waits)
    const pending = config.newScreensAllowed ? findPendingScreen(bearer(req)) : null;
    if (!pending) return reply(401, { fout: 'onbekend scherm' });
    if (p.endsWith('/status')) {
      const near = screenWaits(`nieuw:${pending.id}`, clientIp(req), { kind: 'nieuw', pendingId: pending.id, model: pending.model || '', local: url.searchParams.get('lokaal') });
      return reply(200, { gekoppeld: false, verlopen: !screenCodeOpen(pending), ...near });
    }
    if (p.endsWith('/antwoord')) {
      if (method !== 'POST') return reply(405, { fout: 'alleen POST' });
      const a = await readJson(req, 1000);
      return reply(answerRequest(`nieuw:${pending.id}`, String(a.verzoek || ''), a.ja === true) ? 200 : 404, { ok: true });
    }
    if (method !== 'POST') return reply(405, { fout: 'alleen POST' });
    const c = makeScreenCode(pending);
    return reply(200, { gekoppeld: false, code: c.code, verloopt: c.verloopt, link: `${publicAddress(req)}/k/${c.bare}` });
  }

  const who = screenOf(req);
  if (!who) return reply(401, { fout: 'onbekend scherm' });
  const h = who.household, role = who.role;

  // ── Every screen ──
  if (p === '/api/tablet/fotos' && method === 'GET') return reply(200, { fotos: photoList(h) });
  if (p.startsWith('/api/tablet/foto/') && method === 'GET') { sendPhoto(h, res, path.basename(p, '.jpg')); return true; }
  if (p === '/api/tablet/profiel' && method === 'GET') return reply(200, profileView(h));
  if (p === '/api/tablet/profiel.jpg' && method === 'GET') { sendProfilePhoto(h, res); return true; }
  // An own photo per birthday, chosen in the app (features/birthdays.js)
  if (p === '/api/tablet/verjaardagen' && method === 'GET') return reply(200, birthdaysForScreens(h));
  if (p.startsWith('/api/tablet/verjaardag/') && method === 'GET') { sendBirthdayPhoto(h, res, path.basename(p, '.jpg')); return true; }
  // Wait for a change (long poll): answers at once when there is a newer version than ?sinds=,
  // otherwise after at most 25 seconds with the same version. The screen then fetches only what changed.
  if (p === '/api/tablet/wacht' && method === 'GET') {
    if (role === 'frame') frameSeen(h, who.screenId);
    const since = Number(url.searchParams.get('sinds')) || 0;
    if (h.changes.version > since || h.waiters.size >= MAX_WAITERS) return reply(200, h.changeSnapshot());
    const w = { res, timer: null };
    w.timer = setTimeout(() => { h.waiters.delete(w); sendJson(res, 200, h.changeSnapshot()); }, 25000);
    h.waiters.add(w);
    res.on('close', () => { clearTimeout(w.timer); h.waiters.delete(w); });
    return true;
  }

  // ── The test frame: reads like a frame, but never changes anything. No status, no commands, no removing
  // photos, no pairing, no live view. Its page comes from the frames' channel; its app from its own channel. ──
  if (role === 'testFrame') {
    if (p === '/api/tablet/hartslag' && method === 'POST') { await readBody(req, 20000); return reply(200, { opdrachten: [], serverTijd: Date.now() }); }
    if (p === '/api/tablet/agenda' && method === 'GET') return reply(200, calendarForScreens(h));
    if (p === '/api/tablet/update' && method === 'GET') return reply(200, { kanaal: 'testlijst', www: updateInfo('lijst').www, apk: updateInfo('testlijst').apk });
    if (p === '/api/tablet/update/www.zip' && method === 'GET') { sendUpdateFile(res, CHANNELS.lijst, 'www.zip'); return true; }
    if (p === '/api/tablet/update/kiosk.apk' && method === 'GET') { sendUpdateFile(res, CHANNELS.testlijst, 'kiosk.apk'); return true; }
    if (p === '/api/tablet/live/wacht' && method === 'GET') return reply(200, { live: false });
    if (p === '/api/tablet/live/fout' && method === 'POST') { await readBody(req, 4000); return reply(200, { ok: true }); }
    if (p === '/api/tablet/agenda/verstop') return reply(403, { fout: 'Op de testlijst kan dit niet. Verstoppen kan op de fotolijst zelf.' });
    return reply(403, { fout: 'Dit is de testlijst: die mag hier niets veranderen.' });
  }

  // ── Tablet and frames ──
  // What the person does on the screen (a tab, a day, a week, the profile), as a line in the log for the family.
  // Only what was tapped, never what a message or photo says. At most 600 lines an hour per household.
  if (p === '/api/tablet/bediening' && method === 'POST') {
    const text = textField((await readJson(req, 2000)).tekst, 120);
    const now = Date.now(), c = tapsLogged.get(h.id) || { n: 0, since: now };
    if (now - c.since > 3600e3) { c.n = 0; c.since = now; }
    tapsLogged.set(h.id, c);
    if (!text || c.n >= 600) return reply(200, { ok: false });
    c.n++;
    if (role === 'frame' && !text.startsWith('Vanzelf ')) frameStatus(h, who.screenId).sleepUntil = 0;  // someone is using it: awake
    h.log(`Bediening op ${role === 'frame' ? frameName(h, who.screenId) : 'het scherm'}: ${text}`);
    return reply(200, { ok: true });
  }
  // A frame removes a photo: hold it 2 seconds in the slideshow and confirm
  if (p === '/api/tablet/foto/weg' && method === 'POST') {
    const { id } = await readJson(req, 2000);
    return removePhoto(h, String(id || ''), 'fotolijst') ? reply(200, { ok: true }) : reply(404, { fout: 'geen foto' });
  }
  // Hide an appointment on the screens (held on a frame)
  if (p === '/api/tablet/agenda/verstop' && method === 'POST') {
    const { id } = await readJson(req, 2000);
    return hideAppointment(h, String(id || ''), wireSource(role)) ? reply(200, { ok: true }) : reply(404, { fout: 'geen afspraak' });
  }
  if (p === '/api/tablet/agenda' && method === 'GET') return reply(200, calendarForScreens(h));

  if (role === 'frame') return frameRoutes(req, res, url, h, who.screenId, reply);
  return tabletRoutes(req, res, url, h, reply);
}

async function frameRoutes(req, res, url, h, screenId, reply) {
  const p = url.pathname, method = req.method;
  if (p === '/api/tablet/hartslag' && method === 'POST') {
    // Status for the app (online, version), and the commands waiting for this frame.
    // 'heartbeat' proves the page itself runs; 'lastSeen' is also set by long polls and the stream.
    const info = await readJson(req, 20000);
    const page = textField(info.pagina, 60);
    checkPage(h, 'frame', page);
    const s = frameStatus(h, screenId);
    Object.assign(s, { appVersion: textField(info.versie, 60), now: textField(info.nu, 60), page, heartbeat: Date.now() });
    if (s.pageSilentReported) { s.pageSilentReported = false; h.log(`${frameName(h, screenId)}: pagina meldt zich weer`); }
    frameSeen(h, screenId);
    handleAnswer(h, info.antwoord, 'fotolijst');  // the person can answer a message on the frame too
    handleMessageStatus(h, info, 'fotolijst');
    const commands = takeFrameCommands(h, screenId);
    h.save();
    // meekijken: the text for the bar on the screen while someone watches live, or null (also when the stream is down)
    return reply(200, { opdrachten: commands, serverTijd: Date.now(), meekijken: watchTextFor(h, screenId) });
  }
  // The frame turns its screen off for the night until 'tot' (its own setting): the app shows that instead of
  // "not reachable", and the hub does not report it offline meanwhile. At most 14 hours ahead.
  if (p === '/api/tablet/slaap' && method === 'POST') {
    frameSleeps(h, screenId, Number((await readJson(req, 2000)).tot) || 0);
    return reply(200, { ok: true });
  }
  // Pairing a phone from the frame: it shows the code and a QR code (link to /k/<code>). The phone joins this household.
  if (p === '/api/tablet/koppelcode' && method === 'POST') {
    if (windowOf(pairingCodesMade, 3600e3).n >= 20) return reply(429, { fout: 'Even genoeg koppelcodes. Probeer het over een uur opnieuw.' });
    pairingCodesMade.n++;
    const c = makePairingCode(h, screenId);
    h.log('Koppelcode getoond op de fotolijst');
    return reply(200, { ...c, link: `${publicAddress(req)}/k/${normalizeCode(c.code)}` });
  }
  // Whether the code was used, and (while it is open) whether a phone nearby looks or asks to pair
  if (p === '/api/tablet/koppelcode/status' && method === 'GET') {
    const code = normalizeCode(url.searchParams.get('code'));
    if (!isCodeShape(code)) return reply(400, { fout: 'ongeldige code' });
    const status = pairingCodeStatus(h, code), key = `lijst:${h.id}:${screenId}`;
    if (status.gebruikt || status.verlopen) { screenStopsWaiting(key); return reply(200, { ...status, telefoon: false, verzoek: null }); }
    const screen = h.state.screens.find((s) => s.id === screenId);
    return reply(200, { ...status, ...screenWaits(key, clientIp(req), { kind: 'lijst', h, screenId, codeHash: sha256(code), model: (screen && screen.model) || '', local: url.searchParams.get('lokaal') }) });
  }
  if (p === '/api/tablet/koppel/antwoord' && method === 'POST') {
    const a = await readJson(req, 1000);
    return reply(answerRequest(`lijst:${h.id}:${screenId}`, String(a.verzoek || ''), a.ja === true) ? 200 : 404, { ok: true });
  }
  if (p === '/api/tablet/live/wacht' && method === 'GET') { frameWaitsForLive(h, screenId, res); return true; }
  // The frame reports what went wrong with live viewing, so it shows in the app and in the log
  if (p === '/api/tablet/live/fout' && method === 'POST') {
    const error = textField((await readBody(req, 4000)).toString(), 200);
    const s = frameStatus(h, screenId);
    if (error !== s.liveError) h.log(`${frameName(h, screenId)} live: ${error}`);
    s.liveError = error; s.liveErrorTime = Date.now(); h.save();
    return reply(200, { ok: true });
  }
  if (p === '/api/tablet/live/beeld' && method === 'POST') { frameSendsPicture(h, screenId, res, await readBody(req, 2 * 1024 * 1024)); return true; }
  // Oma's built-in frame gets channel "lijst"; a screen set up from the app gets "nieuw", never oma's kiosk.apk
  const channel = screenId === MAIN_FRAME_ID ? 'lijst' : 'nieuw';
  if (p === '/api/tablet/update' && method === 'GET') return reply(200, updateInfo(channel));
  if ((p === '/api/tablet/update/www.zip' || p === '/api/tablet/update/kiosk.apk') && method === 'GET') { sendUpdateFile(res, CHANNELS[channel], p); return true; }
  return reply(404, { fout: 'onbekend' });
}

async function tabletRoutes(req, res, url, h, reply) {
  const p = url.pathname, method = req.method, t = h.state.tablet;
  if (p === '/api/tablet/hartslag' && method === 'POST') {
    const info = await readJson(req);
    const wasOffline = t.offlineReported;
    t.lastHeartbeat = Date.now();
    checkPage(h, 'tablet', textField(info.pagina, 60));
    t.info = { ...info, hartslag: t.lastHeartbeat, ip: req.headers['x-forwarded-for'] || clientIp(req) };
    noteBattery(h, info);
    handleAnswer(h, info.antwoord, 'scherm');
    handleMessageStatus(h, info, 'scherm');
    if (wasOffline) { t.offlineReported = false; h.log('Scherm weer online'); }
    reportStatus(h);
    const commands = t.queue; t.queue = [];
    h.save();
    return reply(200, { opdrachten: commands, serverTijd: Date.now() });
  }
  if (p === '/api/tablet/screenshot' && method === 'POST') {
    const { png } = await readJson(req);
    const data = Buffer.from(String(png).replace(/^data:image\/png;base64,/, ''), 'base64');
    if (data.subarray(1, 4).toString() !== 'PNG') return reply(400, { fout: 'geen png' });
    fs.writeFileSync(h.file(FILES.screenshot), data);
    t.screenshotTime = Date.now(); h.save();
    return reply(200, { ok: true });
  }
  if (p === '/api/tablet/update' && method === 'GET') return reply(200, updateInfo());
  if ((p === '/api/tablet/update/www.zip' || p === '/api/tablet/update/kiosk.apk') && method === 'GET') { sendUpdateFile(res, CHANNELS.tablet, p); return true; }
  return reply(404, { fout: 'onbekend' });
}
