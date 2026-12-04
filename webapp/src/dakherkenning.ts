// "Dak automatisch herkennen": de eerste daktekening uit de AHN-hoogtekaart, zoals in de iOS-app.
//
// De slimme logica staat NIET in deze (openbare) repo maar op Marc's eigen server in de EU
// (privé-repo roof360-dakherkenning). Hier sturen we alleen het BAG-pandnummer en het inlogtoken van de
// gebruiker; de server controleert bij Supabase of die is ingelogd en geeft de dakdelen terug in dezelfde vorm
// als de iOS-app (AutomaticRoofDetectionResult). Dat wordt een gewone tekeningversie (bron auto_detected).
import type { DakDeel, Detectie } from './gegevens';
import { supabase } from './supabase';

// Het adres van de server is geen geheim: zonder geldige Roof360-inlog doet hij niets.
export const DAKHERKENNING_URL: string =
  (import.meta.env.VITE_DAKHERKENNING_URL as string | undefined) ?? 'https://2-29-180-124.sslip.io';

// Swift slaat datums standaard op als seconden sinds 1 januari 2001 (zoals createdAt in de iOS-app).
const SWIFT_NUL = 978307200;

export type HerkenOpties = { lifthuizen?: boolean; dakrandOpGevel?: boolean; klantCode?: string };

type ServerAntwoord = Detectie & { createdAt?: string | number; parts?: DakDeel[]; fout?: string };

export async function herkenDak(pandId: string, opties: HerkenOpties = {}): Promise<Detectie> {
  // Klantpagina: geen inlog, wel de geheime code van de pagina (de server laat Supabase die controleren).
  const { klantCode, ...rest } = opties;
  let wie: Record<string, string>;
  if (klantCode) wie = { 'X-Roof360-Klant': klantCode };
  else {
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (!token) throw new Error('Je bent in deze app niet (meer) ingelogd. Log opnieuw in in Roof360.');
    wie = { Authorization: `Bearer ${token}` };
  }
  let antwoord: Response;
  try {
    antwoord = await fetch(`${DAKHERKENNING_URL}/dakherkenning`, {
      method: 'POST',
      headers: { ...wie, 'Content-Type': 'application/json' },
      body: JSON.stringify({ pandId, ...rest }),
      signal: AbortSignal.timeout(90_000),
    });
  } catch (e) {
    if ((e as Error).name === 'TimeoutError') throw new Error('De dakherkenning duurde te lang. Probeer het nog eens.');
    throw new Error('De dakherkenning-server is nu niet bereikbaar. Controleer je internet, of begin met de BAG-contour.');
  }
  let inhoud: ServerAntwoord | null = null;
  try { inhoud = await antwoord.json() as ServerAntwoord; } catch { /* geen JSON */ }
  if (!antwoord.ok || !inhoud) {
    throw new Error(inhoud?.fout ?? `De dakherkenning gaf een fout (${antwoord.status}).`);
  }
  return naarDetectie(inhoud);
}

// Zelfde vorm als de iOS-app opslaat: createdAt in Swift-seconden en een lege lijst overgenomen dakvlakken.
export function naarDetectie(r: ServerAntwoord): Detectie {
  const { fout: _fout, createdAt, ...rest } = r;
  const ms = typeof createdAt === 'string' ? Date.parse(createdAt) : NaN;
  const delen = rest.parts ?? [];
  if (!delen.some(d => d.kind === 'roof')) throw new Error('Er is op dit pand geen dak herkend. Begin met de BAG-contour.');
  return {
    ...rest,
    createdAt: typeof createdAt === 'number' ? createdAt : (Number.isFinite(ms) ? ms : Date.now()) / 1000 - SWIFT_NUL,
    parts: delen,
    isEdited: false,
    measuredEdges: [],
    takenOverRoofPlaneIDs: {},
    source: 'dakherkenning',
  };
}

export async function startTekeningUitHerkenning(pandId: string, opties: HerkenOpties = {}) {
  const detectie = await herkenDak(pandId, opties);
  const totaal = (detectie.parts ?? []).filter(d => d.kind === 'roof').reduce((s, d) => s + d.areaSquareMeters, 0);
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
