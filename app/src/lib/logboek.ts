// What happened around oma's screen, for the activity log behind the bell on Vandaag. The hub keeps plain
// text lines ({ tijd, tekst }, newest first); this turns them into events with a kind, a plain title and an
// icon, joins photos sent one after another by the same person into one event, and links photo events to
// the photos themselves. Technical lines (push sent, e-mail, pairing codes) are kept but hidden by default.
import * as SecureStore from 'expo-secure-store';
import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';

import type { IconName } from '@/components/ui/icon';
import type { Foto, Status } from '@/lib/types';

/* ---------- Unread: everything newer than the last time the log was open on this phone ---------- */
const GEZIEN_SLEUTEL = 'nuenzo.logboek.gezien';
function leesGezien() {
  try {
    return Number(Platform.OS === 'web' ? globalThis.localStorage?.getItem(GEZIEN_SLEUTEL) : SecureStore.getItem(GEZIEN_SLEUTEL)) || 0;
  } catch {
    return 0;
  }
}
let gezien = leesGezien();
const luisteraars = new Set<() => void>();
const abonneer = (f: () => void) => { luisteraars.add(f); return () => { luisteraars.delete(f); }; };
const leesNu = () => gezien;
/** Up to which moment the log has been seen here (0: never). */
export const useGezien = () => useSyncExternalStore(abonneer, leesNu, leesNu);
export const huidigGezien = leesNu;

/** The log was open and showed everything up to `t`. */
export function markeerGezien(t: number) {
  if (t <= gezien) return;
  gezien = t;
  luisteraars.forEach((f) => f());
  const w = String(t);
  if (Platform.OS === 'web') globalThis.localStorage?.setItem(GEZIEN_SLEUTEL, w);
  else void SecureStore.setItemAsync(GEZIEN_SLEUTEL, w).catch(() => {});
}

/*
 * What this phone did itself (sending a message, adding a photo, watching along): the hub writes those in the
 * log too, but they are not news to you. Kept on the phone, the last 50 moments; a line within 20 seconds of
 * one of them (server and phone clocks differ a little) is yours.
 */
const EIGEN_SLEUTEL = 'nuenzo.logboek.eigen';
const EIGEN_MARGE = 20e3;
let eigen: number[] = (() => {
  try {
    const v = Platform.OS === 'web' ? globalThis.localStorage?.getItem(EIGEN_SLEUTEL) : SecureStore.getItem(EIGEN_SLEUTEL);
    const l = JSON.parse(v || '[]');
    return Array.isArray(l) ? l.filter((t) => typeof t === 'number') : [];
  } catch {
    return [];
  }
})();
/** This phone just changed something on the hub. */
export function noteerEigen() {
  eigen = [...eigen, Date.now()].slice(-50);
  const w = JSON.stringify(eigen);
  if (Platform.OS === 'web') globalThis.localStorage?.setItem(EIGEN_SLEUTEL, w);
  else void SecureStore.setItemAsync(EIGEN_SLEUTEL, w).catch(() => {});
}
const vanMij = (g: Gebeurtenis) => g.regels.every((r) => eigen.some((t) => Math.abs(t - r.tijd) < EIGEN_MARGE));

/** Is this event new since `sinds`? Technical lines and what this phone did itself never count. */
export const isNieuw = (g: Gebeurtenis, sinds: number) => g.soort !== 'techniek' && g.soort !== 'bediening' && g.tijd > sinds && !vanMij(g);

export type Soort = 'foto' | 'fotoWeg' | 'bericht' | 'antwoord' | 'afspraak' | 'routine' | 'telefoon' | 'scherm' | 'profiel' | 'agenda' | 'live' | 'bediening' | 'techniek';

export type Gebeurtenis = {
  /** Time of the newest line in the event: also its id in the address of the detail page. */
  tijd: number;
  soort: Soort;
  titel: string;
  sub?: string;
  icon: IconName;
  /** The hub lines this event is made of, newest first. */
  regels: { tijd: number; tekst: string }[];
  /** For photo events: the photos that are still there. */
  fotos: Foto[];
  /** For photo events: who sent them, when the hub knows. */
  van?: string;
};

type Regel = { re: RegExp; soort: Soort; icon: IconName; titel: (m: RegExpMatchArray) => string; sub?: (m: RegExpMatchArray) => string | undefined };

