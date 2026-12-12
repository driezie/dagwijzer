// The phone's own key for the hub (contract: docs/API.md §1). It lives only in the secure store of the
// phone; nothing secret is in the app bundle. A 401 from the hub drops it and sends the user to "Koppelen".
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { useSyncExternalStore } from 'react';

export const STANDAARD_HUB = (process.env.EXPO_PUBLIC_HUB_URL || 'https://dagwijzer.driezie.studio').replace(/\/$/, '');

export type Session = { hub: string; sleutel: string; id: string; naam: string };
type State = { geladen: boolean; sessie: Session | null };

const KEY = 'dagwijzer.sessie';
let state: State = { geladen: false, sessie: null };
const luisteraars = new Set<() => void>();
const zet = (s: State) => { state = s; luisteraars.forEach((f) => f()); };

// The web build (only for a quick look on the pc) has no secure store; it keeps the session in memory.
const opslag = {
  lees: () => (Platform.OS === 'web' ? Promise.resolve(null) : SecureStore.getItemAsync(KEY)),
  schrijf: (v: string) => (Platform.OS === 'web' ? Promise.resolve() : SecureStore.setItemAsync(KEY, v)),
  wis: () => (Platform.OS === 'web' ? Promise.resolve() : SecureStore.deleteItemAsync(KEY)),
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
  zet({ geladen: true, sessie: null });
}

export const getSessie = () => state.sessie;

export function useSessie() {
  return useSyncExternalStore(
    (f) => { luisteraars.add(f); return () => luisteraars.delete(f); },
    () => state,
  );
}
