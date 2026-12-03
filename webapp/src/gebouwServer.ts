// Een gebouw op de Roof360-server zetten of koppelen, zoals de iOS-app (BuildingServerLookup + BuildingServerSync).
//
// Bestaande serverfuncties (migratie 0004, al actief op roof360-dev, geen SQL-wijziging nodig):
//   lookup_building_candidates  zoekt op BAG-pand of postcode + huisnummer (telt mee voor de zoekgrens 60/uur)
//   create_building_and_link    nieuw centraal gebouw + koppeling aan je bedrijf
//   link_building               bestaand centraal gebouw koppelen aan je bedrijf
//
// Elke opdracht heeft een eigen "mutation id". Lukt het versturen niet (bijvoorbeeld geen internet),
// dan sturen we bij "Opnieuw proberen" HETZELFDE id mee, zodat de server nooit twee gebouwen maakt.
import { foutInHetNederlands, supabase } from './supabase';

export type ServerKandidaat = {
  building_id: string;
  roof360_building_id: string;
  formatted_address: string | null;
  street: string | null;
  house_number: string | null;
  house_number_addition: string | null;
  postal_code: string | null;
  city: string | null;
  match_kind: 'bag_id' | 'address';
  is_linked: boolean;
};

export type NieuwGebouw = {
  name?: string | null;
  complex_name?: string | null;
  country_code: string;
  street?: string | null;
  house_number?: string | null;
  house_number_addition?: string | null;
  postal_code?: string | null;
  city?: string | null;
  formatted_address?: string | null;
  latitude?: number | null;
  longitude?: number | null;
};

export type BagIds = { pand?: string | null; nummeraanduiding?: string | null; verblijfsobject?: string | null };

export type Gekoppeld = { id: string; roof360_building_id: string; created: boolean };

export class ServerFout extends Error {
  constructor(bericht: string, public code?: string) { super(bericht); }
}

function vertaal(fout: { code?: string; message?: string }): ServerFout {
  switch (fout.code) {
    case 'R3001': return new ServerFout('Er staat al een gebouw met dit adres of BAG-pand op de server. Zoek opnieuw en koppel dat gebouw.', 'R3001');
    case 'R3003': return new ServerFout('Te veel zoekopdrachten in het afgelopen uur. Probeer het later opnieuw.', 'R3003');
    case 'R3002': case 'R3005': case 'R3006': case 'R3007': case '22023': case '42501':
      return new ServerFout(`De Roof360-server weigerde dit verzoek (${fout.code}). Er is niets gewijzigd.`, fout.code);
  }
  return new ServerFout(foutInHetNederlands(fout.message ?? 'onbekende fout'), fout.code);
}

const leeg = (t: string | null | undefined) => (t && t.trim() ? t.trim() : null);

// Zoeken wijzigt niets aan gebouwen; het telt wel mee voor de zoekgrens.
export async function zoekOpServer(tenantId: string, z: { bagPandID?: string | null; postcode?: string | null; huisnummer?: string | null; toevoeging?: string | null; land?: string }): Promise<ServerKandidaat[]> {
  const { data, error } = await supabase.rpc('lookup_building_candidates', {
    p_tenant_id: tenantId,
    p_country_code: (z.land || 'NL').toUpperCase(),
    p_bag_pand_id: leeg(z.bagPandID),
    p_postal_code: leeg(z.postcode),
    p_house_number: leeg(z.huisnummer),
    p_house_number_addition: leeg(z.toevoeging),
  });
  if (error) throw vertaal(error);
  return (data ?? []) as ServerKandidaat[];
}

export function bagIdentifiers(ids: BagIds, land = 'NL') {
  return ([['bag_pand', ids.pand], ['bag_nummeraanduiding', ids.nummeraanduiding], ['bag_verblijfsobject', ids.verblijfsobject]] as const)
    .filter(([, waarde]) => leeg(waarde))
    .map(([type, waarde]) => ({ source: 'bag', country_code: land, identifier_type: type, identifier_value: waarde!.trim() }));
}

export async function zetOpServer(tenantId: string, mutationId: string, gebouwId: string, gebouw: NieuwGebouw, ids: BagIds,
  weergaveNaam: string | null, aangemaaktOp: string): Promise<Gekoppeld> {
  const schoon = Object.fromEntries(Object.entries(gebouw).map(([k, v]) => [k, typeof v === 'string' ? leeg(v) : v]));
  const { data, error } = await supabase.rpc('create_building_and_link', {
    p_tenant_id: tenantId,
    p_mutation_id: mutationId,
    p_building: { id: gebouwId, ...schoon, country_code: (gebouw.country_code || 'NL').toUpperCase() },
    p_identifiers: bagIdentifiers(ids, (gebouw.country_code || 'NL').toUpperCase()),
    p_link: { local_display_name: leeg(weergaveNaam), client_created_at: aangemaaktOp },
    p_allow_duplicate: false,
  });
  if (error) throw vertaal(error);
  const r = data as { created?: boolean; building: { id: string; roof360_building_id: string } };
  return { id: r.building.id, roof360_building_id: r.building.roof360_building_id, created: r.created ?? false };
}

export async function koppelAanServer(tenantId: string, mutationId: string, serverGebouwId: string, weergaveNaam: string | null): Promise<Gekoppeld> {
  const { data, error } = await supabase.rpc('link_building', {
    p_tenant_id: tenantId,
    p_mutation_id: mutationId,
    p_building_id: serverGebouwId,
    p_link: { local_display_name: leeg(weergaveNaam), client_created_at: new Date().toISOString() },
  });
  if (error) throw vertaal(error);
  const r = data as { building: { id: string; roof360_building_id: string } };
  return { id: r.building.id, roof360_building_id: r.building.roof360_building_id, created: false };
}

// Rollen die gebouwen mogen opzoeken en aanmaken (zelfde als de server).
export const MAG_GEBOUWEN_TOEVOEGEN = ['owner', 'admin', 'planner', 'inspector'];