const REGELS: Regel[] = [
  { re: /^Foto ontvangen(?: van (.+?))?( \(familielink\))?$/, soort: 'foto', icon: 'photo', titel: (m) => `Foto toegevoegd${m[1] ? ` door ${m[1]}` : ''}`, sub: (m) => (m[2] ? 'Via de familielink' : undefined) },
  { re: /^Foto weggehaald( \(familielink\))?( op de fotolijst)?$/, soort: 'fotoWeg', icon: 'trash', titel: (m) => `Foto weggehaald${m[2] ? ' op de fotolijst' : ''}`, sub: (m) => (m[1] ? 'Via de familielink' : undefined) },
  { re: /^Opdracht klaargezet: bericht-weg/, soort: 'bericht', icon: 'chat', titel: () => 'Bericht van de fotolijst gehaald' },
  { re: /^Opdracht klaargezet: bericht(?: \((.*)\))?$/, soort: 'bericht', icon: 'chat', titel: () => 'Bericht verstuurd', sub: (m) => (m[1] ? `"${m[1]}"` : undefined) },
  { re: /^Oma antwoordde: (.+)$/, soort: 'antwoord', icon: 'heart', titel: (m) => `Oma antwoordde "${m[1]}"` },
  { re: /^Afspraak verstopt( op de fotolijst)?: (.+)$/, soort: 'afspraak', icon: 'calendar', titel: (m) => `Afspraak verstopt${m[1] ? ' op de fotolijst' : ''}`, sub: (m) => m[2] },
  { re: /^Afspraak toegevoegd(?: door (.+?))?: (.+) \((.+)\)$/, soort: 'afspraak', icon: 'calendar', titel: (m) => `Afspraak toegevoegd${m[1] ? ` door ${m[1]}` : ''}`, sub: (m) => m[2] },
  { re: /^Afspraak weggehaald(?: door (.+?))?: (.+) \((.+)\)$/, soort: 'afspraak', icon: 'trash', titel: (m) => `Afspraak weggehaald${m[1] ? ` door ${m[1]}` : ''}`, sub: (m) => m[2] },
  { re: /^Afspraak teruggezet: (.+)$/, soort: 'afspraak', icon: 'calendar', titel: () => 'Afspraak teruggezet', sub: (m) => m[1] },
  { re: /^Dagritme terug naar het standaardritme$/, soort: 'routine', icon: 'clock', titel: () => 'Routines terug naar standaard' },
  { re: /^Dagritme opgeslagen \((\d+) momenten?\)$/, soort: 'routine', icon: 'clock', titel: () => 'Routines aangepast', sub: (m) => `${m[1]} ${m[1] === '1' ? 'moment' : 'momenten'}` },
  { re: /^Telefoon gekoppeld: (.+?) \((.+)\)$/, soort: 'telefoon', icon: 'phone', titel: (m) => `${m[1]} doet mee`, sub: () => 'Telefoon gekoppeld' },
  { re: /^Telefoon ontkoppeld: (.+)$/, soort: 'telefoon', icon: 'phone', titel: (m) => `${m[1]} is ontkoppeld` },
  { re: /^Telefoon uitgelogd: (.+)$/, soort: 'telefoon', icon: 'phone', titel: (m) => `${m[1]} is uitgelogd` },
  { re: /^Telefoon heet nu (.+)$/, soort: 'telefoon', icon: 'phone', titel: (m) => `Een telefoon heet nu ${m[1]}` },
  { re: /^(.+) is (nu|geen) eigenaar$/, soort: 'telefoon', icon: 'phone', titel: (m) => `${m[1]} is ${m[2]} eigenaar` },
  { re: /^Naam van oma aangepast: (.+)$/, soort: 'profiel', icon: 'person', titel: () => 'Naam aangepast', sub: (m) => m[1] },
  { re: /^Profielfoto van oma (aangepast|terug naar de standaardfoto)$/, soort: 'profiel', icon: 'person', titel: (m) => (m[1] === 'aangepast' ? 'Profielfoto aangepast' : 'Profielfoto terug naar de standaardfoto') },
  { re: /^Google Agenda gekoppeld: (.+)$/, soort: 'agenda', icon: 'calendar', titel: () => 'Google Agenda gekoppeld', sub: (m) => m[1] },
  { re: /^Google Agenda ontkoppeld(?:: (.+))?$/, soort: 'agenda', icon: 'calendar', titel: () => 'Google Agenda ontkoppeld', sub: (m) => m[1] },
  { re: /live meekijken (gestart|gestopt)$/, soort: 'live', icon: 'live', titel: (m) => `Meekijken ${m[1]}` },
  { re: /^(Scherm weer online|.+ weer online)$/, soort: 'scherm', icon: 'wifi', titel: () => 'Weer online', sub: (m) => (m[1] === 'Scherm weer online' ? 'Het scherm' : m[1].replace(/ weer online$/, '')) },
  { re: /^(.+) offline$/, soort: 'scherm', icon: 'wifiOff', titel: () => 'Niet bereikbaar', sub: (m) => m[1] },
  { re: /^(Nieuw scherm (?:ingesteld|gekoppeld|klaar).*|Nieuw gezin gemaakt met een nieuw scherm)$/, soort: 'scherm', icon: 'scherm', titel: (m) => m[1] },
  // Sleep mode at night: "Fotolijst slaapt tot 07:00", "Fotolijst is wakker"
  { re: /^(.+) slaapt tot (.+)$/, soort: 'scherm', icon: 'moon', titel: () => 'Slaapstand aan', sub: (m) => `Het scherm staat weer aan om ${m[2]}` },
  { re: /^(.+) is wakker$/, soort: 'scherm', icon: 'sun', titel: () => 'Slaapstand uit', sub: () => 'Het scherm staat weer aan' },
  // A tap on the screen (a day, a week, a tab, a button): "Bediening op Fotolijst: Profiel geopend"
  { re: /^Bediening op (.+?): (.+)$/, soort: 'bediening', icon: 'scherm', titel: (m) => m[2], sub: (m) => (m[1] === 'Fotolijst' ? undefined : m[1]) },
  { re: /^Scherm weggehaald(?: \((.+)\))?$/, soort: 'scherm', icon: 'scherm', titel: () => 'Scherm weggehaald', sub: (m) => m[1] },
];

