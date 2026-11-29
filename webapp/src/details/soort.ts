// Wat elk soort opname-onderdeel moet kunnen (HWA, Lichtkoepels, Grind, ...).
import type { FC } from 'react';
import type { Dakvlak } from '../opslaan';
import type { Data, Detail, Onderdeel } from './opslag';

// details = alle details van dit dakvlak; omtrek = lengte van alle dakranden (op schaal), null als
// de contour niet gesloten is (iOS roofEdgePerimeterMeters bij isClosed)
// fotos = aantal foto's per detail-id (voor de Gereed-controles die een foto eisen)
// t = bedrijf (tenant), gebruiker = ingelogde gebruiker (voor persoonlijke voorkeursmaten)
export type Omgeving = { dakvlak: Dakvlak; details: Detail[]; omtrek: number | null; fotos: Record<string, number>; t: string; gebruiker: string | null };
export type FormProps = {
  data: Data; zet: (wijziging: Data) => void;
  aantal: number; zetAantal: (n: number) => void;
  code: string; omgeving: Omgeving; detail: Detail;
};

// Eigen scherm in plaats van de standaardlijst (Overige details: openklapbare kaarten)
export type SchermProps = { t: string; onderdeel: Onderdeel; omgeving: Omgeving; opnieuw: () => Promise<unknown>; setFout: (f: string | null) => void };

export type Soort = {
  soort: string;           // section_type, zoals in iOS (rainwater_outlet, ...)
  naam: string;            // titel van het scherm (navigationTitle)
  enkel?: boolean;         // één invulscherm per dakvlak (Airco, Dakluik, ...), geen lijst
  code: (n: number) => string;
  lijstKop: string;        // kopje boven de lijst
  leeg: string;            // "Nog geen ... geregistreerd"
  geen: string;            // samenvatting als er niets is
  toevoegen: string;       // "+ ... toevoegen"
  kopieer?: string;        // tekst van de kopieerknop (standaard "Kopieer")
  enkelvoud: string;       // "Hemelwaterafvoer", voor meldingen en verwijderen
  verwijderTekst?: (code: string) => string;
  heeftAantal?: boolean;   // heeft een veld Aantal (standaard ja)
  nieuw: () => Data;
  regel: (d: Detail, o: Omgeving) => { kop: string; sub: string[]; let?: string }; // let = oranje regel (iOS .orange)
  samenvatting?: (ds: Detail[], o: Omgeving) => { label?: string; tekst: string; grijs?: boolean }[];
  notitie?: boolean;       // "Advies/opmerking opnemer" bij het onderdeel zelf (onder de lijst)
  notitieKop?: string;     // andere kop voor die notitie (PV panelen: "Opmerking / advies")
  kopie?: (d: Data) => Data; // wat er bij Kopieer anders gaat (iOS copyTechnicalValues)
  suffix: (ds: Detail[], o: Omgeving) => string; // achter de status in het opname-overzicht
  nvtKan?: (ds: Detail[]) => boolean;           // mag "Niet aanwezig / N.v.t." (standaard ja)
  gereed?: (ds: Detail[], o: Omgeving) => string | null; // foutmelding als Gereed melden nog niet mag
  controleer?: (data: Data, aantal: number) => string | null; // foutmelding bij opslaan
  Formulier: FC<FormProps>;
  Scherm?: FC<SchermProps>;
};

export const totaalAantal = (ds: Detail[]) => ds.reduce((s, d) => s + Math.max(1, d.quantity), 0);
export const twee = (n: number) => String(n).padStart(2, '0');
export const stukSuffix = (ds: Detail[]) => { const n = totaalAantal(ds); return n > 0 ? ` · ${n} st.` : ''; };
