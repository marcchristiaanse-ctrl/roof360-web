// Foto's (migratie 0012, iOS RoofMediaAsset + RoofMediaStore). Een foto hoort bij een project
// ("Foto's algemeen"), een dakvlak of een detail. Het bestand staat in de privé storage-bucket
// roof-media onder <tenant>/<project>/<id>.jpg, met een miniatuur <id>_thumb.jpg.
// Net als iOS: foto max 2000 px (JPEG 80%), miniatuur max 400 px (JPEG 78%).
import { supabase } from '../supabase';
import { bewaar, nieuweId, verwijder } from '../opslaan';

export type EigenaarSoort = 'project' | 'roof_plane' | 'roof_survey_detail';
export type Foto = {
  id: string; tenant_id: string; project_id: string; roof_plane_id: string | null; owner_type: EigenaarSoort; owner_id: string;
  media_type: 'photo'; storage_path: string; thumbnail_path: string | null; caption: string; include_in_report: boolean;
  sort_order: number; created_at: string; version: number; deleted_at: string | null;
};
export type Eigenaar = { soort: EigenaarSoort; id: string; projectId: string; dakvlakId?: string | null };

const BUCKET = 'roof-media';
const nietKlaar = (m: string) => /media_assets|detail_library_items|penetration_size_preferences/.test(m) && /does not exist|not find|schema cache/i.test(m);
export const NIET_KLAAR = 'Foto\'s en de matenlijst staan nog niet klaar in Supabase. Plak eerst de SQL van stap 4 (foto\'s en maten).';
const fout = (m: string) => new Error(nietKlaar(m) ? NIET_KLAAR : m);

export async function haalFotos(e: Pick<Eigenaar, 'soort' | 'id'>): Promise<Foto[]> {
  const { data, error } = await supabase.from('media_assets').select('*')
    .eq('owner_type', e.soort).eq('owner_id', e.id).eq('media_type', 'photo').is('deleted_at', null)
    .order('sort_order').order('created_at');
  if (error) throw fout(error.message);
  return data as Foto[];
}

// Aantal foto's per detail op een dakvlak (voor de controles bij "Gereed melden"). Bestaat de
// tabel nog niet, dan tellen we gewoon 0 zodat de rest van de opname blijft werken.
export async function telFotosOpDakvlak(dakvlakId: string): Promise<Record<string, number>> {
  const { data, error } = await supabase.from('media_assets').select('owner_id')
    .eq('roof_plane_id', dakvlakId).eq('media_type', 'photo').is('deleted_at', null);
  if (error) return {};
  const n: Record<string, number> = {};
  for (const r of data as { owner_id: string }[]) n[r.owner_id] = (n[r.owner_id] ?? 0) + 1;
  return n;
}

// Tijdelijke links om de (privé) bestanden te tonen, 1 uur geldig.
export async function links(paden: string[]): Promise<Record<string, string>> {
  const p = [...new Set(paden.filter(Boolean))];
  if (p.length === 0) return {};
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrls(p, 3600);
  if (error) throw new Error(error.message);
  return Object.fromEntries((data ?? []).filter(x => x.signedUrl && x.path).map(x => [x.path as string, x.signedUrl as string]));
}

// Foto verkleinen tot JPEG (de stand uit de camera wordt meegenomen).
export async function verklein(bestand: Blob, maxZijde: number, kwaliteit: number): Promise<{ blob: Blob; b: number; h: number }> {
  const beeld = await createImageBitmap(bestand, { imageOrientation: 'from-image' } as ImageBitmapOptions);
  const s = Math.min(1, maxZijde / Math.max(beeld.width, beeld.height));
  const b = Math.max(1, Math.round(beeld.width * s)), h = Math.max(1, Math.round(beeld.height * s));
  const doek = document.createElement('canvas'); doek.width = b; doek.height = h;
  const ctx = doek.getContext('2d'); if (!ctx) throw new Error('Foto kan niet worden verwerkt.');
  ctx.drawImage(beeld, 0, 0, b, h); beeld.close();
  const blob = await new Promise<Blob | null>(r => doek.toBlob(r, 'image/jpeg', kwaliteit));
  if (!blob) throw new Error('Foto kan niet worden verwerkt.');
  return { blob, b, h };
}

