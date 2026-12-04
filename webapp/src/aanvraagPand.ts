// Aanvraag via de klantpagina voor een pand dat nog niet in Roof360 staat ("Heeft u nog een pand?"):
// het pand in één keer opzoeken in de BAG en op de Roof360-server zetten (of koppelen als het er al staat),
// zodat kantoor meteen een werkbon kan maken. Zelfde serverfuncties als "Pand toevoegen" (BagZoeken).
import { haalPanden, toevoegingTekst, volledigAdres, zoekAdressen, type BagAdres } from './bag';
import { koppelAanServer, zetOpServer, zoekOpServer } from './gebouwServer';
import { nieuweId } from './opslaan';

const POSTCODE = /\b([1-9][0-9]{3})\s?([A-Z]{2})\b/i;

/** Geeft het id van het gebouw (op de server, gekoppeld aan het bedrijf). */
export async function pandVoorAanvraag(tenantId: string, ander: { adres: string; bag_pand?: string | null }): Promise<string> {
  const adressen = await zoekAdressen(ander.adres);
  // Staat er een postcode in het adres van de klant? Dan moet die kloppen.
  const m = ander.adres.match(POSTCODE);
  const pc = m ? (m[1] + m[2]).toUpperCase() : null;
  const kies: BagAdres | undefined = pc ? adressen.find(a => (a.postcode ?? '').replace(/\s/g, '').toUpperCase() === pc) : adressen[0];
  if (!kies) throw new Error(`Het adres "${ander.adres}" is niet gevonden in de BAG. Voeg het pand zelf toe via Pand toevoegen.`);
  const r = await haalPanden(kies);
  const a = r.adres;
  const pand = r.panden.find(p => p.id === ander.bag_pand) ?? r.panden[0] ?? null;
  const tekst = volledigAdres(a);
  const huis = a.huisnummer != null ? String(a.huisnummer) : null;

  const kandidaten = await zoekOpServer(tenantId, {
    bagPandID: pand?.id ?? null, postcode: a.postcode, huisnummer: huis, toevoeging: toevoegingTekst(a),
  });
  // Liefst hetzelfde adres; anders hetzelfde BAG-pand.
  const k = kandidaten.find(x => x.match_kind === 'address') ?? kandidaten[0];
  if (k) return k.is_linked ? k.building_id : (await koppelAanServer(tenantId, nieuweId(), k.building_id, tekst)).id;

  const g = await zetOpServer(tenantId, nieuweId(), nieuweId(), {
    country_code: 'NL', street: a.straat, house_number: huis, house_number_addition: toevoegingTekst(a),
    postal_code: a.postcode, city: a.woonplaats, formatted_address: tekst, latitude: a.lat, longitude: a.lon,
  }, { pand: pand?.id ?? null, nummeraanduiding: a.nummeraanduidingID, verblijfsobject: a.verblijfsobjectID }, tekst, new Date().toISOString());
  return g.id;
}
