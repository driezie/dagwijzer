// A household's calendar: Google Agenda (its own link), or for the main household the secret iCal link as a fallback.
// Appointments go to the screens in wire form ({ id, titel, datum, tijd, ... }); hidden ones only leave the screens.
import crypto from 'node:crypto';
import ICAL from 'ical.js';
import { config, googleUrls } from '../config.js';
import { textField } from '../http.js';
import { Part } from '../households/household.js';

// ── Google (OAuth) ──
export async function googleToken(form) {
  const r = await fetch(googleUrls.token, {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: config.googleClientId, client_secret: config.googleClientSecret, ...form }),
  });
  const j = await r.json();
  if (!r.ok) throw new Error(j.error_description || j.error || `HTTP ${r.status}`);
  return j;
}
async function googleAccess(h) {
  const g = h.google;
  if (!g || !g.refreshToken) throw new Error('Google Agenda niet gekoppeld');
  if (g.accessToken && g.expiresAt > Date.now() + 60e3) return g.accessToken;
  const t = await googleToken({ grant_type: 'refresh_token', refresh_token: g.refreshToken });
  g.accessToken = t.access_token;
  g.expiresAt = Date.now() + (t.expires_in || 3600) * 1000;
  h.saveGoogle();
  return g.accessToken;
}
export async function googleApi(h, apiPath) {
  const r = await fetch(googleUrls.calendar + apiPath, { headers: { Authorization: `Bearer ${await googleAccess(h)}` }, signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error(`Google Agenda: HTTP ${r.status}`);
  return r.json();
}
const calendarIdsOf = (g) => (g.calendarIds && g.calendarIds.length ? g.calendarIds : ['primary']);

// Google keeps a description typed on its website as HTML. The screens get plain text with its line breaks,
// at most 400 characters.
const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const entity = (m, e) => {
  const code = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : e[0] === '#' ? Number(e.slice(1)) : null;
  if (code === null) return ENTITIES[e.toLowerCase()] ?? m;
  return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : m;
};
export function plainDescription(text) {
  return String(text || '')
    .replace(/\r\n?/g, '\n')
    .replace(/<br\s*\/?>|<\/(p|div|li|h[1-6])>/gi, '\n')
    .replace(/<\/?[a-z][^>]*>/gi, '')
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, entity)
    .replace(/[ \t ]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, 400);
}

// A stable id per appointment (one occurrence of a repeating one), so it can be hidden on the screens
const appointmentId = (key) => crypto.createHash('sha256').update(key).digest('hex').slice(0, 16);
const sortItems = (items) => items.sort((a, b) => (a.datum + (a.tijd || '00:00')).localeCompare(b.datum + (b.tijd || '00:00')));

// Google expands repeats and exceptions itself (singleEvents). Besides the items it gives, per appointment in a
// calendar we may change, where it lives in Google (so the app can remove it); that stays on the hub.
async function fetchGoogle(h) {
  const from = new Date(Date.now() - 24 * 3600e3).toISOString();
  const to = new Date(Date.now() + config.calendarDays * 24 * 3600e3).toISOString();
  const items = [], refs = new Map();
  for (const id of calendarIdsOf(h.google)) {
    const q = new URLSearchParams({ singleEvents: 'true', orderBy: 'startTime', timeMin: from, timeMax: to, timeZone: config.timeZone, maxResults: '250' });
    const j = await googleApi(h, `/calendars/${encodeURIComponent(id)}/events?${q}`);
    const writable = j.accessRole === 'owner' || j.accessRole === 'writer';
    for (const e of j.items || []) {
      if (e.status === 'cancelled' || !e.start) continue;
      const allDay = !!e.start.date;
      // With timeZone=Europe/Amsterdam, dateTime comes back in Dutch time, e.g. 2026-12-03T10:00:00+01:00
      const s = allDay ? e.start.date : e.start.dateTime, end = allDay ? e.end.date : e.end.dateTime;
      const itemId = appointmentId(`g|${id}|${e.id}`);
      // fromApp: made in the app (addAppointment marks it), so the app can tell it apart from the calendar's own
      const fromApp = !!(e.extendedProperties && e.extendedProperties.private && e.extendedProperties.private.nuenzo === 'app');
      if (writable || fromApp) refs.set(itemId, { calendarId: id, eventId: e.id, repeats: !!e.recurringEventId, writable, fromApp });
      items.push({
        id: itemId,
        titel: textField(e.summary, 200) || '(zonder titel)', locatie: textField(e.location, 200), beschrijving: plainDescription(e.description),
        heleDag: allDay, datum: s.slice(0, 10), tijd: allDay ? null : s.slice(11, 16),
        eindDatum: end.slice(0, 10), eindTijd: allDay ? null : end.slice(11, 16),
        duur: allDay ? 0 : Math.max(5, Math.round((new Date(end) - new Date(s)) / 60e3)),
      });
    }
  }
  return { items: sortItems(items), refs };
}

// ── Google push: Google calls the hub as soon as an appointment changes. A channel lasts at most a week;
// the hub renews it a day before it ends. The minute check stays as a backup.
const CHANNEL_DURATION = 7 * 24 * 3600e3;
const noPushCalendars = new Set();  // calendars Google cannot push for (holidays, birthdays): the minute check covers them
async function stopChannel(h, c) {
  try {
    await fetch(`${googleUrls.calendar}/channels/stop`, {
      method: 'POST', headers: { Authorization: `Bearer ${await googleAccess(h)}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: c.id, resourceId: c.resourceId }), signal: AbortSignal.timeout(10000),
    });
  } catch { /* the channel ends by itself within a week */ }
}
export async function stopChannels(h) {
  if (!h.google || !Array.isArray(h.google.channels)) return;
  for (const c of h.google.channels) await stopChannel(h, c);
  h.google.channels = []; h.saveGoogle();
}
export async function keepChannels(h) {
  const g = h.google;
  if (h.channelsBusy || !g || !g.refreshToken || !/^https:\/\//.test(config.publicUrl)) return;
  h.channelsBusy = true;
  try {
    if (!g.channelToken) g.channelToken = crypto.randomBytes(24).toString('base64url');
    const ids = calendarIdsOf(g);
    const now = Date.now(), keep = [];
    for (const c of g.channels || []) {
      if (ids.includes(c.calendarId) && c.expiresAt > now + 24 * 3600e3) keep.push(c); else await stopChannel(h, c);
    }
    for (const id of ids) {
      if (keep.some((c) => c.calendarId === id) || noPushCalendars.has(id)) continue;
      try {
        const r = await fetch(`${googleUrls.calendar}/calendars/${encodeURIComponent(id)}/events/watch`, {
          method: 'POST', headers: { Authorization: `Bearer ${await googleAccess(h)}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: crypto.randomUUID(), type: 'web_hook', address: `${config.publicUrl}/google/agenda-melding`,
            token: g.channelToken, params: { ttl: String(CHANNEL_DURATION / 1000) } }),
          signal: AbortSignal.timeout(20000),
        });
        const j = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error((j.error && j.error.message) || `HTTP ${r.status}`);
        keep.push({ calendarId: id, id: j.id, resourceId: j.resourceId, expiresAt: Number(j.expiration) || now + CHANNEL_DURATION });
      } catch (e) {
        if (/not supported/i.test(e.message)) noPushCalendars.add(id);
        else h.log(`Directe agenda-meldingen niet gelukt voor ${id}: ${e.message}`);
      }
    }
    g.channels = keep; h.saveGoogle();
  } finally { h.channelsBusy = false; }
}

