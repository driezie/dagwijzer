// /api/beheer/*: managing one household. Used by the app (phone key → its household) and by the admin page
// (session → the main household). Only the admin page may use VNC, publish updates and see the household list.
import fs from 'node:fs';
import path from 'node:path';
import { config, googleEnabled, googleUrls } from '../config.js';
import { randomKey, readBody, readJson, sendFile, sendJson, sleep, textField } from '../http.js';
import { pairingCodesMade, windowOf } from '../limits.js';
import { FILES, LOG_MAX, Part } from '../households/household.js';
import { allHouseholds } from '../households/registry.js';
import { linkScreen, makePairingCode, pendingScreenByCode } from '../features/pairing.js';
import { phoneForList, removePhone } from '../features/phones.js';
import { frameIds, frameStatusForAdmin, queueForFrames, queueForTablet, reportStatus, statusForApp } from '../features/screens.js';
import { addPhoto, MAX_PHOTOS, photoList, removePhoto, sendPhoto } from '../features/photos.js';
import { birthdaysForApp, removeBirthdayPhoto, sendBirthdayPhoto, setBirthdayPhoto } from '../features/birthdays.js';
import { profileView, sendProfilePhoto, updateProfile } from '../features/profile.js';
import { DEFAULT_DAY_PARTS, DEFAULT_RHYTHM, validateDayParts, validateRhythm } from '../features/rhythm.js';
import { answerForAdmin, cleanMessage, clearMessage, messageForAdmin, sendMessageToApps, setMessage } from '../features/messages.js';
import { addAppointment, calendarForApp, canWrite, googleApi, hideAppointment, keepChannels, refreshCalendar, removeAppointment, stopChannels, unhideAppointment } from '../features/calendar.js';
import { channelOf, publishUpdate, updateInfo } from '../features/updates.js';
import { closePhoneConnections } from '../realtime/live.js';
import { vncReady } from '../realtime/vnc.js';
import { appReturnAllowed, makeGoogleLinkTicket } from './auth.js';
import { Notification, push } from '../notify.js';

// Commands for the old tablet; messages and the theme also go to the frames
const TABLET_COMMANDS = new Set(['herladen', 'bericht', 'bericht-weg', 'volume', 'testtijd', 'thema', 'geluid', 'instellingen', 'screenshot', 'helderheid', 'scherm-delen', 'onderhoud', 'kiosk-opheffen', 'update']);
const FRAME_COMMANDS = new Set(['herladen', 'update', 'instellingen', 'nacht', 'glas']);

