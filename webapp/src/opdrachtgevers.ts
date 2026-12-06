// Opdrachtgevers (wie betaalt): bedrijven en particulieren voor wie we werken, met contactpersonen.
// Alles staat al in Supabase (tabellen parties en party_contacts, migratie 0008); opslaan gaat via
// save_record. Archiveren in plaats van weggooien, zodat oude werkbonnen kloppen.
import { supabase } from './supabase';
import { bewaar, nieuweId, verwijder } from './opslaan';
import type { WerkbonStatus } from './werkbon';

export type OpdrachtgeverVol = {
  id: string; company_name: string; customer_number: string; company_registration_number: string;
  street: string; house_number: string; house_number_addition: string; post_office_box_number: string;
  postal_code: string; city: string; country_code: string;
  email_address: string; invoice_email_address: string; phone_number: string; mobile_phone_number: string;
  is_archived: boolean; version: number; created_at: string; updated_at: string;
  // migratie 0034: facturatie en afspraken
  vat_number: string; vat_reverse_charge: boolean; payment_days: number | null; reference_required: boolean;
  party_kind: OpdrachtgeverSoort; notes: string;
};
export type OpdrachtgeverSoort = 'business' | 'vve' | 'private';
export const soortNamen: Record<OpdrachtgeverSoort, string> = { business: 'Zakelijk', vve: 'VvE', private: 'Particulier' };
export type Contactpersoon = {
  id: string; party_id: string; display_name: string; first_name: string; last_name: string; job_title: string;
  email_address: string; phone_number: string; mobile_phone_number: string; is_primary: boolean; version: number;
  location_id: string | null;
};
/** Vestiging van een opdrachtgever (tabel party_locations, bestond al sinds migratie 0008). */
export type Vestiging = {
  id: string; party_id: string; name: string; street: string; house_number: string; house_number_addition: string;
  postal_code: string; city: string; country_code: string; phone_number: string; invoice_email_address: string;
  is_archived: boolean; version: number;
};
export type BonVanOpdrachtgever = {
  id: string; number: string; title: string; status: WerkbonStatus; created_at: string; building_id: string;
  client_reference: string | null; completed_at: string | null;
};

/** Lege opdrachtgever voor het formulier. */
export const leegOpdrachtgever = (): OpdrachtgeverVol => ({
  id: '', company_name: '', customer_number: '', company_registration_number: '', street: '', house_number: '',
  house_number_addition: '', post_office_box_number: '', postal_code: '', city: '', country_code: '',
  email_address: '', invoice_email_address: '', phone_number: '', mobile_phone_number: '',
  is_archived: false, version: 0, created_at: '', updated_at: '',
  vat_number: '', vat_reverse_charge: false, payment_days: null, reference_required: false, party_kind: 'business', notes: '',
});

/** Velden die de gebruiker invult (de rest zet de server). */
export const invulVelden = [
  'company_name', 'customer_number', 'company_registration_number', 'street', 'house_number', 'house_number_addition',
  'post_office_box_number', 'postal_code', 'city', 'email_address', 'invoice_email_address', 'phone_number', 'mobile_phone_number',
  'vat_number', 'notes',
] as const;
export type InvulVeld = typeof invulVelden[number];

