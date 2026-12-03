// De onderdelen (modules) van Roof360. Een bedrijf kan per onderdeel kiezen of het
// aanstaat; zie het plan "Roof360 met werkbon-module".
//
// Welke onderdelen aan staan, staat per bedrijf in de database: tabel tenant_modules
// (status trial of active, met einddatum), op te vragen met de functie my_modules.
// Een onderdeel staat in de app pas echt "aan" als het (1) voor het bedrijf aan staat
// in de database en (2) in de app al gebouwd is. Niet ingelogd of database niet
// bereikbaar: dan valt de app terug op de vaste lijst hieronder.
//
// Let op: dit bepaalt alleen wat je op het scherm ziet. Het echte slot zit in de
// database (regels op work_orders e.d. via app.my_tenant_ids_with_module).
import { useEffect, useState } from 'react';
import type { Sleutel } from './taal';
import { supabase } from './supabase';
import { useBedrijf } from './useBedrijf';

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

// Welke onderdelen al gebouwd zijn in deze app. Een gekocht maar nog niet gebouwd
// onderdeel toont "Binnenkort".
const gebouwd: OnderdeelCode[] = ['measure', 'service'];

// Terugval als we (nog) niet weten wat het bedrijf heeft.
const vasteStatus: Record<OnderdeelCode, OnderdeelStatus> = {
  measure: 'aan', service: 'binnenkort', maintenance: 'binnenkort', quote: 'binnenkort',
};

// Wat de database zegt over één onderdeel van het bedrijf.
export type Abonnement = { status: 'trial' | 'active'; tot: string | null };
export type Abonnementen = Partial<Record<OnderdeelCode, Abonnement>>;

// Codes in de database (platform_modules.key) -> onderdeel in de app.
// 'calculation' en 'quote' vallen samen onder het onderdeel Calculatie; 'core' staat altijd aan.
const uitDatabase: Record<string, OnderdeelCode> = {
  measure: 'measure', service: 'service', maintenance: 'maintenance', calculation: 'quote', quote: 'quote',
};

let bekend: Abonnementen | null = leesBewaard();

export function statusVoorBedrijf(code: OnderdeelCode, abon: Abonnementen | null = bekend): OnderdeelStatus {
  if (!abon) return vasteStatus[code];
  if (!abon[code]) return 'uit';
  return gebouwd.includes(code) ? 'aan' : 'binnenkort';
}
export const abonnementVan = (code: OnderdeelCode, abon: Abonnementen | null = bekend) => abon?.[code];

type ModuleRij = { module_key: string; name: string; status: string; valid_until: string | null };

/** Vraagt aan de database welke onderdelen aan staan voor dit bedrijf. */
export async function haalAbonnementen(tenantId: string): Promise<Abonnementen> {
  const { data, error } = await supabase.rpc('my_modules', { p_tenant_id: tenantId });
  if (error) throw new Error(error.message);
  const uit: Abonnementen = {};
  const vandaag = new Date().toISOString().slice(0, 10);
  for (const r of (data ?? []) as ModuleRij[]) {
    const code = uitDatabase[r.module_key];
    if (!code || (r.status !== 'trial' && r.status !== 'active')) continue;
    if (r.valid_until && r.valid_until.slice(0, 10) < vandaag) continue;
    const nieuw: Abonnement = { status: r.status, tot: r.valid_until };
    const oud = uit[code];
    // Bij twee rijen (calculation + quote) wint een betaald abonnement van een proef.
    if (!oud || (oud.status === 'trial' && nieuw.status === 'active')) uit[code] = nieuw;
  }
  return uit;
}

// Laatst bekende stand per bedrijf bewaren, zodat het startscherm niet "flikkert".
const OPSLAG_ABON = 'roof360.onderdelen.bedrijf';
function leesBewaard(): Abonnementen | null {
  try { return JSON.parse(localStorage.getItem(OPSLAG_ABON) ?? 'null')?.abon ?? null; } catch { return null; }
}
function bewaar(tenantId: string, abon: Abonnementen) {
  bekend = abon;
  try { localStorage.setItem(OPSLAG_ABON, JSON.stringify({ tenantId, abon })); } catch { /* niet erg */ }
}

/** De onderdelen van het bedrijf waarvoor je nu werkt; null = (nog) onbekend. */
export function useAbonnementen(): Abonnementen | null {
  const { sessie, bedrijf } = useBedrijf();
  const [abon, setAbon] = useState<Abonnementen | null>(bekend);
  const tenantId = bedrijf?.tenant_id;
  useEffect(() => {
    if (sessie === null) { bekend = null; setAbon(null); return; }
    if (!tenantId) return;
    let actief = true;
    haalAbonnementen(tenantId)
      .then(a => { if (actief) { bewaar(tenantId, a); setAbon(a); } })
      .catch(() => { /* database niet bereikbaar: laatst bekende of vaste stand houden */ });
    return () => { actief = false; };
  }, [sessie, tenantId]);
  return abon;
}

export const vindOnderdeel = (code: string) => onderdelen.find(o => o.code === code);

// Welk onderdeel was laatst gekozen op het startscherm (alleen in deze browser).
const OPSLAG = 'roof360.onderdeel';
export function laatsteOnderdeel(abon: Abonnementen | null = bekend): OnderdeelCode {
  try {
    const w = localStorage.getItem(OPSLAG);
    if (w && vindOnderdeel(w) && statusVoorBedrijf(w as OnderdeelCode, abon) === 'aan') return w as OnderdeelCode;
  } catch { /* privé-venster */ }
  return onderdelen.find(o => statusVoorBedrijf(o.code, abon) === 'aan')?.code ?? 'measure';
}
export function bewaarOnderdeel(code: OnderdeelCode) {
  try { localStorage.setItem(OPSLAG, code); } catch { /* niet erg */ }
}
