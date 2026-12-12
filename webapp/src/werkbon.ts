// Service: meldingen, werkbonnen, werkbonregels, foto's en materiaallijsten (migratie 0013).
// Schrijven gaat via save_record / delete_record; de server zet de nummers (M-2026-0001,
// WB-2026-0001) en controleert of Service aan staat voor het bedrijf.
// Materiaallijsten zijn niet in hun geheel leesbaar: zoeken gaat via search_articles
// (hooguit 20 treffers, zonder prijzen).
import { supabase } from './supabase';
import { bewaar, nieuweId, verwijder, vertaal } from './opslaan';
import { bewaarOfWacht, fotoInRij, isNetwerkFout, metCache, opslagWegLater, verwijderOfWacht, wachtrij } from './offline';

export type Melding = {
  id: string; tenant_id: string; building_id: string; number: string; description: string;
  contact_name: string | null; contact_phone: string | null; urgency: 'emergency' | 'within_24h' | 'normal';
  status: string; reported_at: string; version: number;
  intake_message_id?: string | null;  // aanvraag via de klantpagina waar deze melding uit komt
};
export type WerkbonStatus = 'draft' | 'planned' | 'en_route' | 'on_site' | 'completed' | 'invoiced' | 'cancelled';
export type Werkbon = {
  id: string; tenant_id: string; building_id: string; incident_id: string | null; number: string; title: string;
  instructions: string | null; status: WerkbonStatus; findings: string | null; cause: string | null;
  work_performed: string | null; solution: string | null; repair_type: 'temporary' | 'permanent' | null;
  follow_up_needed: boolean; follow_up_note: string | null; completed_at: string | null;
  assigned_user_id: string | null; assignment_status?: Toewijzing; assignment_note?: string | null;
  assigned_at?: string | null; assignment_responded_at?: string | null;
  signed_by_name?: string | null; signed_at?: string | null;
  signature_path?: string | null;  // migratie 0028: handtekening van de klant (plaatje in roof-media)
  planned_start?: string | null; planned_end?: string | null;
  // Migratie 0021: opdrachtgever, gefactureerd, lekplek en vervolgbon.
  client_party_id?: string | null; client_reference?: string | null; invoiced_at?: string | null;
  // Migratie 0036: vestiging en besteller (contactpersoon) van de opdrachtgever.
  client_location_id?: string | null; client_contact_id?: string | null;
  leak_x?: number | null; leak_y?: number | null; leak_roof_code?: string | null; follow_up_of_id?: string | null;
  // Migratie 0023: meerdere lekplekken (de eerste staat ook in leak_x/leak_y).
  leak_spots?: LekPunt[] | null;
  created_at: string; updated_at: string; version: number; deleted_at: string | null;
};
export type Toewijzing = 'none' | 'pending' | 'accepted' | 'declined';
export type Medewerker = { user_id: string; name: string; role: string };
export type RegelSoort = 'labour' | 'travel' | 'material' | 'other';
export type Regel = {
  id: string; work_order_id: string; line_type: RegelSoort; description: string; quantity: number;
  unit: string | null; work_date: string | null; article_id: string | null; article_code: string | null;
  note: string | null; sort_order: number; version: number; deleted_at: string | null;
  start_time?: string | null; end_time?: string | null;
  persons?: number;   // migratie 0039: met hoeveel man (quantity is het totaal)
};
export type WerkbonFoto = {
  id: string; work_order_id: string; storage_path: string; thumbnail_path: string | null; caption: string;
  sort_order: number; version: number; phase?: FotoFase | null;
};
export type FotoFase = 'before' | 'during' | 'after';
export const faseNamen: Record<FotoFase, string> = { before: 'Voor', during: 'Tijdens', after: 'Na' };
export type Artikel = { id: string; code: string; name: string; unit: string | null; category: string | null; list_name: string; often_used?: boolean };
export type Lijst = { id: string; name: string; file_name: string | null; article_count: number; is_active: boolean; imported_at: string };

// De keuzelijst in de bon. Eenheid = wat standaard wordt ingevuld.
export const regelSoorten: { code: RegelSoort; naam: string; eenheid: string }[] = [
  { code: 'labour', naam: 'Uren', eenheid: 'uur' },
  { code: 'travel', naam: 'Reistijd', eenheid: 'uur' },
  { code: 'material', naam: 'Materiaal', eenheid: 'st' },
  { code: 'other', naam: 'Overig', eenheid: 'st' },
];
export const soortNaam = (s: RegelSoort) => regelSoorten.find(x => x.code === s)?.naam ?? s;

export const statusNamen: Record<WerkbonStatus, string> = {
  draft: 'Concept', planned: 'Gepland', en_route: 'Onderweg', on_site: 'Op locatie',
  completed: 'Afgerond', invoiced: 'Gefactureerd', cancelled: 'Geannuleerd',
};
export const urgentieNamen: Record<Melding['urgency'], string> = {
  emergency: 'Spoed', within_24h: 'Binnen 24 uur', normal: 'Normaal',
};

// Nog niet geplakt in Supabase? Dan een duidelijke melding in plaats van een technische fout.
export const NIET_KLAAR = 'De werkbon staat nog niet klaar in Supabase. Plak eerst de SQL van de werkbon-stap.';
const nietKlaar = (m: string) =>
  /work_order_photos|search_articles|import_article_list|my_article_lists|solution|article_id|persons/.test(m)
  && /does not exist|not find|schema cache|could not find/i.test(m);
export const LEKKEN_NIET_KLAAR = 'Meerdere lekplekken staan nog niet klaar in Supabase. Plak eerst de SQL van stap 0023 (meerdere lekplekken).';
export const KANTOOR_NIET_KLAAR = 'Dit staat nog niet klaar in Supabase. Plak eerst de SQL van stap 0021 (opdrachtgever, planning en lekplek).';
const kantoorNietKlaar = (m: string) =>
  /client_party_id|client_reference|invoiced_at|leak_x|leak_y|leak_roof_code|follow_up_of_id|phase|building_leak_spots/.test(m)
  && /does not exist|not find|schema cache|could not find|unknown|not allowed/i.test(m);
