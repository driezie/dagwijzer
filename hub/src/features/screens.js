// Screens of a household: the old tablet, oma's photo frame (built-in key) and screens set up from the app (dws_ keys).
// Every frame has its own status and its own command queue, so two frames never take each other's commands.
import { config } from '../config.js';
import { MAIN_FRAME_ID } from '../households/household.js';
import { formatTime, outageMail, push, Notification } from '../notify.js';

// Who is calling a /api/tablet route. role: 'tablet' (old tablet), 'frame' (photo frame or app-set-up screen),
// 'testFrame' (reads oma's household, changes nothing). screenId: the frame's own id.
// The wire name for who did something ('door') is 'scherm' for the tablet and 'fotolijst' for a frame.
export const wireSource = (role) => (role === 'tablet' ? 'scherm' : 'fotolijst');

// ── Commands for the frames ──
// options.screenId: only that frame; options.time: the command's time (a message's id is its time)
export function queueForFrames(h, type, value = null, { screenId = null, time = Date.now() } = {}) {
  const command = { type, waarde: value, tijd: time };
  for (const id of frameIds(h)) {
    if (screenId && id !== screenId) continue;
    const queue = (h.state.screenQueues[id] ||= []);
    queue.push({ ...command });
    if (queue.length > 30) queue.splice(0, queue.length - 30);
  }
}
export function takeFrameCommands(h, screenId) {
  const queue = h.state.screenQueues[screenId] || [];
  h.state.screenQueues[screenId] = [];
  return queue;
}
export function queueForTablet(h, type, value = null, time = Date.now()) {
  h.state.tablet.queue.push({ type, waarde: value, tijd: time });
}

// Frames of this household: the built-in frame (main household only) and every screen that was set up
export function frameIds(h) {
  return [...(h.isMain && config.frameToken.length >= 16 ? [MAIN_FRAME_ID] : []), ...h.state.screens.map((s) => s.id)];
}

// ── Status per frame ──
export const frameStatus = (h, screenId) => (h.state.screenStatus[screenId] ||= { lastSeen: 0, heartbeat: 0 });

// A frame showed a sign of life (heartbeat, long poll, stream, live view)
export function frameSeen(h, screenId) {
  const s = frameStatus(h, screenId);
  s.lastSeen = Date.now();
  if (s.offlineReported) {
    s.offlineReported = false; h.save();
    h.log(`${frameName(h, screenId)} weer online`);
    outageMail(h, 'nu en zo: de fotolijst is weer online', `De fotolijst meldt zich weer sinds ${formatTime(Date.now())}.`);
    push(h, Notification.OUTAGE, 'Fotolijst weer online', `De fotolijst heeft weer contact sinds ${formatTime(Date.now())}.`);
  }
  // The first sign of life after the night: it is awake again (once per night, only after a 'sleeps' notice)
  if (s.sleepNotified && Date.now() >= s.sleepNotified && s.wakeNotified !== s.sleepNotified) {
    s.wakeNotified = s.sleepNotified; s.sleepUntil = 0; h.save();
    h.log(`${frameName(h, screenId)} is wakker`);
    push(h, Notification.SLEEP, 'Fotolijst is wakker', 'De slaapstand is uit. Het scherm staat weer aan.');
  }
  reportStatus(h);
}

const hourOf = (t) => new Intl.DateTimeFormat('nl-NL', { timeZone: config.timeZone, hour: '2-digit', minute: '2-digit' }).format(new Date(t));
// The frame turns its screen off for the night until 'until' (POST /api/tablet/slaap). One notice per night: after a tap
// at night the frame goes back to sleep with the same wake time, and that is not news again.
export function frameSleeps(h, screenId, until) {
  const s = frameStatus(h, screenId);
  s.sleepUntil = until > Date.now() && until < Date.now() + 14 * 3600e3 ? until : 0;
  if (s.sleepUntil && s.sleepNotified !== s.sleepUntil) {
    s.sleepNotified = s.sleepUntil;
    h.log(`${frameName(h, screenId)} slaapt tot ${hourOf(s.sleepUntil)}`);
    push(h, Notification.SLEEP, 'Fotolijst slaapt', `De slaapstand is aan. Het scherm staat weer aan om ${hourOf(s.sleepUntil)}.`);
  }
  frameSeen(h, screenId); h.save();
}

// How a frame is called in the log: oma's frame is just "Fotolijst"; with more frames, the others get their model
export function frameName(h, screenId) {
  const ids = frameIds(h);
  if (ids.length <= 1 || ids[0] === screenId) return 'Fotolijst';
  const screen = h.state.screens.find((s) => s.id === screenId);
  return `Fotolijst ${screen && screen.model ? `(${screen.model})` : ids.indexOf(screenId) + 1}`;
}

const isOnline = (s, now = Date.now()) => now - (s.lastSeen || 0) < 3 * 60e3;

// The frame the app shows as "the" frame: the first one that is online (oma's built-in frame goes first)
export function primaryFrameId(h) {
  const ids = frameIds(h).filter((id) => h.state.screenStatus[id] && h.state.screenStatus[id].lastSeen);
  return ids.find((id) => isOnline(h.state.screenStatus[id])) || ids[0] || frameIds(h)[0] || MAIN_FRAME_ID;
}

const connected = (h, role, screenId = null) => [...h.stream].some((ws) => ws.role === role && (!screenId || ws.screenId === screenId));

