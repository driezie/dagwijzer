// The phone's own key for the hub (contract: docs/API.md §1). It lives only in the secure store of the
// phone; nothing secret is in the app bundle. A 401 from the hub drops it and sends the user to "Koppelen".
import { Image } from 'expo-image';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { useSyncExternalStore } from 'react';

const LIVE_HUB = 'https://api.nuenzo.nl';
/** Oma's first hub address. It points at the same hub as LIVE_HUB, so phones paired there keep their session as is. */
export const OUDE_HUB = 'https://dagwijzer.driezie.studio';
export const STANDAARD_HUB = (process.env.EXPO_PUBLIC_HUB_URL || LIVE_HUB).replace(/\/$/, '');

/**
 * `ingesteld: false` right after pairing: the short setup (name, notifications) still has to run. Older sessions have none.
 * `nieuwScherm`: this phone just set up a new screen (and is its owner), so the setup also asks who the screen is for.
 */
export type Session = { hub: string; sleutel: string; id: string; naam: string; ingesteld?: boolean; eigenaar?: boolean; nieuwScherm?: boolean };
type State = { geladen: boolean; sessie: Session | null };

// A build against another hub (the local test hub) keeps its own session, so the live pairing on the same phone stays
const KEY = STANDAARD_HUB === LIVE_HUB ? 'dagwijzer.sessie' : `dagwijzer.sessie.${STANDAARD_HUB.replace(/[^A-Za-z0-9]/g, '_')}`;
// Only on this phone and only when it is unlocked: the key never goes along in a backup or to a new phone.
const OPTIES: SecureStore.SecureStoreOptions = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };
let state: State = { geladen: false, sessie: null };
const luisteraars = new Set<() => void>();
const zet = (s: State) => { state = s; luisteraars.forEach((f) => f()); };

// The web build (only for a quick look on the pc) has no secure store. It keeps the session in memory,
// and during development in sessionStorage so a reload of the preview does not ask for a new code.
const devWeb = Platform.OS === 'web' && __DEV__ && typeof sessionStorage !== 'undefined';
const opslag = {
  lees: async () => (Platform.OS !== 'web' ? SecureStore.getItemAsync(KEY, OPTIES) : devWeb ? sessionStorage.getItem(KEY) : null),
  schrijf: async (v: string) => { if (Platform.OS !== 'web') await SecureStore.setItemAsync(KEY, v, OPTIES); else if (devWeb) sessionStorage.setItem(KEY, v); },
  wis: async () => { if (Platform.OS !== 'web') await SecureStore.deleteItemAsync(KEY, OPTIES); else if (devWeb) sessionStorage.removeItem(KEY); },
};

export async function laadSessie() {
  try {
    const ruw = await opslag.lees();
    zet({ geladen: true, sessie: ruw ? (JSON.parse(ruw) as Session) : null });
  } catch {
    zet({ geladen: true, sessie: null });
  }
}

export async function bewaarSessie(s: Session) {
  await opslag.schrijf(JSON.stringify(s));
  zet({ geladen: true, sessie: s });
}

export async function wisSessie() {
  await opslag.wis().catch(() => {});
  // Photos and screenshots of oma stay in the image cache otherwise
  await Promise.all([Image.clearDiskCache(), Image.clearMemoryCache()]).catch(() => {});
  zet({ geladen: true, sessie: null });
}

export const getSessie = () => state.sessie;

/** Changes fields of the stored session (name after setup, setup done). */
export async function werkSessieBij(deel: Partial<Session>) {
  if (!state.sessie) return;
  await bewaarSessie({ ...state.sessie, ...deel });
}

export function useSessie() {
  return useSyncExternalStore(
    (f) => { luisteraars.add(f); return () => luisteraars.delete(f); },
    () => state,
  );
}
