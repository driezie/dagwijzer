// Light or dark. The colours are picked once when the app starts (constants/theme.ts), so every style sheet
// gets them without change; switching restarts the app in a blink. "Automatisch" follows the phone: when the
// phone switched while the app was away, the app restarts in the new look as soon as you come back to it.
import * as SecureStore from 'expo-secure-store';
import * as Updates from 'expo-updates';
import { useEffect } from 'react';
import { Appearance, AppState, DevSettings, Platform } from 'react-native';

import { donker, weergave, WEERGAVE_SLEUTEL, type Weergave } from '@/constants/theme';

export { weergave };

async function herstart() {
  if (Platform.OS === 'web') { globalThis.location?.reload(); return; }
  if (__DEV__) { DevSettings.reload(); return; }
  await Updates.reloadAsync();
}

export async function zetWeergave(w: Weergave) {
  if (w === weergave) return;
  if (Platform.OS === 'web') globalThis.localStorage?.setItem(WEERGAVE_SLEUTEL, w);
  else await SecureStore.setItemAsync(WEERGAVE_SLEUTEL, w);
  await herstart();
}

/** With "Automatisch": restart in the other look when the phone switched light or dark. */
export function useVolgTelefoon() {
  useEffect(() => {
    if (weergave !== 'auto') return;
    let wacht: ReturnType<typeof setTimeout> | undefined;
    // iOS flips the look for a moment while taking the app-switcher picture, so only look while the app is
    // in front, and give the phone a moment to settle after coming back.
    const kijk = () => {
      clearTimeout(wacht);
      wacht = setTimeout(() => {
        if (AppState.currentState === 'active' && (Appearance.getColorScheme() === 'dark') !== donker) void herstart();
      }, 400);
    };
    const a = Appearance.addChangeListener(kijk);
    const b = AppState.addEventListener('change', kijk);
    return () => { clearTimeout(wacht); a.remove(); b.remove(); };
  }, []);
}
