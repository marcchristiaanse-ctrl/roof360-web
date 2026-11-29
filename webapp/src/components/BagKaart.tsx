// Kaartje met de BAG-panden van het gekozen adres (blauw, aan te tikken) en de buren (grijs).
// Zelfde idee als de kaart in de iOS-app (BAGBuildingMapView): tik het juiste pand aan.
import type { BagPand, RD } from '../bag';

type Props = {
  panden: BagPand[];
  buren: BagPand[];
  gekozen: string | null;
  adresPunt?: RD | null;
  onKies: (pandId: string) => void;
};

export function BagKaart({ panden, buren, gekozen, adresPunt, onKies }: Props) {
  const punten = panden.flatMap(p => p.vlakken.flat(2));
  if (punten.length === 0) return <p className="r360-leeg">Dit pand heeft geen contour in de BAG.</p>;
  const xs = punten.map(p => p.x), ys = punten.map(p => p.y);
  const breed = Math.max(Math.max(...xs) - Math.min(...xs), 20);
  const hoog = Math.max(Math.max(...ys) - Math.min(...ys), 20);
  const marge = Math.max(breed, hoog) * 0.35;
  const minX = Math.min(...xs) - marge, maxY = Math.max(...ys) + marge;
  const w = breed + marge * 2, h = hoog + marge * 2;
  const lijn = Math.max(w, h) / 300;
  // RD: y loopt naar het noorden (omhoog), in SVG naar beneden. Daarom y omdraaien.
  const pad = (vlakken: RD[][][]) => vlakken.map(ringen => ringen.map(r =>
    'M' + r.map(p => `${(p.x - minX).toFixed(2)},${(maxY - p.y).toFixed(2)}`).join('L') + 'Z').join(' ')).join(' ');

  return (
    <svg className="r360-bagkaart" viewBox={`0 0 ${w.toFixed(2)} ${h.toFixed(2)}`} role="img" aria-label="Kaart met BAG-panden">
      <rect x={0} y={0} width={w} height={h} className="r360-bagkaart__grond" />
      {buren.map(b => (
        <path key={b.id} d={pad(b.vlakken)} className="r360-bagkaart__buur" strokeWidth={lijn} fillRule="evenodd" />
      ))}
      {panden.map(p => (
        <path key={p.id} d={pad(p.vlakken)} fillRule="evenodd" strokeWidth={lijn * (p.id === gekozen ? 3 : 1.6)}
          className={`r360-bagkaart__pand${p.id === gekozen ? ' r360-bagkaart__pand--gekozen' : ''}`}
          onClick={() => onKies(p.id)} data-pand={p.id} />
      ))}
      {adresPunt && (
        <circle cx={adresPunt.x - minX} cy={maxY - adresPunt.y} r={lijn * 5} className="r360-bagkaart__adres" strokeWidth={lijn * 1.5} />
      )}
    </svg>
  );
}
