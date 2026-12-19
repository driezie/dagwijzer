// Whether the hub answers. While it does not, components/server-weg.tsx covers the whole app (nothing can be
// done then) and keeps asking until it is back; after that every screen loads again by itself.
import { useSyncExternalStore } from 'react';

import { getSessie } from './session';

/** ok, or why not: the server is restarting (the proxy answers for it) or there is no connection at all. */
export type Bereik = 'ok' | 'herstart' | 'geenVerbinding';

let bereik: Bereik = 'ok';
const luisteraars = new Set<() => void>();
const terug = new Set<() => void>();

export function zetBereik(b: Bereik) {
  if (b === bereik) return;
  const wasWeg = bereik !== 'ok';
  bereik = b;
  luisteraars.forEach((f) => f());
  if (wasWeg && b === 'ok') terug.forEach((f) => f());
}

const abonneer = (f: () => void) => { luisteraars.add(f); return () => { luisteraars.delete(f); }; };
const lees = () => bereik;
export const useBereik = () => useSyncExternalStore(abonneer, lees, lees);

/** Called each time the hub answers again after it was gone. */
export function luisterTerug(f: () => void) {
  terug.add(f);
  return () => { terug.delete(f); };
}

/** Ask the hub whether it is up. Needs no key; a fresh address so iOS never answers from its cache. */
export async function peilServer(): Promise<boolean> {
  const s = getSessie();
  if (!s) { zetBereik('ok'); return true; }
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), 8000);
  try {
    const r = await fetch(`${s.hub}/health?_=${Date.now()}`, { signal: c.signal });
    zetBereik(r.ok ? 'ok' : 'herstart');
    return r.ok;
  } catch {
    zetBereik('geenVerbinding');
    return false;
  } finally {
    clearTimeout(t);
  }
}
