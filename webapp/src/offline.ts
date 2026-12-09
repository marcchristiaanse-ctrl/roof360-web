// Werken zonder bereik (op het dak, in een kelder).
//
// Lezen: wat je eerder hebt geopend, wordt op de telefoon bewaard. Geen bereik? Dan toont de app dat.
// Schrijven: lukt opslaan niet door een netwerkfout, dan gaat de wijziging in een wachtrij op de telefoon
// (IndexedDB, ook foto's). Zodra er weer bereik is, gaat alles in dezelfde volgorde naar de server.
// Elke wijziging heeft een vaste mutatie-id, dus twee keer versturen geeft nooit dubbele regels.
import { useEffect, useState } from 'react';
import { supabase } from './supabase';

const DB = 'roof360-offline';
const WACHT = 'wachtrij', CACHE = 'cache';

export type Wachtend =
  | { soort: 'bewaar'; tenant: string; mutatie: string; tabel: string; record: Record<string, unknown> & { id: string } }
  | { soort: 'verwijder'; tenant: string; mutatie: string; tabel: string; id: string }
  | { soort: 'foto'; tenant: string; mutatie: string; werkbonId: string; pad: string; miniPad: string; foto: Blob; mini: Blob;
      record: Record<string, unknown> & { id: string } }
  | { soort: 'opslag-weg'; paden: string[] };
type Rij = Wachtend & { sleutel: number };

