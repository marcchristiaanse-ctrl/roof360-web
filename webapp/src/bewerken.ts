// Daktekening met de hand bijwerken: hoekpunten verschuiven, toevoegen en weghalen.
// Alles in RD-meters (x naar het oosten, y naar het noorden), net als detection_json.
// Een hoek die twee dakdelen delen (binnen 1 cm) schuift altijd samen, zodat de delen op elkaar blijven aansluiten.
import type { DakDeel, RDPunt } from './gegevens';

export type PuntRef = { d: number; r: number; i: number }; // deel, ring, punt
const MARGE = 0.01;
const afst = (a: RDPunt, b: RDPunt) => Math.hypot(a.x - b.x, a.y - b.y);

export const kopie = (delen: DakDeel[]): DakDeel[] => JSON.parse(JSON.stringify(delen));

/** Alle hoekpunten (in alle delen) die op hetzelfde punt liggen als p. */
export function groep(delen: DakDeel[], p: RDPunt): PuntRef[] {
  const uit: PuntRef[] = [];
  delen.forEach((deel, d) => deel.rings.forEach((ring, r) => ring.forEach((q, i) => {
    if (afst(p, q) <= MARGE) uit.push({ d, r, i });
  })));
  return uit;
}

export function verplaats(delen: DakDeel[], refs: PuntRef[], naar: RDPunt): DakDeel[] {
  const nieuw = delen.map(d => ({ ...d, rings: d.rings.map(r => [...r]) }));
  for (const { d, r, i } of refs) nieuw[d].rings[r][i] = { x: naar.x, y: naar.y };
  return nieuw;
}

/** Nieuw punt op de lijn a-b; ook in andere delen die dezelfde lijn hebben. Geeft de nieuwe tekening en het punt. */
export function voegToe(delen: DakDeel[], a: RDPunt, b: RDPunt, p: RDPunt): DakDeel[] {
  return delen.map(deel => ({
    ...deel,
    rings: deel.rings.map(ring => {
      const uit: RDPunt[] = [];
      ring.forEach((q, i) => {
        uit.push(q);
        const v = ring[(i + 1) % ring.length];
        if ((afst(q, a) <= MARGE && afst(v, b) <= MARGE) || (afst(q, b) <= MARGE && afst(v, a) <= MARGE)) uit.push({ ...p });
      });
      return uit;
    }),
  }));
}

/** Punt weghalen (overal waar het ligt). Een vlak houdt minstens 3 hoeken; lukt dat niet, dan null. */
export function haalWeg(delen: DakDeel[], p: RDPunt): DakDeel[] | null {
  let kan = true;
  const nieuw = delen.map(deel => ({
    ...deel,
    rings: deel.rings.map(ring => {
      const rest = ring.filter(q => afst(q, p) > MARGE);
      if (rest.length !== ring.length && rest.length < 3) kan = false;
      return rest;
    }),
  }));
  return kan ? nieuw : null;
}

/** Een deel weghalen. Was het een gat in een ander deel (zoals een lichtstraat in een dak), dan verdwijnt dat gat
 * ook, zodat het dak eromheen weer dicht is. */
export function deelWeg(delen: DakDeel[], index: number): DakDeel[] {
  const weg = delen[index];
  const buiten = weg.rings[0] ?? [];
  const zelfde = (ring: RDPunt[]) => ring.length === buiten.length && ring.every(q => buiten.some(p => afst(p, q) <= MARGE));
  return delen.filter((_, i) => i !== index).map(d => {
    const rings = d.rings.filter((ring, r) => r === 0 || !zelfde(ring));
    return rings.length === d.rings.length ? d : { ...d, rings };
  });
}

/** Waar je punt naartoe springt: een hoek in de buurt, anders een lijn in de buurt, anders waar je vinger is. */
export function springNaar(p: RDPunt, hoeken: RDPunt[], lijnen: [RDPunt, RDPunt][], straal: number):
  { punt: RDPunt; soort: 'hoek' | 'lijn' | null } {
  let beste: RDPunt | null = null;
  for (const q of hoeken) if (afst(q, p) < straal && (!beste || afst(q, p) < afst(beste, p))) beste = q;
  if (beste) return { punt: { ...beste }, soort: 'hoek' };
  for (const [a, b] of lijnen) {
    const dx = b.x - a.x, dy = b.y - a.y, len2 = dx * dx + dy * dy;
    if (len2 < 1e-6) continue;
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
    const q = { x: a.x + t * dx, y: a.y + t * dy };
    if (afst(q, p) < straal && (!beste || afst(q, p) < afst(beste, p))) beste = q;
  }
  return beste ? { punt: beste, soort: 'lijn' } : { punt: p, soort: null };
}

