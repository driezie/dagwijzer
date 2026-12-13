// What happened around oma's screen, for the activity log behind the bell on Vandaag. The hub keeps plain
// text lines ({ tijd, tekst }, newest first); this turns them into events with a kind, a plain title and an
// icon, joins photos sent one after another by the same person into one event, and links photo events to
// the photos themselves. Technical lines (push sent, e-mail, pairing codes) are kept but hidden by default.
import type { IconName } from '@/components/ui/icon';
import type { Foto, Status } from '@/lib/types';

export type Soort = 'foto' | 'fotoWeg' | 'bericht' | 'antwoord' | 'afspraak' | 'routine' | 'telefoon' | 'scherm' | 'profiel' | 'agenda' | 'live' | 'techniek';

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

export function gebeurtenissen(s: Status | null | undefined, fotos: Foto[] = []): Gebeurtenis[] {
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
