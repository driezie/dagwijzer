// A household's calendar: Google Agenda (its own link), or for the main household the secret iCal link as a fallback.
// Appointments go to the screens in wire form ({ id, titel, datum, tijd, ... }); hidden ones only leave the screens.
import crypto from 'node:crypto';
import ICAL from 'ical.js';
import { config } from '../config.js';
import { Part } from '../households/household.js';
import { push, Notification } from '../notify.js';

// ── Google (OAuth) ──
export async function googleToken(form) {
  const r = await fetch('https://oauth2.googleapis.com/token', {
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
  const r = await fetch('https://www.googleapis.com/calendar/v3' + apiPath, { headers: { Authorization: `Bearer ${await googleAccess(h)}` }, signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error(`Google Agenda: HTTP ${r.status}`);
  return r.json();
}
const calendarIdsOf = (g) => (g.calendarIds && g.calendarIds.length ? g.calendarIds : ['primary']);

// A stable id per appointment (one occurrence of a repeating one), so it can be hidden on the screens
const appointmentId = (key) => crypto.createHash('sha256').update(key).digest('hex').slice(0, 16);
const sortItems = (items) => items.sort((a, b) => (a.datum + (a.tijd || '00:00')).localeCompare(b.datum + (b.tijd || '00:00')));

// Google expands repeats and exceptions itself (singleEvents)
async function fetchGoogle(h) {
  const from = new Date(Date.now() - 24 * 3600e3).toISOString();
  const to = new Date(Date.now() + config.calendarDays * 24 * 3600e3).toISOString();
  const items = [];
  for (const id of calendarIdsOf(h.google)) {
    const q = new URLSearchParams({ singleEvents: 'true', orderBy: 'startTime', timeMin: from, timeMax: to, timeZone: config.timeZone, maxResults: '250' });
    const j = await googleApi(h, `/calendars/${encodeURIComponent(id)}/events?${q}`);
    for (const e of j.items || []) {
      if (e.status === 'cancelled' || !e.start) continue;
      const allDay = !!e.start.date;
      // With timeZone=Europe/Amsterdam, dateTime comes back in Dutch time, e.g. 2026-12-03T10:00:00+01:00
      const s = allDay ? e.start.date : e.start.dateTime, end = allDay ? e.end.date : e.end.dateTime;
      items.push({
        id: appointmentId(`g|${id}|${e.id}`),
        titel: e.summary || '(zonder titel)', locatie: e.location || '', beschrijving: String(e.description || '').replace(/<[^>]+>/g, ' ').slice(0, 400),
        heleDag: allDay, datum: s.slice(0, 10), tijd: allDay ? null : s.slice(11, 16),
        eindDatum: end.slice(0, 10), eindTijd: allDay ? null : end.slice(11, 16),
        duur: allDay ? 0 : Math.max(5, Math.round((new Date(end) - new Date(s)) / 60e3)),
      });
    }
  }
  return sortItems(items);
}

// ── Google push: Google calls the hub as soon as an appointment changes. A channel lasts at most a week;
// the hub renews it a day before it ends. The minute check stays as a backup.
const CHANNEL_DURATION = 7 * 24 * 3600e3;
const noPushCalendars = new Set();  // calendars Google cannot push for (holidays, birthdays): the minute check covers them
async function stopChannel(h, c) {
  try {
    await fetch('https://www.googleapis.com/calendar/v3/channels/stop', {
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
        const r = await fetch(`https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(id)}/events/watch`, {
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
      titel: item.summary || '(zonder titel)', locatie: item.location || '', beschrijving: String(item.description || '').slice(0, 400),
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
    try { h.calendar = { items: await fetchGoogle(h), updatedAt: Date.now(), error: null, source: `Google (${h.google.email})` }; }
    catch (e) { h.calendar = { ...h.calendar, error: e.message }; h.log(e.message); }
    return;
  }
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
// For the app: every appointment, the hidden ones marked, so they can be put back
export function calendarForApp(h) {
  const hidden = hiddenIds(h);
  return { ...wireCalendar(h), items: h.calendar.items.map((i) => (hidden.has(i.id) ? { ...i, verstopt: true } : i)) };
}
const wireCalendar = (h) => ({ items: h.calendar.items, bijgewerkt: h.calendar.updatedAt, fout: h.calendar.error, ...(h.calendar.source ? { bron: h.calendar.source } : {}) });

export function hideAppointment(h, id, by) {
  const item = h.calendar.items.find((x) => x.id === id);
  if (!item) return null;
  if (!h.state.hiddenAppointments.some((v) => v.id === id)) {
    h.state.hiddenAppointments.push({ id, title: item.titel, date: item.datum, time: item.tijd, allDay: item.heleDag, at: Date.now(), by });
    h.save(); h.changed(Part.CALENDAR);
    h.log(`Afspraak verstopt${by === 'fotolijst' ? ' op de fotolijst' : ''}: ${item.titel}`);
    push(h, Notification.CALENDAR, 'Afspraak verstopt', `"${item.titel}" staat niet meer op de fotolijst. In de app kun je hem terugzetten bij Afspraken.`, '/agenda');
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