export const BESTELLER_NIET_KLAAR = 'Vestiging en besteller staan nog niet klaar in Supabase. Plak eerst de SQL van stap 0036.';
const fout = (m: string) => new Error(/client_location_id|client_contact_id/.test(m) && /does not exist|not find|schema cache|unknown|not allowed/i.test(m) ? BESTELLER_NIET_KLAAR : nietKlaar(m) ? NIET_KLAAR : /leak_spots/.test(m) ? LEKKEN_NIET_KLAAR : kantoorNietKlaar(m) ? KANTOOR_NIET_KLAAR
  : /only the office/.test(m) ? 'Dit kan alleen kantoor wijzigen.' : m);
/** Fout van opslaan: eerst onze eigen meldingen, anders de algemene vertaling. */
const fv = (x: Error & { code?: string }) => { const f = fout(x.message); return f.message !== x.message ? f : new Error(vertaal(x)); };
async function lees<T>(vraag: PromiseLike<{ data: unknown; error: { message: string; code?: string } | null }>): Promise<T> {
  const { data, error } = await vraag;
  // De foutcode gaat mee, zodat een serverfout niet als "geen bereik" wordt gezien.
  if (error) throw Object.assign(fout(error.message), { code: error.code ?? '' });
  return data as T;
}

// ---------------- Werkbonnen ----------------
// Met geheugen op de telefoon: zonder bereik zie je wat je het laatst had, plus wat nog wacht om te versturen.
export const haalWerkbonnen = (tenantId: string) =>
  metCache(`werkbonnen:${tenantId}`, () => lees<Werkbon[]>(supabase.from('work_orders').select('*').eq('tenant_id', tenantId).is('deleted_at', null)
    .order('created_at', { ascending: false }).limit(300)))
    .then(async l => { const w = await wachtendeVelden('work_orders'); return l.map(b => w[b.id] ? { ...b, ...w[b.id] } : b); });
export const haalWerkbon = async (id: string) => {
  const b = await metCache(`werkbon:${id}`, () => lees<Werkbon | null>(supabase.from('work_orders').select('*').eq('id', id).is('deleted_at', null).maybeSingle()));
  const w = (await wachtendeVelden('work_orders'))[id];
  return b && w ? { ...b, ...w } as Werkbon : b;
};
export const haalMelding = (id: string) =>
  metCache(`melding:${id}`, () => lees<Melding | null>(supabase.from('service_incidents').select('*').eq('id', id).maybeSingle()));

/** Velden die nog in de wachtrij staan, per record-id (de laatste wint). */
async function wachtendeVelden(tabel: string): Promise<Record<string, Record<string, unknown>>> {
  const uit: Record<string, Record<string, unknown>> = {};
  for (const r of await wachtrij()) if (r.soort === 'bewaar' && r.tabel === tabel) uit[r.record.id] = { ...uit[r.record.id], ...r.record };
  return uit;
}
/** Een lijst van de server plus wat nog wacht: nieuwe records erbij, verwijderde eraf, wijzigingen erover. */
async function metWachtende<T extends { id: string }>(tabel: string, werkbonId: string, lijst: T[], extra: T[] = []): Promise<T[]> {
  const rij = await wachtrij();
  const weg = new Set(rij.flatMap(r => r.soort === 'verwijder' && r.tabel === tabel ? [r.id] : []));
  const velden = await wachtendeVelden(tabel);
  const bekend = new Set(lijst.map(x => x.id));
  const nieuw = Object.values(velden).filter(v => v.work_order_id === werkbonId && !bekend.has(v.id as string)) as unknown as T[];
  return [...lijst.map(x => velden[x.id] ? { ...x, ...velden[x.id] } : x), ...nieuw, ...extra.filter(x => !bekend.has(x.id))]
    .filter(x => !weg.has(x.id));
}

/** Lukt de werkbon niet na een nieuwe melding, dan de melding weer weghalen (geen losse melding zonder bon). */
async function metMelding(tenantId: string, melding: Melding, maakBon: () => Promise<Werkbon>): Promise<Werkbon> {
  try { return await maakBon(); }
  catch (x) {
    await verwijder(tenantId, 'service_incidents', melding.id).catch(() => {});
    throw x;
  }
}

/** Nieuwe werkbon: eerst de melding (wat is er aan de hand), dan de werkbon zelf. */
export async function nieuweWerkbon(tenantId: string, w: {
  gebouwId: string; titel: string; omschrijving: string; urgentie: Melding['urgency'];
  contactNaam?: string; contactTelefoon?: string; opdrachtgeverId?: string | null; lekplek?: LekPunt | null;
  aanvraagId?: string | null;
}): Promise<Werkbon> {
  try {
    const melding = await bewaar<Melding>(tenantId, 'service_incidents', {
      id: nieuweId(), building_id: w.gebouwId, description: w.omschrijving.trim() || w.titel.trim(),
      urgency: w.urgentie, contact_name: w.contactNaam?.trim() || null, contact_phone: w.contactTelefoon?.trim() || null,
      ...(w.aanvraagId ? { intake_message_id: w.aanvraagId } : {}),
    });
    return await metMelding(tenantId, melding, () => bewaar<Werkbon>(tenantId, 'work_orders', {
      id: nieuweId(), building_id: w.gebouwId, source_module: 'service', incident_id: melding.id,
      title: w.titel.trim(), status: 'planned',
      ...(w.opdrachtgeverId ? { client_party_id: w.opdrachtgeverId } : {}),
      ...(w.lekplek ? { leak_spots: [w.lekplek] } : {}),
    }));
  } catch (x) { throw fout((x as Error).message); }
}

