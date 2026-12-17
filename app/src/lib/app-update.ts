// Keeps the installed app (TestFlight, later the stores) on the newest JavaScript. On its own, expo-updates
// downloads a new version at one cold start and only runs it at the next; on an iPhone apps stay alive in the
// background, so that can take days. Here the app asks EAS Update at start and every time it comes back to the
// front, downloads a new version and starts it at once.
import * as SecureStore from 'expo-secure-store';
import * as Updates from 'expo-updates';
import { useEffect } from 'react';
import { AppState } from 'react-native';

import { meldOpDezeTelefoon } from './push';

// Ask at most once every five minutes (coming back to the app often costs nothing then).
const RUST = 5 * 60e3;
let laatst = 0;
let bezig = false;

async function kijk() {
  if (__DEV__ || !Updates.isEnabled || bezig || Date.now() - laatst < RUST) return;
  bezig = true;
  laatst = Date.now();
  try {
    const c = await Updates.checkForUpdateAsync();
    if (!c.isAvailable) return;
    const f = await Updates.fetchUpdateAsync();
    // Start the new version only while the app is in front: it reloads, as at a fresh start.
    if (f.isNew && AppState.currentState === 'active') await Updates.reloadAsync();
  } catch {
    // Offline, or the update server is away: the next time the app comes to the front tries again.
  } finally {
    bezig = false;
  }
}

// Once a new version from EAS Update runs, this phone gets one notification that the app was updated
// (feedback 17 December 2026). Not for the version inside the build, not in development, once per version.
// expo-notifications is only loaded then, a few seconds after the start (see push.ts on loading it at startup).
const GEMELD = 'nuenzo.update.gemeld';
async function meldBijgewerkt() {
  const id = Updates.updateId;
  if (__DEV__ || !Updates.isEnabled || Updates.isEmbeddedLaunch || !id) return;
  try {
    if (SecureStore.getItem(GEMELD) === id) return;
    await SecureStore.setItemAsync(GEMELD, id);
    await meldOpDezeTelefoon('nu en zo is bijgewerkt', 'Je gebruikt nu de nieuwste versie van de app.');
  } catch {
    // No notification is fine; the app itself works the same.
  }
}

export function useAppUpdates() {
  useEffect(() => {
    void kijk();
    const t = setTimeout(() => void meldBijgewerkt(), 3000);
    const a = AppState.addEventListener('change', (s) => { if (s === 'active') void kijk(); });
    return () => { clearTimeout(t); a.remove(); };
  }, []);
}