const ringOpp = (r: RDPunt[]) => Math.abs(r.reduce((s, a, i) => {
  const b = r[(i + 1) % r.length];
  return s + a.x * b.y - b.x * a.y;
}, 0)) / 2;

export const deelOpp = (d: DakDeel) => Math.max(0, ringOpp(d.rings[0] ?? []) - d.rings.slice(1).reduce((s, r) => s + ringOpp(r), 0));

function binnenRing(p: RDPunt, r: RDPunt[]) {
  let binnen = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const a = r[i], b = r[j];
    if ((a.y > p.y) !== (b.y > p.y) && p.x < (b.x - a.x) * (p.y - a.y) / (b.y - a.y) + a.x) binnen = !binnen;
  }
  return binnen;
}
export const binnen = (p: RDPunt, d: DakDeel) => d.rings.reduce((n, r) => n + (binnenRing(p, r) ? 1 : 0), 0) % 2 === 1;

/** Het kleinste deel waar p in ligt (een lichtstraat gaat dan voor het dak eromheen). */
export function deelOp(delen: DakDeel[], p: RDPunt): number | null {
  let beste: number | null = null;
  delen.forEach((d, i) => {
    if (d.rings[0]?.length >= 3 && binnen(p, d) && (beste == null || deelOpp(d) < deelOpp(delen[beste]))) beste = i;
  });
  return beste;
}

/** Na het aanpassen: oppervlakte en plek van de naam opnieuw uitrekenen voor de delen die veranderd zijn. */
export function bijwerken(oud: DakDeel[], nieuw: DakDeel[]): DakDeel[] {
  return nieuw.map((d, i) => {
    const was = oud[i];
    if (was && JSON.stringify(was.rings) === JSON.stringify(d.rings)) return was;
    const opp = deelOpp(d);
    const uit: DakDeel = { ...d, areaSquareMeters: opp };
    if (typeof d.slopedAreaSquareMeters === 'number' && d.areaSquareMeters > 0)
      uit.slopedAreaSquareMeters = d.slopedAreaSquareMeters * opp / d.areaSquareMeters;
    delete uit.maten; // lengte x breedte klopt niet meer na het verschuiven
    if (!binnen(d.labelPoint, uit)) uit.labelPoint = naamPunt(uit);
    return uit;
  });
}

// Een punt binnen het deel voor de naam: het zwaartepunt, of anders het midden van de breedste plek op die hoogte.
function naamPunt(d: DakDeel): RDPunt {
  const r = d.rings[0];
  const c = r.reduce((s, p) => ({ x: s.x + p.x / r.length, y: s.y + p.y / r.length }), { x: 0, y: 0 });
  if (binnen(c, d)) return c;
  const xs: number[] = [];
  d.rings.forEach(ring => ring.forEach((a, i) => {
    const b = ring[(i + 1) % ring.length];
    if ((a.y > c.y) !== (b.y > c.y)) xs.push(a.x + (c.y - a.y) * (b.x - a.x) / (b.y - a.y));
  }));
  xs.sort((a, b) => a - b);
  let best = c, breed = 0;
  for (let i = 0; i + 1 < xs.length; i += 2) if (xs[i + 1] - xs[i] > breed) { breed = xs[i + 1] - xs[i]; best = { x: (xs[i] + xs[i + 1]) / 2, y: c.y }; }
  return best;
}

// Luchtfoto van PDOK (Beeldmateriaal Nederland, CC BY 4.0, gratis en zonder sleutel), in RD zodat hij precies
// onder de tekening past. Ongeveer 8 cm per pixel, maar nooit meer dan 2500 pixels breed of hoog: dat is het
// maximum van PDOK (groter geeft "image size too large" en dus geen foto, zoals bij Keilestraat 50 Rotterdam).
export const LUCHTFOTO_BRON = 'Luchtfoto PDOK (Beeldmateriaal Nederland, CC BY 4.0)';
const MAX_PIXELS = 2500;
export type Vak = { minX: number; minY: number; maxX: number; maxY: number };
export function luchtfotoUrl(v: Vak): string {
  const cel = Math.max(0.08, (v.maxX - v.minX) / MAX_PIXELS, (v.maxY - v.minY) / MAX_PIXELS);
  const breed = Math.round((v.maxX - v.minX) / cel), hoog = Math.round((v.maxY - v.minY) / cel);
  return 'https://service.pdok.nl/hwh/luchtfotorgb/wms/v1_0?service=WMS&version=1.3.0&request=GetMap&layers=Actueel_orthoHR'
    + `&styles=&crs=EPSG:28992&bbox=${v.minX},${v.minY},${v.maxX},${v.maxY}&width=${breed}&height=${hoog}&format=image/jpeg`;
}