// ── iCal (main household only) ──
const twoDigits = (n) => String(n).padStart(2, '0');
function localTime(t) {
  if (t.isDate) return { datum: `${t.year}-${twoDigits(t.month)}-${twoDigits(t.day)}`, tijd: null };
  if (!t.zone || t.zone.tzid === 'floating') {
    return { datum: `${t.year}-${twoDigits(t.month)}-${twoDigits(t.day)}`, tijd: `${twoDigits(t.hour)}:${twoDigits(t.minute)}` };
  }
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone: config.timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(t.toJSDate()).map((p) => [p.type, p.value]));
  return { datum: `${parts.year}-${parts.month}-${parts.day}`, tijd: `${parts.hour}:${parts.minute}` };
}
async function fetchIcal() {
  const r = await fetch(config.icalUrl, { signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const comp = new ICAL.Component(ICAL.parse(await r.text()));
  for (const tz of comp.getAllSubcomponents('vtimezone')) ICAL.TimezoneService.register(tz);
  const from = ICAL.Time.fromJSDate(new Date(Date.now() - 24 * 3600e3), true);
  const to = ICAL.Time.fromJSDate(new Date(Date.now() + config.calendarDays * 24 * 3600e3), true);

  // Link repeating appointments with their exceptions (moved or cancelled once)
  const byUid = new Map();
  for (const v of comp.getAllSubcomponents('vevent')) {
    const uid = v.getFirstPropertyValue('uid') || crypto.randomUUID();
    if (!byUid.has(uid)) byUid.set(uid, { main: null, exceptions: [] });
    const group = byUid.get(uid);
    if (v.hasProperty('recurrence-id')) group.exceptions.push(v); else group.main = v;
  }
  const items = [];
  const add = (item, start, end) => {
    if (String(item.component.getFirstPropertyValue('status') || '').toUpperCase() === 'CANCELLED') return;
    const s = localTime(start), e = localTime(end || start);
    items.push({
      id: appointmentId(`i|${item.uid || item.summary}|${s.datum}T${s.tijd || 'dag'}`),
      titel: textField(item.summary, 200) || '(zonder titel)', locatie: textField(item.location, 200), beschrijving: plainDescription(item.description),
      heleDag: !!start.isDate, datum: s.datum, tijd: s.tijd, eindDatum: e.datum, eindTijd: e.tijd,
      duur: start.isDate ? 0 : Math.max(5, Math.round((end ? end.toJSDate() - start.toJSDate() : 30 * 60e3) / 60e3)),
    });
  };
  for (const { main, exceptions } of byUid.values()) {
    if (!main) { for (const x of exceptions) { const ev = new ICAL.Event(x); add(ev, ev.startDate, ev.endDate); } continue; }
    const ev = new ICAL.Event(main);
    for (const x of exceptions) ev.relateException(x);
    if (ev.isRecurring()) {
      const it = ev.iterator(); let next, guard = 0;
      while ((next = it.next()) && guard++ < 2000) {
        if (next.compare(to) > 0) break;
        const d = ev.getOccurrenceDetails(next);
        if (d.endDate.compare(from) < 0) continue;
        add(d.item, d.startDate, d.endDate);
      }
    } else if (ev.startDate && ev.startDate.compare(to) <= 0 && (ev.endDate || ev.startDate).compare(from) >= 0) {
      add(ev, ev.startDate, ev.endDate);
    }
  }
  return sortItems(items);
}

async function fetchCalendarNow(h) {
  if (h.google && h.google.refreshToken) {
    try {
      const { items, refs } = await fetchGoogle(h);
      h.calendar = { items, updatedAt: Date.now(), error: null, source: `Google (${h.google.email})` };
      h.calendarRefs = refs;
    } catch (e) { h.calendar = { ...h.calendar, error: e.message }; h.log(e.message); }
    return;
  }
  h.calendarRefs = new Map();
  if (!h.isMain || !config.icalUrl) { h.calendar = { items: [], updatedAt: Date.now(), error: 'Nog geen agenda gekoppeld', source: null }; return; }
  try { h.calendar = { items: await fetchIcal(), updatedAt: Date.now(), error: null, source: 'iCal-link' }; }
  catch (e) { h.calendar = { ...h.calendar, error: `Agenda ophalen mislukt: ${e.message}` }; h.log(h.calendar.error); }
}

// One fetch at a time per household; a request during a fetch runs once more right after it, so nobody gets stale data.
// The screens hear it at once when the appointments changed.
export async function refreshCalendar(h) {
  const f = h.calendarFetch;
  if (f.running) { f.again = true; return f.running; }
  f.running = (async () => {
    do {
      f.again = false;
      const before = JSON.stringify(h.calendar.items);
      await fetchCalendarNow(h);
      dropPastHidden(h);
      f.last = Date.now();
      if (JSON.stringify(h.calendar.items) !== before) h.changed(Part.CALENDAR);
    } while (f.again);
  })();
  try { await f.running; } finally { f.running = null; }
}

// Google is asked every minute (push makes it faster still); the iCal link every 5 minutes, since Google refreshes that link slowly anyway
export function calendarDue(h) {
  if (h.google && h.google.refreshToken) return true;
  return h.isMain && !!config.icalUrl && Date.now() - h.calendarFetch.last >= 5 * 60e3 - 5000;
}

// ── Hidden appointments (held on a frame): only off the screens, they stay in the calendar itself ──
const hiddenIds = (h) => new Set(h.state.hiddenAppointments.map((v) => v.id));

// What the screens get: the calendar plus the routine (null fields = built into the screen)
export function calendarForScreens(h) {
  const hidden = hiddenIds(h);
  return { ...wireCalendar(h), items: h.calendar.items.filter((i) => !hidden.has(i.id)), ritme: h.state.rhythm || null, dagdelen: h.state.dayParts || null };
}
// For the app: every appointment, the hidden ones marked, so they can be put back, the ones the app may remove,
// and the ones made in the app (viaApp). `toevoegen` says whether the app can add appointments, and if not, why
// ('geen-google' or 'opnieuw-koppelen'). `verstoppen`: the app can hide an appointment itself (/api/beheer/agenda/verstop).
export function calendarForApp(h) {
  const hidden = hiddenIds(h), write = canWrite(h), refs = h.calendarRefs || new Map();
  const items = h.calendar.items.map((i) => {
    const ref = refs.get(i.id), remove = write && ref && ref.writable;
    return { ...i, ...(hidden.has(i.id) ? { verstopt: true } : {}), ...(remove ? { weghalen: true, herhaalt: ref.repeats } : {}),
      ...(ref && ref.fromApp ? { viaApp: true } : {}) };
  });
  const linked = !!(h.google && h.google.refreshToken);
  return { ...wireCalendar(h), items, verstoppen: true,
    toevoegen: write ? { kan: true } : { kan: false, reden: linked ? 'opnieuw-koppelen' : 'geen-google' } };
}
const wireCalendar = (h) => ({ items: h.calendar.items, bijgewerkt: h.calendar.updatedAt, fout: h.calendar.error, ...(h.calendar.source ? { bron: h.calendar.source } : {}) });

export function hideAppointment(h, id, by) {
  const item = h.calendar.items.find((x) => x.id === id);
  if (!item) return null;
  if (!h.state.hiddenAppointments.some((v) => v.id === id)) {
    h.state.hiddenAppointments.push({ id, title: item.titel, date: item.datum, time: item.tijd, allDay: item.heleDag, at: Date.now(), by });
    h.save(); h.changed(Part.CALENDAR);
    // Only in the log: no push notification any more (Jelte, 2026-12-19), the app shows it at the appointment itself
    h.log(`Afspraak verstopt${by === 'fotolijst' ? ' op de fotolijst' : ''}: ${item.titel}`);
  }
  return item;
}
export function unhideAppointment(h, id) {
  const v = h.state.hiddenAppointments.find((x) => x.id === id);
  if (!v) return false;
  h.state.hiddenAppointments = h.state.hiddenAppointments.filter((x) => x.id !== id);
  h.save(); h.changed(Part.CALENDAR);
  h.log(`Afspraak teruggezet: ${v.title}`);
  return true;
}
// Hidden appointments that are over (older than yesterday) are forgotten
function dropPastHidden(h) {
  const yesterday = new Date(Date.now() - 24 * 3600e3).toLocaleDateString('en-CA', { timeZone: config.timeZone });
  const before = h.state.hiddenAppointments.length;
  h.state.hiddenAppointments = h.state.hiddenAppointments.filter((v) => (v.date || '') >= yesterday);
  if (h.state.hiddenAppointments.length !== before) h.save();
}

// ── Adding and removing appointments from the app, straight in Google Agenda ──
// Needs the calendar.events scope; links made before that scope existed only read, and are asked to link again.
const WRITE_SCOPE = /(^|\s)https:\/\/www\.googleapis\.com\/auth\/calendar(\.events)?(\s|$)/;
export const canWrite = (h) => !!(h.google && h.google.refreshToken && WRITE_SCOPE.test(h.google.scopes || ''));

/** An error with an HTTP status for the app; the message is shown as is. */
class AppointmentError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

async function googleSend(h, method, apiPath, body) {
  const r = await fetch(googleUrls.calendar + apiPath, {
    method, headers: { Authorization: `Bearer ${await googleAccess(h)}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(20000),
  });
  if (r.ok) return r.status === 204 ? {} : r.json().catch(() => ({}));
  const err = new AppointmentError(502, r.status === 403 ? 'Google staat niet toe dat deze agenda wordt aangepast.' : `Google Agenda gaf een fout (HTTP ${r.status}). Probeer het opnieuw.`);
  err.google = r.status;
  throw err;
}

// The calendar new appointments go in: one of the chosen calendars we may write in, the main calendar first,
// so the appointment also comes onto the screens.
async function writeCalendar(h) {
  const chosen = calendarIdsOf(h.google);
  const list = (await googleApi(h, '/users/me/calendarList?minAccessRole=writer')).items || [];
  const fits = list.filter((c) => chosen.includes(c.id) || (c.primary && chosen.includes('primary')));
  const c = fits.find((x) => x.primary) || fits[0];
  return c ? (chosen.includes(c.id) ? c.id : 'primary') : null;
}

const DATE = /^\d{4}-\d{2}-\d{2}$/, TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const validDate = (s) => { const d = new Date(`${s}T12:00:00Z`); return DATE.test(s) && !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s; };
const addDays = (date, n) => new Date(Date.parse(`${date}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
const minutes = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
const clock = (m) => `${twoDigits(Math.floor(m / 60))}:${twoDigits(m % 60)}`;
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: config.timeZone });

/** Checks what the app sent: a title, a day, and optionally a start time, end time, place and description. */
export function checkNewAppointment(input) {
  const titel = String(input.titel ?? '').trim().replace(/\s+/g, ' ');
  const locatie = String(input.locatie ?? '').trim().replace(/\s+/g, ' ');
  // The description keeps its line breaks (at most one empty line in a row); spaces within a line are tidied up
  const beschrijving = String(input.beschrijving ?? '').replace(/\r\n?/g, '\n').split('\n')
    .map((l) => l.trim().replace(/\s+/g, ' ')).join('\n').replace(/\n{3,}/g, '\n\n').trim();
  const datum = String(input.datum ?? ''), tijd = input.tijd ? String(input.tijd) : null, eindTijd = input.eindTijd ? String(input.eindTijd) : null;
  if (!titel) throw new AppointmentError(400, 'Geef de afspraak een naam.');
  if (titel.length > 120) throw new AppointmentError(400, 'De naam is te lang (hooguit 120 tekens).');
  if (locatie.length > 120) throw new AppointmentError(400, 'De plaats is te lang (hooguit 120 tekens).');
  if (beschrijving.length > 400) throw new AppointmentError(400, 'De beschrijving is te lang (hooguit 400 tekens).');
  if (!validDate(datum)) throw new AppointmentError(400, 'Kies een dag.');
  if (datum < today()) throw new AppointmentError(400, 'Deze dag is al voorbij.');
  if (datum > addDays(today(), 366)) throw new AppointmentError(400, 'Kies een dag binnen een jaar.');
  if (tijd && !TIME.test(tijd)) throw new AppointmentError(400, 'De begintijd klopt niet.');
  if (eindTijd && (!tijd || !TIME.test(eindTijd))) throw new AppointmentError(400, 'De eindtijd klopt niet.');
  if (tijd && eindTijd && minutes(eindTijd) <= minutes(tijd)) throw new AppointmentError(400, 'De eindtijd moet na de begintijd liggen.');
  return { titel, locatie, beschrijving, datum, tijd, eindTijd };
}

function googleEvent({ titel, locatie, beschrijving, datum, tijd, eindTijd }) {
  const base = { summary: titel, ...(locatie ? { location: locatie } : {}), ...(beschrijving ? { description: beschrijving } : {}),
    extendedProperties: { private: { nuenzo: 'app' } } };
  if (!tijd) return { ...base, start: { date: datum }, end: { date: addDays(datum, 1) } };
  // Without an end time: an hour, at most until midnight
  const end = eindTijd || clock(Math.min(minutes(tijd) + 60, 23 * 60 + 59));
  return { ...base, start: { dateTime: `${datum}T${tijd}:00`, timeZone: config.timeZone }, end: { dateTime: `${datum}T${end}:00`, timeZone: config.timeZone } };
}

const notWritable = (h) => new AppointmentError(409, h.google && h.google.refreshToken
  ? 'Koppel Google Agenda opnieuw, dan mag de app ook afspraken toevoegen.'
  : 'Koppel eerst Google Agenda bij Instellingen.');

/** Puts a new appointment in Google Agenda and fetches the calendar again, so the screens show it at once. Gives its id. */
export async function addAppointment(h, input, by) {
  const a = checkNewAppointment(input);
  if (!canWrite(h)) throw notWritable(h);
  const calendarId = await writeCalendar(h);
  if (!calendarId) throw new AppointmentError(409, 'In de gekozen agenda\'s mag de app niets toevoegen. Zet bij Google Agenda je eigen agenda aan.');
  const ev = await googleSend(h, 'POST', `/calendars/${encodeURIComponent(calendarId)}/events`, googleEvent(a));
  h.log(`Afspraak toegevoegd${by ? ` door ${by}` : ''}: ${a.titel} (${a.datum}${a.tijd ? ` ${a.tijd}` : ''})`);
  await refreshCalendar(h);
  return appointmentId(`g|${calendarId}|${ev.id}`);
}

/** Removes an appointment from Google Agenda (one occurrence of a repeating one) and fetches the calendar again. */
export async function removeAppointment(h, id, by) {
  if (!canWrite(h)) throw notWritable(h);
  const ref = (h.calendarRefs || new Map()).get(id), item = h.calendar.items.find((x) => x.id === id);
  if (!ref || !ref.writable || !item) throw new AppointmentError(404, 'Deze afspraak staat niet meer in de agenda, of de app mag hem niet weghalen.');
  try {
    await googleSend(h, 'DELETE', `/calendars/${encodeURIComponent(ref.calendarId)}/events/${encodeURIComponent(ref.eventId)}`);
  } catch (e) {
    if (e.google !== 404 && e.google !== 410) throw e;  // already gone in Google: fine
  }
  h.log(`Afspraak weggehaald${by ? ` door ${by}` : ''}: ${item.titel} (${item.datum}${item.tijd ? ` ${item.tijd}` : ''})`);
  await refreshCalendar(h);
}
