// Light or dark, switched while the app runs: the colours (constants/theme.ts) change and every screen draws
// again in the new look, on the page you are on. "Automatisch" follows the phone, also when it switches
// while the app is open.
import * as SecureStore from 'expo-secure-store';
import { useEffect, useSyncExternalStore } from 'react';
import { Appearance, AppState, Platform } from 'react-native';

import { startWeergave, WEERGAVE_SLEUTEL, zetThema, type Weergave } from '@/constants/theme';

let keuze: Weergave = startWeergave;
const luisteraars = new Set<() => void>();
const abonneer = (f: () => void) => { luisteraars.add(f); return () => { luisteraars.delete(f); }; };
/** The choice now: Automatisch, Licht or Donker. */
export const useWeergave = () => useSyncExternalStore(abonneer, () => keuze, () => keuze);

const telefoonDonker = () => Appearance.getColorScheme() === 'dark';

/** Put the colours in line with the choice (and, for Automatisch, the phone). */
function pasToe() {
  zetThema(keuze === 'donker' || (keuze === 'auto' && telefoonDonker()) ? 'donker' : 'licht');
}

export async function zetWeergave(w: Weergave) {
  if (w === keuze) return;
  keuze = w;
  // Native parts (keyboard, alerts, pickers) follow too; 'unspecified' gives them back to the phone.
  if (Platform.OS !== 'web') Appearance.setColorScheme(w === 'auto' ? 'unspecified' : w === 'donker' ? 'dark' : 'light');
  pasToe();
  luisteraars.forEach((f) => f());
  if (Platform.OS === 'web') globalThis.localStorage?.setItem(WEERGAVE_SLEUTEL, w);
  else await SecureStore.setItemAsync(WEERGAVE_SLEUTEL, w);
}

/** With Automatisch: follow the phone when it switches light or dark. */
export function useVolgTelefoon() {
  useEffect(() => {
    let wacht: ReturnType<typeof setTimeout> | undefined;
    // iOS flips the look for a moment while taking the app-switcher picture, so only follow while the app is
    // in front, and give the phone a moment to settle after coming back.
    const kijk = () => {
      clearTimeout(wacht);
      wacht = setTimeout(() => { if (keuze === 'auto' && AppState.currentState === 'active') pasToe(); }, 300);
    };
    const a = Appearance.addChangeListener(kijk);
    const b = AppState.addEventListener('change', kijk);
    return () => { clearTimeout(wacht); a.remove(); b.remove(); };
  }, []);
}
