const tz = 'Europe/Amsterdam';

/** The way the photo frame's slideshow says when it is: "Woensdag middag" (screen/components/slideshow.js, drawClock; parts of the day as in shared/dagwijzer.js). */
export function dagEnDagdeel(t: number) {
  const dag = new Intl.DateTimeFormat('nl-NL', { timeZone: tz, weekday: 'long' }).format(new Date(t));
  const h = Number(new Intl.DateTimeFormat('nl-NL', { timeZone: tz, hour: 'numeric', hourCycle: 'h23' }).format(new Date(t)));
  const deel = h < 7 || h >= 22 ? 'nacht' : h < 12 ? 'ochtend' : h < 18 ? 'middag' : 'avond';
  return `${dag.charAt(0).toUpperCase()}${dag.slice(1)} ${deel}`;
}

export const uur = (t: number) => new Intl.DateTimeFormat('nl-NL', { timeZone: tz, hour: '2-digit', minute: '2-digit' }).format(new Date(t));

/** "zojuist", "5 minuten geleden", "gisteren 14:02", "ma 3 dec 09:10" */
export function geleden(t?: number | null) {
  if (!t) return 'nog nooit';
  const s = Math.round((Date.now() - t) / 1000);
  if (s < 60) return 'zojuist';
  const m = Math.round(s / 60);
  if (m < 60) return m === 1 ? '1 minuut geleden' : `${m} minuten geleden`;
  const dag = (d: Date) => new Intl.DateTimeFormat('nl-NL', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
  const vandaag = dag(new Date()), gisteren = dag(new Date(Date.now() - 864e5));
  if (dag(new Date(t)) === vandaag) return `vandaag ${uur(t)}`;
  if (dag(new Date(t)) === gisteren) return `gisteren ${uur(t)}`;
  return new Intl.DateTimeFormat('nl-NL', { timeZone: tz, weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(t));
}

export const datumKort = (iso: string) =>
  new Intl.DateTimeFormat('nl-NL', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(iso + 'T12:00:00Z'));

/** Days as used by the hub: 0 = Sunday … 6 = Saturday; shown Monday first. */
export const DAGEN: [string, string, number][] = [['ma', 'maandag', 1], ['di', 'dinsdag', 2], ['wo', 'woensdag', 3], ['do', 'donderdag', 4], ['vr', 'vrijdag', 5], ['za', 'zaterdag', 6], ['zo', 'zondag', 0]];

export function dagenTekst(dagen: number[]) {
  if (!dagen.length || dagen.length === 7) return 'Elke dag';
  return DAGEN.filter(([, , n]) => dagen.includes(n)).map(([k]) => k).join(', ');
}

/** A day as YYYY-MM-DD in Dutch time (pass `useNu()`; a bare `new Date()` in render gets memoised). */
export const dagVan = (d: Date) => d.toLocaleDateString('en-CA', { timeZone: tz });
/** YYYY-MM-DD plus `n` days. */
export const plusDagen = (iso: string, n: number) => new Date(Date.parse(`${iso}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
/** "donderdag 17 december" */
export const dagLang = (iso: string) =>
  new Intl.DateTimeFormat('nl-NL', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(iso + 'T12:00:00Z'));
