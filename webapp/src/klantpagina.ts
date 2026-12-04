// Klantpagina: de melder, beheerder of eigenaar van een pand kijkt zonder inloggen naar zijn eigen dak.
//
// Hoe het werkt: kantoor maakt per pand een geheime link (een lange willekeurige code). Wie die link
// opent, ziet alleen dat ene pand: de daktekening, de plekken van eerdere lekken en wat er is gedaan.
// Geen prijzen, geen namen van monteurs. Vanaf die pagina kan de klant iets aanvragen; dat komt bij
// kantoor binnen als aanvraag (met een pushmelding). Kantoor kan de link altijd intrekken.
import { createClient } from '@supabase/supabase-js';
import { SUPABASE_ANON_KEY, SUPABASE_URL, supabase, foutInHetNederlands } from './supabase';
import type { DakDeel } from './gegevens';

// Altijd zonder inlog, ook als op dit apparaat iemand van kantoor is ingelogd (dan zou de database
// denken dat kantoor de aanvraag doet).
const zonderInlog = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: 'roof360-klant' },
  db: { retry: false },
});

export type KlantHistorie = {
  nummer: string; titel: string; status: string; datum: string; klaar: string | null;
  wat: string | null; herstel: 'temporary' | 'permanent' | null; x: number | null; y: number | null; dak: string | null;
  plekken?: { x: number; y: number; dak?: string | null }[] | null;  // migratie 0023: alle lekplekken van de bon
};
export type KlantPand = {
  bedrijf: string;
  adres: { straat: string | null; postcode: string | null; plaats: string | null; volledig: string | null };
  contract: { actief: boolean; volgende: string | null };
  contact: { naam: string | null; telefoon: string | null; email: string | null };
  tekening: { parts: DakDeel[] | null; automatisch: boolean } | null;
  historie: KlantHistorie[];
};

export type AanvraagSoort = 'leak' | 'repair_quote' | 'renovation' | 'maintenance' | 'other_look' | 'other_leak' | 'other_repair_quote' | 'other_renovation';
export const aanvraagNamen: Record<AanvraagSoort, string> = {
  leak: 'Nieuwe lekkage of schade melden',
  repair_quote: 'Offerte voor kleine werkzaamheden',
  renovation: 'Meedenken over een nieuw dak',
  maintenance: 'Onderhoud op maat',
  other_look: 'Dak vrijblijvend laten bekijken',
  other_leak: 'Lekkage of schade melden',
  other_repair_quote: 'Offerte voor kleine werkzaamheden',
  other_renovation: 'Offerte voor een nieuw dak',
};

const codeGoed = (c: string) => /^[0-9a-f]{64}$/.test(c);

function klantFout(x: unknown): Error {
  const m = (x as { message?: string })?.message ?? String(x);
  if (/link not valid/.test(m)) return new Error('Deze link werkt niet (meer). Vraag uw dakdekker om een nieuwe link.');
  if (/too many requests/.test(m)) return new Error('U heeft vandaag al veel aanvragen gedaan. Bel ons gerust als het dringend is.');
  if (/phone or email/.test(m)) return new Error('Vul een telefoonnummer of e-mailadres in, dan kunnen we u bereiken.');
  if (/message required/.test(m)) return new Error('Vul in wat er gedaan of gerepareerd moet worden.');
  if (/address of the other/.test(m)) return new Error('Kies eerst het adres van het pand.');
  return new Error(foutInHetNederlands(x));
}

export async function haalKlantPand(code: string): Promise<KlantPand> {
  if (!codeGoed(code)) throw new Error('Deze link is niet compleet. Open de link opnieuw vanuit de mail.');
  const { data, error } = await zonderInlog.rpc('portal_view', { p_token: code });
  if (error) throw klantFout(error);
  return data as KlantPand;
}

