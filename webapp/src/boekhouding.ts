// Boekhouding (migratie 0029): factuur voorbereiden voor SnelStart. Nog GEEN koppeling:
// Roof360 maakt per werkbon een factuurvoorstel (klant = klantnummer/relatiecode, grootboek per regel,
// bedragen ex btw, btw, vervaldatum). Later stuurt onze eigen server dit door naar SnelStart;
// de koppelsleutel staat dan op de server, nooit in de app.
import { supabase } from './supabase';

export type Boekhouding = {
  package: 'snelstart'; ledger_labour: string; ledger_travel: string; ledger_material: string;
  ledger_other: string; ledger_callout: string; payment_days: number;
};
export type VoorstelRegel = { soort: string; grootboek: string | null; omschrijving: string; aantal: number; eenheid: string | null; prijs: number | null; bedrag: number | null };
export type Factuurvoorstel = {
  pakket: string; werkbon: { id: string; nummer: string; titel: string; afgerond: string | null };
  klant: { id: string; naam: string; klantnummer: string | null; factuur_email: string | null } | null;
  referentie: string | null; factuurdatum: string; vervaldatum: string; omschrijving: string;
  regels: VoorstelRegel[]; subtotaal: number; btw_pct: number; btw: number; totaal: number;
  klaar: boolean; ontbreekt: string[];
};

export const BOEKHOUDING_NIET_KLAAR = 'Dit staat nog niet klaar in Supabase. Plak eerst de SQL van stap 0029 (SnelStart voorbereiden).';
function fout(m: string) {
  if (/accounting_settings|invoice_proposal/.test(m) && /does not exist|not find|schema cache|could not find/i.test(m)) return new Error(BOEKHOUDING_NIET_KLAAR);
  if (/insufficient privileges/.test(m)) return new Error('Alleen de eigenaar of beheerder kan dit zien en wijzigen.');
  if (/short code/.test(m)) return new Error('Een grootboekrekening is een kort nummer, bijvoorbeeld 8000.');
  return new Error(m);
}
async function rpc<T>(naam: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(naam, args);
  if (error) throw fout(error.message);
  return data as T;
}
export const haalBoekhouding = (t: string) => rpc<Boekhouding>('my_accounting_settings', { p_tenant_id: t });
export const boekhoudingBewaren = (t: string, b: Partial<Boekhouding>) => rpc<void>('set_accounting_settings', { p_tenant_id: t, p_settings: b });
export const haalFactuurvoorstel = (t: string, werkbonId: string) => rpc<Factuurvoorstel>('invoice_proposal', { p_tenant_id: t, p_work_order_id: werkbonId });

export const soortNamenFactuur: Record<string, string> = {
  labour: 'Arbeid', travel: 'Reizen', material: 'Materiaal', other: 'Overig', callout: 'Voorrijkosten',
};

const nl = (n: number | null | undefined) => n == null ? '' : String(Math.round(n * 10000) / 10000).replace('.', ',');
const veld = (v: string) => /[;"\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
const datumNl = (iso: string) => { const [j, m, d] = iso.slice(0, 10).split('-'); return `${d}-${m}-${j}`; };

/** Eén regel per factuurregel, met de factuurgegevens erbij. Zo te openen in Excel, en later
 *  precies wat onze server naar SnelStart stuurt. */
export function snelstartCsv(lijst: Factuurvoorstel[]): string {
  const kop = ['Werkbon', 'Klantnummer (relatiecode)', 'Klant', 'Factuur-e-mail', 'Factuurdatum', 'Vervaldatum', 'Omschrijving factuur',
    'Referentie', 'Grootboek', 'Soort', 'Omschrijving regel', 'Aantal', 'Eenheid', 'Prijs ex btw', 'Bedrag ex btw', 'Btw %'];
  const rijen = lijst.flatMap(v => v.regels.map(r => [
    v.werkbon.nummer, v.klant?.klantnummer ?? '', v.klant?.naam ?? '', v.klant?.factuur_email ?? '', datumNl(v.factuurdatum), datumNl(v.vervaldatum),
    v.omschrijving, v.referentie ?? '', r.grootboek ?? '', soortNamenFactuur[r.soort] ?? r.soort, r.omschrijving, nl(r.aantal), r.eenheid ?? '',
    nl(r.prijs), nl(r.bedrag), nl(v.btw_pct),
  ]));
  return '﻿' + [kop, ...rijen].map(r => r.map(x => veld(String(x))).join(';')).join('\r\n');
}
