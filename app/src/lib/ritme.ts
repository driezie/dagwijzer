// The daily routine, shared by the Routines page and the edit sheet. Every change is saved at once
// (POST /api/beheer/ritme with the whole list); the screen takes it over immediately, the frame within 5 minutes.
import { useSyncExternalStore } from 'react';

import { hub } from './api';
import type { Dagdelen, Moment, Ritme } from './types';

type State = { ritme: Ritme | null; fout: string | null; bezig: boolean };
let state: State = { ritme: null, fout: null, bezig: false };
const luisteraars = new Set<() => void>();
const zet = (s: Partial<State>) => { state = { ...state, ...s }; luisteraars.forEach((f) => f()); };

export function useRitme() {
  return useSyncExternalStore((f) => { luisteraars.add(f); return () => luisteraars.delete(f); }, () => state);
}
export const getRitme = () => state.ritme;

export async function laadRitme() {
  zet({ bezig: true });
  try { zet({ ritme: await hub<Ritme>('/api/beheer/ritme'), fout: null }); }
  catch (e) { zet({ fout: (e as Error).message }); }
  finally { zet({ bezig: false }); }
}

async function bewaar(ritme: Moment[], dagdelen: Dagdelen) {
  await hub('/api/beheer/ritme', { ritme, dagdelen });
  await laadRitme();
}

/** index = -1 adds a new moment. */
export async function bewaarMoment(index: number, m: Moment) {
  const r = state.ritme;
  if (!r) throw new Error('De routines zijn nog niet geladen.');
  const lijst = [...r.ritme];
  if (index < 0) lijst.push(m); else lijst[index] = m;
  await bewaar(lijst, r.dagdelen);
}

export async function haalMomentWeg(index: number) {
  const r = state.ritme;
  if (!r) return;
  await bewaar(r.ritme.filter((_, i) => i !== index), r.dagdelen);
}

export async function bewaarDagdelen(d: Pick<Dagdelen, 'ochtend' | 'nacht'>) {
  const r = state.ritme;
  if (!r) return;
  await bewaar(r.ritme, { ...r.dagdelen, ...d });
}

export async function standaardRitme() {
  await hub('/api/beheer/ritme', { standaard: true });
  await laadRitme();
}
