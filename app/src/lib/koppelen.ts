// Pairing this phone with the hub (docs/API.md §2 and §3): a pairing code, or Google with PKCE.
import Constants from 'expo-constants';
import * as Crypto from 'expo-crypto';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';

import { hubOpenbaar, HubFout } from './api';
import { bewaarSessie, getSessie, STANDAARD_HUB } from './session';

/**
 * `nieuwScherm`: the code was a new screen's, and this phone is now its owner. `scherm`: the frame it paired with
 * (its model), `voor`: who the household's screen is for (when known).
 */
export type KoppelAntwoord = {
  sleutel: string; apparaat: { id: string; naam: string; eigenaar?: boolean }; nieuwScherm?: boolean;
  scherm?: { model: string }; voor?: string | null;
};
const platform = Platform.OS === 'ios' || Platform.OS === 'android' ? Platform.OS : 'web';

/** The key travels with every request, so a release build only talks to a hub over https. */
export const normaliseerHub = (adres: string) => {
  let a = adres.trim().replace(/\/+$/, '');
  if (!/^https?:\/\//i.test(a)) a = 'https://' + a;
  if (!__DEV__ && !a.toLowerCase().startsWith('https://')) throw new HubFout('Het adres van de server moet met https:// beginnen.');
  return a;
};

export async function klaar(hub: string, j: KoppelAntwoord) {
  await bewaarSessie({ hub, sleutel: j.sleutel, id: j.apparaat.id, naam: j.apparaat.naam, ingesteld: false,
    eigenaar: !!j.apparaat.eigenaar, nieuwScherm: !!j.nieuwScherm });
}

/** Pair with a code, without keeping the session yet (the screen shows its "paired" moment first, then calls klaar). */
export function koppelCode(hub: string, code: string, naam: string) {
  return hubOpenbaar<KoppelAntwoord>(hub, '/api/app/koppel', { code, naam, platform });
}

export async function koppelMetCode(hub: string, code: string, naam: string) {
  await klaar(hub, await koppelCode(hub, code, naam));
}

/* ---------- Nearby: a screen on the same network that waits to be paired (docs/API.md, "In de buurt") ---------- */

/** lokaal: the screen's address at home ("192.168.1.20:8467"); null for an older frame that does not tell it. */
export type GevondenScherm = { id: string; model: string; soort: 'nieuw' | 'lijst'; lokaal?: string | null };
export type Verzoek = { verzoek: string; geheim: string; verloopt: number };
export type VerzoekStatus = { status: 'wacht' | 'nee' | 'verlopen' | 'onbekend' } | ({ status: 'gekoppeld' } & KoppelAntwoord);

/** Screens that wait on this phone's network: a new frame on its welcome page, or a frame with Telefoon koppelen open. */
export async function zoekInDeBuurt(hub: string) {
  return (await hubOpenbaar<{ schermen: GevondenScherm[] }>(hub, '/api/app/zoek', { platform })).schermen;
}
// Checking on the wifi needs the iOS text for "Lokaal netwerk" (NSLocalNetworkUsageDescription) and plain http to the
// home network on Android: both came with app version 1.0.2. An older build skips it and trusts the hub alone.
const versie = (v: string | undefined) => (v ?? '0').split('.').map((x) => Number(x) || 0);
const vanaf = (v: string | undefined, min: string) => {
  const a = versie(v), b = versie(min);
  for (let i = 0; i < 3; i++) if ((a[i] ?? 0) !== (b[i] ?? 0)) return (a[i] ?? 0) > (b[i] ?? 0);
  return true;
};
export const wifiCheck = Platform.OS === 'web' || vanaf(Constants.expoConfig?.version, '1.0.2');

/** Whether this phone sees the screen on the home wifi: the screen answers on its address at home with the id the hub
 *  gave it. The first try makes iOS ask for "Lokaal netwerk"; until that is allowed the answer is simply no. */
export async function opWifi(s: GevondenScherm, ms = 1500): Promise<boolean> {
  if (!s.lokaal || !/^(10|172|192)\.\d{1,3}\.\d{1,3}\.\d{1,3}:\d{4,5}$/.test(s.lokaal)) return false;
  const stop = new AbortController();
  const klok = setTimeout(() => stop.abort(), ms);
  try {
    const r = await fetch(`http://${s.lokaal}/nuenzo`, { signal: stop.signal, cache: 'no-store' });
    return r.ok && ((await r.json()) as { id?: string }).id === s.id;
  } catch {
    return false;
  } finally {
    clearTimeout(klok);
  }
}

/** Ask a screen to pair; the person at the screen answers with a tap. */
export function vraagKoppelen(hub: string, scherm: GevondenScherm) {
  return hubOpenbaar<Verzoek>(hub, '/api/app/verzoek', { platform, scherm: scherm.id });
}
/** The answer: still waiting, no, expired, or paired (then with the same answer as a code). A 404 means it is gone. */
export async function verzoekStatus(hub: string, v: Verzoek): Promise<VerzoekStatus> {
  try {
    return await hubOpenbaar<VerzoekStatus>(hub, '/api/app/verzoek/status', { platform, verzoek: v.verzoek, geheim: v.geheim });
  } catch (e) {
    if (e instanceof HubFout && e.status === 404) return { status: 'onbekend' };
    throw e;
  }
}

/** "denver PFF-1081" → "Denver PFF-1081": how the app names the frame it found. */
export function modelNaam(model?: string) {
  const m = (model ?? '').trim();
  if (!m) return 'Scherm';
  return m.charAt(0).toUpperCase() + m.slice(1);
}

const base64url = (b: Uint8Array) => {
  const tekens = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  let uit = '';
  for (let i = 0; i < b.length; i += 3) {
    const n = (b[i] << 16) | ((b[i + 1] ?? 0) << 8) | (b[i + 2] ?? 0);
    uit += tekens[(n >> 18) & 63] + tekens[(n >> 12) & 63];
    if (i + 1 < b.length) uit += tekens[(n >> 6) & 63];
    if (i + 2 < b.length) uit += tekens[n & 63];
  }
  return uit;
};

/** Google: opens the hub's Google sign-in in the system browser, then exchanges the code with our verifier. */
export async function koppelMetGoogle(hub: string, naam: string) {
  const verifier = base64url(Crypto.getRandomBytes(32)); // 43 characters
  const hash = await Crypto.digest(Crypto.CryptoDigestAlgorithm.SHA256, new TextEncoder().encode(verifier));
  const uitdaging = base64url(new Uint8Array(hash));
  // dagwijzer://koppelen in a build; exp://…/--/koppelen in Expo Go (the hub allows that only with APP_DEV=aan)
  const terug = Linking.createURL('koppelen');
  const q = new URLSearchParams({ doel: 'app', terug, uitdaging });
  const r = await WebBrowser.openAuthSessionAsync(`${hub}/auth/google?${q}`, terug);
  if (r.type !== 'success') throw new HubFout('Inloggen met Google is afgebroken.');
  const { queryParams } = Linking.parse(r.url);
  const fout = queryParams?.fout;
  if (fout === 'geen-toegang') throw new HubFout('Dit Google-account heeft geen toegang. Vraag een koppelcode aan iemand die al beheert.');
  if (fout || typeof queryParams?.code !== 'string') throw new HubFout('Inloggen met Google lukte niet. Probeer het opnieuw.');
  const j = await hubOpenbaar<KoppelAntwoord>(hub, '/api/app/koppel', { google: queryParams.code, verifier, naam, platform });
  await klaar(hub, j);
}

const CODE = /^[2-9A-HJKMNP-Z]{8}$/;
/**
 * Reads what the camera saw or a link opened: the QR on the photo frame (https://<hub>/k/K7QM3XPA),
 * the app link from that page (dagwijzer://koppelen?koppel=K7QM3XPA&hub=…) or a bare code.
 */
export function leesKoppelLink(tekst: string): { code: string; hub?: string } | null {
  const t = tekst.trim();
  const kaal = t.toUpperCase().replace(/[\s-]/g, '');
  if (CODE.test(kaal)) return { code: kaal };
  try {
    const u = new URL(t);
    const pad = u.pathname.match(/\/k\/([^/?#]+)\/?$/);
    if (pad && /^https?:$/.test(u.protocol)) {
      const code = pad[1].toUpperCase().replace(/-/g, '');
      return CODE.test(code) ? { code, hub: u.origin } : null;
    }
    const koppel = u.searchParams.get('koppel');
    if (koppel) {
      const code = koppel.toUpperCase().replace(/[\s-]/g, '');
      const hub = u.searchParams.get('hub') ?? undefined;
      return CODE.test(code) ? { code, hub: hub && /^https?:\/\//i.test(hub) ? hub : undefined } : null;
    }
  } catch {
    // not a link
  }
  return null;
}

/**
 * Development only: with EXPO_PUBLIC_DEV_KOPPELCODE set, a phone without a session pairs itself with that
 * code and skips the short setup, so testing against a local hub needs no typing. Never in a release build.
 */
export async function devKoppel() {
  const code = process.env.EXPO_PUBLIC_DEV_KOPPELCODE;
  if (!__DEV__ || !code || getSessie()) return;
  const j = await hubOpenbaar<KoppelAntwoord>(STANDAARD_HUB, '/api/app/koppel', { code: code.replace(/-/g, ''), naam: 'Dev', platform });
  await bewaarSessie({ hub: STANDAARD_HUB, sleutel: j.sleutel, id: j.apparaat.id, naam: j.apparaat.naam, ingesteld: true, eigenaar: !!j.apparaat.eigenaar });
}
