// Daktekening tekenen uit detection_json (zelfde vorm als de iOS-app opslaat).
// Coördinaten zijn RD New (meters, x naar het oosten, y naar het noorden).
// Met onKiesLijn kun je een lijn aantikken om er een echte maat bij in te vullen.
import type { DakDeel, DakvlakSamenvatting, Detectie, MeetLijn, RDPunt } from '../gegevens';
import { useEffect, useRef, useState } from 'react';
import { locale } from '../taal';

export function naam(d: DakDeel) {
  const eigen = d.customName?.trim();
  return eigen || (d.kind === 'roof' ? `Dak ${d.number}` : `Luifel ${d.number}`);
}

// Korte naam in de tekening, zodat kleine lichtstraten en glasdelen niet onder hun naam verdwijnen.
export function korteNaam(d: DakDeel) {
  return naam(d).replace(/^Lichtstraat (\d+)$/, 'LS $1').replace(/^Glas of vide (\d+)$/, 'GV $1');
}

export function binnen(p: RDPunt, ring: RDPunt[]): boolean {
  let in_ = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i], b = ring[j];
    if ((a.y > p.y) !== (b.y > p.y) && p.x < (b.x - a.x) * (p.y - a.y) / (b.y - a.y) + a.x) in_ = !in_;
  }
  return in_;
}
/** Het dakdeel waar een punt in ligt (voor de lekplek). */
export function welkDak(p: RDPunt, delen: DakDeel[]): string | null {
  // Het kleinste deel waar het punt in ligt (een lichtkoepel ligt binnen een dak).
  const raak = delen.filter(d => d.rings?.[0] && binnen(p, d.rings[0]) && !d.rings.slice(1).some(r => binnen(p, r)));
  const opp = (d: DakDeel) => Math.abs(d.rings[0].reduce((s, a, i, r) => { const b = r[(i + 1) % r.length]; return s + a.x * b.y - b.x * a.y; }, 0));
  const d = raak.sort((a, b) => opp(a) - opp(b))[0];
  return d ? korteNaam(d) : null;
}

export function oppervlakte(d: DakDeel, schaal: number, dakvlakken: DakvlakSamenvatting[]): number {
  const id = `${d.kind}-${d.number}`;
  const vlak = dakvlakken.find(v => v.detected_part_id === id && typeof v.area_m2 === 'number');
  return vlak?.area_m2 ?? d.areaSquareMeters * schaal * schaal;
}

// Het echte oppervlak van een schuin dak (het dakvlak zelf, niet van bovenaf). Geeft niets terug als het
// dak (vrijwel) plat is of de herkenning geen helling kent; dan is oppervlakte() al het echte oppervlak.
export function schuinOppervlakte(d: DakDeel, schaal: number, dakvlakken: DakvlakSamenvatting[]): number | null {
  const id = `${d.kind}-${d.number}`;
  if (dakvlakken.some(v => v.detected_part_id === id && typeof v.area_m2 === 'number')) return null; // ingemeten
  const schuin = d.slopedAreaSquareMeters;
  if (typeof schuin !== 'number' || !(d.areaSquareMeters > 0) || schuin <= d.areaSquareMeters * 1.01) return null;
  return schuin * schaal * schaal;
}

// Lijnen van alle dakdelen; een gedeelde rand van twee delen telt één keer (zoals in de iOS-app).
export type Lijn = { start: RDPunt; end: RDPunt; lengte: number };
const MARGE = 0.01; // eindpunten binnen 1 cm zijn dezelfde lijn
const afst = (a: RDPunt, b: RDPunt) => Math.hypot(a.x - b.x, a.y - b.y);
export const zelfdeLijn = (l: { start: RDPunt; end: RDPunt }, a: RDPunt, b: RDPunt) =>
  (afst(l.start, a) <= MARGE && afst(l.end, b) <= MARGE) || (afst(l.start, b) <= MARGE && afst(l.end, a) <= MARGE);

export function lijnen(delen: DakDeel[]): Lijn[] {
  const uit: Lijn[] = [];
  for (const d of delen) for (const ring of d.rings ?? []) {
    if (ring.length < 2) continue;
    ring.forEach((a, i) => {
      const b = ring[(i + 1) % ring.length];
      if (afst(a, b) <= MARGE || uit.some(l => zelfdeLijn(l, a, b))) return;
      uit.push({ start: a, end: b, lengte: afst(a, b) });
    });
  }
  return uit;
}

// Lagen die je aan en uit zet, zoals in de iOS-app (DrawingLayerFilter). Gemeten dakvlakken en markeringen
// (kolken, noodoverlopen) komen er later bij.
export type Lagen = { bag: boolean; herkend: boolean; legenda: boolean; daknummers: boolean; maatvoering: boolean };
// Zo opent de daktekening, elke keer (zoals iOS): alleen BAG en Herkend; de rest zet je zelf aan.
export const LAGEN_BIJ_OPENEN: Lagen = { bag: true, herkend: true, legenda: false, daknummers: false, maatvoering: false };

