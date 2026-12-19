// Shapes of what the hub sends back (hub/server.js).
export type Status = {
  laatsteHartslag: number;
  online: boolean;
  offlineMinuten: number;
  tablet: {
    batterij?: number; laadt?: boolean; nu?: string; versie?: string; thema?: string;
    berichtGelezen?: { id: string; tijd: number } | null;
  };
  screenshotTijd: number;
  lijst: { laatst?: number; hartslag?: number; versie?: string; nu?: string; online: boolean; paginaOnline?: boolean; live: boolean; fout?: string | null; wachtend: number;
    /** The frame's screen is off for the night until then (missing on older hubs). */
    slaapTot?: number | null };
  agenda: { aantal: number; bijgewerkt: number; fout: string | null; bron: string | null };
  /** When someone last touched a screen (missing on hubs from before taps were logged). */
  laatsteBediening?: number | null;
  laatsteBericht: { id: string; tijd: number; van: string; tekst: string; opties?: string[]; tot?: string | null; gelezen?: { tijd: number; door?: string } | null } | null;
  antwoord: { id: string; tekst: string; tijd: number } | null;
  log: { tijd: number; tekst: string }[];
  /** Last colour theme chosen for the photo frame; missing on hubs from before this field. */
  thema?: string | null;
  /** Glass look on the screens (a test); missing on hubs from before this field. */
  glas?: boolean;
};

export type Foto = { id: string; tekst: string; beschrijving?: string; van: string; tijd: number };
export type Fotos = { fotos: Foto[]; familieToken: string; max: number };

export type Moment = { tijd: string; duur: number; titel: string; icoon: string; hint: string; dagen: number[]; melding?: boolean };
export type Dagdelen = { ochtend: number; middag: number; avond: number; nacht: number };
export type Ritme = { ritme: Moment[]; dagdelen: Dagdelen; standaard: boolean };

export type AgendaItem = { id?: string; titel: string; locatie: string; heleDag: boolean; datum: string; tijd: string | null; eindTijd: string | null;
  eindDatum?: string;
  /** Plain text with line breaks, at most 400 characters; empty when there is none. */
  beschrijving?: string;
  /** Hidden on the screens (held on the photo frame); can be put back. */
  verstopt?: boolean;
  /** In a Google calendar the app may change: can be removed from the app. */
  weghalen?: boolean;
  /** One occurrence of a repeating appointment: removing it only removes this one. */
  herhaalt?: boolean;
  /** Made in the app (missing on older hubs, and for everything from the calendar itself). */
  viaApp?: boolean };
/** `toevoegen` is missing on hubs from before appointments could be added in the app;
 *  `verstoppen` on hubs from before the app could hide an appointment itself (/api/beheer/agenda/verstop). */
export type Agenda = { items: AgendaItem[]; bijgewerkt: number; fout: string | null; bron?: string; verstoppen?: boolean;
  toevoegen?: { kan: true } | { kan: false; reden: 'geen-google' | 'opnieuw-koppelen' } };

export type Apparaat = { id: string; naam: string; platform: string; gemaakt: number; laatst: number; door: string; push: boolean; ikzelf: boolean;
  /** Set up the screen: the owner. */
  eigenaar?: boolean };
/** A kind can be missing on older hubs; the hub then uses its default (on: antwoord, gelezen, foto, bericht). */
export type Meldingen = { antwoord: boolean; gelezen?: boolean; storing: boolean; batterij: boolean; foto: boolean; agenda?: boolean;
  /** The frame goes into sleep mode at night and wakes up (missing on older hubs; missing counts as on). */
  slaap?: boolean;
  /** Another phone sends a message or starts watching the screen (missing on older hubs; missing counts as on). */
  bericht?: boolean; meekijken?: boolean };
export type Profiel = { naam: string; foto: boolean; versie: number };

/**
 * A birthday with its own photo (hub/src/features/birthdays.js). The photo belongs to the name, so it stays for
 * next year. `datum` is null for someone with a photo whose birthday is not in the agenda the hub fetches now.
 */
export type Verjaardag = { sleutel: string; naam: string; datum: string | null; leeftijd: number | null;
  foto: { id: string; tijd: number; door: string } | null };
/** `dagen`: how far ahead the hub fetches the agenda (AGENDA_DAGEN). */
export type Verjaardagen = { verjaardagen: Verjaardag[]; dagen: number; max: number };

