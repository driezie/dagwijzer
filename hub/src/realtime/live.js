// Live view of a frame ("scherm live overnemen"): the frame calls out, so nothing has to be opened at home.
// The frame waits at /api/tablet/live/wacht until someone of its household watches, then sends one JPEG at a time
// to /live/beeld and gets the taps back in the answer. Viewers get the pictures over a WebSocket (/live).
// One frame per household at a time: the first frame that answers becomes the source.
// The person at the screen sees who watches: the source frame's page shows a calm bar ("Jelte kijkt mee"),
// sent over the stream at every change and with every heartbeat (see watchTextFor).
import { WebSocketServer } from 'ws';
import { sendJson } from '../http.js';
import { frameSeen } from '../features/screens.js';
import { Notification, push } from '../notify.js';

export const liveServer = new WebSocketServer({ noServer: true, maxPayload: 4096 });

// Someone starts watching: the other phones hear who. Not again for the same phone within 10 minutes,
// so a connection that drops and comes back, or watching on and off, gives one notification.
const WATCH_QUIET_MS = 10 * 60000;
function watchNews(h, ws) {
  const key = ws.phoneId || 'beheer';
  h.watchNewsSent ||= new Map();
  if (Date.now() - (h.watchNewsSent.get(key) || 0) < WATCH_QUIET_MS) return;
  h.watchNewsSent.set(key, Date.now());
  const phone = ws.phoneId ? h.state.phones.find((p) => p.id === ws.phoneId) : null;
  push(h, Notification.WATCHING, phone ? `${phone.name} kijkt mee` : 'Er wordt meegekeken', 'Op het scherm staat wie er meekijkt', '/logboek', { except: ws.phoneId || null });
}

// The text for the bar on the screen: "Jelte kijkt mee", "Jelte en Sanne kijken mee", "Er wordt meegekeken"
// (the admin page, or a phone that is gone). Each name once, also when one phone watches twice.
export function watchText(names, unnamed = 0) {
  const n = [...new Set(names.filter(Boolean))];
  if (!n.length) return unnamed ? 'Er wordt meegekeken' : null;
  if (unnamed) n.push('iemand anders');
  const who = n.length === 1 ? n[0] : `${n.slice(0, -1).join(', ')} en ${n[n.length - 1]}`;
  return `${who} ${n.length === 1 ? 'kijkt' : 'kijken'} mee`;
}

// What the bar on this screen says now, or null: only the frame whose picture goes out, and only while someone watches
export function watchTextFor(h, screenId) {
  const live = h.live;
  if (!live.viewers.size || !screenId || live.sourceScreenId !== screenId) return null;
  const names = []; let unnamed = 0;
  for (const ws of live.viewers) {
    const phone = ws.phoneId ? h.state.phones.find((p) => p.id === ws.phoneId) : null;
    if (phone) names.push(phone.name); else unnamed++;
  }
  return watchText(names, unnamed);
}

// Tell every frame on the stream what its bar says, when that changed. Cheap: called at every change of viewers or source.
export function announceWatching(h, only = null) {
  for (const ws of h.stream) {
    if (ws.role !== 'frame' || (only && ws !== only) || ws.readyState !== ws.OPEN) continue;
    const tekst = watchTextFor(h, ws.screenId);
    if (only === null && (ws.watchText ?? null) === tekst) continue;
    ws.watchText = tekst;
    ws.send(JSON.stringify({ type: 'meekijken', tekst }));
  }
}

const isSource = (live, screenId) => !live.sourceScreenId || live.sourceScreenId === screenId;

export function frameWaitsForLive(h, screenId, res) {
  frameSeen(h, screenId);
  const live = h.live;
  if (live.viewers.size && isSource(live, screenId)) { live.sourceScreenId = screenId; announceWatching(h); return sendJson(res, 200, { live: true }); }
  const w = { res, timer: null, screenId };
  w.timer = setTimeout(() => { live.waiters.delete(w); sendJson(res, 200, { live: false }); }, 25000);
  live.waiters.add(w);
  res.on('close', () => { clearTimeout(w.timer); live.waiters.delete(w); });
}

export function frameSendsPicture(h, screenId, res, jpg) {
  frameSeen(h, screenId);
  const live = h.live;
  if (!isSource(live, screenId)) return sendJson(res, 200, { doorgaan: false, invoer: [] });
  if (live.sourceScreenId !== screenId) { live.sourceScreenId = screenId; announceWatching(h); }
  live.frame = jpg; live.frameTime = Date.now(); live.frames++;
  const status = h.state.screenStatus[screenId];
  if (status && status.liveError) { status.liveError = null; h.save(); }
  for (const ws of live.viewers) if (ws.readyState === ws.OPEN && ws.bufferedAmount < 2e6) ws.send(jpg);  // a slow viewer skips frames
  sendJson(res, 200, { doorgaan: live.viewers.size > 0, invoer: live.input.splice(0) });
}

// A viewer connected (from the upgrade in server.js, with ws.household set)
liveServer.on('connection', (ws) => {
  const h = ws.household, live = h.live;
  live.viewers.add(ws);
  if (live.viewers.size === 1) { h.log('Fotolijst: live meekijken gestart'); live.frames = 0; }
  watchNews(h, ws);
  // Wake the waiting frames; the first one to ask again becomes the source
  for (const w of live.waiters) { clearTimeout(w.timer); live.sourceScreenId ||= w.screenId; sendJson(w.res, 200, { live: w.screenId === live.sourceScreenId }); }
  live.waiters.clear();
  announceWatching(h);
  if (live.frame && Date.now() - live.frameTime < 3000) ws.send(live.frame);
  ws.on('message', (d) => {
    try {
      const o = JSON.parse(d.toString());
      if (!['tik', 'veeg', 'toets'].includes(o.soort)) return;
      const num = (v) => (typeof v === 'number' && isFinite(v) ? v : undefined);
      live.input.push({ soort: o.soort, x: num(o.x), y: num(o.y), x2: num(o.x2), y2: num(o.y2), ms: num(o.ms), code: num(o.code) });
      if (live.input.length > 20) live.input.shift();
    } catch { /* ignore */ }
  });
  ws.on('close', () => {
    live.viewers.delete(ws);
    if (!live.viewers.size) { live.input = []; live.sourceScreenId = null; h.log('Fotolijst: live meekijken gestopt'); }
    announceWatching(h);
  });
});

// A phone that is unpaired or logs out stops watching and listening at once
export function closePhoneConnections(h, phoneId) {
  for (const ws of h.live.viewers) if (ws.phoneId === phoneId) ws.close(4001, 'Telefoon ontkoppeld');
  for (const ws of h.stream) if (ws.phoneId === phoneId) ws.close(4001, 'Telefoon ontkoppeld');
}
