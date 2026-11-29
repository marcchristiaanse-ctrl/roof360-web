// Gootbanen en Dilatatie (iOS RoofGutter / RoofExpansionJoint): ontwikkelde maat uit drie deelmaten
// (aantikken in de doorsnede) of één totale maat, plus de lengte.
import { useState } from 'react';
import { IonItem, IonLabel } from '@ionic/react';
import { Aantal, Getal, Groep, Notitie, Rij, Segment, Uitleg, alsTekst, fmt, num, str, pos } from '../velden';
import { twee, totaalAantal, type FormProps, type Soort } from '../soort';
import { ongeldigeMaat } from './gedeeld';
import type { Data, Detail } from '../opslag';

type Deel = 'leftSideMeasureMillimeters' | 'bottomMeasureMillimeters' | 'rightSideMeasureMillimeters';
const DELEN: Deel[] = ['leftSideMeasureMillimeters', 'bottomMeasureMillimeters', 'rightSideMeasureMillimeters'];
const methode = (d: Data) => str(d, 'inputMethod') || 'three_part_measures';
const ontwikkeld = (d: Data) => {
  if (methode(d) === 'total_measure') return num(d, 'totalDevelopedMeasureMillimeters');
  const w = DELEN.map(k => num(d, k));
  return w.every(pos) ? (w as number[]).reduce((a, b) => a + b, 0) : null;
};
const doorsnedeTekst = (d: Data) => methode(d) !== 'three_part_measures' ? ''
  : DELEN.map(k => { const n = num(d, k); return n != null && !Number.isNaN(n) ? fmt.mm(n) : '-'; }).join(' + ');
const maatTekst = (d: Data) => [num(d, 'lengthMeters'), ontwikkeld(d)].map((n, i) => n == null || Number.isNaN(n) ? null : i === 0 ? fmt.m1(n) : fmt.mm(n)).filter(Boolean).join(' · ');

// Doorsnede met drie aantikbare delen (iOS RoofGutterCrossSectionView); omgekeerd voor dilatatie.
function Doorsnede({ actief, onKies, waarden, omgekeerd }: { actief: number; onKies: (i: number) => void; waarden: string[]; omgekeerd?: boolean }) {
  const B = 300, H = 140;
  const y1 = omgekeerd ? 0.82 : 0.18, y2 = omgekeerd ? 0.28 : 0.72;
  const p = [[0.18, y1], [0.36, y2], [0.64, y2], [0.82, y1]].map(([x, y]) => [x * B, y * H]);
  return (
    <svg viewBox={`0 0 ${B} ${H}`} className="r360-doorsnede" role="img" aria-label="Doorsnede">
      {[0, 1, 2].map(i => {
        const [a, b] = [p[i], p[i + 1]]; const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
        return (
          <g key={i} onClick={() => onKies(i)} style={{ cursor: 'pointer' }}>
            <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke="transparent" strokeWidth={28} />
            <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} className={actief === i ? 'r360-doorsnede__actief' : 'r360-doorsnede__lijn'} strokeWidth={actief === i ? 5 : 3} strokeLinecap="round" />
            <circle cx={mx} cy={my} r={11} className={actief === i ? 'r360-doorsnede__nr--actief' : 'r360-doorsnede__nr'} />
            <text x={mx} y={my + 4} textAnchor="middle" fontSize={12} fontWeight={700} fill="#fff">{i + 1}</text>
            {waarden[i] && <text x={mx} y={my + 26} textAnchor="middle" fontSize={11} fill="#0A1A2E">{waarden[i]}</text>}
          </g>
        );
      })}
    </svg>
  );
}

