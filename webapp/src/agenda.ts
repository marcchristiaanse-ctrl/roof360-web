// Agenda (migratie 0041): afspraken per bedrijf, gekoppeld aan gebouw, opdrachtgever, werkbon of project.
// Geplande werkbonnen komen uit work_orders (planned_start/planned_end) en worden hier alleen getoond.
// Alles loopt via de functies agenda_list / agenda_save / agenda_delete / agenda_people in Supabase.
import { supabase } from './supabase';
import { haalPlanning, type Werkbon } from './werkbon';
import { DAKHERKENNING_URL } from './dakherkenning';


export type AfspraakSoort = 'survey' | 'quote_visit' | 'handover' | 'maintenance' | 'appointment' | 'absence';
export type Afspraak = {
  id: string; soort: AfspraakSoort; titel: string; notitie: string | null; plaats: string | null;
  start: string; eind: string; hele_dag: boolean;
  gebouw_id: string | null; opdrachtgever_id: string | null; werkbon_id: string | null; project_id: string | null;
  gebouw: string | null; opdrachtgever: string | null; werkbon: string | null; project: string | null;
  bron: 'roof360' | 'outlook' | 'google'; versie: number; gemaakt_door: string | null;
  mensen: { id: string; naam: string }[];
};
export type AfspraakInvoer = Partial<Omit<Afspraak, 'mensen' | 'gebouw' | 'opdrachtgever' | 'werkbon' | 'project'>> & { mensen?: string[] };
export type Persoon = { user_id: string; name: string; role: string };

// Taal-neutrale codes in de database, Nederlandse namen en een eigen kleur in de app.
export const soorten: { code: AfspraakSoort; naam: string; kleur: string }[] = [
  { code: 'survey', naam: 'Dakopname', kleur: '#00BDEB' },
  { code: 'quote_visit', naam: 'Offertebezoek', kleur: '#7C5CFF' },
  { code: 'handover', naam: 'Oplevering', kleur: '#16A34A' },
  { code: 'maintenance', naam: 'Onderhoud', kleur: '#F59E0B' },
  { code: 'appointment', naam: 'Afspraak', kleur: '#0A2440' },
  { code: 'absence', naam: 'Afwezig / vrij', kleur: '#94A3B8' },
];
export const WERKBON_KLEUR = '#E11D48';
export const soortVan = (c: string) => soorten.find(s => s.code === c) ?? soorten[4];

export const AGENDA_NIET_KLAAR = 'De agenda staat nog niet klaar in Supabase. Plak eerst de SQL van stap 0041 (agenda).';
const fout = (m: string) => new Error(
  /agenda_(list|save|delete|people|for_building)/.test(m) && /does not exist|not find|schema cache|could not find/i.test(m) ? AGENDA_NIET_KLAAR
  : /ends_at|check constraint.*agenda_items_check/.test(m) ? 'De eindtijd moet na de begintijd liggen.'
  : /agenda_items_title_check/.test(m) ? 'Geef de afspraak een titel.'
  : /agenda is switched off for you/.test(m) ? AGENDA_UIT
  : /agenda is switched off for this person/.test(m) ? 'Voor een van de gekozen mensen staat de agenda uit.'
  : /only change your own|only remove your own/.test(m) ? 'Je kunt alleen je eigen afspraken wijzigen.'
  : /changed by someone else/.test(m) ? 'Iemand anders heeft deze afspraak net gewijzigd. Open hem opnieuw.'
  : /not a member/.test(m) ? 'Een van de gekozen mensen hoort niet (meer) bij je bedrijf.'
  : /building not found/.test(m) ? 'Dit gebouw hoort niet bij je bedrijf.'
  : /invalid period/.test(m) ? 'Kies een kortere periode.'
  : /insufficient privileges/.test(m) ? 'Je mag de agenda van dit bedrijf niet zien of wijzigen.'
  : m);
async function rpc<T>(naam: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(naam, args);
  if (error) throw fout(error.message);
  return data as T;
}

export const haalAfspraken = (tenantId: string, van: Date, tot: Date, persoon?: string | null) =>
  rpc<Afspraak[]>('agenda_list', { p_tenant_id: tenantId, p_from: van.toISOString(), p_to: tot.toISOString(), p_user_id: persoon ?? null });
export const haalAfsprakenGebouw = (tenantId: string, gebouwId: string) =>
  rpc<Afspraak[]>('agenda_for_building', { p_tenant_id: tenantId, p_building_id: gebouwId });
export const haalMensen = (tenantId: string) => rpc<Persoon[]>('agenda_people', { p_tenant_id: tenantId });
export const afspraakBewaren = (tenantId: string, a: AfspraakInvoer) =>
  rpc<Afspraak>('agenda_save', { p_tenant_id: tenantId, p_item: a });
export const afspraakWeg = (tenantId: string, id: string) =>
  rpc<void>('agenda_delete', { p_tenant_id: tenantId, p_id: id });

// ---------------------------------------------------------------------
// Eén lijst voor het scherm: afspraken en geplande werkbonnen samen.
// ---------------------------------------------------------------------
export type AgendaRegel = {
  sleutel: string; soort: 'afspraak' | 'werkbon'; start: Date; eind: Date; heleDag: boolean;
  titel: string; sub: string; kleur: string; mensen: string[];   // user ids
  afspraak?: Afspraak; werkbon?: Werkbon;
};