// Lichtstraten en glas krijgen geen dakbedekking: die tellen niet mee in de netto dakbedekking.
// Oudere herkenningen hebben nog geen soort, maar heten wel "Lichtstraat n".
export function geenDakbedekking(d: DakDeel): boolean {
  return d.kind === 'roof' && (d.soort === 'lichtstraat' || d.soort === 'glas' || (!d.soort && /^Lichtstraat \d+$/.test(d.customName?.trim() ?? '')));
}
export const nakijken = (d: DakDeel) => d.zekerheid === 'controleren';

// Kleuren van de iOS-app: daken om de beurt teal, blauw, paars, cyaan, indigo, mint; luifels roze.
// Lichtstraten geel en glas/vide oranje, zodat ze opvallen tussen de daken.
const PALET = ['#30B0C7', '#007AFF', '#AF52DE', '#32ADE6', '#5856D6', '#00C7BE'];
export function kleur(d: DakDeel, index: number): string {
  if (d.soort === 'glas') return '#FF9500';
  if (geenDakbedekking(d)) return '#FFCC00';
  return d.kind === 'roof' ? PALET[index % PALET.length] : '#FF2D55';
}

// Lengte zoals de iOS-app hem schrijft: "70,64 m¹".
export const meter1 = (m: number) => `${m.toLocaleString(locale(), { minimumFractionDigits: 2, maximumFractionDigits: 2 })} m¹`;

type Vak = { x: number; y: number; b: number; h: number };
const raakt = (a: Vak, b: Vak, marge: number) =>
  a.x - marge < b.x + b.b && b.x - marge < a.x + a.b && a.y - marge < b.y + b.h && b.y - marge < a.y + a.h;


// ---- Namen in de tekening netjes neerzetten ----
// Grote daken krijgen naam + m² op de ruimste plek binnen het dak. Past dat niet, dan alleen het nummer in
// een klein bolletje. Past ook dat niet (veel kleine daken bij elkaar), dan komt het bolletje ernaast met een
// lijntje naar het dak. Namen komen nooit over elkaar heen. Aantikken = inzoomen op dat dak.
export const deelId = (d: DakDeel) => `${d.kind}-${d.number}`;
type Pt = { x: number; y: number };
export type NaamPlek = { d: DakDeel; vol: boolean; x: number; y: number; b: number; h: number; anker?: Pt; nummer: string; opp: string };

function binnenRing(p: Pt, ring: Pt[]) {
  let in_ = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i], b = ring[j];
    if ((a.y > p.y) !== (b.y > p.y) && p.x < (b.x - a.x) * (p.y - a.y) / (b.y - a.y) + a.x) in_ = !in_;
  }
  return in_;
}
const binnenVorm = (p: Pt, rings: Pt[][]) => binnenRing(p, rings[0]) && !rings.slice(1).some(r => binnenRing(p, r));
function afstandTotRand(p: Pt, rings: Pt[][]) {
  let min = Infinity;
  for (const r of rings) for (let i = 0; i < r.length; i++) {
    const a = r[i], b = r[(i + 1) % r.length];
    const dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy;
    const t = l2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2)) : 0;
    min = Math.min(min, Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy));
  }
  return min;
}
// Het nummer in het bolletje: "Dak 19" wordt "19", "Luifel 2" wordt "L2", eigen namen blijven kort.
export function nummerVan(d: DakDeel) {
  const k = korteNaam(d);
  const m = k.match(/^Dak (\d+)$/);
  if (m) return m[1];
  const l = k.match(/^Luifel (\d+)$/);
  if (l) return `L${l[1]}`;
  return k.length > 6 ? k.slice(0, 5) + '…' : k;
}

