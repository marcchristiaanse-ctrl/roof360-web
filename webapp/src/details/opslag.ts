// Opname-onderdelen en details per dakvlak (migratie 0011): lezen en opslaan.
// Een onderdeel = bijvoorbeeld "Hemelwaterafvoeren" met status en opmerking.
// Een detail = bijvoorbeeld HWA-01, met aantal en de velden in "data" (veldnamen uit de iOS-app).
import { supabase } from '../supabase';
import { bewaar, nieuweId, verwijder } from '../opslaan';

export type Status = 'not_reviewed' | 'in_progress' | 'completed' | 'not_applicable';
export type Data = Record<string, unknown>;

export type Onderdeel = {
  id: string; roof_plane_id: string; section_type: string; custom_name: string;
  status: Status; sort_order: number; note: string; version: number; deleted_at: string | null;
};
export type Detail = {
  id: string; roof_plane_id: string; section_type: string; sequence_number: number; code: string;
  quantity: number; data: Data; version: number; deleted_at: string | null; created_at?: string;
};

async function lees<T>(vraag: PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<T> {
  const { data, error } = await vraag;
  if (error) {
    if (/roof_survey_(sections|details)/.test(error.message) && /does not exist|not find|schema cache/i.test(error.message))
      throw new Error('De details staan nog niet klaar in Supabase. Plak eerst de SQL van stap 3 (details per dakvlak).');
    throw new Error(error.message);
  }
  return data as T;
}

export const haalOnderdelen = (dakvlakId: string) =>
  lees<Onderdeel[]>(supabase.from('roof_survey_sections').select('*').eq('roof_plane_id', dakvlakId)
    .is('deleted_at', null).order('sort_order'));
export const haalDetails = (dakvlakId: string, soort?: string) => {
  let v = supabase.from('roof_survey_details').select('*').eq('roof_plane_id', dakvlakId).is('deleted_at', null);
  if (soort) v = v.eq('section_type', soort);
  return lees<Detail[]>(v.order('sequence_number'));
};
export const haalDetail = (id: string) =>
  lees<Detail | null>(supabase.from('roof_survey_details').select('*').eq('id', id).is('deleted_at', null).maybeSingle());

export const bewaarOnderdeel = (t: string, o: Partial<Onderdeel> & { id: string }, versie?: number) =>
  bewaar<Onderdeel>(t, 'roof_survey_sections', o, versie);
export const bewaarDetail = (t: string, d: Partial<Detail> & { id: string }, versie?: number) =>
  bewaar<Detail>(t, 'roof_survey_details', d, versie);
export const verwijderDetail = (t: string, d: Detail) => verwijder(t, 'roof_survey_details', d.id, d.version);
export const verwijderOnderdeel = (t: string, o: Onderdeel) => verwijder(t, 'roof_survey_sections', o.id, o.version);

// Zoals iOS (markExistingSurveySectionInProgressIfNeeded): na wijzigen van een detail staat het
// onderdeel op Bezig.
export async function zetBezig(t: string, onderdeel: Onderdeel | undefined) {
  if (onderdeel && onderdeel.status !== 'in_progress')
    await bewaarOnderdeel(t, { id: onderdeel.id, status: 'in_progress' });
}

// Volgend volgnummer: hoogste bestaande + 1 (zoals iOS nextRoofDrainCode).
export const volgendNummer = (details: Detail[]) => details.reduce((m, d) => Math.max(m, d.sequence_number), 0) + 1;

export async function nieuwDetail(t: string, dakvlakId: string, soort: string, nummer: number, code: string,
  data: Data, aantal = 1): Promise<Detail> {
  return bewaarDetail(t, { id: nieuweId(), roof_plane_id: dakvlakId, section_type: soort, sequence_number: nummer,
    code, quantity: aantal, data });
}