// access: { household, phone (or null), session (admin page), publisher (UPDATE_TOKEN) }
export async function adminRoutes(req, res, url, access) {
  const p = url.pathname, method = req.method;
  const { household: h, phone, session } = access;
  const reply = (status, data) => { sendJson(res, status, data); return true; };
  const body = (max = 2000) => readJson(req, max);

  if (p === '/api/beheer/batterij') return reply(200, h.batteryLog);
  if (p === '/api/beheer/status') return reply(200, statusView(h));
  // The whole log for the app's Logboek, newest first; ?aantal= how many lines (more loads more)
  if (p === '/api/beheer/logboek' && method === 'GET') {
    const n = Math.min(LOG_MAX, Math.max(1, Number(url.searchParams.get('aantal')) || 300));
    return reply(200, { log: h.state.log.slice(0, n).map((r) => ({ tijd: r.time, tekst: r.text })), totaal: h.state.log.length });
  }

  // ── Profile ──
  if (p === '/api/beheer/profiel' && method === 'GET') return reply(200, profileView(h));
  if (p === '/api/beheer/profiel' && method === 'POST') {
    try { return reply(200, updateProfile(h, await readBody(req, 5 * 1024 * 1024))); }
    catch (e) { return reply(400, { fout: e.message === 'te groot' ? 'de foto is te groot (max. 3 MB)' : e.message }); }
  }
  if (p === '/api/beheer/profiel.jpg' && method === 'GET') { sendProfilePhoto(h, res); return true; }

  // ── Screens ──
  // Another screen in the same household: only the owner's app, with the code that screen shows
  if (p === '/api/beheer/scherm/koppelen' && method === 'POST') {
    if (!phone || !phone.owner) return reply(403, { fout: 'Alleen de eigenaar kan een scherm toevoegen.' });
    const { code } = await body();
    const pending = pendingScreenByCode(code);
    if (!pending) { await sleep(1000); return reply(404, { fout: 'Deze code klopt niet of is verlopen.' }); }
    linkScreen(h, pending, phone.name, phone.id, true);
    return reply(200, { ok: true });
  }
  // The app finished its setup steps: the screens this phone set up leave the onboarding and start
  if (p === '/api/beheer/scherm/klaar' && method === 'POST') {
    if (!phone) return reply(403, { fout: 'Alleen vanuit de app.' });
    const waiting = h.state.screens.filter((s) => s.linkedAt && s.readyAt === 0 && s.phoneId === phone.id);
    for (const s of waiting) s.readyAt = Date.now();
    if (waiting.length) { h.save(); h.log(`Nieuw scherm klaar, ingesteld door ${phone.name}`); }
    return reply(200, { ok: true, schermen: waiting.length });
  }

  // Remove a screen set up from the app (its key stops working): the admin page or an owner of this household
  if (p === '/api/beheer/scherm/weg' && method === 'POST') {
    if (!session && !(phone && phone.owner)) return reply(403, { fout: 'Alleen de eigenaar kan een scherm weghalen.' });
    const { id } = await body();
    const screen = h.state.screens.find((s) => s.id === id);
    if (!screen) return reply(404, { fout: 'onbekend scherm' });
    h.state.screens = h.state.screens.filter((s) => s !== screen);
    delete h.state.screenStatus[id];
    delete h.state.screenQueues[id];
    for (const ws of h.stream) if (ws.screenId === id) ws.close(4001, 'Scherm weggehaald');
    h.save(); h.log(`Scherm weggehaald${screen.model ? ` (${screen.model})` : ''}`);
    reportStatus(h);
    return reply(200, { ok: true });
  }

  // ── Phones: pairing codes, list, owner, unpair ──
  if (p === '/api/beheer/koppelcode' && method === 'POST') {
    const { naam } = await body();
    if (windowOf(pairingCodesMade, 3600e3).n >= 20) return reply(429, { fout: 'Even genoeg koppelcodes. Probeer het over een uur opnieuw.' });
    pairingCodesMade.n++;
    const forName = textField(naam, 40);
    h.log(`Koppelcode gemaakt${forName ? ` voor ${forName}` : ''}`);
    return reply(200, makePairingCode(h));
  }
  if (p === '/api/beheer/apparaten' && method === 'GET') return reply(200, { apparaten: h.state.phones.map((x) => phoneForList(x, phone)) });
  if (p === '/api/beheer/apparaten/weg' && method === 'POST') {
    const { id } = await body();
    const target = h.state.phones.find((x) => x.id === id);
    if (!target) return reply(404, { fout: 'onbekende telefoon' });
    removePhone(h, target);
    closePhoneConnections(h, target.id);
    h.log(`Telefoon ontkoppeld: ${target.name}`);
    return reply(200, { ok: true });
  }
  // Make a phone owner (or not): the admin page, or an owner of this household
  if (p === '/api/beheer/apparaten/eigenaar' && method === 'POST') {
    if (!session && !(phone && phone.owner)) return reply(403, { fout: 'Alleen de eigenaar kan dit.' });
    const { id, eigenaar } = await body();
    const target = h.state.phones.find((x) => x.id === id);
    if (!target) return reply(404, { fout: 'onbekende telefoon' });
    if (!eigenaar && target.owner && h.state.phones.filter((x) => x.owner).length === 1 && !session) return reply(400, { fout: 'Er moet een eigenaar blijven.' });
    target.owner = !!eigenaar;
    h.save(); h.log(`${target.name} is ${target.owner ? 'nu' : 'geen'} eigenaar`);
    return reply(200, { ok: true });
  }

  // ── Commands, message, theme ──
  if (p === '/api/beheer/opdracht' && method === 'POST') {
    const { type, waarde } = await body(20000);
    if (!TABLET_COMMANDS.has(type)) return reply(400, { fout: 'onbekende opdracht' });
    const time = Date.now();
    let value = waarde ?? null;
    // A message only goes out in its known shape (van, tekst, tot, opties): text of a sane length, nothing else
    if (type === 'bericht') { try { value = cleanMessage(waarde); } catch (e) { return reply(400, { fout: e.message }); } }
    queueForTablet(h, type, value, time);
    if (type === 'bericht' || type === 'bericht-weg' || type === 'thema') queueForFrames(h, type, value, { time });
    if (type === 'bericht') setMessage(h, value, time);
    if (type === 'bericht-weg') clearMessage(h);
    // Remember the chosen colour theme, so the app can show which one is on the frame
    if (type === 'thema' && typeof value === 'string') h.state.theme = value.slice(0, 30);
    const isMessage = type === 'bericht' || type === 'bericht-weg';
    h.save();
    h.changed(Part.COMMANDS, ...(isMessage ? [Part.MESSAGE] : []), ...(type === 'thema' ? [Part.THEME] : []));
    if (isMessage) sendMessageToApps(h);
    // A new message: the other phones of the family hear it too (the phone that sent it does not)
    if (type === 'bericht' && value && typeof value === 'object' && value.tekst) {
      const from = textField(value.van, 40) || (phone && phone.name) || '';
      push(h, Notification.MESSAGE, from ? `${from} stuurde een bericht` : 'Nieuw bericht op de fotolijst', String(value.tekst).slice(0, 140), '/berichten', { except: phone ? phone.id : null });
    }
    const short = value == null ? '' : typeof value === 'object' ? (value.tekst || JSON.stringify(value)) : String(value);
    h.log(`Opdracht klaargezet: ${type}${short ? ` (${short.slice(0, 40)})` : ''}`);
    return reply(200, { ok: true });
  }
  // Commands for the frames: all of them, or one (scherm: its id)
  if (p === '/api/beheer/lijst/opdracht' && method === 'POST') {
    const { type, waarde, scherm } = await body();
    if (!FRAME_COMMANDS.has(type)) return reply(400, { fout: 'onbekende opdracht' });
    // Open Android's settings on the frame (the app keeps the lock open 10 minutes): all of them, or wifi
    if (type === 'instellingen' && !['alles', 'wifi'].includes(waarde)) return reply(400, { fout: 'onbekende instellingen' });
    // Screen off at night (0:00 until the morning) on or off: the frame's own setting, from a distance
    if (type === 'nacht' && !['aan', 'uit'].includes(waarde)) return reply(400, { fout: 'nacht is aan of uit' });
    if (scherm && !frameIds(h).includes(scherm)) return reply(404, { fout: 'onbekend scherm' });
    // Glass look on or off: a setting of the household, so it goes to every screen and the hub remembers it for the app
    if (type === 'glas') {
      if (!['aan', 'uit'].includes(waarde)) return reply(400, { fout: 'glas is aan of uit' });
      h.state.glass = waarde === 'aan';
      queueForFrames(h, 'glas', waarde);
      h.save(); h.changed(Part.COMMANDS, Part.THEME);
      h.log(`Glas op het scherm ${waarde}`);
      return reply(200, { ok: true, glas: h.state.glass });
    }
    const withValue = type === 'instellingen' || type === 'nacht';
    queueForFrames(h, type, withValue ? waarde : null, { screenId: scherm || null });
    h.save(); h.changed(Part.COMMANDS);
    h.log(`Fotolijst: opdracht klaargezet (${type}${withValue ? `: ${waarde}` : ''})`);
    return reply(200, { ok: true });
  }

  // ── Photos and the family link ──
  if (p === '/api/beheer/fotos' && method === 'GET') return reply(200, { fotos: photoList(h), familieToken: h.state.familyToken, max: MAX_PHOTOS });
  if (p === '/api/beheer/fotos' && method === 'POST') {
    try { return reply(200, { ok: true, foto: addPhoto(h, await readBody(req, 4 * 1024 * 1024), 'beheer', phone) }); }
    catch (e) { return reply(400, { fout: e.message }); }
  }
  if (p.startsWith('/api/beheer/foto/') && method === 'GET') { sendPhoto(h, res, path.basename(p, '.jpg')); return true; }
  if (p === '/api/beheer/fotos/weg' && method === 'POST') {
    const { id } = await body();
    return removePhoto(h, String(id || ''), 'beheer') ? reply(200, { ok: true }) : reply(404, { fout: 'geen foto' });
  }
  if (p === '/api/beheer/familielink/nieuw' && method === 'POST') {
    h.state.familyToken = randomKey(24);
    h.save(); h.log('Nieuwe familielink gemaakt (de oude werkt niet meer)');
    return reply(200, { familieToken: h.state.familyToken });
  }

  // ── An own photo per birthday (one per person, kept by name) ──
  if (p === '/api/beheer/verjaardagen' && method === 'GET') return reply(200, birthdaysForApp(h));
  if (p === '/api/beheer/verjaardagen/foto' && method === 'POST') {
    try { setBirthdayPhoto(h, await readBody(req, 4 * 1024 * 1024), phone ? phone.name : ''); return reply(200, birthdaysForApp(h)); }
    catch (e) { return reply(400, { fout: e.message === 'te groot' ? 'De foto is te groot.' : e.message }); }
  }
  if (p === '/api/beheer/verjaardagen/weg' && method === 'POST') {
    const { sleutel } = await body();
    return removeBirthdayPhoto(h, String(sleutel || ''), phone ? phone.name : '') ? reply(200, birthdaysForApp(h)) : reply(404, { fout: 'Deze foto is al weg.' });
  }
  if (p.startsWith('/api/beheer/verjaardag/') && method === 'GET') { sendBirthdayPhoto(h, res, path.basename(p, '.jpg')); return true; }

  // ── Daily routine ──
  if (p === '/api/beheer/ritme' && method === 'GET') {
    return reply(200, { ritme: h.state.rhythm || DEFAULT_RHYTHM, dagdelen: h.state.dayParts || DEFAULT_DAY_PARTS, standaard: !h.state.rhythm });
  }
  if (p === '/api/beheer/ritme' && method === 'POST') {
    const input = await body(50000);
    try {
      if (input.standaard) { h.state.rhythm = null; h.state.dayParts = null; }
      else { h.state.rhythm = validateRhythm(input.ritme); h.state.dayParts = validateDayParts(input.dagdelen || {}); }
    } catch (e) { return reply(400, { fout: e.message }); }
    queueForTablet(h, 'ritme');  // the screens fetch it at once
    queueForFrames(h, 'ritme');
    h.save(); h.changed(Part.RHYTHM, Part.COMMANDS);
    h.log(input.standaard ? 'Dagritme terug naar het standaardritme' : `Dagritme opgeslagen (${h.state.rhythm.length} momenten)`);
    return reply(200, { ok: true });
  }

  // ── Calendar ──
  if (p === '/api/beheer/agenda' && method === 'GET') return reply(200, calendarForApp(h));
  if (p === '/api/beheer/agenda/vernieuw' && method === 'POST') { await refreshCalendar(h); return reply(200, calendarForApp(h)); }
  // Hide an appointment on the screens from the app or the admin page (it stays in the calendar itself)
  if (p === '/api/beheer/agenda/verstop' && method === 'POST') {
    const { id } = await body();
    return hideAppointment(h, String(id || ''), phone ? phone.name : 'beheerpagina') ? reply(200, calendarForApp(h)) : reply(404, { fout: 'Deze afspraak staat niet meer in de agenda.' });
  }
  // Put a hidden appointment back on the screens
  if (p === '/api/beheer/agenda/terug' && method === 'POST') {
    const { id } = await body();
    return unhideAppointment(h, String(id || '')) ? reply(200, calendarForApp(h)) : reply(404, { fout: 'niet verstopt' });
  }
  // Add an appointment straight in Google Agenda, or remove one (one occurrence of a repeating one)
  if ((p === '/api/beheer/agenda/nieuw' || p === '/api/beheer/agenda/weg') && method === 'POST') {
    const input = await body();
    const by = phone ? phone.name : 'beheerpagina';
    try {
      if (p === '/api/beheer/agenda/weg') { await removeAppointment(h, String(input.id || ''), by); return reply(200, calendarForApp(h)); }
      const id = await addAppointment(h, input, by);
      return reply(200, { ...calendarForApp(h), id });
    } catch (e) { return reply(e.status || 502, { fout: e.status ? e.message : `Google Agenda: ${e.message}` }); }
  }
  if (p === '/api/beheer/google' && method === 'GET') {
    const g = h.google;
    if (!g) return reply(200, { mogelijk: googleEnabled, gekoppeld: false });
    try {
      const list = ((await googleApi(h, '/users/me/calendarList?minAccessRole=reader')).items || []).map((c) => ({ id: c.id, naam: c.summaryOverride || c.summary, hoofd: !!c.primary }));
      return reply(200, { mogelijk: googleEnabled, gekoppeld: true, email: g.email, agendas: g.calendarIds, lijst: list, schrijven: canWrite(h) });
    } catch (e) { return reply(200, { mogelijk: googleEnabled, gekoppeld: true, email: g.email, agendas: g.calendarIds, lijst: [], schrijven: canWrite(h), fout: e.message }); }
  }
  // The app links this household's own Google account: a one-time address to open in the browser
  if (p === '/api/beheer/google/koppel' && method === 'POST') {
    if (!googleEnabled) return reply(503, { fout: 'Google is niet ingesteld op deze server' });
    const { terug } = await body();
    const returnTo = typeof terug === 'string' && terug ? terug : null;
    if (phone && !returnTo) return reply(400, { fout: 'terug ontbreekt' });
    if (returnTo && !appReturnAllowed(returnTo)) return reply(400, { fout: 'ongeldig terugadres' });
    return reply(200, { adres: makeGoogleLinkTicket(h.id, returnTo) });
  }
  if (p === '/api/beheer/google/agendas' && method === 'POST' && h.google) {
    const { ids } = await body(20000);
    h.google.calendarIds = Array.isArray(ids) && ids.length ? ids.map(String).slice(0, 20) : ['primary'];
    h.saveGoogle(); await refreshCalendar(h); keepChannels(h);
    return reply(200, { ok: true, aantal: h.calendar.items.length });
  }
  if (p === '/api/beheer/google/ontkoppel' && method === 'POST') {
    await stopChannels(h);
    if (h.google && h.google.refreshToken) fetch(`${googleUrls.revoke}?token=${encodeURIComponent(h.google.refreshToken)}`, { method: 'POST' }).catch(() => {});
    h.log(`Google Agenda ontkoppeld${h.google ? `: ${h.google.email}` : ''}`);
    h.google = null; h.saveGoogle(); await refreshCalendar(h);
    return reply(200, { ok: true });
  }

  // ── Old tablet ──
  if (p === '/api/beheer/screenshot') {
    const file = h.file(FILES.screenshot);
    if (!fs.existsSync(file)) return reply(404, { fout: 'nog geen screenshot' });
    sendFile(res, file, 'image/png'); return true;
  }

  // ── Admin page only (session) ──
  if (p === '/api/beheer/vnc' && session) return reply(200, { aan: config.vncRelay, wachtwoord: config.vncRelay ? config.vncPassword : '' });
  if (p === '/api/beheer/huishoudens' && method === 'GET' && session) return reply(200, { huishoudens: householdList() });
  if (p === '/api/beheer/update' && method === 'GET') return reply(200, updateInfo(channelOf(url)));
  if ((p === '/api/beheer/update/www' || p === '/api/beheer/update/apk') && method === 'POST') {
    try { return reply(200, await publishUpdate(req, p.endsWith('www') ? 'www' : 'apk', channelOf(url))); }
    catch (e) { return reply(400, { fout: e.message }); }
  }
  return false;
}