export function plaatsNamen(delen: DakDeel[], sx: (x: number) => number, sy: (y: number) => number, letter: number,
  oppTekst: (d: DakDeel) => string, beeld: Vak, focus?: string | null): NaamPlek[] {
  const vormen = new Map(delen.map(d => [d, d.rings.map(r => r.map(p => ({ x: sx(p.x), y: sy(p.y) })))]));
  const grootte = (d: DakDeel) => Math.abs(d.areaSquareMeters);
  const volgorde = [...delen].sort((a, b) => (deelId(b) === focus ? 1 : 0) - (deelId(a) === focus ? 1 : 0) || grootte(b) - grootte(a));
  const bezet: Vak[] = [];
  const uit: NaamPlek[] = [];
  const marge = letter * 0.12;
  const inBeeld = (v: Vak) => v.x >= beeld.x && v.y >= beeld.y && v.x + v.b <= beeld.x + beeld.b && v.y + v.h <= beeld.y + beeld.h;
  const vrij = (v: Vak) => inBeeld(v) && !bezet.some(o => raakt(o, v, marge));
  // Staat een vak helemaal binnen dit dak (en niet op een kleiner dak dat erin ligt, zoals een lichtstraat)?
  const pastIn = (v: Vak, rings: Pt[][], kleiner: Pt[][][]) => {
    const pts = [[0, 0], [0.5, 0], [1, 0], [1, 0.5], [1, 1], [0.5, 1], [0, 1], [0, 0.5], [0.5, 0.5]]
      .map(([fx, fy]) => ({ x: v.x + v.b * fx, y: v.y + v.h * fy }));
    return pts.every(p => binnenVorm(p, rings) && !kleiner.some(k => binnenVorm(p, k)));
  };
  // Alle delen in beeld als hindernis voor bolletjes buiten het dak: liever op een lege plek.
  const opEenDak = (p: Pt) => delen.some(d => binnenVorm(p, vormen.get(d)!));

  for (const d of volgorde) {
    const rings = vormen.get(d)!;
    if (!rings[0] || rings[0].length < 3) continue;
    const kleiner = delen.filter(o => o !== d && grootte(o) < grootte(d)).map(o => vormen.get(o)!);
    // Kandidaten: een raster van punten binnen het dak, de ruimste plek eerst.
    const xs = rings[0].map(p => p.x), ys = rings[0].map(p => p.y);
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const stap = Math.max((x1 - x0) / 24, (y1 - y0) / 24, letter * 0.25);
    const kand: { p: Pt; ruimte: number }[] = [];
    const lp = { x: sx(d.labelPoint.x), y: sy(d.labelPoint.y) };
    for (const p of [lp, ...Array.from({ length: Math.ceil((x1 - x0) / stap) + 1 }, (_, i) => i).flatMap(i =>
      Array.from({ length: Math.ceil((y1 - y0) / stap) + 1 }, (_, j) => ({ x: x0 + i * stap, y: y0 + j * stap })))]) {
      if (!binnenVorm(p, rings) || kleiner.some(k => binnenVorm(p, k))) continue;
      kand.push({ p, ruimte: afstandTotRand(p, rings) });
    }
    kand.sort((a, b) => b.ruimte - a.ruimte);
    const naamTekst = korteNaam(d), opp = oppTekst(d), nummer = nummerVan(d);
    const vb = Math.max(naamTekst.length * letter * 0.6, opp.length * letter * 0.8 * 0.56) + letter * 0.6, vh = letter * 2.3;
    const bb = Math.max(letter * 1.35, nummer.length * letter * 0.75 * 0.62 + letter * 0.7), bh = letter * 1.35;
    const vak = (p: Pt, b: number, h: number): Vak => ({ x: p.x - b / 2, y: p.y - h / 2, b, h });
    const zet = (p: Pt, vol: boolean, anker?: Pt) => {
      const [b, h] = vol ? [vb, vh] : [bb, bh];
      bezet.push(vak(p, b, h));
      uit.push({ d, vol, x: p.x, y: p.y, b, h, anker, nummer, opp });
    };
    // 1. naam + m² binnen het dak, 2. bolletje binnen het dak
    // Naam + m² mag over de rand van het eigen dak uitsteken, maar niet over een ander dak heen.
    const anderen = delen.filter(o => o !== d).map(o => vormen.get(o)!);
    const vrijVanAnderen = (v: Vak) => [[0, 0], [0.5, 0], [1, 0], [1, 0.5], [1, 1], [0.5, 1], [0, 1], [0, 0.5], [0.25, 0.5], [0.75, 0.5]]
      .every(([fx, fy]) => !anderen.some(o => binnenVorm({ x: v.x + v.b * fx, y: v.y + v.h * fy }, o)))
      && [0.2, 0.5, 0.8].every(fx => binnenVorm({ x: v.x + v.b * fx, y: v.y + v.h / 2 }, rings));
    const vol = kand.find(k => { const v = vak(k.p, vb, vh); return vrij(v) && pastIn(v, rings, kleiner); })
      ?? kand.find(k => { const v = vak(k.p, vb, vh); return vrij(v) && vrijVanAnderen(v); })
      // Het dak waarop je ingezoomd bent krijgt altijd zijn naam en m², midden op de ruimste plek.
      ?? (deelId(d) === focus && kand[0] ? kand[0] : undefined);
    if (vol) { zet(vol.p, true); continue; }
    const bol = kand.find(k => { const v = vak(k.p, bb, bh); return vrij(v) && pastIn(v, rings, kleiner); })
      ?? kand.find(k => vrij(vak(k.p, bb, bh)));
    if (bol) { zet(bol.p, false); continue; }
    // 3. bolletje ernaast met een lijntje; alleen als het dak in beeld is.
    const anker = kand[0]?.p ?? lp;
    if (!inBeeld({ x: anker.x, y: anker.y, b: 0, h: 0 })) continue;
    let gevonden: Pt | null = null;
    for (const lege of [true, false]) {
      for (let r = letter * 1.6; r < letter * 14 && !gevonden; r += letter * 0.5) {
        for (let a = 0; a < 24 && !gevonden; a++) {
          const hoek = (a / 24) * Math.PI * 2 - Math.PI / 2;
          const p = { x: anker.x + Math.cos(hoek) * r, y: anker.y + Math.sin(hoek) * r };
          const v = vak(p, bb, bh);
          if (!vrij(v)) continue;
          if (lege && (opEenDak(p) || opEenDak({ x: v.x, y: v.y }) || opEenDak({ x: v.x + v.b, y: v.y + v.h }))) continue;
          gevonden = p;
        }
      }
      if (gevonden) break;
    }
    if (gevonden) zet(gevonden, false, anker);
  }
  return uit;
}

