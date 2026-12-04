// De daktekening bij een werkbon (voor de lekplek en in de PDF).
//
// Heeft het gebouw nog geen tekening, dan maakt de app er zelf een: eerst met de dakherkenning (AHN-hoogtes,
// eigen server), lukt dat niet dan met de buitenrand uit de BAG. Die tekening kan afwijken van het echte dak,
// maar is goed genoeg om de plek van een lek aan te wijzen.
// Kantoor (eigenaar, beheerder, planner, opnemer) bewaart de nieuwe tekening bij het gebouw. Een monteur mag
// geen tekeningen opslaan; bij hem blijft de tekening alleen op de telefoon. De lekplek zelf staat in
// RD-coördinaten op de bon, dus die klopt ook met een tekening die later wordt gemaakt of verbeterd.
import { bagPandVanGebouw, startTekeningUitBag } from './bagTekening';
import { startTekeningUitHerkenning } from './dakherkenning';
import { besteVersie, haalTekening, haalVersies, type Detectie, type DakvlakSamenvatting } from './gegevens';
import { cacheBewaar, cacheLees, metCache } from './offline';
import { bewaarTekening } from './opslaan';

export type BonTekening = { detectie: Detectie; dakvlakken: DakvlakSamenvatting[]; schaal: number; automatisch: boolean; bewaard: boolean };

const sleutel = (gebouwId: string) => `tekening-gebouw:${gebouwId}`;

/** De bestaande tekening van het gebouw, of null als er (nog) geen is. */
export const haalBonTekening = (t: string, gebouwId: string) =>
  metCache<BonTekening | null>(sleutel(gebouwId), async () => {
    const v = besteVersie(await haalVersies(t, gebouwId));
    if (!v) {
      // Eerder op deze telefoon gemaakt (monteur, of net bewaard maar nog niet terug te lezen): die blijven gebruiken.
      const oud = await cacheLees<BonTekening | null>(sleutel(gebouwId));
      return oud ?? null;
    }
    const tk = await haalTekening(v.id);
    return tk.detectie?.parts?.length
      ? { detectie: tk.detectie, dakvlakken: tk.dakvlakken, schaal: v.scale_factor ?? 1, automatisch: v.source_type === 'auto_detected', bewaard: true }
      : null;
  });

export const magTekeningBewaren = (rol?: string) => !!rol && ['owner', 'admin', 'planner', 'inspector'].includes(rol);

/** Geen tekening: zelf maken via dakherkenning, anders BAG-contour. */
export async function maakBonTekening(t: string, gebouw: { id: string; latitude?: number | null; longitude?: number | null }, bewaren: boolean): Promise<BonTekening> {
  const pand = await bagPandVanGebouw(gebouw.id);
  if (!pand) throw new Error('Dit gebouw heeft geen BAG-pandnummer, dus de app kan zelf geen daktekening maken. Maak er een bij Gebouwen.');
  let versie: Awaited<ReturnType<typeof startTekeningUitHerkenning>>;
  try { versie = await startTekeningUitHerkenning(pand); }
  catch { versie = await startTekeningUitBag(pand, { lat: gebouw.latitude ?? null, lon: gebouw.longitude ?? null }); }
  let bewaard = false;
  if (bewaren) {
    try { await bewaarTekening(t, gebouw.id, versie); bewaard = true; } catch { /* dan alleen op de telefoon */ }
  }
  const uit: BonTekening = { detectie: versie.detection_json, dakvlakken: [], schaal: 1, automatisch: true, bewaard };
  await cacheBewaar(sleutel(gebouw.id), uit);
  return uit;
}

/** Voor de PDF: de tekening met de lekplek, alleen als de monteur de plek heeft aangewezen. */
export async function pdfTekening(t: string, bon: { building_id: string; leak_x?: number | null; leak_y?: number | null; leak_roof_code?: string | null }) {
  if (bon.leak_x == null || bon.leak_y == null) return null;
  const tk = await haalBonTekening(t, bon.building_id).catch(() => null);
  if (!tk) return null;
  return { delen: tk.detectie.parts ?? [], lek: { x: bon.leak_x, y: bon.leak_y }, dak: bon.leak_roof_code ?? null, automatisch: tk.automatisch };
}