/** Een BAG-pand (bijvoorbeeld het tweede deel van een gebouw dat uit twee panden bestaat) toevoegen als nieuw dak.
 * Het krijgt "controleren", omdat het niet herkend is: alleen de omtrek uit de BAG. */
export function voegPandToe(delen: DakDeel[], pandId: string, vlakken: RDPunt[][][]): DakDeel[] {
  const open = (r: RDPunt[]) => (r.length > 1 && afst(r[0], r[r.length - 1]) <= MARGE ? r.slice(0, -1) : r);
  let nummer = Math.max(0, ...delen.filter(d => d.kind === 'roof').map(d => d.number));
  const nieuw = vlakken.filter(v => v[0]?.length >= 4).map(v => {
    const deel: DakDeel = {
      kind: 'roof', number: ++nummer, rings: v.map(r => open(r).map(q => ({ x: q.x, y: q.y }))),
      areaSquareMeters: 0, labelPoint: { x: 0, y: 0 }, zekerheid: 'controleren',
      toelichting: `omtrek van BAG-pand ${pandId}, nog niet herkend`, bronnen: ['bag'],
    };
    return deel;
  });
  let uit = delen;
  for (const deel of nieuw) {
    const [aangepast, vast] = sluitAan(uit, deel, AANSLUIT_MARGE);
    uit = [...aangepast, bijwerken([], [vast])[0]];
  }
  return uit;
}

// Tot hoe ver (m) een toegevoegd pand vanzelf aansluit op de dakdelen ernaast. BAG-omtrekken en herkende
// dakranden liggen vaak een meter of twee uit elkaar, terwijl de daken in het echt tegen elkaar aan liggen.
export const AANSLUIT_MARGE = 3;

function opLijn(p: RDPunt, a: RDPunt, b: RDPunt) {
  const dx = b.x - a.x, dy = b.y - a.y, len2 = dx * dx + dy * dy;
  const t = len2 < 1e-9 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
  const q = { x: a.x + t * dx, y: a.y + t * dy };
  return { q, t, d: afst(p, q) };
}

/** Een nieuw deel laten aansluiten op de bestaande delen: hoeken dichtbij een bestaande hoek gaan daarop liggen,
 * hoeken dichtbij een bestaande rand gaan op die rand (en worden daar ook een hoek), en bestaande hoeken
 * dichtbij een rand van het nieuwe deel worden ook een hoek van het nieuwe deel. Zo delen ze hun rand en
 * schuiven ze later samen mee. */
export function sluitAan(delen: DakDeel[], nieuw: DakDeel, marge: number): [DakDeel[], DakDeel] {
  const hoeken = delen.flatMap(d => d.rings.flat());
  let bestaand = delen;
  const randen = () => bestaand.flatMap(d => d.rings.flatMap(r => r.map((a, i) => [a, r[(i + 1) % r.length]] as [RDPunt, RDPunt])));
  // 1. hoeken van het nieuwe deel naar een hoek of rand ernaast
  const rings = nieuw.rings.map(ring => ring.map(v => {
    const h = hoeken.reduce<RDPunt | null>((best, q) => afst(q, v) < marge && (!best || afst(q, v) < afst(best, v)) ? q : best, null);
    if (h) return { ...h };
    let beste: { q: RDPunt; a: RDPunt; b: RDPunt; d: number } | null = null;
    for (const [a, b] of randen()) {
      const { q, d } = opLijn(v, a, b);
      if (d < marge && (!beste || d < beste.d)) beste = { q, a, b, d };
    }
    if (!beste) return v;
    bestaand = voegToe(bestaand, beste.a, beste.b, beste.q);
    return { ...beste.q };
  }));
  // 2. bestaande hoeken dichtbij een rand van het nieuwe deel: ook een hoek van het nieuwe deel maken
  const alle = bestaand.flatMap(d => d.rings.flat());
  const vast = rings.map(ring => {
    const uit: RDPunt[] = [];
    ring.forEach((a, i) => {
      const b = ring[(i + 1) % ring.length];
      uit.push(a);
      const tussen = alle
        .map(e => ({ e, ...opLijn(e, a, b) }))
        .filter(x => x.d < marge && x.t > 0.001 && x.t < 0.999 && afst(x.e, a) > MARGE && afst(x.e, b) > MARGE)
        .sort((x, y) => x.t - y.t);
      for (const x of tussen) if (!uit.some(u => afst(u, x.e) <= MARGE)) uit.push({ ...x.e });
    });
    return uit.filter((q, i) => afst(q, uit[(i + 1) % uit.length]) > MARGE); // geen dubbele hoeken
  });
  return [bestaand, { ...nieuw, rings: vast }];
}
