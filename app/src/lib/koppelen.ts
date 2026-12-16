// Pairing this phone with the hub (docs/API.md §2 and §3): a pairing code, or Google with PKCE.
import * as Crypto from 'expo-crypto';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';

import { hubOpenbaar, HubFout } from './api';
import { bewaarSessie, getSessie, STANDAARD_HUB } from './session';

/** `nieuwScherm`: the code was a new screen's, and this phone is now its owner. */
type KoppelAntwoord = { sleutel: string; apparaat: { id: string; naam: string; eigenaar?: boolean }; nieuwScherm?: boolean };
const platform = Platform.OS === 'ios' || Platform.OS === 'android' ? Platform.OS : 'web';

/** The key travels with every request, so a release build only talks to a hub over https. */
export const normaliseerHub = (adres: string) => {
  let a = adres.trim().replace(/\/+$/, '');
  if (!/^https?:\/\//i.test(a)) a = 'https://' + a;
  if (!__DEV__ && !a.toLowerCase().startsWith('https://')) throw new HubFout('Het adres van de server moet met https:// beginnen.');
  return a;
};

async function klaar(hub: string, j: KoppelAntwoord) {
  await bewaarSessie({ hub, sleutel: j.sleutel, id: j.apparaat.id, naam: j.apparaat.naam, ingesteld: false,
    eigenaar: !!j.apparaat.eigenaar, nieuwScherm: !!j.nieuwScherm });
}

export async function koppelMetCode(hub: string, code: string, naam: string) {
  const j = await hubOpenbaar<KoppelAntwoord>(hub, '/api/app/koppel', { code, naam, platform });
  await klaar(hub, j);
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
