// Pairing nearby: a phone on the same network finds a screen that waits to be paired, and that screen asks whether the
// phone may pair ("Een iPhone wil koppelen", with a Ja button). Screens wait while a new screen shows its welcome page,
// and while a frame has "Telefoon koppelen" open. Being on the same network never pairs by itself: only the tap on the
// screen does. All of this lives in memory; after a restart screens and phones simply find each other again.
// A screen that knows its own address at home ("lokaal", from the kiosk) passes it along: the app then checks on the
// wifi itself that it sees this screen (it asks the screen there for the id below; on iOS that is "Lokaal netwerk").
import { randomId, randomKey, safeEqual, sha256 } from '../http.js';

const SCREEN_GONE_MS = 15e3;  // a screen that stopped asking (page closed, sheet shut) no longer waits
const PHONE_NEAR_MS = 5e3;    // a phone that looked this recently is "in de buurt" for the screen
const REQUEST_MS = 90e3;      // a request waits this long for the tap on the screen
const ANSWER_MS = 60e3;       // after the tap, the phone has this long to pick up the answer

const waiting = new Map();    // key ("nieuw:<screen>" or "lijst:<household>:<screen>") → entry

// ── Same network ──
// A home is behind one router, so its phone and screen reach the hub from the same public address. With a hub in the
// house itself (local addresses) the same /24 counts as the same network. IPv6: the same /64. IPv4 and IPv6 never match.
const plain = (ip) => String(ip || '').trim().toLowerCase().replace(/^::ffff:(?=\d+\.\d+\.\d+\.\d+$)/, '').replace(/%.*$/, '');
const isV4 = (ip) => /^\d{1,3}(\.\d{1,3}){3}$/.test(ip);
const isLocalV4 = (ip) => /^(10\.|127\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip);
function v6Prefix(ip) {
  if (!ip.includes(':')) return null;
  const [head, tail] = ip.split('::');
  const h = head ? head.split(':') : [], t = tail ? tail.split(':') : [];
  if (tail === undefined && h.length !== 8) return null;
  const all = [...h, ...Array(Math.max(0, 8 - h.length - t.length)).fill('0'), ...t];
  return all.slice(0, 4).map((x) => parseInt(x || '0', 16)).join(':');
}
// A screen's address at home as the kiosk reports it, "192.168.1.20:8467": a private IPv4 address with a port, or null.
// Nothing else, so the app never gets sent to an address on the internet.
export function localAddress(s) {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3}):(\d{4,5})$/.exec(String(s || '').trim());
  if (!m || m.slice(1, 5).some((x) => Number(x) > 255) || Number(m[5]) > 65535) return null;
  const ip = m.slice(1, 5).join('.');
  return isLocalV4(ip) && !ip.startsWith('127.') ? `${ip}:${m[5]}` : null;
}

export function sameNetwork(a, b) {
  a = plain(a); b = plain(b);
  if (!a || !b) return false;
  if (isV4(a) && isV4(b)) {
    if (isLocalV4(a) && isLocalV4(b)) return a.split('.').slice(0, 3).join('.') === b.split('.').slice(0, 3).join('.');
    return a === b;
  }
  const pa = v6Prefix(a), pb = v6Prefix(b);
  return pa !== null && pa === pb;
}

// ── The screen ──
const openRequest = (e) => (e.request && !e.request.answer && e.request.expires > Date.now() ? e.request : null);

function sweep() {
  const now = Date.now();
  for (const [key, e] of waiting) {
    const answered = e.request && e.request.answer && e.request.expires > now;  // keep it until the phone picked it up
    if (now - e.seen > SCREEN_GONE_MS && !answered) waiting.delete(key);
  }
}

// A screen that waits asks this every second. fields: { kind: 'nieuw' | 'lijst', model, local, pendingId | (h, screenId,
// codeHash) }. It answers what the screen shows: whether a phone is looking right now, and a request to answer with a
// tap; and the id of this wait, which the kiosk gives a phone that asks on the wifi.
export function screenWaits(key, ip, fields) {
  sweep();
  let e = waiting.get(key);
  if (!e) { e = { key, id: randomId(10), phone: null, request: null }; waiting.set(key, e); }
  Object.assign(e, fields, { local: localAddress(fields.local), ip: plain(ip), seen: Date.now() });
  const r = openRequest(e);
  return {
    telefoon: !!(e.phone && Date.now() - e.phone.seen < PHONE_NEAR_MS),
    verzoek: r ? { id: r.id, platform: r.platform, naam: r.name } : null,
    buurt: e.id,
  };
}

export function screenStopsWaiting(key) {
  const e = waiting.get(key);
  if (e && !(e.request && e.request.answer)) waiting.delete(key);
}

// The tap on the screen: yes or no to the open request
export function answerRequest(key, requestId, yes) {
  const e = waiting.get(key), r = e && openRequest(e);
  if (!r || !requestId || r.id !== requestId) return false;
  r.answer = yes ? 'ja' : 'nee';
  r.expires = Date.now() + ANSWER_MS;
  return true;
}

// ── The phone ──
// Screens waiting on this phone's network. Only what the app needs to show its card: no names, because a shared public
// address (a care home, a provider that puts many homes behind one address) could show a stranger's screen.
export function screensNear(ip, platform) {
  sweep();
  const list = [];
  for (const e of waiting.values()) {
    if (!sameNetwork(ip, e.ip) || Date.now() - e.seen > SCREEN_GONE_MS) continue;
    e.phone = { seen: Date.now(), platform };
    list.push({ id: e.id, model: e.model || '', soort: e.kind, lokaal: e.local || null });
  }
  return list;
}

// The phone asks to pair with a screen it found. The secret lets only this phone pick up the answer. A newer request
// replaces an older one: the screen always shows the latest, and the tap decides.
export function askToPair(id, ip, platform, name) {
  sweep();
  const e = [...waiting.values()].find((x) => x.id === id);
  if (!e || !sameNetwork(ip, e.ip)) return null;
  const secret = randomKey(24);
  e.request = { id: randomId(10), secretHash: sha256(secret), platform, name: name || null, expires: Date.now() + REQUEST_MS, answer: null };
  return { verzoek: e.request.id, geheim: secret, verloopt: e.request.expires };
}

// The request of the phone that holds its secret, with the screen it is for; null if unknown
export function requestFor(requestId, secret) {
  if (!requestId || !secret) return null;
  for (const e of waiting.values()) {
    const r = e.request;
    if (r && r.id === requestId && safeEqual(r.secretHash, sha256(secret))) return { entry: e, request: r };
  }
  return null;
}

// Done (paired, said no, or gone): the screen waits afresh, under a new id, if it still asks
export function requestDone(entry) { waiting.delete(entry.key); }

// For the tests
export function forgetNearby() { waiting.clear(); }