function Namen({ plekken, letter, focus, onKies }: { plekken: NaamPlek[]; letter: number; focus?: string | null; onKies?: (d: DakDeel) => void }) {
  return (
    <>
      {plekken.filter(p => p.anker).map(p => (
        <g key={`lijn-${deelId(p.d)}`} pointerEvents="none" className="r360-naam__lijn">
          <line x1={p.anker!.x} y1={p.anker!.y} x2={p.x} y2={p.y} strokeWidth={letter / 14} />
          <circle cx={p.anker!.x} cy={p.anker!.y} r={letter / 6} />
        </g>
      ))}
      {plekken.map(p => {
        const id = deelId(p.d);
        const klik = onKies ? { onClick: (e: React.MouseEvent) => { e.stopPropagation(); onKies(p.d); }, style: { cursor: 'pointer' } } : { pointerEvents: 'none' as const };
        return (
          <g key={`naam-${id}`} transform={`translate(${p.x},${p.y})`} data-testid={`naam-${id}`} {...klik}
            className={focus === id ? 'r360-naam r360-naam--focus' : 'r360-naam'}>
            {p.vol ? (
              <>
                <rect x={-p.b / 2} y={-p.h / 2} width={p.b} height={p.h} rx={letter * 0.35} className="r360-naam__vlak" strokeWidth={letter / 14} />
                <text textAnchor="middle" y={-letter * 0.12} fontSize={letter} className="r360-tekening__naam">{korteNaam(p.d)}</text>
                <text textAnchor="middle" y={letter * 0.88} fontSize={letter * 0.8} className="r360-tekening__maat">{p.opp}</text>
              </>
            ) : (
              <>
                <rect x={-p.b / 2} y={-p.h / 2} width={p.b} height={p.h} rx={p.h / 2} className="r360-naam__bol" strokeWidth={letter / 14} />
                <text textAnchor="middle" dominantBaseline="central" fontSize={letter * 0.75} className="r360-naam__nummer">{p.nummer}</text>
              </>
            )}
          </g>
        );
      })}
    </>
  );
}