function lees(r: { tijd: number; tekst: string }): Gebeurtenis {
  for (const g of REGELS) {
    const m = r.tekst.match(g.re);
    if (m) return { tijd: r.tijd, soort: g.soort, icon: g.icon, titel: g.titel(m), sub: g.sub?.(m), regels: [r], fotos: [], van: g.soort === 'foto' ? m[1] : undefined };
  }
  return { tijd: r.tijd, soort: 'techniek', icon: 'info', titel: r.tekst, regels: [r], fotos: [] };
}

/** Photos sent one after another by the same person (at most 10 minutes apart) form one event. */
const SAMEN = 10 * 60e3;

export function gebeurtenissen(s: Pick<Status, 'log'> | null | undefined, fotos: Foto[] = []): Gebeurtenis[] {
  const uit: Gebeurtenis[] = [];
  for (const r of s?.log ?? []) {
    const g = lees(r);
    const vorige = uit[uit.length - 1];
    if (g.soort === 'foto' && vorige?.soort === 'foto' && vorige.van === g.van && vorige.regels[vorige.regels.length - 1].tijd - g.tijd < SAMEN) {
      vorige.regels.push(r);
      continue;
    }
    uit.push(g);
  }
  for (const g of uit) {
    if (g.soort !== 'foto') continue;
    // The hub writes the line right after saving the photo, so the photo's own time is within a few seconds.
    const tijden = g.regels.map((r) => r.tijd);
    g.fotos = fotos.filter((f) => tijden.some((t) => Math.abs(t - f.tijd) < 10e3)).sort((a, b) => b.tijd - a.tijd);
    const n = g.regels.length;
    if (n > 1) g.titel = `${n} foto's toegevoegd${g.van ? ` door ${g.van}` : ''}`;
  }
  return uit;
}

/** "Vandaag", "Gisteren" or "maandag 14 december", in Amsterdam time. */
export function dagKop(t: number, nu = Date.now()) {
  const dag = (x: number) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Amsterdam' }).format(new Date(x));
  if (dag(t) === dag(nu)) return 'Vandaag';
  if (dag(t) === dag(nu - 864e5)) return 'Gisteren';
  return new Intl.DateTimeFormat('nl-NL', { timeZone: 'Europe/Amsterdam', weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(t));
}

/* ---------- What the Logboek shows: chosen on this phone and kept ---------- */
export type Keuze = { bediening: boolean; techniek: boolean };
const KEUZE_SLEUTEL = 'nuenzo.logboek.keuze';
let keuze: Keuze = (() => {
  try {
    const v = Platform.OS === 'web' ? globalThis.localStorage?.getItem(KEUZE_SLEUTEL) : SecureStore.getItem(KEUZE_SLEUTEL);
    return { bediening: true, techniek: false, ...JSON.parse(v || '{}') };
  } catch {
    return { bediening: true, techniek: false };
  }
})();
const keuzeLuisteraars = new Set<() => void>();
const leesKeuze = () => keuze;
/** Which kinds of lines the Logboek shows on this phone. Taps on the screen are shown unless you hide them. */
export const useKeuze = () => useSyncExternalStore((f) => { keuzeLuisteraars.add(f); return () => { keuzeLuisteraars.delete(f); }; }, leesKeuze, leesKeuze);
export function zetKeuze(k: Partial<Keuze>) {
  keuze = { ...keuze, ...k };
  keuzeLuisteraars.forEach((f) => f());
  const w = JSON.stringify(keuze);
  if (Platform.OS === 'web') globalThis.localStorage?.setItem(KEUZE_SLEUTEL, w);
  else void SecureStore.setItemAsync(KEUZE_SLEUTEL, w).catch(() => {});
}
/** The whole log from the hub (GET /api/beheer/logboek): `aantal` lines, newest first, and how many there are. */
export type Logboek = { log: { tijd: number; tekst: string }[]; totaal: number };