export async function fotoToevoegen(t: string, e: Eigenaar, bestand: File, volgorde: number): Promise<Foto> {
  let foto, mini;
  try { [foto, mini] = await Promise.all([verklein(bestand, 2000, 0.8), verklein(bestand, 400, 0.78)]); }
  catch { throw new Error('Dit bestand is geen bruikbare foto.'); }
  const id = nieuweId();
  const map = `${t}/${e.projectId}`;
  const pad = `${map}/${id}.jpg`, miniPad = `${map}/${id}_thumb.jpg`;
  const opslag = supabase.storage.from(BUCKET);
  const a = await opslag.upload(pad, foto.blob, { contentType: 'image/jpeg', upsert: false });
  if (a.error) throw new Error(/bucket not found/i.test(a.error.message) ? NIET_KLAAR : a.error.message);
  const b = await opslag.upload(miniPad, mini.blob, { contentType: 'image/jpeg', upsert: false });
  if (b.error) { await opslag.remove([pad]); throw new Error(b.error.message); }
  try {
    return await bewaar<Foto>(t, 'media_assets', {
      id, project_id: e.projectId, roof_plane_id: e.soort === 'project' ? null : e.dakvlakId ?? null,
      owner_type: e.soort, owner_id: e.id, media_type: 'photo', storage_path: pad, thumbnail_path: miniPad,
      caption: '', include_in_report: true, sort_order: volgorde, width_px: foto.b, height_px: foto.h, byte_size: foto.blob.size,
    });
  } catch (x) { await opslag.remove([pad, miniPad]); throw fout((x as Error).message); }
}

export const fotoBewaren = (t: string, f: Foto, w: Partial<Pick<Foto, 'caption' | 'include_in_report'>>) =>
  bewaar<Foto>(t, 'media_assets', { id: f.id, ...w });

// Verwijderen: eerst het record (tombstone), dan de bestanden.
export async function fotoVerwijderen(t: string, f: Foto) {
  await verwijder(t, 'media_assets', f.id);
  await supabase.storage.from(BUCKET).remove([f.storage_path, ...(f.thumbnail_path ? [f.thumbnail_path] : [])]);
}

// ---------------- Matenlijst en voorkeursmaten (doorvoeren) ----------------
export type BiebItem = { id: string; category: string; display_name: string; version: number };
export type Voorkeur = { id: string; user_id: string; normalized_size_key: string; sort_order: number; version: number };

export async function haalBieb(categorie: string): Promise<BiebItem[]> {
  const { data, error } = await supabase.from('detail_library_items').select('*').eq('category', categorie).is('deleted_at', null).order('display_name');
  if (error) throw fout(error.message);
  return data as BiebItem[];
}
export async function biebToevoegen(t: string, categorie: string, naam: string, bestaand: BiebItem[]) {
  const n = naam.trim();
  if (!n || bestaand.some(b => b.display_name.trim().toLocaleLowerCase('nl') === n.toLocaleLowerCase('nl'))) return;
  await bewaar(t, 'detail_library_items', { id: nieuweId(), category: categorie, display_name: n });
}
export async function haalVoorkeuren(): Promise<Voorkeur[]> {
  const { data, error } = await supabase.from('penetration_size_preferences').select('*').is('deleted_at', null).order('sort_order');
  if (error) throw fout(error.message);
  return data as Voorkeur[];
}
export async function voorkeurToevoegen(t: string, gebruiker: string, sleutel: string, lijst: Voorkeur[]) {
  if (lijst.some(v => v.normalized_size_key === sleutel)) return;
  const volgende = lijst.reduce((m, v) => Math.max(m, v.sort_order), -1) + 1;
  await bewaar(t, 'penetration_size_preferences', { id: nieuweId(), user_id: gebruiker, normalized_size_key: sleutel, sort_order: volgende });
}
export async function voorkeurVerwijderen(t: string, sleutel: string, lijst: Voorkeur[]) {
  for (const v of lijst.filter(v => v.normalized_size_key === sleutel)) await verwijder(t, 'penetration_size_preferences', v.id);
}