export function regelsVan(afspraken: Afspraak[], bonnen: Werkbon[], adres: (id: string) => string): AgendaRegel[] {
  const a: AgendaRegel[] = afspraken.map(x => ({
    sleutel: `a-${x.id}`, soort: 'afspraak', start: new Date(x.start), eind: new Date(x.eind), heleDag: x.hele_dag,
    titel: x.titel, sub: [soortVan(x.soort).naam, x.gebouw ?? x.plaats, x.opdrachtgever].filter(Boolean).join(' · '),
    kleur: soortVan(x.soort).kleur, mensen: x.mensen.map(m => m.id), afspraak: x,
  }));
  const w: AgendaRegel[] = bonnen.filter(b => b.planned_start && b.status !== 'cancelled').map(b => {
    const s = new Date(b.planned_start!);
    const e = b.planned_end ? new Date(b.planned_end) : new Date(s.getTime() + 60 * 60 * 1000);
    return {
      sleutel: `w-${b.id}`, soort: 'werkbon', start: s, eind: e > s ? e : new Date(s.getTime() + 60 * 60 * 1000), heleDag: false,
      titel: b.title, sub: ['Werkbon ' + b.number, adres(b.building_id)].filter(Boolean).join(' · '),
      kleur: WERKBON_KLEUR, mensen: b.assigned_user_id && b.assignment_status !== 'declined' ? [b.assigned_user_id] : [], werkbon: b,
    };
  });
  return [...a, ...w].sort((x, y) => (Number(y.heleDag) - Number(x.heleDag)) || x.start.getTime() - y.start.getTime());
}

/** Werkbonnen met een planning in de periode (alleen als Service aan staat). */
export const haalGeplandeBonnen = (tenantId: string, van: Date, tot: Date) =>
  haalPlanning(tenantId, van.toISOString(), tot.toISOString());

// ---------------------------------------------------------------------
// Datum-hulpjes (lokale tijd)
// ---------------------------------------------------------------------
export const begin = (d: Date) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
export const plusDagen = (d: Date, n: number) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
export const maandag = (d: Date) => plusDagen(begin(d), -((d.getDay() + 6) % 7));
export const zelfdeDag = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
export const tijdTekst = (d: Date) => d.toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit' });
export const dagInvoer = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const tijdInvoer = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
export const uitInvoer = (dag: string, tijd: string) => new Date(`${dag}T${tijd || '00:00'}`);
export function weeknummer(d: Date) {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  t.setUTCDate(t.getUTCDate() + 4 - (t.getUTCDay() || 7));
  return Math.ceil(((t.getTime() - Date.UTC(t.getUTCFullYear(), 0, 1)) / 864e5 + 1) / 7);
}
/** Valt de regel (deels) op deze dag? */
export const opDag = (r: AgendaRegel, dag: Date) => r.start < plusDagen(begin(dag), 1) && r.eind > begin(dag);

// ---------------------------------------------------------------------
// Abonneerlink (migratie 0042): je Roof360-agenda in Apple Agenda, Outlook of Google Agenda (alleen lezen).
// De eigen server maakt er een .ics-bestand van; die agenda's halen het zelf regelmatig op.
// ---------------------------------------------------------------------

export const LINK_NIET_KLAAR = 'De abonneerlink staat nog niet klaar in Supabase (stap 0042).';
async function linkRpc(naam: string, tenantId: string): Promise<string> {
  const { data, error } = await supabase.rpc(naam, { p_tenant_id: tenantId });
  if (error) throw new Error(/does not exist|not find|schema cache/i.test(error.message) ? LINK_NIET_KLAAR : fout(error.message).message);
  return data as string;
}
export const haalAbonneerCode = (tenantId: string) => linkRpc('agenda_feed_link', tenantId);
export const nieuweAbonneerCode = (tenantId: string) => linkRpc('agenda_feed_renew', tenantId);
export function abonneerLinks(code: string) {
  const https = `${DAKHERKENNING_URL}/agenda/${code}.ics`;
  const webcal = https.replace(/^https?:/, 'webcal:');
  return {
    https, webcal,
    google: `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(webcal)}`,
    outlook: `https://outlook.live.com/calendar/0/addfromweb?url=${encodeURIComponent(https)}&name=${encodeURIComponent('Roof360')}`,
    outlookWerk: `https://outlook.office.com/calendar/0/addfromweb?url=${encodeURIComponent(https)}&name=${encodeURIComponent('Roof360')}`,
  };
}

// ---------------------------------------------------------------------
// Agenda per persoon aan/uit (migratie 0042). Eigenaar en beheerder zetten het per medewerker.
// ---------------------------------------------------------------------
export type AgendaInstelling = { user_id: string; name: string; role: string; agenda_on: boolean };
export const AGENDA_UIT = 'Je beheerder heeft de agenda voor jou uitgezet.';
export const haalAgendaInstellingen = (tenantId: string) => rpc<AgendaInstelling[]>('agenda_settings', { p_tenant_id: tenantId });
export const zetAgendaAan = (tenantId: string, userId: string, aan: boolean) =>
  rpc<void>('set_agenda_enabled', { p_tenant_id: tenantId, p_user_id: userId, p_on: aan }).then(() => { statusCache.delete(tenantId); });

const statusCache = new Map<string, boolean>();
/** Staat de agenda aan voor mij? Onbekend of nog geen SQL 0042 = aan. */
export async function mijnAgendaAan(tenantId: string): Promise<boolean> {
  if (statusCache.has(tenantId)) return statusCache.get(tenantId)!;
  const { data, error } = await supabase.rpc('agenda_my_status', { p_tenant_id: tenantId });
  const aan = error ? true : data !== false;
  if (!error) statusCache.set(tenantId, aan);
  return aan;
}