// What the app sees (stream 'hallo' and 'status'): is each screen online, connected right now, and what is on it
export function statusForApp(h) {
  const now = Date.now(), t = h.state.tablet, info = t.info || {};
  const ids = frameIds(h);
  const primary = frameStatus(h, primaryFrameId(h));
  return {
    scherm: { online: connected(h, 'tablet') || now - (t.lastHeartbeat || 0) < config.offlineMinutes * 60e3, verbonden: connected(h, 'tablet'),
      laatst: t.lastHeartbeat || null, nu: info.nu || null, pagina: info.pagina || null, thema: info.thema || null },
    fotolijst: { online: connected(h, 'frame') || ids.some((id) => isOnline(frameStatus(h, id), now)), verbonden: connected(h, 'frame'),
      laatst: Math.max(0, ...ids.map((id) => frameStatus(h, id).lastSeen || 0)) || null, nu: primary.now || null },
    schermen: ids.map((id) => {
      const s = frameStatus(h, id);
      return { id, naam: frameName(h, id), online: connected(h, 'frame', id) || isOnline(s, now), verbonden: connected(h, 'frame', id), laatst: s.lastSeen || null, nu: s.now || null };
    }),
  };
}

// Tell the app when something it shows changed (not on every heartbeat)
export function reportStatus(h) {
  const s = statusForApp(h);
  const key = JSON.stringify([s.scherm.online, s.scherm.verbonden, s.scherm.nu, s.scherm.pagina, s.scherm.thema,
    s.fotolijst.online, s.fotolijst.verbonden, s.fotolijst.nu, s.schermen.map((x) => [x.id, x.online, x.verbonden, x.nu])]);
  if (key === h.lastAppStatus) return;
  h.lastAppStatus = key;
  h.broadcast(['app'], { type: 'status', ...s });
}

// /api/beheer/status → lijst: the primary frame in the wire form the admin page and the app know
export function frameStatusForAdmin(h) {
  const id = primaryFrameId(h), s = frameStatus(h, id), now = Date.now();
  return {
    laatst: s.lastSeen || 0, hartslag: s.heartbeat || 0, versie: s.appVersion || '', nu: s.now || '', pagina: s.page || '',
    offlineGemeld: !!s.offlineReported, paginaStilGemeld: !!s.pageSilentReported, fout: s.liveError || null, foutTijd: s.liveErrorTime || 0,
    online: isOnline(s, now), paginaOnline: now - (s.heartbeat || 0) < config.pageSilentMs,
    live: h.live.viewers.size > 0, beeldTijd: h.live.frameTime, wachtend: (h.state.screenQueues[id] || []).length,
    slaapTot: s.sleepUntil && s.sleepUntil > now ? s.sleepUntil : null,  // screen off for the night until then
  };
}

// A heartbeat whose page does not fit the key (e.g. wit.html with the tablet key): log once per combination
export function checkPage(h, role, page) {
  if (!page) return;
  const fits = role === 'frame' ? page === 'wit.html' : page !== 'wit.html';
  const key = `${role}:${page}`;
  if (fits || h.wrongPageReported.has(key)) return;
  h.wrongPageReported.add(key);
  h.log(`Hartslag van ${page} met de sleutel van ${role === 'frame' ? 'de fotolijst' : 'het scherm'}: pagina en sleutel passen niet`);
}

// ── Watchdogs, run for every household ──
export function checkFramesOffline(h) {
  for (const id of frameIds(h)) {
    const s = h.state.screenStatus[id];
    if (!s || !s.lastSeen || s.offlineReported) continue;
    if (s.sleepUntil && Date.now() < s.sleepUntil) continue;  // asleep at night (POST /api/tablet/slaap): not offline
    if (Date.now() - s.lastSeen > config.offlineMinutes * 60e3) {
      s.offlineReported = true; h.save();
      h.log(`${frameName(h, id)} offline`);
      outageMail(h, 'nu en zo: de fotolijst is offline',
        `De fotolijst heeft zich sinds ${formatTime(s.lastSeen)} niet meer gemeld.\n\n` +
        `Mogelijke oorzaken: wifi of internet weg, stekker eruit, of de fotolijst staat uit.\n` +
        `De fotolijst blijft zelf gewoon werken met de laatst bekende gegevens.`);
      push(h, Notification.OUTAGE, 'Fotolijst offline', `Sinds ${formatTime(s.lastSeen)} geen contact.`);
      reportStatus(h);
    }
  }
}

// The app on a frame still checks in (long poll, stream, live wait), but the page itself sends no heartbeat:
// log it once, it is not "offline". Not right after a restart: the page needs a moment.
export function checkFramePagesSilent(h, hubStart) {
  const now = Date.now();
  for (const id of frameIds(h)) {
    const s = h.state.screenStatus[id];
    if (!s || !s.lastSeen || s.pageSilentReported) continue;
    const silent = config.pageSilentMs;
    if (now - s.lastSeen < silent && now - (s.heartbeat || 0) > silent && now - hubStart > silent) {
      s.pageSilentReported = true; h.save(); h.log(`${frameName(h, id)}: pagina meldt zich niet (app wel)`);
    }
  }
}

// ── Battery history of the old tablet: to see whether it drains faster than it charges ──
export function noteBattery(h, info) {
  if (typeof info.batterij !== 'number') return;
  const now = Date.now(), last = h.batteryLog[h.batteryLog.length - 1];
  if (last && now - last.t < 2 * 60e3) return;
  const d = info.batterijDetails || {};
  h.batteryLog.push({ t: now, b: info.batterij, laadt: !!info.laadt, lader: d.lader || null, status: d.status || null,
    temp: d.temp ?? null, mV: d.mV ?? null, mA: d.mA ?? null, helder: d.helderheid ?? null });
  h.batteryLog = h.batteryLog.filter((x) => now - x.t < 4 * 24 * 3600e3);
  h.saveBattery();
}
