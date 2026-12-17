// Talking to the hub. Every call sends the phone's key as a Bearer token (docs/API.md).
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { luisterTerug, zetBereik } from './bereik';
import { noteerEigen } from './logboek';
import { getSessie, useSessie, wisSessie } from './session';
import { luisterStroom, stroomVerbonden } from './stroom';

export class HubFout extends Error {
  constructor(message: string, public status = 0) { super(message); }
}

// A server that is gone (wrong address, Wi-Fi without internet) must not keep a button waiting for minutes.
const TIJDLIMIET = 30000;
function metLimiet(ms: number) {
  const c = new AbortController();
  setTimeout(() => c.abort(), ms);
  return c.signal;
}

/** Unpair this phone: forget the key here at once, then tell the hub in the background (also works offline). */
export async function uitloggen() {
  const s = getSessie();
  await wisSessie();
  if (s) {
    void fetch(`${s.hub}/api/app/uitloggen`, {
      method: 'POST', headers: { Authorization: `Bearer ${s.sleutel}`, 'Content-Type': 'application/json' }, body: '{}',
      signal: metLimiet(10000),
    }).catch(() => {});
  }
}

/**
 * 502, 503 and 504 without a message of the hub come from the proxy in front of it: the hub is restarting
 * (an update takes about 15 seconds). Reading calls try again a few times before they give up.
 */
const HERSTART = [502, 503, 504];
const OPNIEUW_NA = [2000, 4000, 8000];
const herstartFout = (status: number) => new HubFout('De server start even opnieuw. Probeer het over een minuut nog eens.', status);
const wacht = (ms: number) => new Promise((klaar) => setTimeout(klaar, ms));

/**
 * A reading call gets an address of its own each time. iOS keeps answers without cache headers (such as the
 * "site not available" page of the proxy during an update) and would otherwise give that old page back for
 * hours without asking the server; the hub itself always says no-store.
 */
const vers = (pad: string) => `${pad}${pad.includes('?') ? '&' : '?'}_=${Date.now()}`;

export async function hub<T = unknown>(pad: string, body?: unknown, opties: { methode?: string } = {}): Promise<T> {
  const s = getSessie();
  if (!s) throw new HubFout('Niet gekoppeld', 401);
  const methode = opties.methode ?? (body === undefined ? 'GET' : 'POST');
  for (let poging = 0; ; poging++) {
    let r: Response;
    try {
      r = await fetch(s.hub + (methode === 'GET' ? vers(pad) : pad), {
        method: methode,
        headers: { Authorization: `Bearer ${s.sleutel}`, ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: metLimiet(TIJDLIMIET),
      });
    } catch {
      zetBereik('geenVerbinding');
      throw new HubFout('Geen verbinding met de server. Controleer je internet.');
    }
    if (r.status === 401) {
      await wisSessie();
      throw new HubFout('Deze telefoon is niet meer gekoppeld.', 401);
    }
    const tekst = await r.text().catch(() => '');
    let j: unknown = {};
    try { j = tekst ? JSON.parse(tekst) : {}; } catch { /* not JSON: a page of the proxy in front of the hub */ }
    const melding = (j as { fout?: string }).fout;
    // A 502, 503 or 504 without a message of the hub: the hub itself is not answering.
    zetBereik(!melding && HERSTART.includes(r.status) ? 'herstart' : 'ok');
    if (r.ok) {
      // A change made from here: the log line it gives is not news on this phone (lib/logboek.ts).
      if (methode !== 'GET') noteerEigen();
      return j as T;
    }
    if (melding) throw new HubFout(melding, r.status);
    if (!HERSTART.includes(r.status)) throw new HubFout(`Er ging iets mis (${r.status})`, r.status);
    // Only reading calls are tried again: a POST might have arrived after all.
    if (methode !== 'GET' || poging >= OPNIEUW_NA.length) throw herstartFout(r.status);
    await wacht(OPNIEUW_NA[poging]);
  }
}

/** Public calls without a key (pairing). */
export async function hubOpenbaar<T = unknown>(basis: string, pad: string, body: unknown): Promise<T> {
  let r: Response;
  try {
    r = await fetch(basis + pad, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: metLimiet(TIJDLIMIET) });
  } catch {
    throw new HubFout('Geen verbinding met de server. Controleer je internet en het adres.');
  }
  const j = await r.json().catch(() => ({}));
  const melding = (j as { fout?: string }).fout;
  if (!r.ok) throw melding ? new HubFout(melding, r.status) : HERSTART.includes(r.status) ? herstartFout(r.status) : new HubFout(`Er ging iets mis (${r.status})`, r.status);
  return j as T;
}