export type Stip = { p: RDPunt; label: string; nu?: boolean; onKies?: () => void };  // onKies: tik op de stip (bv. die werkbon openen)
export function DakTekening({ detectie, schaal, dakvlakken, metingen = [], gekozen, onKiesLijn, waarschuwing = [], onKiesDeel, gebruikt = [], onTik, tekenPunten, lagen, bagRingen = [], opSchaal, stippen = [], vrijTikken, focus, onKiesNaam }: {
  detectie: Detectie; schaal: number; dakvlakken: DakvlakSamenvatting[];
  metingen?: MeetLijn[]; gekozen?: Lijn | null; onKiesLijn?: (l: Lijn) => void; waarschuwing?: MeetLijn[];
  onKiesDeel?: (d: DakDeel) => void; gebruikt?: string[]; // delen aantikken; gebruikt = al overgenomen (grijs)
  onTik?: (p: RDPunt) => void; tekenPunten?: RDPunt[];   // zelf tekenen: tik = hoekpunt (springt naar hoeken en lijnen)
  lagen?: Lagen; bagRingen?: RDPunt[][];                  // met lagen: kleuren, BAG-omtrek, maatvoering zoals iOS
  opSchaal?: boolean;                                     // false: alleen gemeten lijnen zijn precies (plaatselijk rekken)
  stippen?: Stip[]; vrijTikken?: boolean;                 // lekplekken; vrij = tik springt niet naar hoeken
  focus?: string | null; onKiesNaam?: (d: DakDeel) => void; // ingezoomd op één dak (deelId); naam aantikken
}) {
  // Inzoomen gaat vloeiend: het beeld schuift in een kwart seconde naar het gekozen dak.
  const [anim, setAnim] = useState<Vak | null>(null);
  const vorig = useRef<{ focus: string | null; beeld: Vak } | null>(null);
  const delen = (detectie.parts ?? []).filter(d => d.rings?.[0]?.length >= 3);
  const bag = lagen?.bag ? bagRingen.filter(r => r.length >= 3) : [];
  const herkend = !lagen || lagen.herkend;
  const namen = !lagen || lagen.daknummers;

  const punten = [...delen.flatMap(d => d.rings.flat()), ...bag.flat()];
  const minX = Math.min(...punten.map(p => p.x)), maxX = Math.max(...punten.map(p => p.x));
  const minY = Math.min(...punten.map(p => p.y)), maxY = Math.max(...punten.map(p => p.y));
  const rand = Math.max(maxX - minX, maxY - minY) * 0.06 + 1;
  const breedte = maxX - minX + 2 * rand, hoogte = maxY - minY + 2 * rand;
  // SVG telt y naar beneden, kaarten naar boven: daarom spiegelen.
  const sx = (x: number) => x - minX + rand;
  const sy = (y: number) => maxY - y + rand;
  const pad = (d: DakDeel) => d.rings
    .map(r => 'M' + r.map(p => `${sx(p.x).toFixed(2)},${sy(p.y).toFixed(2)}`).join('L') + 'Z')
    .join(' ');
  // Het stuk dat in beeld is: de hele tekening, of ingezoomd het gekozen dak met wat ruimte eromheen.
  const focusDeel = focus ? delen.find(d => deelId(d) === focus) : undefined;
  let beeld: Vak = { x: 0, y: 0, b: breedte, h: hoogte };
  if (focusDeel) {
    const fx = focusDeel.rings[0].map(p => sx(p.x)), fy = focusDeel.rings[0].map(p => sy(p.y));
    const x0 = Math.min(...fx), x1 = Math.max(...fx), y0 = Math.min(...fy), y1 = Math.max(...fy);
    const ruim = Math.max(x1 - x0, y1 - y0) * 0.22 + 2;
    let b = x1 - x0 + 2 * ruim, h = y1 - y0 + 2 * ruim;
    // Zelfde vorm als de hele tekening, zodat het kader op het scherm niet verspringt.
    const vorm = breedte / hoogte;
    if (b / h < vorm) b = h * vorm; else h = b / vorm;
    beeld = { x: (x0 + x1) / 2 - b / 2, y: (y0 + y1) / 2 - h / 2, b, h };
  }
  const beeldSleutel = `${focus ?? ''}|${beeld.x.toFixed(1)},${beeld.y.toFixed(1)},${beeld.b.toFixed(1)},${beeld.h.toFixed(1)}`;
  useEffect(() => {
    const van = vorig.current;
    vorig.current = { focus: focus ?? null, beeld };
    if (!van || van.focus === (focus ?? null) || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) { setAnim(null); return; }
    const naar = beeld, t0 = performance.now();
    let raf = 0;
    const stap = (t: number) => {
      const f = Math.min(1, (t - t0) / 280), e = 1 - Math.pow(1 - f, 3);
      const m = (a: number, b: number) => a + (b - a) * e;
      setAnim(f >= 1 ? null : { x: m(van.beeld.x, naar.x), y: m(van.beeld.y, naar.y), b: m(van.beeld.b, naar.b), h: m(van.beeld.h, naar.h) });
      if (f < 1) raf = requestAnimationFrame(stap);
    };
    raf = requestAnimationFrame(stap);
    return () => cancelAnimationFrame(raf);
  }, [beeldSleutel]);
  if (delen.length === 0) return <p className="r360-leeg">Deze tekening heeft geen dakdelen.</p>;
  const toon = anim ?? beeld;
  const letter = Math.max(beeld.b, beeld.h) / 32;
  const alleLijnen = herkend && (onKiesLijn || metingen.length || lagen?.maatvoering) ? lijnen(delen) : [];
  const meting = (l: Lijn) => metingen.find(m => zelfdeLijn(l, m.start, m.end));
  const plekken = herkend && namen
    ? plaatsNamen(delen, sx, sy, letter, d => `${Math.round(oppervlakte(d, schaal, dakvlakken))} m²`, beeld, focus) : [];


  // Zelf tekenen: tikpositie omrekenen naar RD en laten 'springen' naar een hoek of lijn in de buurt.
  function tik(e: React.MouseEvent<SVGSVGElement>) {
    if (!onTik) return;
    const svg = e.currentTarget, m = svg.getScreenCTM();
    if (!m) return;
    const pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    const p = { x: pt.x + minX - rand, y: maxY + rand - pt.y };
    if (vrijTikken) { onTik(p); return; }
    const marge = letter * 0.6;
    const hoeken = [...punten, ...(tekenPunten ?? [])];
    const hoek = hoeken.reduce<RDPunt | null>((best, q) => afst(q, p) < marge && (!best || afst(q, p) < afst(best, p)) ? q : best, null);
    if (hoek) { onTik({ ...hoek }); return; }
    let beste: RDPunt | null = null;
    for (const l of lijnen(delen)) {
      const dx = l.end.x - l.start.x, dy = l.end.y - l.start.y, len2 = dx * dx + dy * dy;
      const t = Math.max(0, Math.min(1, ((p.x - l.start.x) * dx + (p.y - l.start.y) * dy) / len2));
      const q = { x: l.start.x + t * dx, y: l.start.y + t * dy };
      if (afst(q, p) < marge && (!beste || afst(q, p) < afst(beste, p))) beste = q;
    }
    onTik(beste ?? p);
  }
  const tp = tekenPunten ?? [];

  return (
    <svg className={focusDeel ? 'r360-tekening r360-tekening--zoom' : 'r360-tekening'} viewBox={`${toon.x} ${toon.y} ${toon.b} ${toon.h}`} role="img" aria-label="Daktekening"
      onClick={onTik ? tik : undefined} style={onTik ? { cursor: 'crosshair', touchAction: 'manipulation' } : undefined}>
      {bag.map((r, i) => (
        <path key={`bag-${i}`} d={'M' + r.map(p => `${sx(p.x).toFixed(2)},${sy(p.y).toFixed(2)}`).join('L') + 'Z'}
          className="r360-tekening__bag" strokeWidth={letter / 10} pointerEvents="none" />
      ))}
      {herkend && delen.map((d, i) => {
        const anders = gebruikt.includes(`${d.kind}-${d.number}`);
        const k = lagen && !anders ? kleur(d, i) : undefined;
        const opzij = !!focusDeel && focusDeel !== d;   // ingezoomd: de andere daken wat lichter
        const kies = onKiesDeel ? () => onKiesDeel(d) : onKiesNaam ? () => onKiesNaam(d) : undefined;
        return (
          <path key={`${d.kind}-${d.number}`} d={pad(d)} fillRule="evenodd"
            className={anders ? 'r360-tekening__ander' : k ? undefined : d.kind === 'roof' ? 'r360-tekening__dak' : 'r360-tekening__luifel'}
            fill={k} fillOpacity={k ? (geenDakbedekking(d) ? 0.35 : 0.18) : undefined} stroke={k} strokeLinejoin="round"
            strokeWidth={focusDeel === d ? letter / 5 : letter / 8} opacity={opzij ? 0.45 : undefined}
            strokeDasharray={k && nakijken(d) ? `${letter / 2} ${letter / 3}` : undefined} onClick={kies} style={kies ? { cursor: 'pointer' } : undefined} />
        );
      })}
      {alleLijnen.map((l, i) => {
        const m = meting(l);
        const isGekozen = gekozen && zelfdeLijn(gekozen, l.start, l.end);
        const wijkt = m && waarschuwing.some(w => zelfdeLijn(l, w.start, w.end));
        const klasse = isGekozen ? 'r360-lijn--gekozen' : wijkt ? 'r360-lijn--afwijking' : m ? 'r360-lijn--gemeten' : 'r360-lijn';
        const mx = sx((l.start.x + l.end.x) / 2), my = sy((l.start.y + l.end.y) / 2);
        return (
          <g key={i} onClick={onKiesLijn ? () => onKiesLijn(l) : undefined} style={onKiesLijn ? { cursor: 'pointer' } : undefined}>
            {/* brede onzichtbare strook: makkelijker aantikken met een vinger */}
            {onKiesLijn && <line x1={sx(l.start.x)} y1={sy(l.start.y)} x2={sx(l.end.x)} y2={sy(l.end.y)}
              stroke="transparent" strokeWidth={letter * 1.2} />}
            <line x1={sx(l.start.x)} y1={sy(l.start.y)} x2={sx(l.end.x)} y2={sy(l.end.y)}
              className={klasse} strokeWidth={letter / (isGekozen || m ? 3 : 6)} strokeLinecap="round" />
            {((m && !lagen?.maatvoering) || isGekozen) && (
              <text x={mx} y={my} dy={-letter * 0.35} textAnchor="middle" fontSize={letter * 0.75} className="r360-lijn__tekst"
                transform={`rotate(${langsLijn(sx(l.start.x), sy(l.start.y), sx(l.end.x), sy(l.end.y))} ${mx} ${my})`}>
                {(m ? m.lengthMeters : l.lengte * schaal).toLocaleString(locale(), { maximumFractionDigits: 2 })} m
              </text>
            )}
          </g>
        );
      })}
      {(lagen?.maatvoering || (focusDeel && herkend)) && <Maatvoering lijnen={lagen?.maatvoering ? alleLijnen : lijnen([focusDeel!])} metingen={metingen} schaal={schaal} letter={letter} opSchaal={opSchaal}
        sx={sx} sy={sy} beeld={beeld} bezet={plekken.map(p => ({ x: p.x - p.b / 2, y: p.y - p.h / 2, b: p.b, h: p.h }))} gekozen={gekozen}
        voorrang={focusDeel ? lijnen([focusDeel]) : []} vormen={delen.map(d => d.rings.map(r => r.map(p => ({ x: sx(p.x), y: sy(p.y) }))))} />}
      {plekken.length > 0 && <Namen plekken={plekken} letter={letter} focus={focus} onKies={onKiesNaam} />}
      {tp.length > 0 && (
        <g pointerEvents="none">
          {tp.length >= 3 && <path d={'M' + tp.map(p => `${sx(p.x).toFixed(2)},${sy(p.y).toFixed(2)}`).join('L') + 'Z'} className="r360-tekening__nieuw" strokeWidth={0} />}
          <path d={'M' + tp.map(p => `${sx(p.x).toFixed(2)},${sy(p.y).toFixed(2)}`).join('L')} fill="none" className="r360-lijn--gekozen" strokeWidth={letter / 4} strokeLinejoin="round" />
          {tp.map((p, i) => <circle key={i} cx={sx(p.x)} cy={sy(p.y)} r={letter / (i === tp.length - 1 ? 2.5 : 3.5)} className="r360-tekening__punt" />)}
        </g>
      )}
      {stippen.map((s, i) => (
        <g key={`stip-${i}`} transform={`translate(${sx(s.p.x)},${sy(s.p.y)})`} pointerEvents={s.onKies ? 'all' : 'none'}
          style={s.onKies ? { cursor: 'pointer' } : undefined} role={s.onKies ? 'button' : undefined} aria-label={s.onKies ? `Werkbon ${s.label}` : undefined}
          onClick={s.onKies ? (e => { e.stopPropagation(); s.onKies!(); }) : undefined}>
          {/* Grotere onzichtbare tikplek, zodat de kleine stip met een vinger te raken is. */}
          {s.onKies && <circle r={letter * 0.7} fill="transparent" />}
          {/* Klein, zodat meerdere lekken op (bijna) dezelfde plek allemaal te zien blijven. */}
          {s.nu && <circle r={letter * 0.6} className="r360-lek__ring" fill="none" stroke="#f28a1c" strokeWidth={letter / 14} />}
          <circle r={letter * (s.nu ? 0.3 : 0.22)} className={s.nu ? 'r360-lek r360-lek--nu' : 'r360-lek'}
            fill={s.nu ? '#f28a1c' : '#1e88e5'} fillOpacity={s.nu ? 1 : 0.8} stroke="#fff" strokeWidth={letter / 16} />
          {s.label && <text x={letter * 0.4} y={-letter * 0.3} fontSize={letter * 0.55} className="r360-lek__tekst">{s.label}</text>}
        </g>
      ))}
    </svg>
  );
}

