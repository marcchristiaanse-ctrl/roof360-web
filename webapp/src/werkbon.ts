// Service: meldingen, werkbonnen, werkbonregels, foto's en materiaallijsten (migratie 0013).
// Schrijven gaat via save_record / delete_record; de server zet de nummers (M-2026-0001,
// WB-2026-0001) en controleert of Service aan staat voor het bedrijf.
// Materiaallijsten zijn niet in hun geheel leesbaar: zoeken gaat via search_articles
// (hooguit 20 treffers, zonder prijzen).
import { supabase } from './supabase';
import { bewaar, nieuweId, verwijder } from './opslaan';

export type Melding = {
  id: string; tenant_id: string; building_id: string; number: string; description: string;
  contact_name: string | null; contact_phone: string | null; urgency: 'emergency' | 'within_24h' | 'normal';
  status: string; reported_at: string; version: number;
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
};
export type WerkbonFoto = {
  id: string; work_order_id: string; storage_path: string; thumbnail_path: string | null; caption: string;
  sort_order: number; version: number;
};
export type Artikel = { id: string; code: string; name: string; unit: string | null; category: string | null; list_name: string };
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
  /work_order_photos|search_articles|import_article_list|my_article_lists|solution|article_id/.test(m)
  && /does not exist|not find|schema cache|could not find/i.test(m);