// /api/beheer/status in the wire form the admin page and the app know, plus 'schermen' (every frame apart)
function statusView(h) {
  const t = h.state.tablet;
  return {
    laatsteHartslag: t.lastHeartbeat,
    online: Date.now() - t.lastHeartbeat < config.offlineMinutes * 60e3,
    offlineMinuten: config.offlineMinutes,
    tablet: t.info,
    opdrachtenWachtend: t.queue,
    screenshotTijd: t.screenshotTime,
    vncKlaar: h.isMain && vncReady(),
    lijst: frameStatusForAdmin(h),
    schermen: statusForApp(h).schermen,
    agenda: { aantal: h.calendar.items.length, bijgewerkt: h.calendar.updatedAt, fout: h.calendar.error, bron: h.calendar.source || null },
    email: h.isMain && !!(config.resendKey && config.mailTo),
    profiel: { naam: profileView(h).naam, versie: profileView(h).versie },
    thema: h.state.theme || null,
    glas: !!h.state.glass,
    laatsteBericht: messageForAdmin(h),
    antwoord: answerForAdmin(h),
    // The 30 newest lines for the bell on Vandaag: taps on the screen are left out, or they would push the news away
    // When someone last touched a screen (a tap line in the log; the screen going back to Vandaag by itself does not count)
    laatsteBediening: (h.state.log.find((r) => r.text.startsWith('Bediening op ') && !/^Bediening op [^:]+: Vanzelf /.test(r.text)) || {}).time || null,
    log: h.state.log.filter((r) => !r.text.startsWith('Bediening op ')).slice(0, 30).map((r) => ({ tijd: r.time, tekst: r.text })),
  };
}

// For Jelte on the admin page: how many households, how big, when last seen. No content.
function householdList() {
  return allHouseholds().map((h) => {
    const seen = [h.state.tablet.lastHeartbeat || 0, ...Object.values(h.state.screenStatus).map((s) => s.lastSeen || 0), ...h.state.phones.map((x) => x.lastSeen || 0)];
    return { id: h.id, gemaakt: h.state.created, telefoons: h.state.phones.length, schermen: frameIds(h).length, fotos: h.state.photos.length, laatst: Math.max(0, ...seen) || null };
  });
}