/** Tekst, contactpersoon en telefoon van de melding aanpassen (bijvoorbeeld een typfout of verkeerd nummer). */
export async function meldingBewaren(tenantId: string, m: Melding, velden: Pick<Partial<Melding>, 'description' | 'contact_name' | 'contact_phone'>): Promise<Melding> {
  const r = await bewaarOfWacht<Melding>(tenantId, 'service_incidents', { id: m.id, ...velden }, fv);
  return r.wacht ? { ...m, ...velden } : r.data;
}

export async function werkbonBewaren(tenantId: string, w: Werkbon, velden: Partial<Werkbon>): Promise<Werkbon> {
  const r = await bewaarOfWacht<Werkbon>(tenantId, 'work_orders', { id: w.id, ...velden }, fv);
  return r.wacht ? { ...w, ...velden } : r.data;
}

/** Vervolgbon: nieuwe melding en werkbon op hetzelfde gebouw, met wat er nog moet gebeuren. */
export async function vervolgbonMaken(tenantId: string, w: Werkbon, m: Melding | null): Promise<Werkbon> {
  const wat = w.follow_up_note?.trim() || `Vervolg op werkbon ${w.number}`;
  try {
    const melding = await bewaar<Melding>(tenantId, 'service_incidents', {
      id: nieuweId(), building_id: w.building_id, description: wat, urgency: m?.urgency ?? 'normal',
      contact_name: m?.contact_name ?? null, contact_phone: m?.contact_phone ?? null,
    });
    return await metMelding(tenantId, melding, () => bewaar<Werkbon>(tenantId, 'work_orders', {
      id: nieuweId(), building_id: w.building_id, source_module: 'service', incident_id: melding.id,
      title: `Vervolg: ${w.title}`.slice(0, 200), instructions: wat, status: 'planned', follow_up_of_id: w.id,
    }));
  } catch (x) { throw fout((x as Error).message); }
}
export const haalVervolgbonnen = (werkbonId: string) =>
  lees<Pick<Werkbon, 'id' | 'number' | 'title' | 'status'>[]>(supabase.from('work_orders').select('id, number, title, status')
    .eq('follow_up_of_id', werkbonId).is('deleted_at', null).order('created_at')).catch(() => []);
export const haalBonKort = (id: string) =>
  lees<Pick<Werkbon, 'id' | 'number' | 'title'> | null>(supabase.from('work_orders').select('id, number, title').eq('id', id).maybeSingle())
    .catch(() => null);

// ---------------- Lekplek op de daktekening (migratie 0021) ----------------
export type Lekplek = { work_order_id: string; number: string; title: string; status: WerkbonStatus; created_at: string;
  leak_x: number; leak_y: number; leak_roof_code: string | null; spot_nr?: number };
/** Eén lekplek in RD-coördinaten, met het dak waarop hij ligt. */
export type LekPunt = { x: number; y: number; dak?: string | null };
/** Alle lekplekken van een bon (ook van vóór migratie 0023: dan alleen leak_x/leak_y). */
export function lekPlekken(b: Pick<Werkbon, 'leak_spots' | 'leak_x' | 'leak_y' | 'leak_roof_code'>): LekPunt[] {
  if (Array.isArray(b.leak_spots) && b.leak_spots.length) return b.leak_spots;
  return b.leak_x != null && b.leak_y != null ? [{ x: b.leak_x, y: b.leak_y, dak: b.leak_roof_code ?? null }] : [];
}
export const MAX_LEKKEN = 20;
export const haalLekplekken = (tenantId: string, gebouwId: string) =>
  lees<Lekplek[]>(supabase.rpc('building_leak_spots', { p_tenant_id: tenantId, p_building_id: gebouwId }));

// ---------------- Opdrachtgevers (wie betaalt) ----------------
export type Opdrachtgever = {
  id: string; company_name: string; customer_number: string; street: string; house_number: string;
  house_number_addition: string; postal_code: string; city: string; email_address: string;
  invoice_email_address: string; phone_number: string;
  reference_required?: boolean; notes?: string; vat_reverse_charge?: boolean;  // migratie 0034
};
export const haalOpdrachtgevers = (tenantId: string) =>
  lees<Opdrachtgever[]>(supabase.from('parties')
    .select('*')  // ook velden van 0034 als die er zijn
    .eq('tenant_id', tenantId).is('deleted_at', null).eq('is_archived', false).order('company_name').limit(2000));
export async function opdrachtgeverBewaren(tenantId: string, o: Partial<Opdrachtgever> & { company_name: string }) {
  try { return await bewaar<Opdrachtgever>(tenantId, 'parties', { id: o.id ?? nieuweId(), ...o }); }
  catch (x) { throw fout((x as Error).message); }
}
export function opdrachtgeverAdres(o: Opdrachtgever): string[] {
  const straat = [o.street, [o.house_number, o.house_number_addition].filter(Boolean).join('')].filter(Boolean).join(' ');
  const plaats = [o.postal_code, o.city].filter(Boolean).join('  ');
  return [straat, plaats].filter(Boolean);
}

// ---------------- Factureren en planning ----------------
/** Afgeronde bonnen die nog niet gefactureerd zijn (kantoor). */
export const haalTeFactureren = (tenantId: string) =>
  lees<Werkbon[]>(supabase.from('work_orders').select('*').eq('tenant_id', tenantId).is('deleted_at', null)
    .eq('status', 'completed').order('completed_at', { ascending: true }).limit(500));
/** Bonnen met een geplande datum tussen van en tot (ISO). */
export const haalPlanning = (tenantId: string, van: string, tot: string) =>
  lees<Werkbon[]>(supabase.from('work_orders').select('*').eq('tenant_id', tenantId).is('deleted_at', null)
    .gte('planned_start', van).lt('planned_start', tot).order('planned_start').limit(500));

