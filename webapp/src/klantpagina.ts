// Klantpagina: de melder, beheerder of eigenaar van een pand kijkt zonder inloggen naar zijn eigen dak.
//
// Hoe het werkt: kantoor maakt per pand een geheime link (een lange willekeurige code). Wie die link
// opent, ziet alleen dat ene pand: de daktekening, de plekken van eerdere lekken en wat er is gedaan.
// Geen prijzen, geen namen van monteurs. Vanaf die pagina kan de klant iets aanvragen; dat komt bij
// kantoor binnen als aanvraag (met een pushmelding). Kantoor kan de link altijd intrekken.
import { createClient } from '@supabase/supabase-js';
import { SUPABASE_ANON_KEY, SUPABASE_URL, supabase, foutInHetNederlands } from './supabase';
import type { DakDeel } from './gegevens';
import { verklein } from './details/media';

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
  fotos?: KlantFoto[];  // migratie 0032: foto's van een afgeronde bon (max 12)
};
export type KlantFoto = { pad: string; klein: string | null; toelichting: string | null; fase: 'before' | 'during' | 'after' | null };

/** Tijdelijke links (1 uur) naar de foto's op de klantpagina. Werkt alleen zolang de klantlink geldig is. */
export async function klantFotoLinks(paden: string[]): Promise<Record<string, string>> {
  const uniek = [...new Set(paden)].slice(0, 200);
  if (!uniek.length) return {};
  const { data, error } = await zonderInlog.storage.from('roof-media').createSignedUrls(uniek, 3600);
  if (error) return {};
  return Object.fromEntries((data ?? []).filter(d => d.signedUrl && d.path).map(d => [d.path!, d.signedUrl as string]));
}
export type KlantPand = {
  bedrijf: string;
  opdracht_email?: string | null;  // migratie 0025: waar klanten een opdracht heen mailen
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
  if (/order form or mail/.test(m)) return new Error('Voeg de opdrachtbon toe of kies dat u de opdracht per mail stuurt.');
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
  opdracht?: 'bon' | 'mail' | null;  // lekkage bij ander pand: opdrachtbon toevoegen of per mail (migratie 0025)
}): Promise<string> {
  const extra = { ...(a.anderPand ?? {}), ...(a.plek ? { dakdeel: a.plek.dakdeel, punt: a.plek.punt } : {}), ...(a.opdracht ? { opdracht: a.opdracht } : {}) };
  const { data, error } = await zonderInlog.rpc('portal_request', {
    p_token: code, p_kind: a.soort, p_message: a.bericht.trim() || null, p_name: a.naam.trim() || null,
    p_phone: a.telefoon.trim() || null, p_email: a.email.trim() || null, p_other: Object.keys(extra).length ? extra : null,
  });
  if (error) throw klantFout(error);
  return data as string;
}

// Kenmerk van een melding (zelfde als app.intake_kenmerk in de database): L- en 6 tekens van de id.
export const kenmerk = (id: string) => 'L-' + id.replace(/-/g, '').slice(0, 6).toUpperCase();

// Opdrachtbon (PDF of foto) van de klant. Komt in de privé map klant-uploads/<id van de melding>/.
// Zonder inloggen mag dat alleen binnen een uur na de melding, max 5 bestanden, max 10 MB per stuk.
export const BON_SOORTEN = ['application/pdf', 'image/jpeg', 'image/png', 'image/heic', 'image/webp'];
export const MAX_BONNEN = 5;
export const MAX_BON_MB = 10;
export function bonProbleem(f: File): string | null {
  if (!BON_SOORTEN.includes(f.type)) return `${f.name}: alleen PDF of foto (JPG, PNG, HEIC).`;
  if (f.size > MAX_BON_MB * 1024 * 1024) return `${f.name} is groter dan ${MAX_BON_MB} MB.`;
  return null;
}
const veiligeNaam = (n: string) => (n.normalize('NFKD').replace(/[^\w.-]+/g, '_').replace(/_+/g, '_').slice(-80) || 'bestand');
export async function stuurOpdrachtbonnen(meldingId: string, bestanden: File[]): Promise<string[]> {
  const mislukt: string[] = [];
  for (const [i, f] of bestanden.slice(0, MAX_BONNEN).entries()) {
    const { error } = await zonderInlog.storage.from('klant-uploads')
      .upload(`${meldingId}/${i + 1}-${veiligeNaam(f.name)}`, f, { contentType: f.type, upsert: false });
    if (error) mislukt.push(f.name);
  }
  return mislukt;
}

