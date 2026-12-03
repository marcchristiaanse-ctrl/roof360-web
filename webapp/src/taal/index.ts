// Meertaligheid (vertalingen), opgezet zoals in de iOS-app (RoofLocalization.swift):
// elke tekst heeft een vaste code, bv. 'roof.media.photos.empty'. Nederlands is de basis;
// een andere taal is alleen een lijst met vertalingen. Ontbreekt een vertaling, dan
// tonen we de Nederlandse tekst, zodat er nooit een leeg veld of een code in beeld komt.
//
// App-taal (schermen) en rapporttaal (PDF, later ook mail) zijn los in te stellen, net als
// RoofLocalizationConfiguration in iOS. De keuze staat in deze browser (localStorage), niet
// in de database.
import { nl, type Sleutel } from './nl';
import { en } from './en';
import { de } from './de';
import { fr } from './fr';

export type { Sleutel };
export type Taal = 'nl' | 'en' | 'de' | 'fr';

type Vertaling = Partial<Record<Sleutel, string>>;
const lijsten: Record<Taal, Vertaling> = { nl, en, de, fr };

// Volgorde in de taalkeuze. naam = in de taal zelf, zodat iedereen zijn eigen taal herkent.
export const talen: { code: Taal; naam: string; locale: string }[] = [
  { code: 'nl', naam: 'Nederlands', locale: 'nl-NL' },
  { code: 'en', naam: 'English', locale: 'en-GB' },
  { code: 'de', naam: 'Deutsch', locale: 'de-DE' },
  { code: 'fr', naam: 'Français', locale: 'fr-FR' },
];

const OPSLAG_APP = 'roof360.taal.app';
const OPSLAG_RAPPORT = 'roof360.taal.rapport';

function lees(sleutel: string): Taal {
  try {
    const w = localStorage.getItem(sleutel);
    if (w && w in lijsten) return w as Taal;
  } catch { /* privé-venster: dan gewoon Nederlands */ }
  return 'nl';
}

let appTaal: Taal = lees(OPSLAG_APP);
let rapTaal: Taal = lees(OPSLAG_RAPPORT);
if (typeof document !== 'undefined') document.documentElement.lang = appTaal;

export const huidigeTaal = () => appTaal;
export const rapportTaal = () => rapTaal;
export const localeVan = (taal: Taal) => talen.find(x => x.code === taal)!.locale;
/** Locale voor getallen en datums in de schermen, bv. 'nl-NL'. */
export const locale = () => localeVan(appTaal);

/**
 * App-taal wijzigen. De pagina laadt daarna opnieuw, zodat echt alle teksten
 * (ook die buiten de schermen, zoals keuzelijsten) in de nieuwe taal staan.
 */
export function kiesTaal(taal: Taal) {
  try { localStorage.setItem(OPSLAG_APP, taal); } catch { /* niet erg */ }
  appTaal = taal;
  window.location.reload();
}
export function kiesRapportTaal(taal: Taal) {
  try { localStorage.setItem(OPSLAG_RAPPORT, taal); } catch { /* niet erg */ }
  rapTaal = taal;
}

/** Tekst in een bepaalde taal; {naam} in de tekst wordt vervangen door waarden.naam. */
export function tekstIn(taal: Taal, sleutel: Sleutel, waarden?: Record<string, string | number>): string {
  let s = lijsten[taal][sleutel] ?? nl[sleutel] ?? sleutel;
  if (waarden) s = s.replace(/\{(\w+)\}/g, (heel, naam: string) => naam in waarden ? String(waarden[naam]) : heel);
  return s;
}

/** Tekst in de app-taal. Gebruik: t('home.tile.projects.title') of t('projects.count', { n: 3 }). */
export const t = (sleutel: Sleutel, waarden?: Record<string, string | number>) => tekstIn(appTaal, sleutel, waarden);
/** Tekst in de rapporttaal (PDF). */
export const tr = (sleutel: Sleutel, waarden?: Record<string, string | number>) => tekstIn(rapTaal, sleutel, waarden);

// ── Getallen en datums ─────────────────────────────────────────────────────
// In plaats van overal toLocaleString('nl-NL'): zo volgen ze de gekozen taal
// (12,5 m in het Nederlands, 12.5 m in het Engels).

/** Getal met minimaal `min` en maximaal `max` cijfers achter de komma. */
export function getal(n: number, max = 2, min = 0, groeperen = true, loc = locale()): string {
  return n.toLocaleString(loc, { minimumFractionDigits: min, maximumFractionDigits: max, useGrouping: groeperen });
}
export function datum(iso: string | Date, opties: Intl.DateTimeFormatOptions, loc = locale()): string {
  return new Date(iso).toLocaleString(loc, opties);
}
/** Locale voor getallen en datums in rapporten (PDF), bv. 'en-GB'. */
export const rapportLocale = () => localeVan(rapTaal);
