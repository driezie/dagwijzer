// Oma's name and photo as the screens show them (GET/POST /api/beheer/profiel). Shared by the home
// screen, Instellingen and the profile sheet. A hub without this route yet simply gives "Oma".
import { useSyncExternalStore } from 'react';

import { beeldBron, hub } from './api';
import type { Profiel } from './types';

const STANDAARD: Profiel = { naam: 'Oma', foto: false, versie: 0 };
let profiel: Profiel = STANDAARD;
let geladen = false;
const luisteraars = new Set<() => void>();
const zet = (p: Profiel) => { profiel = p; geladen = true; luisteraars.forEach((f) => f()); };

const abonneer = (f: () => void) => { luisteraars.add(f); return () => { luisteraars.delete(f); }; };

export function useProfiel() {
  return useSyncExternalStore(abonneer, () => profiel);
}

/** False until the hub has answered once, so screens can show a skeleton instead of the default "Oma". */
export function useProfielGeladen() {
  return useSyncExternalStore(abonneer, () => geladen);
}

export async function laadProfiel(opnieuw = false) {
  if (geladen && !opnieuw) return;
  try { zet(await hub<Profiel>('/api/beheer/profiel')); } catch { if (!geladen) zet(STANDAARD); }
}

/** `foto`: data URL, or null to go back to the photo built into the screens. */
export async function bewaarProfiel(wijziging: { naam?: string; foto?: string | null }) {
  zet(await hub<Profiel>('/api/beheer/profiel', wijziging));
}

/** The photo with the version in the address, so a new one is never served from the cache. */
export const profielBron = (p: Profiel) => (p.foto ? beeldBron(`/api/beheer/profiel.jpg?v=${p.versie}`) : null);