// ---------------- Toewijzen (migratie 0014) ----------------
// Alleen via deze functies: de database weigert toewijzen via save_record.
export const toewijzingNamen: Record<Toewijzing, string> = {
  none: 'Nog niet toegewezen', pending: 'Wacht op antwoord', accepted: 'Geaccepteerd', declined: 'Geweigerd',
};
export const TOEWIJZEN_NIET_KLAAR = 'Toewijzen staat nog niet klaar in Supabase. Plak eerst de SQL van de toewijs-stap.';
const toewijsFout = (m: string) =>
  new Error(/assign_work_order|respond_work_order|service_assignees|assignment_status/.test(m)
    && /does not exist|not find|schema cache|could not find/i.test(m) ? TOEWIJZEN_NIET_KLAAR
    : /cannot be assigned/.test(m) ? 'Deze persoon kan geen werkbon krijgen.'
    : /no longer be declined/.test(m) ? 'Weigeren kan niet meer: de werkbon is al onderweg of op locatie.'
    : /not assigned to you/.test(m) ? 'Deze werkbon staat niet op jouw naam.'
    : /work order is closed/.test(m) ? 'Deze werkbon is afgesloten.'
    : /insufficient privileges/.test(m) ? 'Je mag geen werkbonnen toewijzen.'
    : m);
async function rpc<T>(naam: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(naam, args);
  if (error) throw toewijsFout(error.message);
  return data as T;
}
export const haalMedewerkers = (tenantId: string) =>
  metCache(`medewerkers:${tenantId}`, () => rpc<Medewerker[]>('service_assignees', { p_tenant_id: tenantId }));
export const werkbonToewijzen = (tenantId: string, werkbonId: string, userId: string | null) =>
  rpc<Werkbon>('assign_work_order', { p_tenant_id: tenantId, p_work_order_id: werkbonId, p_user_id: userId });
export const werkbonAntwoord = (tenantId: string, werkbonId: string, accepteren: boolean, reden?: string) =>
  rpc<Werkbon>('respond_work_order', { p_tenant_id: tenantId, p_work_order_id: werkbonId, p_accept: accepteren, p_reason: reden ?? null });
/** Rollen die een werkbon aan iemand mogen geven. */
export const magToewijzen = (rol?: string) => !!rol && ['owner', 'admin', 'planner', 'service'].includes(rol);

// ---------------- Regels ----------------
export const haalRegels = async (werkbonId: string) =>
  metWachtende('work_order_lines', werkbonId, await metCache(`regels:${werkbonId}`, () =>
    lees<Regel[]>(supabase.from('work_order_lines').select('*').eq('work_order_id', werkbonId).is('deleted_at', null)
      .order('sort_order').order('created_at'))));

export async function regelToevoegen(tenantId: string, werkbonId: string, r: {
  soort: RegelSoort; omschrijving: string; aantal: number; eenheid: string; datum?: string | null;
  artikel?: Artikel | null; volgorde: number; begin?: string | null; eind?: string | null; personen?: number;
}): Promise<Regel> {
  // Begin- en eindtijd alleen meesturen als ze er zijn (werkt zo ook vóór migratie 0016).
  const tijden = r.begin && r.eind ? { start_time: r.begin, end_time: r.eind } : {};
  // Personen alleen meesturen als het er meer dan 1 zijn (werkt zo ook vóór migratie 0039).
  const personen = r.personen && r.personen > 1 ? { persons: r.personen } : {};
  const { data } = await bewaarOfWacht<Regel>(tenantId, 'work_order_lines', {
    ...tijden, ...personen,
    id: nieuweId(), work_order_id: werkbonId, line_type: r.soort, description: r.omschrijving.trim(),
    quantity: r.aantal, unit: r.eenheid.trim() || null, work_date: r.datum ?? null,
    article_id: r.artikel?.id ?? null, article_code: r.artikel?.code ?? null, sort_order: r.volgorde,
  }, fv);
  return data;
}
export const regelVerwijderen = (tenantId: string, r: Regel) => verwijderOfWacht(tenantId, 'work_order_lines', r.id, fv);
/** Regel aanpassen (omschrijving, aantal, eenheid, datum, tijden). */
export async function regelWijzigen(tenantId: string, r: Regel, velden: Partial<Regel>): Promise<Regel> {
  const res = await bewaarOfWacht<Regel>(tenantId, 'work_order_lines', { id: r.id, ...velden }, fv);
  return res.wacht ? { ...r, ...velden } : res.data;
}

const NIEUW_NIET_KLAAR = 'Dit staat nog niet klaar in Supabase. Plak eerst de SQL van stap 0028 (werkbon opruimen).';
const nieuwFout = (m: string) => new Error(/set_work_order_line_price|work_order_order_files|signature_path/.test(m)
  && /does not exist|not find|schema cache|could not find/i.test(m) ? NIEUW_NIET_KLAAR
  : /hours follow/.test(m) ? 'Uren rekenen met het uurtarief; daar vul je geen losse prijs in.'
  : /invoiced work order/.test(m) ? 'Deze werkbon is al gefactureerd.'
  : /not assigned to you/.test(m) ? 'Deze werkbon staat niet op jouw naam.' : m);

/** Kantoor: vaste prijs per eenheid (ex btw) voor een regel zonder prijs, of null om hem weg te halen (migratie 0028). */
export async function regelPrijsZetten(tenantId: string, regelId: string, prijs: number | null) {
  const { error } = await supabase.rpc('set_work_order_line_price', { p_tenant_id: tenantId, p_line_id: regelId, p_unit_price: prijs });
  if (error) throw nieuwFout(error.message);
}

/** Opdrachtbon van de klant bij deze werkbon (kantoor en de monteur van de bon). */
export async function opdrachtbonnenVanWerkbon(tenantId: string, werkbonId: string): Promise<{ pad: string; naam: string }[]> {
  const { data, error } = await supabase.rpc('work_order_order_files', { p_tenant_id: tenantId, p_work_order_id: werkbonId });
  if (error) throw nieuwFout(error.message);
  return ((data ?? []) as { pad: string; naam: string }[]).map(b => ({ ...b, naam: b.naam.replace(/^\d+-/, '') }));
}