// Foto's van de schade bij een lekmelding (eigen pand en ander pand). Zelfde privé map als de
// opdrachtbon, maar met "foto-" voor de naam, zodat kantoor en monteur ze als foto's zien.
// De foto wordt op de telefoon verkleind (max 1600 px, JPEG). Samen met opdrachtbonnen max 5 bestanden.
export const MAX_FOTOS = 5;
export const isSchadeFoto = (pad: string) => /^foto-/.test(pad.split('/').pop() ?? '');
export async function stuurSchadeFotos(meldingId: string, fotos: File[]): Promise<number> {
  let mislukt = 0;
  for (const [i, f] of fotos.slice(0, MAX_FOTOS).entries()) {
    let blob: Blob = f, soort = f.type || 'image/jpeg', ext = 'jpg';
    try { blob = (await verklein(f, 1600, 0.8)).blob; soort = 'image/jpeg'; }
    catch { ext = soort === 'image/png' ? 'png' : soort === 'image/heic' ? 'heic' : soort === 'image/webp' ? 'webp' : 'jpg'; }
    const { error } = await zonderInlog.storage.from('klant-uploads')
      .upload(`${meldingId}/foto-${i + 1}.${ext}`, blob, { contentType: soort, upsert: false });
    if (error) mislukt++;
  }
  return mislukt;
}
// Kantoor/monteur: tijdelijke links (10 minuten) voor foto's van de klant.
export async function klantUploadLinks(paden: string[]): Promise<Record<string, string>> {
  if (!paden.length) return {};
  const { data, error } = await supabase.storage.from('klant-uploads').createSignedUrls(paden, 600);
  if (error) return {};
  return Object.fromEntries((data ?? []).filter(d => d.signedUrl && d.path).map(d => [d.path!, d.signedUrl as string]));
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

export type AanvraagMail = { id: string; onderwerp: string | null; van: string | null; email: string | null; datum: string; reden: 'kenmerk' | 'adres' | 'afzender' | 'handmatig' | null; tekst: string | null };
export type Aanvraag = {
  // kind 'mail': binnengekomen mail die niet aan een melding gekoppeld kon worden (0026)
  id: string; received_at: string; kind: AanvraagSoort | 'mail'; subject: string; body: string | null;
  sender_name: string | null; sender_phone: string | null; sender_email: string | null;
  status: 'new' | 'processed' | 'ignored'; building_id: string | null;
  other_building: { adres: string; bag_pand?: string; lat?: number; lon?: number } | null;
  roof_part?: string | null; leak_point?: { x: number; y: number } | null;  // migratie 0024
  order_via?: 'bon' | 'mail' | null; reference?: string | null; order_files?: { pad: string; naam: string }[];  // migratie 0025
  mails?: AanvraagMail[];  // migratie 0026: mails die de mail-agent aan deze melding koppelde
};
export const redenNamen: Record<string, string> = { kenmerk: 'op kenmerk', adres: 'op postcode en huisnummer', afzender: 'op afzender', handmatig: 'met de hand' };
// Losse mail met de hand aan een melding hangen, of weer los maken (aanvraagId null). Migratie 0027.
export async function mailKoppelen(mailId: string, aanvraagId: string | null) {
  const { error } = await supabase.rpc('mail_koppelen', { p_mail_id: mailId, p_aanvraag_id: aanvraagId });
  if (error) throw new Error(foutInHetNederlands(error));
}
// De opdrachtbonnen bij een aanvraag (voor op de werkbon).
export async function opdrachtbonnenVanAanvraag(aanvraagId: string): Promise<{ pad: string; naam: string }[]> {
  const { data, error } = await supabase.storage.from('klant-uploads').list(aanvraagId, { limit: 10 });
  if (error) throw new Error(foutInHetNederlands(error));
  return (data ?? []).filter(f => f.id && f.name).map(f => ({ pad: `${aanvraagId}/${f.name}`, naam: f.name.replace(/^\d+-/, '') }));
}
// Kantoor opent een opdrachtbon van de klant (link is 10 minuten geldig).
export async function opdrachtbonLink(pad: string): Promise<string> {
  const { data, error } = await supabase.storage.from('klant-uploads').createSignedUrl(pad, 600);
  if (error || !data) throw new Error('De opdrachtbon kon niet worden geopend.');
  return data.signedUrl;
}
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

// "Gebouw centraal" (migratie 0043): losse mail of aanvraag met de hand aan een gebouw hangen, of los maken (null).
export const KOPPELEN_NIET_KLAAR = 'Koppelen aan een gebouw staat nog niet klaar in Supabase. Plak eerst de SQL van stap 0043.';
export async function aanvraagGebouwKoppelen(t: string, aanvraagId: string, gebouwId: string | null) {
  const { error } = await supabase.rpc('aanvraag_gebouw_koppelen', { p_tenant_id: t, p_aanvraag_id: aanvraagId, p_building_id: gebouwId });
  if (!error) return;
  if (/could not find the function|does not exist|PGRST202/i.test(error.message + (error.code ?? ''))) throw new Error(KOPPELEN_NIET_KLAAR);
  if (/already has a work order/i.test(error.message)) throw new Error('Van deze aanvraag is al een werkbon gemaakt. Zet de werkbon zelf naar het goede gebouw (Kantoor > Ander gebouw kiezen).');
  if (/request not found|building not linked/i.test(error.message)) throw new Error('Aanvraag of gebouw niet gevonden bij je bedrijf.');
  throw new Error(foutInHetNederlands(error));
}

const POSTCODE_HUISNR = /\b([1-9][0-9]{3})\s?([A-Za-z]{2})\b[\s,]*(?:nr\.?\s*)?(\d{1,5})?/;
/** Voorstel voor een losse aanvraag: staat er een postcode (en huisnummer) of adres in de tekst die bij een van onze gebouwen past? */
export function gebouwVoorstel<G extends { id: string; postal_code?: string | null; house_number?: string | null; street?: string | null }>(
  tekst: string, gebouwen: G[]): G | null {
  const m = tekst.match(POSTCODE_HUISNR);
  if (m) {
    const pc = (m[1] + m[2]).toUpperCase();
    const zelfde = gebouwen.filter(g => (g.postal_code ?? '').replace(/\s/g, '').toUpperCase() === pc);
    const metNr = m[3] ? zelfde.filter(g => (g.house_number ?? '') === m[3]) : [];
    if (metNr.length === 1) return metNr[0];
    if (zelfde.length === 1) return zelfde[0];
  }
  // Straat + huisnummer in de tekst ("Tweestraat 2").
  const laag = tekst.toLowerCase();
  const op = gebouwen.filter(g => g.street && g.house_number && new RegExp(`\\b${g.street.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s+${g.house_number}\\b`).test(laag));
  return op.length === 1 ? op[0] : null;
}
