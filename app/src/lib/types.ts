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
  lijst: { laatst?: number; hartslag?: number; versie?: string; nu?: string; online: boolean; paginaOnline?: boolean; live: boolean; fout?: string | null; wachtend: number };
  agenda: { aantal: number; bijgewerkt: number; fout: string | null; bron: string | null };
  laatsteBericht: { id: string; tijd: number; van: string; tekst: string; opties?: string[]; tot?: string | null; gelezen?: { tijd: number; door?: string } | null } | null;
  antwoord: { id: string; tekst: string; tijd: number } | null;
  log: { tijd: number; tekst: string }[];
  /** Last colour theme chosen for the photo frame; missing on hubs from before this field. */
  thema?: string | null;
};

export type Foto = { id: string; tekst: string; van: string; tijd: number };
export type Fotos = { fotos: Foto[]; familieToken: string; max: number };

export type Moment = { tijd: string; duur: number; titel: string; icoon: string; hint: string; dagen: number[]; melding?: boolean };
export type Dagdelen = { ochtend: number; middag: number; avond: number; nacht: number };
export type Ritme = { ritme: Moment[]; dagdelen: Dagdelen; standaard: boolean };

export type AgendaItem = { id?: string; titel: string; locatie: string; heleDag: boolean; datum: string; tijd: string | null; eindTijd: string | null;
  /** Hidden on the screens (held on the photo frame); can be put back. */
  verstopt?: boolean;
  /** Made in the app and kept by the hub (no Google linked). */
  eigen?: boolean;
  /** The app may delete it (own, or in Google Agenda with write access). */
  wisbaar?: boolean };
/** Where a new appointment from the app goes; `kan: false` when Google is linked for reading only. */
export type AgendaToevoegen = { kan: boolean; waar: string; uitleg?: string; opnieuwKoppelen?: boolean };
export type Agenda = { items: AgendaItem[]; bijgewerkt: number; fout: string | null; bron?: string;
  /** Missing on hubs from before appointments could be added in the app. */
  toevoegen?: AgendaToevoegen };

export type Apparaat = { id: string; naam: string; platform: string; gemaakt: number; laatst: number; door: string; push: boolean; ikzelf: boolean;
  /** Set up the screen: the owner. */
  eigenaar?: boolean };
/** `gelezen` is missing on hubs from before that kind existed; missing counts as on. */
export type Meldingen = { antwoord: boolean; gelezen?: boolean; storing: boolean; batterij: boolean; foto: boolean; agenda?: boolean };
export type Profiel = { naam: string; foto: boolean; versie: number };

