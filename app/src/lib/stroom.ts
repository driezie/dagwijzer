// Live stream from the hub (WebSocket /stroom, hub README "Live stroom"). The hub tells the app at once
// when a screen goes on- or offline, when a message is delivered, read or answered, and when photos,
// profile, routine, calendar or theme change. Screens then refresh just that part; polling stays as fallback.
import { AppState } from 'react-native';

import { laadProfiel } from '@/lib/profiel';
import { getRitme, laadRitme } from '@/lib/ritme';
import { getSessie } from '@/lib/session';

export type StroomEvent = { type: string; deel?: string };

const luisteraars = new Set<(e: StroomEvent) => void>();
let ws: WebSocket | null = null;
let verbonden = false;
let pauze = 2000;
let opnieuw: ReturnType<typeof setTimeout> | undefined;
let stil: ReturnType<typeof setTimeout> | undefined;

/** Listen to every event from the hub; returns the unsubscribe function. */
export function luisterStroom(fn: (e: StroomEvent) => void) {
  luisteraars.add(fn);
  return () => { luisteraars.delete(fn); };
}

/** True while the live stream is open and signed in, so polling can step back. */
export const stroomVerbonden = () => verbonden;

// No word from the hub (not even its ping every 25 s) for 70 s: the connection is dead, start over.
function bewaak() {
  clearTimeout(stil);
  stil = setTimeout(() => ws?.close(), 70000);
}

function plan() {
  clearTimeout(opnieuw);
  opnieuw = setTimeout(verbind, pauze);
  pauze = Math.min(pauze * 2, 5 * 60000);
}

function verbind() {
  const s = getSessie();
  if (!s || ws || AppState.currentState !== 'active') return;
  const w = new WebSocket(`${s.hub.replace(/^http/, 'ws')}/stroom`);
  ws = w;
  // The key goes in the first message (works on every platform), never in the URL.
  w.onopen = () => { w.send(JSON.stringify({ type: 'hallo', sleutel: s.sleutel })); bewaak(); };
  w.onmessage = (m) => {
    if (ws !== w) return;
    bewaak();
    let e: StroomEvent;
    try { e = JSON.parse(String(m.data)); } catch { return; }
    if (e.type === 'ping') return;
    if (e.type === 'hallo') { verbonden = true; pauze = 2000; }
    if (e.type === 'gewijzigd' && e.deel === 'profiel') void laadProfiel(true);
    if (e.type === 'gewijzigd' && e.deel === 'ritme' && getRitme()) void laadRitme();
    luisteraars.forEach((f) => f(e));
  };
  w.onerror = () => {};
  w.onclose = (e) => {
    if (ws !== w) return;
    ws = null; verbonden = false; clearTimeout(stil);
    if (e.code !== 4001) plan();  // 4001: this phone is unpaired; the next request will tell the user
  };
}

function stop() {
  clearTimeout(opnieuw); clearTimeout(stil);
  const w = ws;
  ws = null; verbonden = false;
  w?.close();
}

/** Keeps the stream open while the app is in front and paired. Call once per key; returns the cleanup. */
export function startStroom() {
  pauze = 2000;
  verbind();
  const sub = AppState.addEventListener('change', (st) => {
    if (st === 'active') { pauze = 2000; verbind(); } else stop();
  });
  return () => { sub.remove(); stop(); };
}
