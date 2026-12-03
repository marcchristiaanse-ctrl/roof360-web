// De onderdelen (modules) van Roof360. Een bedrijf kan per onderdeel kiezen of het
// aanstaat; zie het plan "Roof360 met werkbon-module".
//
// De codes zijn taal-neutraal en gelijk aan die in de database-opzet voor abonnementen
// (roof360_modules: measure, service, maintenance, quote). Zolang die tabellen er nog
// niet zijn, staat hieronder vast welk onderdeel aan staat. Later leest de app dit per
// bedrijf uit de database; dan hoeft alleen statusVoorBedrijf() te veranderen.
//
// Let op: een onderdeel hier op "aan" zetten opent alleen het scherm. Het echte slot komt
// in de database (anders kan iemand een verborgen scherm alsnog openen).
import type { Sleutel } from './taal';

export type OnderdeelCode = 'measure' | 'service' | 'maintenance' | 'quote';
export type OnderdeelStatus = 'aan' | 'uit' | 'binnenkort';

export type Onderdeel = {
  code: OnderdeelCode;
  naam: Sleutel;
  kort: Sleutel;
  uitleg: Sleutel;
  punten: Sleutel[];
};

export const onderdelen: Onderdeel[] = [
  { code: 'measure', naam: 'module.measure.name', kort: 'module.measure.short', uitleg: 'module.measure.about',
    punten: ['module.measure.p1', 'module.measure.p2', 'module.measure.p3'] },
  { code: 'service', naam: 'module.service.name', kort: 'module.service.short', uitleg: 'module.service.about',
    punten: ['module.service.p1', 'module.service.p2', 'module.service.p3'] },
  { code: 'maintenance', naam: 'module.maintenance.name', kort: 'module.maintenance.short', uitleg: 'module.maintenance.about',
    punten: ['module.maintenance.p1', 'module.maintenance.p2', 'module.maintenance.p3'] },
  { code: 'quote', naam: 'module.quote.name', kort: 'module.quote.short', uitleg: 'module.quote.about',
    punten: ['module.quote.p1', 'module.quote.p2', 'module.quote.p3'] },
];

// Voorlopig: alleen Opname is gebouwd, de rest komt nog.
const vasteStatus: Record<OnderdeelCode, OnderdeelStatus> = {
  measure: 'aan', service: 'binnenkort', maintenance: 'binnenkort', quote: 'binnenkort',
};

export function statusVoorBedrijf(code: OnderdeelCode): OnderdeelStatus {
  return vasteStatus[code];
}

export const vindOnderdeel = (code: string) => onderdelen.find(o => o.code === code);

// Welk onderdeel was laatst gekozen op het startscherm (alleen in deze browser).
const OPSLAG = 'roof360.onderdeel';
export function laatsteOnderdeel(): OnderdeelCode {
  try {
    const w = localStorage.getItem(OPSLAG);
    if (w && vindOnderdeel(w) && statusVoorBedrijf(w as OnderdeelCode) === 'aan') return w as OnderdeelCode;
  } catch { /* privé-venster */ }
  return onderdelen.find(o => statusVoorBedrijf(o.code) === 'aan')?.code ?? 'measure';
}
export function bewaarOnderdeel(code: OnderdeelCode) {
  try { localStorage.setItem(OPSLAG, code); } catch { /* niet erg */ }
}