// Hoek (in graden) om tekst langs een lijn te zetten, altijd leesbaar (nooit op zijn kop).
export function langsLijn(x1: number, y1: number, x2: number, y2: number) {
  let a = Math.atan2(y2 - y1, x2 - x1);
  if (a > Math.PI / 2) a -= Math.PI;
  if (a < -Math.PI / 2) a += Math.PI;
  return (a * 180) / Math.PI;
}

// Een (gedraaid) vakje: midden, breedte, hoogte en hoek in radialen.
type Draai = { cx: number; cy: number; b: number; h: number; a: number };
const hoeken = (o: Draai) => {
  const c = Math.cos(o.a), s = Math.sin(o.a);
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => ({ x: o.cx + (u * o.b / 2) * c - (v * o.h / 2) * s, y: o.cy + (u * o.b / 2) * s + (v * o.h / 2) * c }));
};
// Overlappen twee gedraaide vakjes? (scheidende-as-methode)
function overlapt(p: Draai, q: Draai, marge: number) {
  const hp = hoeken(p), hq = hoeken(q);
  for (const a of [p.a, p.a + Math.PI / 2, q.a, q.a + Math.PI / 2]) {
    const ax = Math.cos(a), ay = Math.sin(a);
    const pr = (h: Pt[]) => { const w = h.map(k => k.x * ax + k.y * ay); return [Math.min(...w), Math.max(...w)]; };
    const [a0, a1] = pr(hp), [b0, b1] = pr(hq);
    if (a1 + marge <= b0 || b1 + marge <= a0) return false;
  }
  return true;
}