/** Aftekenen: naam en handtekening van de klant. De handtekening is een JPEG (roof-media neemt alleen JPEG aan) in de map van de werkbon. */
export async function werkbonAftekenen(tenantId: string, w: Werkbon, naam: string, handtekening: Blob): Promise<Werkbon> {
  const pad = `${tenantId}/werkbon/${w.id}/handtekening-${Date.now()}.jpg`;
  const { error } = await supabase.storage.from('roof-media').upload(pad, handtekening, { contentType: 'image/jpeg', upsert: false });
  if (error) throw new Error(isNetwerkFout(error) ? 'Geen verbinding. Aftekenen lukt zodra je weer bereik hebt.' : 'De handtekening kon niet worden bewaard.');
  try {
    return await bewaar<Werkbon>(tenantId, 'work_orders', { id: w.id, signed_by_name: naam.trim(), signed_at: new Date().toISOString(), signature_path: pad });
  } catch (x) {
    void supabase.storage.from('roof-media').remove([pad]);
    throw nieuwFout((x as Error).message);
  }
}
/** Handtekening weghalen (opnieuw laten tekenen). */
export async function aftekeningWeg(tenantId: string, w: Werkbon): Promise<Werkbon> {
  const pad = w.signature_path;
  const n = await bewaar<Werkbon>(tenantId, 'work_orders', { id: w.id, signed_by_name: null, signed_at: null, signature_path: null });
  if (pad) void supabase.storage.from('roof-media').remove([pad]);
  return n;
}

/** Zoeken in álle werkbonnen op de server (ook ouder dan de laatste 300): nummer, titel of een gebouw. */
// Velden van een werkbon waarin gezocht wordt (naast het adres).
export const ZOEKVELDEN = ['number', 'title', 'client_reference', 'findings', 'cause', 'solution', 'work_performed', 'follow_up_note'] as const;
const VELDNAAM: Record<string, string> = { findings: 'Bevindingen', cause: 'Oorzaak', solution: 'Oplossing', work_performed: 'Uitgevoerd', follow_up_note: 'Vervolg', client_reference: 'Referentie' };