let dbBelofte: Promise<IDBDatabase> | null = null;
function db(): Promise<IDBDatabase> {
  if (!dbBelofte) {
    dbBelofte = new Promise((ok, nee) => {
      const v = indexedDB.open(DB, 1);
      v.onupgradeneeded = () => {
        v.result.createObjectStore(WACHT, { keyPath: 'sleutel', autoIncrement: true });
        v.result.createObjectStore(CACHE);
      };
      v.onsuccess = () => ok(v.result);
      v.onerror = () => { dbBelofte = null; nee(v.error); };
    });
  }
  return dbBelofte;
}
async function doe<T>(winkel: string, modus: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T> {
  const d = await db();
  return new Promise<T>((ok, nee) => {
    const tx = d.transaction(winkel, modus);
    const r = f(tx.objectStore(winkel));
    tx.oncomplete = () => ok(r ? r.result : (undefined as T));
    tx.onerror = () => nee(tx.error);
    tx.onabort = () => nee(tx.error);
  });
}

// ---------------- Netwerkfout of echte fout? ----------------
export function isNetwerkFout(x: unknown): boolean {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true;
  // Een antwoord van de server (met foutcode of status) is nooit "geen bereik", maar een echte fout.
  if (typeof x === 'object' && x) {
    const o = x as { code?: unknown; status?: unknown };
    if ((typeof o.code === 'string' && o.code !== '') || (typeof o.status === 'number' && o.status > 0)) return false;
  }
  const m = x instanceof Error ? x.message : typeof x === 'object' && x && 'message' in x ? String((x as { message: unknown }).message) : String(x);
  return /failed to fetch|load failed|networkerror|network request failed|fetch failed|network connection was lost|internet connection appears to be offline|geen verbinding|no connection/i.test(m);
}

// ---------------- Lezen met geheugen ----------------
export async function cacheLees<T>(sleutel: string): Promise<T | undefined> {
  try { return await doe<T>(CACHE, 'readonly', s => s.get(sleutel)); } catch { return undefined; }
}
export async function cacheBewaar(sleutel: string, waarde: unknown) {
  try { await doe(CACHE, 'readwrite', s => s.put(waarde, sleutel)); } catch { /* geen opslag: dan niet */ }
}
/**
 * Ophalen; bij geen bereik het laatst bekende antwoord (als dat er is).
 * Duurt het langer dan 8 seconden (trage verbinding of drukke server), dan eerst het bewaarde antwoord,
 * en zodra het verse antwoord er is, verdwijnt de melding en krijgt het scherm een seintje om te vernieuwen.
 */
export async function metCache<T>(sleutel: string, ophalen: () => Promise<T>): Promise<T> {
  const vers = ophalen().then(w => { cacheBewaar(sleutel, w); gelukt(); return w; });
  const traag = new Promise<'traag'>(ok => setTimeout(() => ok('traag'), 8000));
  try {
    const eerst = await Promise.race([vers, traag]);
    if (eerst !== 'traag') return eerst;
    const oud = await cacheLees<T>(sleutel);
    if (oud !== undefined) {
      meldStatus({ traag: true });
      vers.then(() => window.dispatchEvent(new Event(VERS)), x => { if (isNetwerkFout(x)) meldStatus({ offline: true, traag: false }); });
      return oud;
    }
    return await vers;
  } catch (x) {
    if (isNetwerkFout(x)) {
      const oud = await cacheLees<T>(sleutel);
      if (oud !== undefined) { meldStatus({ offline: true }); return oud; }
      throw new Error('Geen bereik, en deze gegevens stonden nog niet op je telefoon. Probeer het als je weer bereik hebt.');
    }
    throw x;
  }
}
/** Seintje: een traag antwoord is alsnog binnen, haal het scherm opnieuw op. */
export const VERS = 'roof360:vers';
export function useVers(f: () => void) {
  useEffect(() => { window.addEventListener(VERS, f); return () => window.removeEventListener(VERS, f); }, [f]);
}
/** De server antwoordde: er is dus bereik. */
function gelukt() { if (stand.offline || stand.traag) meldStatus({ offline: false, traag: false }); }

// ---------------- Wachtrij ----------------
export async function wachtrij(): Promise<Rij[]> {
  try { return await doe<Rij[]>(WACHT, 'readonly', s => s.getAll()); } catch { return []; }
}
async function zetInRij(w: Wachtend) {
  await doe(WACHT, 'readwrite', s => s.add(w));
  meldStatus({ offline: true });
  void versturen();
}
async function haalUitRij(sleutel: number) { await doe(WACHT, 'readwrite', s => s.delete(sleutel)); }

const nieuweId = () => crypto.randomUUID();

async function saveRecord(tenant: string, mutatie: string, tabel: string, record: Record<string, unknown>) {
  const { data, error } = await supabase.rpc('save_record', {
    p_tenant_id: tenant, p_mutation_id: mutatie, p_table: tabel, p_record: record, p_expected_version: null,
  });
  if (error) throw Object.assign(new Error(error.message), { code: error.code || 'server' });
  gelukt();
  return data;
}
async function deleteRecord(tenant: string, mutatie: string, tabel: string, id: string) {
  const { error } = await supabase.rpc('delete_record', {
    p_tenant_id: tenant, p_mutation_id: mutatie, p_table: tabel, p_id: id, p_expected_version: null,
  });
  if (error) throw Object.assign(new Error(error.message), { code: error.code || 'server' });
  gelukt();
}

/**
 * Opslaan, of bewaren voor later als er geen bereik is.
 * wacht = true: het staat in de wachtrij; data is dan het record zoals de app het verstuurt.
 */
export async function bewaarOfWacht<T>(tenant: string, tabel: string, record: Record<string, unknown> & { id: string },
  vertaal: (x: Error & { code?: string }) => Error): Promise<{ data: T; wacht: boolean }> {
  const mutatie = nieuweId();
  // Staat er al iets te wachten? Dan erachter, zodat de volgorde klopt.
  if ((await wachtrij()).length === 0) {
    try { return { data: await saveRecord(tenant, mutatie, tabel, record) as T, wacht: false }; }
    catch (x) { if (!isNetwerkFout(x)) throw vertaal(x as Error); }
  }
  await zetInRij({ soort: 'bewaar', tenant, mutatie, tabel, record });
  return { data: record as unknown as T, wacht: true };
}

export async function verwijderOfWacht(tenant: string, tabel: string, id: string, vertaal: (x: Error & { code?: string }) => Error) {
  // Nog niet verstuurd? Dan gewoon uit de wachtrij halen (een nieuw record heeft work_order_id bij zich).
  const rij = await wachtrij();
  const vanDit = rij.filter((r): r is Extract<Rij, { soort: 'bewaar' | 'foto' }> => (r.soort === 'bewaar' || r.soort === 'foto') && r.record.id === id);
  if (vanDit.some(r => r.soort === 'foto' || 'work_order_id' in r.record)) {
    for (const r of vanDit) await haalUitRij(r.sleutel);
    meldStatus({});
    return;
  }
  const mutatie = nieuweId();
  if (rij.length === 0) {
    try { await deleteRecord(tenant, mutatie, tabel, id); return; }
    catch (x) { if (!isNetwerkFout(x)) throw vertaal(x as Error); }
  }
  await zetInRij({ soort: 'verwijder', tenant, mutatie, tabel, id });
}

export async function fotoInRij(w: Omit<Extract<Wachtend, { soort: 'foto' }>, 'soort' | 'mutatie'>) {
  await zetInRij({ soort: 'foto', mutatie: nieuweId(), ...w });
}
export async function opslagWegLater(paden: string[]) {
  await zetInRij({ soort: 'opslag-weg', paden });
}

// ---------------- Versturen ----------------
let bezig = false;
async function uploaden(pad: string, blob: Blob) {
  const { error } = await supabase.storage.from('roof-media').upload(pad, blob, { contentType: 'image/jpeg', upsert: false });
  // Bestaat al = eerder half gelukt; dat is goed.
  if (error && !/already exists|duplicate/i.test(error.message)) throw new Error(error.message);
}
export async function versturen(): Promise<void> {
  if (bezig) return;
  bezig = true;
  try {
    for (const r of await wachtrij()) {
      try {
        if (r.soort === 'bewaar') await saveRecord(r.tenant, r.mutatie, r.tabel, r.record);
        else if (r.soort === 'verwijder') await deleteRecord(r.tenant, r.mutatie, r.tabel, r.id);
        else if (r.soort === 'foto') {
          await uploaden(r.pad, r.foto);
          await uploaden(r.miniPad, r.mini);
          await saveRecord(r.tenant, r.mutatie, 'work_order_photos', r.record);
        } else await supabase.storage.from('roof-media').remove(r.paden);
        await haalUitRij(r.sleutel);
      } catch (x) {
        if (isNetwerkFout(x)) { meldStatus({ offline: true, traag: false }); return; }
        // De server weigert het (bijvoorbeeld intussen verwijderd): niet blijven proberen, wel laten weten.
        await haalUitRij(r.sleutel);
        meldStatus({ mislukt: `Een wijziging kon niet worden opgeslagen: ${(x as Error).message}` });
      }
    }
    meldStatus({ offline: false, traag: false });
  } finally {
    bezig = false;
    meldStatus({});
  }
}

// ---------------- Stand voor het scherm ----------------
export type OfflineStand = { aantal: number; offline: boolean; traag: boolean; mislukt: string | null };
let stand: OfflineStand = { aantal: 0, offline: false, traag: false, mislukt: null };
const luisteraars = new Set<(s: OfflineStand) => void>();
async function meldStatus(w: Partial<OfflineStand>) {
  const aantal = (await wachtrij()).length;
  stand = { ...stand, ...w, aantal };
  luisteraars.forEach(f => f(stand));
}
export function useOffline(): OfflineStand & { opnieuw: () => void; weg: () => void } {
  const [s, setS] = useState(stand);
  useEffect(() => { luisteraars.add(setS); meldStatus({}); return () => { luisteraars.delete(setS); }; }, []);
  return { ...s, opnieuw: () => void versturen(), weg: () => meldStatus({ mislukt: null }) };
}

/** Eén keer bij het starten van de app. */
export function startOffline() {
  if (typeof indexedDB === 'undefined') return;
  window.addEventListener('online', () => { meldStatus({ offline: false, traag: false }); void versturen(); });
  window.addEventListener('offline', () => meldStatus({ offline: true }));
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') void versturen(); });
  setInterval(async () => { if ((await wachtrij()).length) void versturen(); }, 30_000);
  meldStatus({ offline: navigator.onLine === false });
  void versturen();
  // App zelf ook zonder bereik kunnen openen (de service worker bewaart de app-bestanden).
  if ('serviceWorker' in navigator && !import.meta.env.DEV) {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`, { scope: import.meta.env.BASE_URL }).catch(() => undefined);
  }
}