// Lengte bij elke lijn, zoals op een bouwtekening: de maat staat schuin óp zijn eigen lijn, zodat je nooit
// hoeft te raden welke maat bij welke rand hoort. Past een maat niet op de lijn (te kort) of zou hij over een
// andere maat of naam vallen, dan laten we hem weg: inzoomen op dat dak laat hem wel zien. Gemeten lijnen
// (groen met vinkje) gaan voor en staan er altijd. Berekende lijnen krijgen "≈" zolang er nog geen maat is.
function Maatvoering({ lijnen: alle, metingen, schaal, letter, sx, sy, beeld, bezet, gekozen, opSchaal, voorrang = [], vormen = [] }: {
  lijnen: Lijn[]; metingen: MeetLijn[]; schaal: number; letter: number; opSchaal?: boolean;
  sx: (x: number) => number; sy: (y: number) => number; beeld: Vak; bezet: Vak[]; gekozen?: Lijn | null;
  voorrang?: Lijn[]; // ingezoomd: de randen van dat dak eerst
  vormen?: Pt[][][]; // de daken in schermcoördinaten: een maat naast de lijn liefst aan de buitenkant
}) {
  // Met één schaal zijn na een maat alle lijnen op schaal; bij plaatselijk rekken alleen de gemeten lijnen.
  const metSchaal = opSchaal ?? metingen.some(m => alle.some(l => zelfdeLijn(l, m.start, m.end)));
  const grootte = letter * 0.62;
  const eerst = (l: Lijn) => (voorrang.some(v => zelfdeLijn(v, l.start, l.end)) ? 0 : 1);
  const geplaatst: Draai[] = bezet.map(v => ({ cx: v.x + v.b / 2, cy: v.y + v.h / 2, b: v.b, h: v.h, a: 0 }));
  const items = alle
    .filter(l => !(gekozen && zelfdeLijn(gekozen, l.start, l.end)))
    .map(l => ({ l, m: metingen.find(x => zelfdeLijn(l, x.start, x.end)) }))
    .sort((a, b) => (a.m ? 0 : 1) - (b.m ? 0 : 1) || eerst(a.l) - eerst(b.l) || b.l.lengte - a.l.lengte);
  const inBeeld = (o: Draai) => hoeken(o).every(p => p.x >= beeld.x && p.y >= beeld.y && p.x <= beeld.x + beeld.b && p.y <= beeld.y + beeld.h);
  const opDak = (o: Draai) => vormen.some(v => binnenVorm({ x: o.cx, y: o.cy }, v));
  const andereLijnErdoor = (o: Draai, eigen: Lijn) => {
    const c = Math.cos(o.a), sn = Math.sin(o.a);
    const binnen_ = (x: number, y: number) => {
      const dx = x - o.cx, dy = y - o.cy, u = dx * c + dy * sn, v = -dx * sn + dy * c;
      return Math.abs(u) <= o.b / 2 && Math.abs(v) <= o.h / 2;
    };
    return alle.some(k => {
      if (k === eigen) return false;
      const ax = sx(k.start.x), ay = sy(k.start.y), bx = sx(k.end.x), by = sy(k.end.y);
      for (let t = 0; t <= 1.0001; t += 1 / 24) if (binnen_(ax + (bx - ax) * t, ay + (by - ay) * t)) return true;
      return false;
    });
  };
  const uit: React.ReactNode[] = [];
  items.forEach(({ l, m }, i) => {
    const x1 = sx(l.start.x), y1 = sy(l.start.y), x2 = sx(l.end.x), y2 = sy(l.end.y);
    const len = Math.hypot(x2 - x1, y2 - y1);
    const tekst = m ? `✓ ${meter1(m.lengthMeters)}` : metSchaal ? meter1(l.lengte * schaal) : `≈ ${meter1(l.lengte * schaal)}`;
    const graden = langsLijn(x1, y1, x2, y2), a = (graden * Math.PI) / 180;
    // Past de maat niet, dan eerst wat kleiner schrijven.
    const maten = [1, 0.8, 0.65];
    let plek: Draai | undefined, g = grootte;
    for (const f of maten) {
      g = grootte * f;
      const b = tekst.length * g * 0.56 + g * 0.5, h = g * 1.3;
      if (!m && b + g * 0.6 > len) continue; // past niet op de lijn: zichtbaar na inzoomen
      // Liefst in het midden; anders een stukje verschuiven langs dezelfde lijn.
      plek = [0.5, 0.36, 0.64, 0.25, 0.75]
        .filter(t => m || b / 2 + g * 0.3 <= Math.min(t, 1 - t) * len)
        .map(t => ({ cx: x1 + (x2 - x1) * t, cy: y1 + (y2 - y1) * t, b, h, a }))
        .find(o => inBeeld(o) && !geplaatst.some(q => overlapt(o, q, g * 0.12)));
      if (plek) break;
    }
    // Korte rand: de maat komt er vlak naast, evenwijdig, liefst aan de buitenkant van het dak. Alleen als er
    // geen andere lijn door de maat loopt, anders zou je weer moeten raden bij welke rand hij hoort.
    if (!plek && len > g) {
      const nx = -(y2 - y1) / len, ny = (x2 - x1) / len, mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
      for (const f of [0.8, 0.65]) {
        g = grootte * f;
        const b = tekst.length * g * 0.56 + g * 0.5, h = g * 1.3, d = h / 2 + g * 0.25;
        const opties = [1, -1].map(k => ({ cx: mx + nx * d * k, cy: my + ny * d * k, b, h, a }))
          .sort((p, q) => (opDak(p) ? 1 : 0) - (opDak(q) ? 1 : 0));
        plek = opties.find(o => inBeeld(o) && !geplaatst.some(q => overlapt(o, q, g * 0.12)) && !andereLijnErdoor(o, l));
        if (plek) break;
      }
    }
    if (!plek) return;
    const { b, h } = plek;
    const grootte_ = g;
    geplaatst.push(plek);
    uit.push(
      <g key={i} pointerEvents="none" transform={`translate(${plek.cx},${plek.cy}) rotate(${graden})`}>
        <rect x={-b / 2} y={-h / 2} width={b} height={h} rx={grootte_ * 0.3} className={m ? 'r360-maat r360-maat--gemeten' : 'r360-maat'}
          strokeWidth={m ? grootte_ * 0.08 : 0} />
        <text dominantBaseline="central" textAnchor="middle" fontSize={grootte_}
          className={m ? 'r360-maat__tekst r360-maat__tekst--gemeten' : 'r360-maat__tekst'}>{tekst}</text>
      </g>,
    );
  });
  return <>{uit}</>;
}