/** Headers for images that need the key (expo-image `source.headers`). */
export function beeldBron(pad: string) {
  const s = getSessie();
  return s ? { uri: s.hub + pad, headers: { Authorization: `Bearer ${s.sleutel}` } } : undefined;
}

/**
 * Loads data from the hub, again every `elke` ms while the app is in front, and on demand (`vernieuw`).
 * Keeps the last good data when a refresh fails.
 */
// Which live stream events (lib/stroom.ts) make which route stale.
const STROOM_SOORTEN: Record<string, string[]> = {
  '/api/beheer/status': ['hallo', 'status', 'bericht', 'logboek', 'gewijzigd:thema', 'gewijzigd:profiel'],
  '/api/beheer/logboek': ['hallo', 'logboek'],
  '/api/beheer/fotos': ['gewijzigd:fotos'],
  '/api/beheer/agenda': ['gewijzigd:agenda'],
  '/api/beheer/verjaardagen': ['gewijzigd:verjaardagen', 'gewijzigd:agenda'],
};

// Every screen that shows the same data gets each fresh copy, whoever loaded it: so the hourglass on the
// Berichten tab follows at once when Berichten loads the status after sending (not only via the live stream).
const delers = new Map<string, Set<(d: unknown) => void>>();
function deel(pad: string, d: unknown) { delers.get(pad)?.forEach((zet) => zet(d)); }

export function useHub<T>(pad: string, elke = 0) {
  const [data, setData] = useState<T | null>(null);
  const [fout, setFout] = useState<string | null>(null);
  const [bezig, setBezig] = useState(true);
  const levend = useRef(true);
  // Load again when this phone gets (another) key, e.g. right after pairing.
  const sleutel = useSessie().sessie?.sleutel;

  // Results are only applied in promise callbacks, never synchronously in the effect.
  const haal = useCallback(() => (sleutel ? hub<T>(pad) : Promise.reject(new HubFout('Niet gekoppeld.'))).then(
    (d) => { if (levend.current) { setData(d); setFout(null); } deel(pad, d); },
    (e: Error) => { if (levend.current) setFout(e.message); },
  ).finally(() => { if (levend.current) setBezig(false); }), [pad, sleutel]);

  const vernieuw = useCallback(async () => { setBezig(true); await haal(); }, [haal]);

  useEffect(() => {
    const zet = (d: unknown) => { if (levend.current) setData(d as T); };
    const set = delers.get(pad) ?? new Set();
    set.add(zet); delers.set(pad, set);
    return () => { set.delete(zet); if (!set.size) delers.delete(pad); };
  }, [pad]);

  // Load on mount, again when the screen comes back into view (after a sheet closes), and every `elke` ms
  // while in front. The first focus is skipped: native tabs on web do not always send it, so mount loads.
  const gezien = useRef(false);
  useFocusEffect(useCallback(() => {
    if (gezien.current) void haal();
    gezien.current = true;
  }, [haal]));
  // The live stream says when this data changed; then load at once (bundled, bursts come in together).
  // Load again as soon as the hub is back after it was gone (components/server-weg.tsx).
  useEffect(() => luisterTerug(() => void haal()), [haal]);
  useEffect(() => {
    const soorten = STROOM_SOORTEN[pad.split('?')[0]];
    if (!soorten) return;
    let t: ReturnType<typeof setTimeout> | undefined;
    const uit = luisterStroom((e) => {
      if (!soorten.includes(e.deel ? `${e.type}:${e.deel}` : e.type)) return;
      clearTimeout(t);
      t = setTimeout(() => void haal(), 150);
    });
    return () => { uit(); clearTimeout(t); };
  }, [pad, haal]);
  useEffect(() => {
    levend.current = true;
    void haal();
    if (!elke) return () => { levend.current = false; };
    // While the live stream is open it brings changes; polling then only runs once a minute as a safety net.
    let laatst = Date.now();
    const t = setInterval(() => {
      if (AppState.currentState !== 'active') return;
      if (stroomVerbonden() && Date.now() - laatst < 60000) return;
      laatst = Date.now();
      void haal();
    }, elke);
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') void haal(); });
    return () => { levend.current = false; clearInterval(t); sub.remove(); };
  }, [haal, elke]);

  return { data, fout, bezig, vernieuw, setData };
}

/** Command for the screen (existing route /api/beheer/opdracht). */
export const opdracht = (type: string, waarde?: unknown) => hub('/api/beheer/opdracht', { type, waarde: waarde ?? null });
