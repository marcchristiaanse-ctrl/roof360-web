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
};
export type Contactpersoon = {
  id: string; party_id: string; display_name: string; first_name: string; last_name: string; job_title: string;
  email_address: string; phone_number: string; mobile_phone_number: string; is_primary: boolean; version: number;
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
});

/** Velden die de gebruiker invult (de rest zet de server). */
export const invulVelden = [
  'company_name', 'customer_number', 'company_registration_number', 'street', 'house_number', 'house_number_addition',
  'post_office_box_number', 'postal_code', 'city', 'email_address', 'invoice_email_address', 'phone_number', 'mobile_phone_number',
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
  };
  return bewaar<Contactpersoon>(t, 'party_contacts', record, c.id ? c.version : undefined);
}
export const contactVerwijderen = (t: string, c: Contactpersoon) => verwijder(t, 'party_contacts', c.id, c.version);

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