// De knoppenrij boven de tekening: lagen aan en uit, zoals in de iOS-app.
export function LaagKnoppen({ lagen, onWijzig, metBag, extra }: { lagen: Lagen; onWijzig: (l: Lagen) => void; metBag: boolean; extra?: { tekst: string; aan: boolean; onWissel: () => void } }) {
  const knoppen: [keyof Lagen, string][] = [
    ...(metBag ? [['bag', 'BAG'] as [keyof Lagen, string]] : []),
    ['herkend', 'Herkend'], ['legenda', 'Legenda'], ['daknummers', 'Daknummers'], ['maatvoering', 'Maatvoering'],
  ];
  return (
    <div className="r360-lagen" role="group" aria-label="Lagen in de tekening">
      {knoppen.map(([k, tekst]) => (
        <button key={k} type="button" className={lagen[k] ? 'r360-laag r360-laag--aan' : 'r360-laag'} aria-pressed={lagen[k]}
          data-testid={`laag-${k}`} onClick={() => onWijzig({ ...lagen, [k]: !lagen[k] })}>
          <span className="r360-laag__vink" aria-hidden="true">{lagen[k] ? '✓' : ''}</span>{tekst}
        </button>
      ))}
      {extra && (
        <button type="button" className={extra.aan ? 'r360-laag r360-laag--aan' : 'r360-laag'} aria-pressed={extra.aan}
          data-testid="laag-extra" onClick={extra.onWissel}>
          <span className="r360-laag__vink" aria-hidden="true">{extra.aan ? '✓' : ''}</span>{extra.tekst}
        </button>
      )}
    </div>
  );
}
