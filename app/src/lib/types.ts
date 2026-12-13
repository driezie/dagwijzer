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
};

export type Foto = { id: string; tekst: string; van: string; tijd: number };
export type Fotos = { fotos: Foto[]; familieToken: string; max: number };

export type Moment = { tijd: string; duur: number; titel: string; icoon: string; hint: string; dagen: number[]; melding?: boolean };
export type Dagdelen = { ochtend: number; middag: number; avond: number; nacht: number };
export type Ritme = { ritme: Moment[]; dagdelen: Dagdelen; standaard: boolean };

export type AgendaItem = { titel: string; locatie: string; heleDag: boolean; datum: string; tijd: string | null; eindTijd: string | null };
export type Agenda = { items: AgendaItem[]; bijgewerkt: number; fout: string | null; bron?: string };

export type Apparaat = { id: string; naam: string; platform: string; gemaakt: number; laatst: number; door: string; push: boolean; ikzelf: boolean };
/** `gelezen` is missing on hubs from before that kind existed; missing counts as on. */
export type Meldingen = { antwoord: boolean; gelezen?: boolean; storing: boolean; batterij: boolean; foto: boolean };
export type Profiel = { naam: string; foto: boolean; versie: number };

/** The old tablet (dagritme.html) only counts while it has been seen in the past week; the photo frame is the main screen. */
export const tabletInGebruik = (s: Status) => !!s.laatsteHartslag && Date.now() - s.laatsteHartslag < 7 * 24 * 3600e3;
