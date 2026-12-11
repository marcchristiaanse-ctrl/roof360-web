// Klant-inlog (migratie 0044): een contactpersoon van een opdrachtgever logt in en ziet al zijn gebouwen.
//
// Kantoor geeft toegang bij de opdrachtgever (per contactpersoon). De klant maakt zelf een account met
// datzelfde e-mailadres op /klant. Standaard ziet hij alle gebouwen waar zijn opdrachtgever aan gekoppeld
// is (eigenaar, beheerder, VvE of huurder); kantoor kan hem beperken tot een paar gebouwen.
// Een gebouw openen = de gewone klantpagina van dat gebouw (zelfde code als de losse klantlink).
import { supabase, foutInHetNederlands } from './supabase';

export const KLANT_INLOG_NIET_KLAAR = 'Klant-inlog staat nog niet klaar in Supabase. Plak eerst de SQL van stap 0044.';

function fout(x: { message: string }): Error {
  const m = x.message;
  if (/does not exist|not find|schema cache|could not find/i.test(m)) return new Error(KLANT_INLOG_NIET_KLAAR);
  if (/insufficient privileges/.test(m)) return new Error('Alleen kantoor (eigenaar, beheerder of planner) kan dit.');
  if (/invalid email/.test(m)) return new Error('Deze contactpersoon heeft geen geldig e-mailadres. Vul eerst een e-mailadres in.');
  if (/contact not found|party not found/.test(m)) return new Error('Deze contactpersoon of opdrachtgever bestaat niet meer.');
  if (/choose at least one/.test(m)) return new Error('Kies minstens één gebouw.');
  if (/building not linked to this party/.test(m)) return new Error('Een van de gekozen gebouwen hoort niet (meer) bij deze opdrachtgever.');
  if (/access not found/.test(m)) return new Error('Deze toegang bestaat niet (meer).');
  if (/same party/.test(m)) return new Error('Kies een andere opdrachtgever.');
  return new Error(foutInHetNederlands(x));
}
async function rpc<T>(naam: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(naam, args);
  if (error) throw fout(error);
  return data as T;
}

// ---------------- Kantoor ----------------
export type KlantToegang = {
  id: string; email: string; contact_id: string | null; naam: string | null;
  status: 'uitgenodigd' | 'actief' | 'ingetrokken';
  alle_gebouwen: boolean; gebouwen: string[]; aantal_gebouwen: number;
  uitgenodigd: string; geaccepteerd: string | null; laatst: string | null; ingetrokken: string | null;
};
export const haalKlantToegang = (t: string, partyId: string) =>
  rpc<KlantToegang[]>('klant_toegang_lijst', { p_tenant_id: t, p_party_id: partyId });
export const klantToegangGeven = (t: string, partyId: string, contactId: string | null, email?: string | null) =>
  rpc<string>('klant_toegang_geven', { p_tenant_id: t, p_party_id: partyId, p_contact_id: contactId, p_email: email ?? null });
export const klantToegangGebouwen = (t: string, id: string, alle: boolean, gebouwen: string[]) =>
  rpc<void>('klant_toegang_gebouwen', { p_tenant_id: t, p_account_id: id, p_all: alle, p_buildings: alle ? null : gebouwen });
export const klantToegangIntrekken = (t: string, id: string) =>
  rpc<void>('klant_toegang_intrekken', { p_tenant_id: t, p_account_id: id });
/** Bijv. MVGM als beheerder bij alle gebouwen van Havenbedrijf. Geeft het aantal nieuw gekoppelde gebouwen. */
export const koppelAanGebouwenVan = (t: string, bronPartyId: string, partyId: string, rol: string) =>
  rpc<number>('koppel_aan_gebouwen_van', { p_tenant_id: t, p_bron_party_id: bronPartyId, p_party_id: partyId, p_role: rol });

/** Het webadres waar klanten inloggen. */
export const klantInlogAdres = () => `${window.location.origin}${import.meta.env.BASE_URL}klant`;

/** Mail met uitleg voor de klant (opent het mailprogramma van kantoor; niets wordt automatisch verstuurd). */
export function uitlegMail(o: { email: string; naam: string | null; bedrijf: string; opdrachtgever: string }): string {
  const aanhef = o.naam ? `Beste ${o.naam.split(' ')[0]},` : 'Beste,';
  const tekst = [
    aanhef, '',
    `Vanaf nu kunt u inloggen bij ${o.bedrijf}. Dan ziet u alle gebouwen van ${o.opdrachtgever} op één plek: wat er aan het dak is gedaan, waar lekkages zaten, foto's van het werk, en u kunt direct een lekkage of klus melden.`, '',
    'Zo begint u:',
    `1. Ga naar ${klantInlogAdres()}`,
    `2. Kies "Account aanmaken" en gebruik dit e-mailadres: ${o.email}`,
    '3. Klik op de link in de bevestigingsmail die u krijgt.',
    '4. Log in met uw e-mailadres en wachtwoord.', '',
    'Tip: zet de pagina op het beginscherm van uw telefoon, dan heeft u hem altijd bij de hand.', '',
    'Met vriendelijke groet,', o.bedrijf,
  ].join('\n');
  return `mailto:${encodeURIComponent(o.email)}?subject=${encodeURIComponent(`Inloggen bij ${o.bedrijf}: al uw gebouwen op één plek`)}&body=${encodeURIComponent(tekst)}`;
}

// ---------------- De ingelogde klant ----------------
export type MijnToegang = { id: string; bedrijf: string; opdrachtgever: string; aantal_gebouwen: number };
export type KlantGebouw = {
  id: string; code: string; straat: string | null; postcode: string | null; plaats: string | null; volledig: string | null;
  naam: string | null; rollen: ('owner' | 'manager' | 'vve' | 'tenant')[] | null; contract: boolean;
  open_werkbonnen: number; open_meldingen: number; laatste_werk: string | null;
};
export type KlantOverzicht = {
  bedrijf: string; opdracht_email: string | null; opdrachtgever: string;
  ik: { naam: string | null; email: string; telefoon: string | null };
  gebouwen: KlantGebouw[];
};
export const haalMijnToegang = () => rpc<MijnToegang[]>('klant_mijn_toegang');
export const haalKlantGebouwen = (accountId: string) => rpc<KlantOverzicht>('klant_gebouwen', { p_account_id: accountId });

/** Heeft de ingelogde gebruiker klant-toegang? (Fout of SQL nog niet geplakt: nee.) */
export async function heeftKlantToegang(): Promise<boolean> {
  try { return (await haalMijnToegang()).length > 0; } catch { return false; }
}

// Gegevens van de ingelogde klant, om het meldformulier op de klantpagina alvast in te vullen.
const IK = 'roof360:klant-ik';
export type KlantIk = { naam: string | null; email: string; telefoon: string | null };
export const bewaarIk = (ik: KlantIk) => { try { sessionStorage.setItem(IK, JSON.stringify(ik)); } catch { /* */ } };
export const leesIk = (): KlantIk | null => { try { return JSON.parse(sessionStorage.getItem(IK) ?? 'null'); } catch { return null; } };

const GEKOZEN = 'roof360:klant-toegang';
export const bewaarGekozenToegang = (id: string) => { try { localStorage.setItem(GEKOZEN, id); } catch { /* */ } };
export const leesGekozenToegang = () => { try { return localStorage.getItem(GEKOZEN); } catch { return null; } };

export const rolVoorKlant: Record<string, string> = { owner: 'Eigenaar', manager: 'Beheerder', vve: 'VvE', tenant: 'Huurder' };
