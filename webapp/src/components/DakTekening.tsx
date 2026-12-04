// Daktekening tekenen uit detection_json (zelfde vorm als de iOS-app opslaat).
// Coördinaten zijn RD New (meters, x naar het oosten, y naar het noorden).
// Met onKiesLijn kun je een lijn aantikken om er een echte maat bij in te vullen.
import type { DakDeel, DakvlakSamenvatting, Detectie, MeetLijn, RDPunt } from '../gegevens';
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

export type Stip = { p: RDPunt; label: string; nu?: boolean };
export function DakTekening({ detectie, schaal, dakvlakken, metingen = [], gekozen, onKiesLijn, waarschuwing = [], onKiesDeel, gebruikt = [], onTik, tekenPunten, lagen, bagRingen = [], opSchaal, stippen = [], vrijTikken }: {
  detectie: Detectie; schaal: number; dakvlakken: DakvlakSamenvatting[];
  metingen?: MeetLijn[]; gekozen?: Lijn | null; onKiesLijn?: (l: Lijn) => void; waarschuwing?: MeetLijn[];
  onKiesDeel?: (d: DakDeel) => void; gebruikt?: string[]; // delen aantikken; gebruikt = al overgenomen (grijs)
  onTik?: (p: RDPunt) => void; tekenPunten?: RDPunt[];   // zelf tekenen: tik = hoekpunt (springt naar hoeken en lijnen)
  lagen?: Lagen; bagRingen?: RDPunt[][];                  // met lagen: kleuren, BAG-omtrek, maatvoering zoals iOS
  opSchaal?: boolean;                                     // false: alleen gemeten lijnen zijn precies (plaatselijk rekken)
  stippen?: Stip[]; vrijTikken?: boolean;                 // lekplekken; vrij = tik springt niet naar hoeken
}) {
  const delen = (detectie.parts ?? []).filter(d => d.rings?.[0]?.length >= 3);
  if (delen.length === 0) return <p className="r360-leeg">Deze tekening heeft geen dakdelen.</p>;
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
  const letter = Math.max(breedte, hoogte) / 32;
  const alleLijnen = herkend && (onKiesLijn || metingen.length || lagen?.maatvoering) ? lijnen(delen) : [];
  const meting = (l: Lijn) => metingen.find(m => zelfdeLijn(l, m.start, m.end));
  // Waar naam en oppervlakte van een dakdeel staan, zodat de maten daar niet overheen komen.
  const naamVak = (d: DakDeel): Vak => {
    const b = Math.max(korteNaam(d).length, 6) * letter * 0.6;
    return { x: sx(d.labelPoint.x) - b / 2, y: sy(d.labelPoint.y) - letter, b, h: letter * 2.4 };
  };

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
    <svg className="r360-tekening" viewBox={`0 0 ${breedte} ${hoogte}`} role="img" aria-label="Daktekening"
      onClick={onTik ? tik : undefined} style={onTik ? { cursor: 'crosshair', touchAction: 'manipulation' } : undefined}>
      {bag.map((r, i) => (
        <path key={`bag-${i}`} d={'M' + r.map(p => `${sx(p.x).toFixed(2)},${sy(p.y).toFixed(2)}`).join('L') + 'Z'}
          className="r360-tekening__bag" strokeWidth={letter / 10} pointerEvents="none" />
      ))}
      {herkend && delen.map((d, i) => {
        const anders = gebruikt.includes(`${d.kind}-${d.number}`);
        const k = lagen && !anders ? kleur(d, i) : undefined;
        return (
          <path key={`${d.kind}-${d.number}`} d={pad(d)} fillRule="evenodd"
            className={anders ? 'r360-tekening__ander' : k ? undefined : d.kind === 'roof' ? 'r360-tekening__dak' : 'r360-tekening__luifel'}
            fill={k} fillOpacity={k ? (geenDakbedekking(d) ? 0.35 : 0.18) : undefined} stroke={k} strokeLinejoin="round"
            strokeWidth={letter / 8} strokeDasharray={k && nakijken(d) ? `${letter / 2} ${letter / 3}` : undefined} onClick={onKiesDeel ? () => onKiesDeel(d) : undefined} style={onKiesDeel ? { cursor: 'pointer' } : undefined} />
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
              <text x={mx} y={my - letter * 0.35} textAnchor="middle" fontSize={letter * 0.75} className="r360-lijn__tekst">
                {(m ? m.lengthMeters : l.lengte * schaal).toLocaleString(locale(), { maximumFractionDigits: 2 })} m
              </text>
            )}
          </g>
        );
      })}
      {lagen?.maatvoering && <Maatvoering lijnen={alleLijnen} metingen={metingen} schaal={schaal} letter={letter} opSchaal={opSchaal}
        sx={sx} sy={sy} breedte={breedte} hoogte={hoogte} bezet={namen ? delen.map(d => naamVak(d)) : []} gekozen={gekozen} />}
      {herkend && namen && delen.map(d => (
        <g key={`label-${d.kind}-${d.number}`} transform={`translate(${sx(d.labelPoint.x)},${sy(d.labelPoint.y)})`} pointerEvents="none">
          <text textAnchor="middle" fontSize={letter} className="r360-tekening__naam">{korteNaam(d)}</text>
          <text textAnchor="middle" y={letter * 1.15} fontSize={letter * 0.8} className="r360-tekening__maat">
            {Math.round(oppervlakte(d, schaal, dakvlakken))} m²
          </text>
        </g>
      ))}
      {tp.length > 0 && (
        <g pointerEvents="none">
          {tp.length >= 3 && <path d={'M' + tp.map(p => `${sx(p.x).toFixed(2)},${sy(p.y).toFixed(2)}`).join('L') + 'Z'} className="r360-tekening__nieuw" strokeWidth={0} />}
          <path d={'M' + tp.map(p => `${sx(p.x).toFixed(2)},${sy(p.y).toFixed(2)}`).join('L')} fill="none" className="r360-lijn--gekozen" strokeWidth={letter / 4} strokeLinejoin="round" />
          {tp.map((p, i) => <circle key={i} cx={sx(p.x)} cy={sy(p.y)} r={letter / (i === tp.length - 1 ? 2.5 : 3.5)} className="r360-tekening__punt" />)}
        </g>
      )}
      {stippen.map((s, i) => (
        <g key={`stip-${i}`} transform={`translate(${sx(s.p.x)},${sy(s.p.y)})`} pointerEvents="none">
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

// Lengte bij elke lijn die lang genoeg is (zoals iOS): gemeten lijnen vet en groen met een vinkje,
// berekende lijnen met "≈" zolang er nog geen maat is ingevuld. Gemeten lijnen eerst; een maat die over
// een eerdere heen zou vallen of buiten beeld valt, laten we weg.
function Maatvoering({ lijnen: alle, metingen, schaal, letter, sx, sy, breedte, hoogte, bezet, gekozen, opSchaal }: {
  lijnen: Lijn[]; metingen: MeetLijn[]; schaal: number; letter: number; opSchaal?: boolean;
  sx: (x: number) => number; sy: (y: number) => number; breedte: number; hoogte: number; bezet: Vak[]; gekozen?: Lijn | null;
}) {
  // Met één schaal zijn na een maat alle lijnen op schaal; bij plaatselijk rekken alleen de gemeten lijnen.
  const metSchaal = opSchaal ?? metingen.some(m => alle.some(l => zelfdeLijn(l, m.start, m.end)));
  const grootte = letter * 0.78;
  const bezetVakken = [...bezet];
  const items = alle
    .filter(l => !(gekozen && zelfdeLijn(gekozen, l.start, l.end)))
    .map(l => ({ l, m: metingen.find(x => zelfdeLijn(l, x.start, x.end)) }))
    .sort((a, b) => (a.m ? 0 : 1) - (b.m ? 0 : 1));
  const uit: React.ReactNode[] = [];
  items.forEach(({ l, m }, i) => {
    const x1 = sx(l.start.x), y1 = sy(l.start.y), x2 = sx(l.end.x), y2 = sy(l.end.y);
    const len = Math.hypot(x2 - x1, y2 - y1);
    if (!m && len < letter * 1.6) return;
    const tekst = m ? `✓ ${meter1(m.lengthMeters)}` : metSchaal ? meter1(l.lengte * schaal) : `≈ ${meter1(l.lengte * schaal)}`;
    const b = tekst.length * grootte * 0.56 + grootte * 0.6, h = grootte * 1.45;
    // Past de maat niet midden op de lijn, dan schuift hij een stukje opzij (zoals iOS), zodat er geen maat wegvalt.
    const nx = -(y2 - y1) / (len || 1), ny = (x2 - x1) / (len || 1);
    const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
    const stap = Math.abs(nx) * b / 2 + Math.abs(ny) * h / 2 + grootte * 0.3;
    const vak = [0, 1, -1, 2, -2].map(k => ({ x: mx + nx * stap * k - b / 2, y: my + ny * stap * k - h / 2, b, h }))
      .find(v => v.x >= 0 && v.y >= 0 && v.x + b <= breedte && v.y + h <= hoogte && !bezetVakken.some(o => raakt(o, v, grootte * 0.15)));
    if (!vak) return;
    bezetVakken.push(vak);
    uit.push(
      <g key={i} pointerEvents="none">
        <rect x={vak.x} y={vak.y} width={b} height={h} rx={grootte * 0.3} className={m ? 'r360-maat r360-maat--gemeten' : 'r360-maat'}
          strokeWidth={m ? grootte * 0.08 : 0} />
        <text x={vak.x + b / 2} y={vak.y + h / 2} dominantBaseline="central" textAnchor="middle" fontSize={grootte}
          className={m ? 'r360-maat__tekst r360-maat__tekst--gemeten' : 'r360-maat__tekst'}>{tekst}</text>
      </g>,
    );
  });
  return <>{uit}</>;
}

// De knoppenrij boven de tekening: lagen aan en uit, zoals in de iOS-app.
export function LaagKnoppen({ lagen, onWijzig, metBag }: { lagen: Lagen; onWijzig: (l: Lagen) => void; metBag: boolean }) {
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
    </div>
  );
}