/** Zoekwoorden: kleine letters, zonder tekens die de zoekvraag breken. "naad dakrand" = beide woorden. */
export function zoekWoorden(vraag: string): string[] {
  return vraag.toLowerCase().replace(/[%,()*\\"]/g, ' ').split(/\s+/).filter(w => w.length >= 2);
}

/** Past de bon bij alle zoekwoorden? Elk woord mag in een ander veld staan (of in het adres). */
export function bonPast(b: Werkbon, woorden: string[], adres = ''): boolean {
  if (!woorden.length) return true;
  const tekst = [...ZOEKVELDEN.map(v => (b as Record<string, unknown>)[v]), adres].filter(x => typeof x === 'string').join(' \n ').toLowerCase();
  return woorden.every(w => tekst.includes(w));
}

/** Waarom deze bon gevonden is, als het niet in nummer, titel of adres zit: "Oorzaak: ... naad ...". */
export function zoekTreffer(b: Werkbon, woorden: string[], adres = ''): string | null {
  if (!woorden.length) return null;
  const zichtbaar = `${b.number} ${b.title} ${adres}`.toLowerCase();
  if (woorden.every(w => zichtbaar.includes(w))) return null;
  for (const v of ['cause', 'solution', 'findings', 'work_performed', 'follow_up_note', 'client_reference']) {
    const t = (b as Record<string, unknown>)[v];
    if (typeof t !== 'string') continue;
    const i = woorden.map(w => t.toLowerCase().indexOf(w)).find(n => n >= 0);
    if (i === undefined) continue;
    const begin = Math.max(0, i - 30);
    return `${VELDNAAM[v]}: ${begin > 0 ? '…' : ''}${t.slice(begin, begin + 90).trim()}${begin + 90 < t.length ? '…' : ''}`;
  }
  return null;
}

/** Zoeken op de server, ook in oudere bonnen: op het langste woord in alle velden (of het adres),
 *  daarna houdt bonPast alleen de bonnen over waar alle woorden in staan. */
export async function zoekWerkbonnen(tenantId: string, vraag: string, gebouwIds: string[]): Promise<Werkbon[]> {
  const woorden = zoekWoorden(vraag);
  if (!woorden.length) return [];
  const z = [...woorden].sort((a, b) => b.length - a.length)[0];
  const delen = ZOEKVELDEN.map(v => `${v}.ilike.*${z}*`);
  if (gebouwIds.length) delen.push(`building_id.in.(${gebouwIds.slice(0, 80).join(',')})`);
  return lees<Werkbon[]>(supabase.from('work_orders').select('*').eq('tenant_id', tenantId).is('deleted_at', null)
    .or(delen.join(',')).order('created_at', { ascending: false }).limit(200));
}

// ---------------- Materiaal zoeken ----------------
export async function zoekArtikelen(tenantId: string, vraag: string): Promise<Artikel[]> {
  if (vraag.trim().length < 2) return [];
  return lees<Artikel[]>(supabase.rpc('search_articles', { p_tenant_id: tenantId, p_query: vraag }));
}

/** Materiaal dat deze gebruiker het vaakst op een bon zet (uit zijn laatste 400 materiaalregels). */
// Veelgebruikt: de server leert per bedrijf en per monteur wat vaak gebruikt wordt (migratie 0038,
// frequent_articles). Staat die nog niet in Supabase, dan tellen we zoals eerst de eigen regels.
export async function haalVeelgebruikt(userId: string, max = 8, tenantId?: string): Promise<(Artikel & { keer: number; eigen?: boolean })[]> {
  if (tenantId) {
    const { data, error } = await supabase.rpc('frequent_articles', { p_tenant_id: tenantId, p_limit: max });
    if (!error) {
      return ((data ?? []) as (Artikel & { mine: boolean })[]).map(a => ({ ...a, keer: 0, eigen: a.mine }));
    }
    if (!/frequent_articles|schema cache|could not find|does not exist/i.test(error.message)) throw new Error(error.message);
  }
  return haalEigenVeelgebruikt(userId, max);
}

async function haalEigenVeelgebruikt(userId: string, max: number): Promise<(Artikel & { keer: number })[]> {
  const { data, error } = await supabase.from('work_order_lines')
    .select('article_id, article_code, description, unit, created_at')
    .eq('line_type', 'material').eq('created_by_user_id', userId).not('article_id', 'is', null).is('deleted_at', null)
    .order('created_at', { ascending: false }).limit(400);
  if (error) throw new Error(error.message);
  const telling = new Map<string, Artikel & { keer: number }>();
  for (const r of (data ?? []) as { article_id: string; article_code: string | null; description: string; unit: string | null }[]) {
    const a = telling.get(r.article_id);
    if (a) a.keer++;
    else telling.set(r.article_id, { id: r.article_id, code: r.article_code ?? '', name: r.description, unit: r.unit, category: null, list_name: '', keer: 1 });
  }
  return [...telling.values()].sort((a, b) => b.keer - a.keer).slice(0, max);
}

// ---------------- Materiaallijsten (eigenaar/beheerder) ----------------
export const haalLijsten = (tenantId: string) =>
  lees<Lijst[]>(supabase.rpc('my_article_lists', { p_tenant_id: tenantId }));
export const lijstAanUit = (tenantId: string, id: string, aan: boolean) =>
  lees<void>(supabase.rpc('set_article_list', { p_tenant_id: tenantId, p_list_id: id, p_active: aan, p_delete: false }));
export const lijstWeg = (tenantId: string, id: string) =>
  lees<void>(supabase.rpc('set_article_list', { p_tenant_id: tenantId, p_list_id: id, p_active: false, p_delete: true }));
export type ArtikelRij = { code: string; name: string; unit?: string; category?: string; supplier?: string; cost_price?: string; sale_price?: string };
export const lijstInlezen = (tenantId: string, naam: string, bestand: string, rijen: ArtikelRij[]) =>
  lees<{ list_id: string; articles: number }>(supabase.rpc('import_article_list', {
    p_tenant_id: tenantId, p_name: naam, p_file_name: bestand, p_rows: rijen,
  }));

// ---------------- Foto's ----------------
const BUCKET = 'roof-media';
export const haalWerkbonFotos = async (werkbonId: string) => {
  const server = await metCache(`fotos:${werkbonId}`, () =>
    lees<WerkbonFoto[]>(supabase.from('work_order_photos').select('*').eq('work_order_id', werkbonId).is('deleted_at', null)
      .order('sort_order').order('created_at')));
  const wacht = (await wachtrij()).flatMap(r => r.soort === 'foto' && r.werkbonId === werkbonId ? [r.record as unknown as WerkbonFoto] : []);
  return (await metWachtende('work_order_photos', werkbonId, server, wacht)).sort((a, b) => a.sort_order - b.sort_order);
};
/** Foto's die nog op de telefoon staan (geen bereik): pad -> lokale link. */
export async function lokaleFotos(werkbonId: string): Promise<Record<string, string>> {
  const uit: Record<string, string> = {};
  for (const r of await wachtrij()) if (r.soort === 'foto' && r.werkbonId === werkbonId) {
    uit[r.pad] = URL.createObjectURL(r.foto); uit[r.miniPad] = URL.createObjectURL(r.mini);
  }
  return uit;
}

async function verklein(bestand: Blob, maxZijde: number, kwaliteit: number) {
  const beeld = await createImageBitmap(bestand, { imageOrientation: 'from-image' } as ImageBitmapOptions);
  const s = Math.min(1, maxZijde / Math.max(beeld.width, beeld.height));
  const b = Math.max(1, Math.round(beeld.width * s)), h = Math.max(1, Math.round(beeld.height * s));
  const doek = document.createElement('canvas'); doek.width = b; doek.height = h;
  const ctx = doek.getContext('2d'); if (!ctx) throw new Error('Foto kan niet worden verwerkt.');
  ctx.drawImage(beeld, 0, 0, b, h); beeld.close();
  const blob = await new Promise<Blob | null>(r => doek.toBlob(r, 'image/jpeg', kwaliteit));
  if (!blob) throw new Error('Foto kan niet worden verwerkt.');
  return { blob, b, h };
}

export async function werkbonFotoToevoegen(tenantId: string, werkbonId: string, bestand: Blob, volgorde: number,
  extra: { caption?: string; phase?: FotoFase | null } = {}) {
  let foto, mini;
  try { [foto, mini] = await Promise.all([verklein(bestand, 2000, 0.8), verklein(bestand, 400, 0.78)]); }
  catch { throw new Error('Dit bestand is geen bruikbare foto.'); }
  const id = nieuweId();
  const map = `${tenantId}/werkbon/${werkbonId}`;
  const pad = `${map}/${id}.jpg`, miniPad = `${map}/${id}_thumb.jpg`;
  const record = {
    id, work_order_id: werkbonId, storage_path: pad, thumbnail_path: miniPad, caption: extra.caption ?? '',
    ...(extra.phase ? { phase: extra.phase } : {}), sort_order: volgorde, width_px: foto.b, height_px: foto.h, byte_size: foto.blob.size,
  };
  // Geen bereik (of er wacht al iets)? Dan de foto op de telefoon bewaren en later versturen.
  const later = async () => { await fotoInRij({ tenant: tenantId, werkbonId, pad, miniPad, foto: foto.blob, mini: mini.blob, record }); return record as unknown as WerkbonFoto; };
  if ((await wachtrij()).length) return later();
  const opslag = supabase.storage.from(BUCKET);
  const a = await opslag.upload(pad, foto.blob, { contentType: 'image/jpeg', upsert: false });
  if (a.error) { if (isNetwerkFout(a.error)) return later(); throw new Error(a.error.message); }
  const b = await opslag.upload(miniPad, mini.blob, { contentType: 'image/jpeg', upsert: false });
  if (b.error) { await opslag.remove([pad]).catch(() => undefined); if (isNetwerkFout(b.error)) return later(); throw new Error(b.error.message); }
  try {
    return await bewaar<WerkbonFoto>(tenantId, 'work_order_photos', record);
  } catch (x) {
    if (isNetwerkFout(x)) return later();
    await opslag.remove([pad, miniPad]); throw fv(x as Error);
  }
}
export const werkbonFotoToelichting = async (tenantId: string, f: WerkbonFoto, toelichting: string) =>
  (await bewaarOfWacht<WerkbonFoto>(tenantId, 'work_order_photos', { id: f.id, caption: toelichting.trim() }, fv)).data;
export const werkbonFotoFase = async (tenantId: string, f: WerkbonFoto, fase: FotoFase | null) =>
  (await bewaarOfWacht<WerkbonFoto>(tenantId, 'work_order_photos', { id: f.id, phase: fase }, fv)).data;
/** Bewerkte foto (met pijlen of cirkels): als nieuwe foto op dezelfde plek, de oude gaat weg. */
export async function werkbonFotoVervangen(tenantId: string, f: WerkbonFoto, bewerkt: Blob) {
  const nieuw = await werkbonFotoToevoegen(tenantId, f.work_order_id, bewerkt, f.sort_order, { caption: f.caption, phase: f.phase ?? null });
  await werkbonFotoVerwijderen(tenantId, f).catch(() => undefined);
  return nieuw;
}
// Werkbon weggooien (alleen kantoor, niet als hij gefactureerd is; migratie 0025). Hij gaat naar de
// prullenbak (deleted_at) en verdwijnt uit alle lijsten; in de database blijft hij bewaard.
export async function werkbonVerwijderen(tenantId: string, w: Werkbon) {
  const { error } = await supabase.rpc('delete_record', {
    p_tenant_id: tenantId, p_mutation_id: nieuweId(), p_table: 'work_orders', p_id: w.id, p_expected_version: w.version,
  });
  if (error) {
    const m = error.message ?? '';
    throw new Error(/invoiced work order cannot/.test(m) ? 'Een gefactureerde werkbon kan niet worden verwijderd.'
      : /only the office can delete/.test(m) ? 'Alleen kantoor kan een werkbon verwijderen.'
      : vertaal(error));
  }
}
export async function werkbonFotoVerwijderen(tenantId: string, f: WerkbonFoto) {
  await verwijderOfWacht(tenantId, 'work_order_photos', f.id, fv);
  const paden = [f.storage_path, ...(f.thumbnail_path ? [f.thumbnail_path] : [])];
  const { error } = await supabase.storage.from(BUCKET).remove(paden);
  if (error && isNetwerkFout(error)) await opslagWegLater(paden);
}

// ---------------- WhatsApp naar de melder ----------------
/** Telefoonnummer naar het formaat van wa.me (alleen cijfers, met landcode). Nederlands nummer zonder landcode krijgt 31. */
export function whatsappNummer(tel: string | null | undefined): string | null {
  if (!tel) return null;
  let n = tel.trim();
  const plus = n.startsWith('+');
  n = n.replace(/\D/g, '');
  if (!plus) {
    if (n.startsWith('00')) n = n.slice(2);
    else if (n.startsWith('0')) n = '31' + n.slice(1);
  }
  return n.length >= 10 && n.length <= 15 ? n : null;
}
/** Link die WhatsApp opent met het bericht al ingevuld; de gebruiker drukt zelf op Verzenden. */
export function ontvangstBericht(m: { number: string; contact_name: string | null }, adres: string, bedrijf: string) {
  const naam = m.contact_name?.trim();
  return `${naam ? `Beste ${naam},` : 'Goedendag,'}\n\n`
    + `Wij hebben uw melding${adres ? ` over ${adres}` : ''} goed ontvangen (nummer ${m.number}). `
    + `Wij gaan er binnenkort mee aan de slag en nemen contact met u op als we langskomen.\n\n`
    + `Met vriendelijke groet,\n${bedrijf}`;
}
/** Mobiel nummer van een collega (profiel, migratie 0019). null als het er niet is. */
export async function haalTelefoon(userId: string): Promise<string | null> {
  const { data, error } = await supabase.from('profiles').select('phone').eq('id', userId).maybeSingle();
  return error ? null : ((data as { phone: string | null } | null)?.phone ?? null);
}
/** WhatsApp aan de monteur: er staat een werkbon voor je klaar. */
export function werkbonBericht(bon: { id: string; number: string; title: string }, naam: string) {
  const link = `${window.location.origin}${import.meta.env.BASE_URL}werkbonnen/${bon.id}`;
  return `Hoi ${naam.split(' ')[0]},\n\nEr staat een nieuwe werkbon voor je klaar: ${bon.number} ${bon.title}.\n`
    + `Wil je hem openen en accepteren?\n${link}`;
}
export const whatsappLink = (nummer: string, tekst: string) => `https://wa.me/${nummer}?text=${encodeURIComponent(tekst)}`;

// ---------------- Tarieven en prijs (migratie 0015) ----------------
// De berekening zelf gebeurt in de database (work_order_price); de app toont alleen de uitkomst.
export type Tarieven = {
  labour_rate: number; travel_rate_hour: number; travel_rate_km: number; callout_fee: number;
  material_markup_pct: number; vat_pct: number; updated_at?: string;
  // Bloktarieven (migratie 0016); null = hetzelfde als normaal.
  labour_rate_evening?: number | null; labour_rate_weekend?: number | null; labour_rate_holiday?: number | null;
  travel_rate_evening?: number | null; travel_rate_weekend?: number | null; travel_rate_holiday?: number | null;
  liberation_day?: 'never' | 'lustrum' | 'always';
  // Aan/uit per bedrijf (migratie 0017).
  travel_hours_enabled?: boolean; travel_km_enabled?: boolean;
  // Opslag op arbeid % (migratie 0040).
  labour_markup_pct?: number;
};
export type Blok = 'normal' | 'evening' | 'weekend' | 'holiday';
export const blokNamen: Record<Blok, string> = { normal: 'normaal', evening: 'avond/nacht', weekend: 'weekend', holiday: 'feestdag' };
/** Uren tussen begin en eind ("15:30", "19:00"); eind vóór begin = over middernacht. */
export function urenTussen(begin: string, eind: string): number | null {
  const m = (t: string) => { const x = /^(\d{1,2}):(\d{2})/.exec(t); return x ? Number(x[1]) * 60 + Number(x[2]) : null; };
  const a = m(begin), b = m(eind);
  if (a == null || b == null || a === b) return null;
  return Math.round(((b - a + 1440) % 1440) / 60 * 100) / 100;
}
export type PrijsRegel = { id: string | null; line_type: RegelSoort | 'callout'; description: string; quantity: number; unit: string | null; block?: Blok | null; unit_price: number | null; amount: number | null };
export type Prijs = { lines: PrijsRegel[]; subtotal: number; vat_pct: number; vat: number; total: number; missing_prices: number; vat_reverse_charge?: boolean; party_rates?: boolean };
export const PRIJZEN_NIET_KLAAR = 'Prijzen staan nog niet klaar in Supabase. Plak eerst de SQL van de prijzen-stap.';
async function prijsRpc<T>(naam: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(naam, args);
  if (error) {
    if (/service_rates|work_order_price/.test(error.message) && /does not exist|not find|schema cache|could not find/i.test(error.message)) throw new Error(PRIJZEN_NIET_KLAAR);
    if (/insufficient privileges/.test(error.message)) throw new Error('Alleen de eigenaar of beheerder kan tarieven zien en wijzigen.');
    throw new Error(error.message);
  }
  return data as T;
}
export const haalTarieven = async (tenantId: string): Promise<Tarieven | null> =>
  ((await prijsRpc<Tarieven[]>('my_service_rates', { p_tenant_id: tenantId })) ?? [])[0] ?? null;
export const tarievenBewaren = (tenantId: string, t: Partial<Tarieven>) =>
  prijsRpc<void>('set_service_rates', { p_tenant_id: tenantId, p_rates: t });

// Afwijkende tarieven per opdrachtgever (migratie 0040). Alleen eigenaar/beheerder; leeg = standaard.
export type KlantTarief = {
  party_id: string; party_name?: string;
  labour_rate: number | null; travel_rate_hour: number | null; travel_rate_km: number | null;
  callout_fee: number | null; material_markup_pct: number | null; labour_markup_pct: number | null;
};
export const KLANTTARIEF_VELDEN = ['labour_rate', 'travel_rate_hour', 'travel_rate_km', 'callout_fee', 'material_markup_pct', 'labour_markup_pct'] as const;
export const KLANTTARIEVEN_NIET_KLAAR = 'Tarieven per opdrachtgever staan nog niet klaar in Supabase (migratie 0040).';
export async function haalKlantTarieven(tenantId: string): Promise<KlantTarief[]> {
  const { data, error } = await supabase.rpc('party_service_rates_list', { p_tenant_id: tenantId });
  if (error) {
    if (/party_service_rates/.test(error.message) && /not find|does not exist|schema cache/i.test(error.message)) throw new Error(KLANTTARIEVEN_NIET_KLAAR);
    throw new Error(error.message);
  }
  const n = (x: unknown) => (x == null ? null : Number(x));
  return ((data ?? []) as KlantTarief[]).map(r => ({ ...r, ...Object.fromEntries(KLANTTARIEF_VELDEN.map(k => [k, n(r[k])])) }) as KlantTarief);
}
export const klantTariefBewaren = (tenantId: string, partyId: string, t: Partial<Record<typeof KLANTTARIEF_VELDEN[number], number | null>>) =>
  prijsRpc<void>('set_party_service_rates', { p_tenant_id: tenantId, p_party_id: partyId, p_rates: t });
/** Welke reis-keuzes de werkbon toont (geen bedragen, ook voor monteurs). Zonder migratie 0017: alles aan. */
export type ReisInstellingen = { travel_hours: boolean; travel_km: boolean };
export async function haalReisInstellingen(tenantId: string): Promise<ReisInstellingen> {
  const { data, error } = await supabase.rpc('service_settings', { p_tenant_id: tenantId });
  const d = (error ? null : data) as Partial<ReisInstellingen> | null;
  return { travel_hours: d?.travel_hours !== false, travel_km: d?.travel_km !== false };
}
export const werkbonPrijs = (tenantId: string, werkbonId: string) =>
  prijsRpc<Prijs>('work_order_price', { p_tenant_id: tenantId, p_work_order_id: werkbonId });
/** Wie bedragen mag zien (kantoor). Monteurs niet. */
export const magPrijzenZien = (rol?: string) => !!rol && ['owner', 'admin', 'planner'].includes(rol);
export const euro = (n: number | null | undefined) =>
  n == null ? '—' : n.toLocaleString('nl-NL', { style: 'currency', currency: 'EUR' });

// "Gebouw centraal" (migratie 0043): verkeerd pand gekozen? Werkbon (en melding) naar het goede gebouw. Alleen kantoor.
export async function werkbonVerplaatsen(tenantId: string, werkbonId: string, gebouwId: string) {
  const { error } = await supabase.rpc('werkbon_verplaatsen', { p_tenant_id: tenantId, p_work_order_id: werkbonId, p_building_id: gebouwId });
  if (!error) return;
  if (/could not find the function|does not exist|PGRST202/i.test(error.message + (error.code ?? ''))) throw new Error('Werkbon verplaatsen staat nog niet klaar in Supabase. Plak eerst de SQL van stap 0043.');
  if (/invoiced/i.test(error.message)) throw new Error('Een gefactureerde werkbon kan niet meer naar een ander gebouw.');
  if (/not found|not linked/i.test(error.message)) throw new Error('Werkbon of gebouw niet gevonden bij je bedrijf.');
  throw fout(error.message);
}