function maakFormulier(dilatatie: boolean) {
  const namen = ['Linker schuine zijde', dilatatie ? 'Bovenzijde' : 'Bodem', 'Rechter schuine zijde'];
  return function Formulier({ data, zet, aantal, zetAantal, code, omgeving }: FormProps) {
    const [actief, setActief] = useState(0);
    const m = methode(data);
    const o = ontwikkeld(data);
    return (
      <>
        <Groep titel="Algemeen">
          <Rij label="Code" waarde={code} />
          {dilatatie && <Aantal waarde={aantal} onWijzig={zetAantal} />}
          <Segment opties={[['three_part_measures', 'Drie deelmaten'], ['total_measure', 'Totale maat invoeren']]} waarde={m} onWijzig={w => zet({ inputMethod: w })} />
        </Groep>
        <Groep titel="Ontwikkelde maat">
          {m === 'three_part_measures' ? <>
            <IonItem><Doorsnede actief={actief} onKies={setActief} omgekeerd={dilatatie}
              waarden={DELEN.map(k => { const n = num(data, k); return n != null && !Number.isNaN(n) ? alsTekst(n) : ''; })} /></IonItem>
            <Getal key={actief} label={namen[actief]} eenheid="mm" waarde={num(data, DELEN[actief])} onWijzig={n => zet({ [DELEN[actief]]: n })} />
            {o != null && <Rij label="Ontwikkelde maat" waarde={fmt.mm(o)} />}
          </> : <Getal label="Ontwikkelde maat" eenheid="mm" waarde={num(data, 'totalDevelopedMeasureMillimeters')} onWijzig={n => zet({ totalDevelopedMeasureMillimeters: n })} />}
        </Groep>
        <Groep titel="Lengte">
          <Getal label="Lengte" eenheid="m¹" waarde={num(data, 'lengthMeters')} onWijzig={n => zet({ lengthMeters: n })} />
          {omgeving.omtrek != null ? (
            <IonItem button detail={false} onClick={() => zet({ lengthMeters: Math.round(omgeving.omtrek! * 100) / 100 })}>
              <IonLabel><span className="r360-link">Gehele dakrand overnemen</span><p>{omgeving.dakvlak.code} · {fmt.m1(omgeving.omtrek)}</p></IonLabel>
            </IonItem>
          ) : <Uitleg>{omgeving.dakvlak.contour_status !== 'closed'
            ? 'Overnemen kan pas bij een geldige gesloten dakcontour. Handmatig invullen blijft mogelijk.'
            : 'Geen geldige dakrandlengte beschikbaar. Handmatig invullen blijft mogelijk.'}</Uitleg>}
        </Groep>
        <Groep titel="Advies/opmerking opnemer">
          <Notitie label="Advies/opmerking opnemer" waarde={str(data, 'surveyorNote')} onWijzig={x => zet({ surveyorNote: x })} />
        </Groep>
      </>
    );
  };
}

const regel = (d: Detail, metAantal: boolean) => ({
  kop: d.code, sub: [...(metAantal ? [`${d.quantity} st.`] : []), maatTekst(d.data), doorsnedeTekst(d.data)].filter(Boolean),
});
const controleer = (d: Data) => ongeldigeMaat(d, [...DELEN, 'totalDevelopedMeasureMillimeters', 'lengthMeters']) ? 'Waarde moet groter zijn dan 0.' : null;
const kopie = (d: Data) => ({ ...d, lengthMeters: null, surveyorNote: '' });
const nieuw = () => ({ inputMethod: 'three_part_measures', surveyorNote: '' });

export const goot: Soort = {
  soort: 'gutter', naam: 'Gootbanen', enkelvoud: 'Gootbaan', heeftAantal: false, code: n => `GB-${twee(n)}`,
  lijstKop: 'Gootbanen', leeg: 'Nog geen gootbanen geregistreerd', geen: '', toevoegen: '+ Gootbaan toevoegen',
  verwijderTekst: c => `Alleen ${c} wordt verwijderd. Foto's van deze gootbaan worden niet gekopieerd.`,
  notitie: true, nieuw, kopie, controleer, regel: d => regel(d, false),
  suffix: ds => ds.length > 0 ? ` · ${ds.length} st.` : '',
  nvtKan: ds => ds.length === 0,
  Formulier: maakFormulier(false),
};
export const dilatatie: Soort = {
  soort: 'expansion_joint', naam: 'Dilatatie', enkelvoud: 'Dilatatie', code: n => `DL-${twee(n)}`,
  lijstKop: 'Dilatatie', leeg: 'Nog geen dilataties geregistreerd', geen: '', toevoegen: '+ Dilatatie toevoegen',
  verwijderTekst: c => `Alleen ${c} wordt verwijderd. Foto's van deze dilatatie worden niet gekopieerd.`,
  notitie: true, nieuw, kopie, controleer, regel: d => regel(d, true),
  suffix: ds => totaalAantal(ds) > 0 ? ` · ${totaalAantal(ds)} st.` : '',
  nvtKan: ds => ds.length === 0,
  Formulier: maakFormulier(true),
};
