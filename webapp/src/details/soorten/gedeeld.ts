// Keuzelijsten die bij veel onderdelen terugkomen (zelfde waarden als iOS).
import type { Data } from '../opslag';
export type Opt = readonly (readonly [string, string])[];
export const conditie: Opt = [['good', 'Goed'], ['fair', 'Redelijk'], ['moderate', 'Matig'], ['poor', 'Slecht'], ['unknown', 'Onbekend']];
export const waarnemingJNO: Opt = [['yes', 'Ja'], ['no', 'Nee'], ['unknown', 'Onbekend']];
export const naamVan = (o: Opt, w: string | null | undefined) => o.find(([k]) => k === w)?.[1] ?? '';
export const ongeldigeMaat = (d: Data, velden: string[]) => velden.some(k => typeof d[k] === 'number' && Number.isNaN(d[k]));

// Bruto dakoppervlak van het dakvlak (iOS activeGrossAreaSquareMeters), met de schaal uit de meetlintmaten.
import type { Dakvlak } from '../../opslaan';
const geldig = (n: number | null | undefined) => (n != null && isFinite(n) && n > 0 ? n : null);
export function brutoOppervlak(d: Dakvlak): number | null {
  const s = d.scale_factor ?? 1;
  const berekend = geldig(d.calculated_area_m2 != null ? d.calculated_area_m2 * s * s : null);
  const hand = geldig(d.manual_gross_area_m2);
  return d.gross_area_source === 'manual' ? hand ?? berekend : berekend ?? hand;
}