async function lees<T>(vraag: PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<T> {
  const { data, error } = await vraag;
  if (error) throw new Error(/failed to fetch|network/i.test(error.message) ? 'Geen verbinding met de server. Controleer je internet.' : error.message);
  return data as T;
}

/** Alle opdrachtgevers van het bedrijf, ook gearchiveerde (de lijst filtert zelf). */
export const haalAlleOpdrachtgevers = (t: string) =>
  lees<OpdrachtgeverVol[]>(supabase.from('parties').select('*').eq('tenant_id', t).is('deleted_at', null)
    .order('company_name').limit(5000));

export const haalOpdrachtgever = (t: string, id: string) =>
  lees<OpdrachtgeverVol | null>(supabase.from('parties').select('*').eq('tenant_id', t).eq('id', id).is('deleted_at', null).maybeSingle());

/** Nieuw of wijzigen. Bij wijzigen weigert de server als iemand anders het intussen aanpaste. */
export async function opdrachtgeverOpslaan(t: string, o: OpdrachtgeverVol): Promise<OpdrachtgeverVol> {
  const record: Record<string, unknown> & { id: string } = { id: o.id || nieuweId() };
  for (const v of invulVelden) record[v] = (o[v] ?? '').trim();
  record.vat_number = (o.vat_number ?? '').replace(/\s/g, '').toUpperCase();
  record.vat_reverse_charge = !!o.vat_reverse_charge;
  record.reference_required = !!o.reference_required;
  record.payment_days = o.payment_days ?? null;
  record.party_kind = o.party_kind || 'business';
  return bewaar<OpdrachtgeverVol>(t, 'parties', record, o.id ? o.version : undefined);
}
export const opdrachtgeverArchiveren = (t: string, o: OpdrachtgeverVol, archief: boolean) =>
  bewaar<OpdrachtgeverVol>(t, 'parties', { id: o.id, is_archived: archief }, o.version);

export const haalContactpersonen = (t: string, partyId: string) =>
  lees<Contactpersoon[]>(supabase.from('party_contacts').select('*').eq('tenant_id', t).eq('party_id', partyId)
    .is('deleted_at', null).order('is_primary', { ascending: false }).order('display_name'));

export async function contactOpslaan(t: string, c: Partial<Contactpersoon> & { party_id: string; display_name: string }) {
  const record = {
    id: c.id || nieuweId(), party_id: c.party_id, display_name: c.display_name.trim(), job_title: (c.job_title ?? '').trim(),
    email_address: (c.email_address ?? '').trim(), phone_number: (c.phone_number ?? '').trim(),
    mobile_phone_number: (c.mobile_phone_number ?? '').trim(), is_primary: !!c.is_primary,
    location_id: c.location_id || null,
  };
  return bewaar<Contactpersoon>(t, 'party_contacts', record, c.id ? c.version : undefined);
}
export const contactVerwijderen = (t: string, c: Contactpersoon) => verwijder(t, 'party_contacts', c.id, c.version);

export const haalVestigingen = (t: string, partyId: string) =>
  lees<Vestiging[]>(supabase.from('party_locations').select('*').eq('tenant_id', t).eq('party_id', partyId)
    .is('deleted_at', null).order('name'));

export async function vestigingOpslaan(t: string, v: Partial<Vestiging> & { party_id: string; name: string }) {
  const tekst = (x: string | undefined) => (x ?? '').trim();
  const record = {
    id: v.id || nieuweId(), party_id: v.party_id, name: tekst(v.name), street: tekst(v.street), house_number: tekst(v.house_number),
    house_number_addition: tekst(v.house_number_addition), postal_code: tekst(v.postal_code), city: tekst(v.city),
    country_code: tekst(v.country_code) || 'NL', phone_number: tekst(v.phone_number), invoice_email_address: tekst(v.invoice_email_address),
    is_archived: !!v.is_archived,
  };
  return bewaar<Vestiging>(t, 'party_locations', record, v.id ? v.version : undefined);
}

/** Werkbonnen waar deze opdrachtgever op staat (nieuwste eerst). */
export const haalBonnenVanOpdrachtgever = (t: string, partyId: string) =>
  lees<BonVanOpdrachtgever[]>(supabase.from('work_orders')
    .select('id, number, title, status, created_at, building_id, client_reference, completed_at')
    .eq('tenant_id', t).eq('client_party_id', partyId).is('deleted_at', null)
    .order('created_at', { ascending: false }).limit(200));

/** Naam van een contactpersoon zoals je hem leest. */
export const contactNaam = (c: Contactpersoon) =>
  c.display_name || [c.first_name, c.last_name].filter(Boolean).join(' ');

export function adresRegels(o: Pick<OpdrachtgeverVol, 'street' | 'house_number' | 'house_number_addition' | 'post_office_box_number' | 'postal_code' | 'city'>): string[] {
  const straat = o.post_office_box_number ? `Postbus ${o.post_office_box_number}`
    : [o.street, [o.house_number, o.house_number_addition].filter(Boolean).join('')].filter(Boolean).join(' ');
  const plaats = [o.postal_code, o.city].filter(Boolean).join('  ');
  return [straat, plaats].filter(Boolean);
}

/** Wat er nog mist voordat een factuur naar deze opdrachtgever kan (zelfde regels als invoice_proposal). */
export function factuurMist(o: OpdrachtgeverVol): string[] {
  const mist: string[] = [];
  if (!o.customer_number?.trim()) mist.push('klantnummer (relatiecode SnelStart)');
  if (!(o.invoice_email_address || o.email_address)?.trim()) mist.push('e-mailadres voor facturen');
  if (o.vat_reverse_charge && !o.vat_number?.trim()) mist.push('btw-nummer (nodig bij btw verlegd)');
  if (!o.post_office_box_number?.trim() && !(o.street?.trim() && o.city?.trim())) mist.push('adres');
  return mist;
}

/** Lijkt deze opdrachtgever op een die er al is? (zelfde naam, KvK-nummer of klantnummer) */
const kaal = (x: string | null | undefined) => (x ?? '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]/g, '')
  .replace(/^(vve|stichting)|(bv|nv|vof)$/g, '');
export function mogelijkeDubbelen(o: Pick<OpdrachtgeverVol, 'id' | 'company_name' | 'company_registration_number' | 'customer_number'>,
  lijst: OpdrachtgeverVol[]): { o: OpdrachtgeverVol; waarom: string }[] {
  const naam = kaal(o.company_name), kvk = (o.company_registration_number ?? '').replace(/\D/g, ''), nr = (o.customer_number ?? '').trim().toLowerCase();
  const uit: { o: OpdrachtgeverVol; waarom: string }[] = [];
  for (const x of lijst) {
    if (x.id === o.id) continue;
    const waarom = kvk.length >= 8 && x.company_registration_number?.replace(/\D/g, '') === kvk ? 'zelfde KvK-nummer'
      : nr && x.customer_number?.trim().toLowerCase() === nr ? 'zelfde klantnummer'
      : naam.length >= 3 && kaal(x.company_name) === naam ? 'zelfde naam' : null;
    if (waarom) uit.push({ o: x, waarom });
  }
  return uit.slice(0, 5);
}

// ---------------- Opdrachtgevers per gebouw (migratie 0035) ----------------
// Het gebouw is leidend: per gebouw meerdere opdrachtgevers met een rol, één betaalt standaard.
// Overzetten zet een einddatum op de oude (historie blijft) en koppelt de nieuwe; bij een nieuwe
// eigenaar wordt de klantpagina-link vernieuwd.
export type GebouwRol = 'owner' | 'manager' | 'vve' | 'tenant';
export const rolNamen: Record<GebouwRol, string> = { owner: 'Eigenaar', manager: 'Beheerder', vve: 'VvE', tenant: 'Huurder / gebruiker' };
export type GebouwPartij = {
  id: string; party_id: string; naam: string; rol: GebouwRol; betaalt: boolean; van: string; tot: string | null;
  email: string | null; telefoon: string | null;
};
export type PartijGebouw = { id: string; building_id: string; rol: GebouwRol; betaalt: boolean; van: string; tot: string | null };
export const GEBOUW_PARTIJEN_NIET_KLAAR = 'Opdrachtgevers per gebouw staan nog niet klaar in Supabase. Plak eerst de SQL van stap 0035.';
async function gpRpc<T>(naam: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(naam, args);
  if (error) {
    const m = error.message;
    if (/does not exist|not find|schema cache|could not find/i.test(m)) throw new Error(GEBOUW_PARTIJEN_NIET_KLAAR);
    if (/insufficient privileges/.test(m)) throw new Error('Alleen kantoor (eigenaar, beheerder of planner) kan dit.');
    if (/failed to fetch|network/i.test(m)) throw new Error('Geen verbinding met de server. Controleer je internet.');
    throw new Error(m);
  }
  return data as T;
}
export const haalGebouwPartijen = (t: string, gebouwId: string) =>
  gpRpc<GebouwPartij[]>('building_parties', { p_tenant_id: t, p_building_id: gebouwId });
export const haalGebouwenVanPartij = (t: string, partyId: string) =>
  gpRpc<PartijGebouw[]>('party_buildings', { p_tenant_id: t, p_party_id: partyId });
export const partijKoppelen = (t: string, gebouwId: string, partyId: string, rol: GebouwRol, betaalt: boolean) =>
  gpRpc<string>('set_building_party', { p_tenant_id: t, p_building_id: gebouwId, p_party_id: partyId, p_role: rol, p_billing: betaalt });
export const partijOntkoppelen = (t: string, id: string) => gpRpc<void>('end_building_party', { p_tenant_id: t, p_id: id });
export const partijOverzetten = (t: string, gebouwId: string, rol: GebouwRol, partyId: string, betaalt?: boolean) =>
  gpRpc<{ id: string; link_ingetrokken: boolean; nieuwe_link: string | null }>('transfer_building_party',
    { p_tenant_id: t, p_building_id: gebouwId, p_role: rol, p_party_id: partyId, p_billing: betaalt ?? null });
/** Standaard betaler van een gebouw, voor een nieuwe werkbon. Geen SQL 0035 of geen betaler: null. */
export async function standaardBetaler(t: string, gebouwId: string): Promise<string | null> {
  const { data, error } = await supabase.rpc('building_billing_party', { p_tenant_id: t, p_building_id: gebouwId });
  return error ? null : (data as string | null);
}