const fout = (m: string) => new Error(nietKlaar(m) ? NIET_KLAAR : m);
async function lees<T>(vraag: PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<T> {
  const { data, error } = await vraag;
  if (error) throw fout(error.message);
  return data as T;
}

// ---------------- Werkbonnen ----------------
export const haalWerkbonnen = (tenantId: string) =>
  lees<Werkbon[]>(supabase.from('work_orders').select('*').eq('tenant_id', tenantId).is('deleted_at', null)
    .order('created_at', { ascending: false }).limit(300));
export const haalWerkbon = (id: string) =>
  lees<Werkbon | null>(supabase.from('work_orders').select('*').eq('id', id).is('deleted_at', null).maybeSingle());
export const haalMelding = (id: string) =>
  lees<Melding | null>(supabase.from('service_incidents').select('*').eq('id', id).maybeSingle());

/** Nieuwe werkbon: eerst de melding (wat is er aan de hand), dan de werkbon zelf. */
export async function nieuweWerkbon(tenantId: string, w: {
  gebouwId: string; titel: string; omschrijving: string; urgentie: Melding['urgency'];
  contactNaam?: string; contactTelefoon?: string;
}): Promise<Werkbon> {
  try {
    const melding = await bewaar<Melding>(tenantId, 'service_incidents', {
      id: nieuweId(), building_id: w.gebouwId, description: w.omschrijving.trim() || w.titel.trim(),
      urgency: w.urgentie, contact_name: w.contactNaam?.trim() || null, contact_phone: w.contactTelefoon?.trim() || null,
    });
    return await bewaar<Werkbon>(tenantId, 'work_orders', {
      id: nieuweId(), building_id: w.gebouwId, source_module: 'service', incident_id: melding.id,
      title: w.titel.trim(), status: 'planned',
    });
  } catch (x) { throw fout((x as Error).message); }
}

export const werkbonBewaren = (tenantId: string, w: Werkbon, velden: Partial<Werkbon>) =>
  bewaar<Werkbon>(tenantId, 'work_orders', { id: w.id, ...velden });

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
  rpc<Medewerker[]>('service_assignees', { p_tenant_id: tenantId });
export const werkbonToewijzen = (tenantId: string, werkbonId: string, userId: string | null) =>
  rpc<Werkbon>('assign_work_order', { p_tenant_id: tenantId, p_work_order_id: werkbonId, p_user_id: userId });
export const werkbonAntwoord = (tenantId: string, werkbonId: string, accepteren: boolean, reden?: string) =>
  rpc<Werkbon>('respond_work_order', { p_tenant_id: tenantId, p_work_order_id: werkbonId, p_accept: accepteren, p_reason: reden ?? null });
/** Rollen die een werkbon aan iemand mogen geven. */
export const magToewijzen = (rol?: string) => !!rol && ['owner', 'admin', 'planner', 'service'].includes(rol);

// ---------------- Regels ----------------
export const haalRegels = (werkbonId: string) =>
  lees<Regel[]>(supabase.from('work_order_lines').select('*').eq('work_order_id', werkbonId).is('deleted_at', null)
    .order('sort_order').order('created_at'));

export async function regelToevoegen(tenantId: string, werkbonId: string, r: {
  soort: RegelSoort; omschrijving: string; aantal: number; eenheid: string; datum?: string | null;
  artikel?: Artikel | null; volgorde: number; begin?: string | null; eind?: string | null;
}): Promise<Regel> {
  try {
    // Begin- en eindtijd alleen meesturen als ze er zijn (werkt zo ook vóór migratie 0016).
    const tijden = r.begin && r.eind ? { start_time: r.begin, end_time: r.eind } : {};
    return await bewaar<Regel>(tenantId, 'work_order_lines', {
      ...tijden,
      id: nieuweId(), work_order_id: werkbonId, line_type: r.soort, description: r.omschrijving.trim(),
      quantity: r.aantal, unit: r.eenheid.trim() || null, work_date: r.datum ?? null,
      article_id: r.artikel?.id ?? null, article_code: r.artikel?.code ?? null, sort_order: r.volgorde,
    });
  } catch (x) { throw fout((x as Error).message); }
}
export const regelVerwijderen = (tenantId: string, r: Regel) => verwijder(tenantId, 'work_order_lines', r.id);

// ---------------- Materiaal zoeken ----------------
export async function zoekArtikelen(tenantId: string, vraag: string): Promise<Artikel[]> {
  if (vraag.trim().length < 2) return [];
  return lees<Artikel[]>(supabase.rpc('search_articles', { p_tenant_id: tenantId, p_query: vraag }));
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
export const haalWerkbonFotos = (werkbonId: string) =>
  lees<WerkbonFoto[]>(supabase.from('work_order_photos').select('*').eq('work_order_id', werkbonId).is('deleted_at', null)
    .order('sort_order').order('created_at'));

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

export async function werkbonFotoToevoegen(tenantId: string, werkbonId: string, bestand: File, volgorde: number) {
  let foto, mini;
  try { [foto, mini] = await Promise.all([verklein(bestand, 2000, 0.8), verklein(bestand, 400, 0.78)]); }
  catch { throw new Error('Dit bestand is geen bruikbare foto.'); }
  const id = nieuweId();
  const map = `${tenantId}/werkbon/${werkbonId}`;
  const pad = `${map}/${id}.jpg`, miniPad = `${map}/${id}_thumb.jpg`;
  const opslag = supabase.storage.from(BUCKET);
  const a = await opslag.upload(pad, foto.blob, { contentType: 'image/jpeg', upsert: false });
  if (a.error) throw new Error(a.error.message);
  const b = await opslag.upload(miniPad, mini.blob, { contentType: 'image/jpeg', upsert: false });
  if (b.error) { await opslag.remove([pad]); throw new Error(b.error.message); }
  try {
    return await bewaar<WerkbonFoto>(tenantId, 'work_order_photos', {
      id, work_order_id: werkbonId, storage_path: pad, thumbnail_path: miniPad, caption: '',
      sort_order: volgorde, width_px: foto.b, height_px: foto.h, byte_size: foto.blob.size,
    });
  } catch (x) { await opslag.remove([pad, miniPad]); throw fout((x as Error).message); }
}
export const werkbonFotoToelichting = (tenantId: string, f: WerkbonFoto, toelichting: string) =>
  bewaar<WerkbonFoto>(tenantId, 'work_order_photos', { id: f.id, caption: toelichting.trim() });
export async function werkbonFotoVerwijderen(tenantId: string, f: WerkbonFoto) {
  await verwijder(tenantId, 'work_order_photos', f.id);
  await supabase.storage.from(BUCKET).remove([f.storage_path, ...(f.thumbnail_path ? [f.thumbnail_path] : [])]);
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
export type Prijs = { lines: PrijsRegel[]; subtotal: number; vat_pct: number; vat: number; total: number; missing_prices: number };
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