export async function stuurAanvraag(code: string, a: {
  soort: AanvraagSoort; bericht: string; naam: string; telefoon: string; email: string;
  anderPand?: { adres: string; bag_pand?: string | null; lat?: number | null; lon?: number | null } | null;
  plek?: { dakdeel: string | null; punt: { x: number; y: number } } | null;  // bij een lekkage: aangewezen op de tekening
}) {
  const ander = a.anderPand || a.plek ? { ...(a.anderPand ?? {}), ...(a.plek ? { dakdeel: a.plek.dakdeel, punt: a.plek.punt } : {}) } : null;
  const { error } = await zonderInlog.rpc('portal_request', {
    p_token: code, p_kind: a.soort, p_message: a.bericht.trim() || null, p_name: a.naam.trim() || null,
    p_phone: a.telefoon.trim() || null, p_email: a.email.trim() || null, p_other: ander,
  });
  if (error) throw klantFout(error);
}

// ---------------- Kantoor ----------------
export const klantLinkAdres = (code: string) =>
  `${window.location.origin}${import.meta.env.BASE_URL.replace(/\/$/, '')}/klant/${code}`;

export type KlantLink = { token: string; created_at: string; open_count: number; last_opened_at: string | null };

export async function haalKlantLink(t: string, gebouwId: string, maken: boolean,
  contact?: { naam?: string | null; telefoon?: string | null; email?: string | null }): Promise<KlantLink | null> {
  const { data, error } = await supabase.rpc('customer_link', {
    p_tenant_id: t, p_building_id: gebouwId, p_create: maken,
    p_contact_name: contact?.naam ?? null, p_contact_phone: contact?.telefoon ?? null, p_contact_email: contact?.email ?? null,
  });
  if (error) throw new Error(foutInHetNederlands(error));
  return ((data ?? []) as KlantLink[])[0] ?? null;
}
export async function trekKlantLinkIn(t: string, gebouwId: string) {
  const { error } = await supabase.rpc('revoke_customer_link', { p_tenant_id: t, p_building_id: gebouwId });
  if (error) throw new Error(foutInHetNederlands(error));
}
export async function zetContract(t: string, gebouwId: string, actief: boolean, volgende: string | null) {
  const { error } = await supabase.rpc('set_building_contract', {
    p_tenant_id: t, p_building_id: gebouwId, p_contract: actief, p_next: volgende ? `${volgende.slice(0, 7)}-01` : null,
  });
  if (error) throw new Error(foutInHetNederlands(error));
}

export type Aanvraag = {
  id: string; received_at: string; kind: AanvraagSoort; subject: string; body: string | null;
  sender_name: string | null; sender_phone: string | null; sender_email: string | null;
  status: 'new' | 'processed' | 'ignored'; building_id: string | null;
  other_building: { adres: string; bag_pand?: string; lat?: number; lon?: number } | null;
  roof_part?: string | null; leak_point?: { x: number; y: number } | null;  // migratie 0024
};
export async function haalAanvragen(t: string): Promise<Aanvraag[]> {
  const { data, error } = await supabase.rpc('customer_requests', { p_tenant_id: t });
  if (error) throw new Error(foutInHetNederlands(error));
  return (data ?? []) as Aanvraag[];
}
export async function zetAanvraagStatus(t: string, id: string, status: Aanvraag['status']) {
  const { error } = await supabase.rpc('set_intake_status', { p_tenant_id: t, p_id: id, p_status: status });
  if (error) throw new Error(foutInHetNederlands(error));
}

export type Contract = { actief: boolean; volgende: string | null };
export async function haalContract(t: string, gebouwId: string): Promise<Contract> {
  const { data, error } = await supabase.from('tenant_building_links')
    .select('maintenance_contract, next_maintenance').eq('tenant_id', t).eq('building_id', gebouwId).is('deleted_at', null).maybeSingle();
  if (error) throw new Error(foutInHetNederlands(error));
  const r = data as { maintenance_contract: boolean; next_maintenance: string | null } | null;
  return { actief: !!r?.maintenance_contract, volgende: r?.next_maintenance ?? null };
}
