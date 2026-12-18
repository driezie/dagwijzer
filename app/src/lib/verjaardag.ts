// Words for a birthday with its own photo (screens verjaardagen.tsx and verjaardag.tsx).
import { dagLang, plusDagen } from './format';
import type { Verjaardag } from './types';

/** "Vandaag jarig, wordt 73", "Morgen jarig", "Zaterdag 19 december, wordt 13"; null without a date in the agenda. */
export function wanneerJarig(v: Verjaardag, vandaag: string): string | null {
  if (!v.datum) return null;
  const lang = dagLang(v.datum);
  const dag = v.datum === vandaag ? 'Vandaag jarig' : v.datum === plusDagen(vandaag, 1) ? 'Morgen jarig' : lang.charAt(0).toUpperCase() + lang.slice(1);
  return v.leeftijd ? `${dag}, wordt ${v.leeftijd}` : dag;
}
