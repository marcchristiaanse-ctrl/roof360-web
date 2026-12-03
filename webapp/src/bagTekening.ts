// Eerste daktekening voor een gebouw zonder tekening: de BAG-contour van het pand als "Dak 1".
//
// De iOS-app maakte de eerste tekening met de automatische dakherkenning (AHN-hoogtes). Die
// slimme logica staat op de EU-server (zie dakherkenning.ts). Als alternatief kun je beginnen met alleen de
// buitenrand van het pand uit de BAG. Daarop kun je zelf dakdelen tekenen, maten invullen en
// "Overnemen in opname" gebruiken. Het wordt een gewone nieuwe tekeningversie (save_roof_model_version),
// met de laagste rang (auto_detected): elke latere gecorrigeerde of ingemeten versie gaat ervoor.
import { haalPandOpId, type BagPand } from './bag';
import type { DakDeel, Detectie, RDPunt } from './gegevens';
import { supabase } from './supabase';
import { controleerHoeken } from './tekenwerk';

// Swift slaat datums standaard op als seconden sinds 1 januari 2001 (zoals createdAt in de iOS-app).
const SWIFT_NUL = 978307200;

const opp = (r: RDPunt[]) => Math.abs(r.reduce((s, a, i) => { const b = r[(i + 1) % r.length]; return s + a.x * b.y - b.x * a.y; }, 0) / 2);

function midden(r: RDPunt[]): RDPunt {
  return { x: r.reduce((s, p) => s + p.x, 0) / r.length, y: r.reduce((s, p) => s + p.y, 0) / r.length };
}

export function tekeningUitPand(pand: BagPand): Detectie {
  const delen: DakDeel[] = [];
  for (const ringen of pand.vlakken) {
    let buiten: RDPunt[];
    try { buiten = controleerHoeken(ringen[0] ?? []); } catch { continue; }
    const gaten = ringen.slice(1).filter(r => r.length >= 3);
    const deel: DakDeel = {
      kind: 'roof', number: delen.length + 1, rings: [buiten, ...gaten],
      areaSquareMeters: Math.max(0, opp(buiten) - gaten.reduce((s, g) => s + opp(g), 0)),
      labelPoint: midden(buiten), customName: null,
    };
    Object.assign(deel, { areaOutsideBAGSquareMeters: 0, medianHeightNAP: 0, slopeDegrees: 0 });
    delen.push(deel);
  }
  if (delen.length === 0) throw new Error('De BAG-contour van dit pand is niet bruikbaar als tekening.');
  return {
    version: 1, pandID: pand.id, createdAt: Date.now() / 1000 - SWIFT_NUL, parts: delen,
    isEdited: false, measuredEdges: [], takenOverRoofPlaneIDs: {}, source: 'bag_contour',
  };
}

// Het BAG-pand dat bij dit gebouw hoort (vastgelegd bij "Zoeken via BAG").
export async function bagPandVanGebouw(gebouwId: string): Promise<string | null> {
  const { data, error } = await supabase.from('building_external_identifiers')
    .select('identifier_value')
    .eq('building_id', gebouwId).eq('source', 'bag').eq('identifier_type', 'bag_pand').is('valid_until', null)
    .limit(1);
  if (error) return null;
  return (data?.[0]?.identifier_value as string | undefined) ?? null;
}

export async function startTekeningUitBag(pandId: string, ligging?: { lat: number | null; lon: number | null }) {
  const pand = await haalPandOpId(pandId, ligging);
  if (!pand) throw new Error('Dit pand is niet (meer) gevonden in de BAG.');
  const detectie = tekeningUitPand(pand);
  const totaal = (detectie.parts ?? []).reduce((s, d) => s + d.areaSquareMeters, 0);
  return {
    source_type: 'auto_detected',
    source_app: 'measure_web',
    bag_pand_id: pandId,
    detection_json: detectie,
    original_detection_json: detectie,
    roof_planes_json: [],
    scale_factor: 1,
    total_area_m2: totaal,
    client_created_at: new Date().toISOString(),
  };
}
