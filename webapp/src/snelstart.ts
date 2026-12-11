// Koppeling met SnelStart (migratie 0043). De koppeling zelf draait op de eigen Roof360-server
// (privé-repo); hier staan alleen de aanroepen. De sleutels gaan één keer naar die server, die ze
// versleutelt; daarna zijn ze nergens meer te zien, ook niet in de database of in deze app.
import { DAKHERKENNING_URL } from './dakherkenning';
import { supabase } from './supabase';

export type SnelstartStatus = {
  gekoppeld: boolean; administratie: string | null; sinds: string | null;
  factuur_voorvoegsel: string; factuur_volgende: number | null; volgend_factuurnummer: string | null;
};
export type Boeking = { work_order_id: string; status: 'busy' | 'booked' | 'failed'; invoice_number: string | null; message: string | null; booked_at: string | null };
export type BoekUitkomst = { status: 'booked' | 'failed'; factuurnummer?: string; melding?: string | null; bestond?: boolean };

export const SNELSTART_NIET_KLAAR = 'De SnelStart-koppeling staat nog niet klaar in Supabase. Plak eerst de SQL van stap 0043.';

function fout(m: string) {
  if (/snelstart_|invoice_numbering/.test(m) && /does not exist|not find|schema cache|could not find/i.test(m)) return new Error(SNELSTART_NIET_KLAAR);
  if (/insufficient privileges/.test(m)) return new Error('Alleen de eigenaar of beheerder kan dit instellen.');
  if (/prefix may only/.test(m)) return new Error('Het voorvoegsel mag alleen letters, cijfers en - / . bevatten (hoogstens 10).');
  if (/next invoice number/.test(m)) return new Error('Het volgende factuurnummer moet een getal zijn vanaf 1.');
  if (/already used/.test(m)) return new Error('Dat factuurnummer is al gebruikt. Kies een hoger nummer.');
  return new Error(m);
}
async function rpc<T>(naam: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(naam, args);
  if (error) throw fout(error.message);
  return data as T;
}

export const haalSnelstartStatus = (t: string) => rpc<SnelstartStatus>('snelstart_status', { p_tenant_id: t });
export const factuurnummeringBewaren = (t: string, voorvoegsel: string, volgende: number) =>
  rpc<SnelstartStatus>('set_invoice_numbering', { p_tenant_id: t, p_prefix: voorvoegsel, p_next: volgende });
export const haalBoekingen = (t: string, ids: string[]) =>
  ids.length ? rpc<Boeking[]>('snelstart_bookings', { p_tenant_id: t, p_work_order_ids: ids }) : Promise.resolve([] as Boeking[]);

async function server<T>(pad: string, body: Record<string, unknown>): Promise<T> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error('Je bent niet (meer) ingelogd. Log opnieuw in in Roof360.');
  let antwoord: Response;
  try {
    antwoord = await fetch(`${DAKHERKENNING_URL}${pad}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(60_000),
    });
  } catch (e) {
    if ((e as Error).name === 'TimeoutError') throw new Error('SnelStart reageerde te traag. Kijk bij Te factureren of de werkbon toch geboekt is.');
    throw new Error('De Roof360-server is nu niet bereikbaar. Controleer je internet en probeer het opnieuw.');
  }
  let inhoud: (T & { fout?: string }) | null = null;
  try { inhoud = await antwoord.json(); } catch { /* geen JSON */ }
  if (antwoord.status === 404 && !inhoud?.fout) throw new Error('De Roof360-server kent de SnelStart-koppeling nog niet. Hij wordt binnen 5 minuten bijgewerkt.');
  if (!antwoord.ok && !(inhoud && (inhoud as { status?: string }).status === 'failed')) {
    throw new Error(inhoud?.fout ?? `De server gaf een fout (${antwoord.status}).`);
  }
  return inhoud as T;
}

export const koppelSnelstart = (t: string, koppelingssleutel: string, subscriptionKey: string) =>
  server<SnelstartStatus>('/snelstart/koppelen', { tenantId: t, koppelingssleutel: koppelingssleutel.trim(), subscriptionKey: subscriptionKey.trim() });
export const ontkoppelSnelstart = (t: string) => server<SnelstartStatus>('/snelstart/ontkoppelen', { tenantId: t });

/** Eén werkbon als verkoopboeking naar SnelStart. Mislukt geeft status 'failed' met de melding (geen uitzondering). */
export async function naarSnelstart(t: string, werkbonId: string): Promise<BoekUitkomst> {
  try {
    const r = await server<BoekUitkomst & { fout?: string }>('/snelstart/boeken', { tenantId: t, werkbonId });
    return r.status === 'failed' ? { status: 'failed', melding: r.fout ?? r.melding ?? 'Mislukt.' } : r;
  } catch (e) {
    return { status: 'failed', melding: (e as Error).message };
  }
}

export type Controle = {
  administratie: string; klant: { naam: string; relatiecode: string };
  grootboeken: { nummer: string; omschrijving: string }[];
  factuurnummer: string | null; factuurnummerBestaatAl: boolean;
  regels: { omschrijving: string; bedrag: number; btwSoort: string }[];
  btw: { btwSoort: string; btwBedrag: number }[]; totaal: number;
};
/** Alleen kijken wat er geboekt zou worden (klant en grootboeken zoals SnelStart ze kent). Boekt niets. */
export const controleerInSnelstart = (t: string, werkbonId: string) => server<Controle>('/snelstart/controleren', { tenantId: t, werkbonId });
