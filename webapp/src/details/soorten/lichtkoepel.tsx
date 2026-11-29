// Lichtkoepels (iOS RoofLightDome + RoofLightDomeDetailView)
import { Aantal, Getal, Groep, Keuze, Lengte, Menu, Notitie, Rij, Segment, Tekst, Uitleg, fmt, num, str, bool, pos } from '../velden';
import { stukSuffix, totaalAantal, twee, type Soort } from '../soort';
import { conditie, naamVan, ongeldigeMaat, waarnemingJNO, type Opt } from './gedeeld';
import type { Data } from '../opslag';

const types: Opt = [['fixed', 'Vast'], ['ventilating', 'Ventilerend'], ['rwa', 'RWA'], ['other', 'Anders / Nieuw'], ['blank', 'Blanco / Nieuw detail']];
const standaardTypes = ['Vast', 'Ventilerend', 'RWA', 'Blanco / Nieuw detail'];
const vormen: Opt = [['square', 'Vierkant'], ['rectangular', 'Rechthoekig'], ['round', 'Rond'], ['other', 'Anders']];
const uitvoeringen: Opt = [['single_wall', 'Enkelwandig'], ['double_wall', 'Dubbelwandig'], ['triple_wall', 'Driewandig'],
  ['four_wall', 'Vierwandig'], ['other', 'Anders / Nieuw'], ['unknown', 'Onbekend']];
const standaardUitvoering = ['Enkelwandig', 'Dubbelwandig', 'Driewandig', 'Vierwandig', 'Onbekend'];
const basis: Opt = [['daylight_opening', 'Dagmaat'], ['dome', 'Koepelmaat']];
const opstandMat = ['Hout', 'Polyester', 'Staal'];
const koepelMat = ['Acrylaat', 'Polycarbonaat'];
const ANDERS = 'Anders / Nieuw';

const typeNaam = (d: Data) => {
  const t = str(d, 'type') || 'fixed';
  return t === 'other' || t === 'blank' ? str(d, 'customTypeName').trim() : naamVan(types, t);
};
// Footprint per stuk in m² (iOS footprintPerUnitSquareMeters)
export function koepelFootprint(d: Data): { m2: number; bron: string } | null {
  const ol = num(d, 'upstandLengthMillimeters'), ob = num(d, 'upstandWidthMillimeters');
  if (pos(ol) && pos(ob)) return { m2: (ol! / 1000) * (ob! / 1000), bron: 'Opstandmaatvoering' };
  const vorm = str(d, 'shape') || 'square';
  const l = num(d, 'lengthMillimeters'), b = num(d, 'widthMillimeters'), dia = num(d, 'diameterMillimeters');
  if ((vorm === 'square' || vorm === 'rectangular') && pos(l) && pos(b)) return { m2: (l! / 1000) * (b! / 1000), bron: 'Algemene maatvoering' };
  if (vorm === 'round' && pos(dia)) { const r = dia! / 2000; return { m2: Math.PI * r * r, bron: 'Algemene maatvoering' }; }
  return null;
}
const relevanteMaat = (d: Data) => {
  const vorm = str(d, 'shape') || 'square';
  const l = pos(num(d, 'lengthMillimeters')), b = pos(num(d, 'widthMillimeters')), dia = pos(num(d, 'diameterMillimeters'));
  return vorm === 'round' ? dia : vorm === 'other' ? l || b || dia : l || b;
};
const r2 = (n: number) => Math.round(n * 100) / 100;

export const lichtkoepel: Soort = {
  soort: 'light_dome', naam: 'Lichtkoepels', enkelvoud: 'Lichtkoepel',
  code: n => `LK-${twee(n)}`,
  lijstKop: 'Lichtkoepels', leeg: 'Nog geen lichtkoepels geregistreerd', geen: 'Geen lichtkoepels geregistreerd',
  toevoegen: '+ Lichtkoepel toevoegen',
  nieuw: () => ({ type: 'fixed', customTypeName: '', shape: 'square', customShapeName: '', measurementBasis: null,
    customUpstandMaterial: '', customDomeMaterial: '', execution: 'unknown', customExecution: '',
    hasCracksOrDamage: 'unknown', hasLeakageTraces: 'unknown', hasPollution: 'unknown', condition: 'unknown',
    surveyorNote: '', deductFromGrossArea: true }),
  regel: d => {
    const vorm = str(d.data, 'shape') || 'square';
    const l = num(d.data, 'lengthMillimeters'), b = num(d.data, 'widthMillimeters'), dia = num(d.data, 'diameterMillimeters');
    const maat = vorm === 'round' ? (dia != null ? `Ø ${fmt.mm(dia)}` : '') : l != null && b != null ? `${fmt.mm(l)} × ${fmt.mm(b)}` : '';
    return { kop: `${d.code}   ${typeNaam(d.data) || 'Type onbekend'}`, sub: [`${maat || 'Maat onbekend'}   ${d.quantity} st.`] };
  },
  samenvatting: ds => [{ tekst: totaalAantal(ds) > 0 ? `${totaalAantal(ds)} st.` : 'Geen lichtkoepels geregistreerd' }],
  suffix: stukSuffix,
  gereed: ds => ds.some(d => relevanteMaat(d.data) && !str(d.data, 'measurementBasis'))
    ? 'Kies Dagmaat of Koepelmaat voordat je Lichtkoepels Gereed meldt.' : null,
  controleer: d => ongeldigeMaat(d, ['lengthMillimeters', 'widthMillimeters', 'diameterMillimeters', 'upstandLengthMillimeters',
    'upstandWidthMillimeters', 'developedRoofingMeasureMillimeters']) ? 'Maatvoering moet groter zijn dan 0.' : null,
  Formulier: ({ data, zet, aantal, zetAantal, code }) => {
    const t = str(data, 'type') || 'fixed';
    const eigenType = t === 'other' || t === 'blank';
    const vorm = str(data, 'shape') || 'square';
    const u = str(data, 'execution') || 'unknown';
    const eigenU = u === 'other';
    const fp = koepelFootprint(data);
    const aftrek = bool(data, 'deductFromGrossArea') ?? true;
    const matMenu = (label: string, veld: string, namen: string[], ph: string) => (
      <Menu label={label} namen={namen} anders={ANDERS} naam={str(data, veld)} eigen={!!str(data, veld) && !namen.includes(str(data, veld))}
        placeholder={ph} onKies={naam => zet({ [veld]: naam })} />
    );
    return (
      <>
        <Groep titel="Algemeen">
          <Rij label="Code" waarde={code} />
          <Aantal waarde={aantal} onWijzig={zetAantal} />
          <Menu label="Type lichtkoepel" namen={standaardTypes} anders={ANDERS} eigen={eigenType && t === 'other'}
            naam={t === 'other' ? str(data, 'customTypeName') : naamVan(types, t)} placeholder="Nieuw type lichtkoepel"
            onKies={(naam, e) => zet({ type: e ? 'other' : (types.find(([, l]) => l === naam)?.[0] ?? 'other'), customTypeName: naam })} />
          <Keuze label="Vorm" opties={vormen} waarde={vorm} onWijzig={w => zet({ shape: w })} />
          {vorm === 'other' && <Tekst label="Nieuwe vorm" waarde={str(data, 'customShapeName')} onWijzig={x => zet({ customShapeName: x })} />}
        </Groep>
        <Groep titel="Maatvoering">
          <Segment opties={basis} waarde={str(data, 'measurementBasis') || null} onWijzig={w => zet({ measurementBasis: w })} />
          {vorm === 'round'
            ? <Getal label="Diameter" eenheid="mm" waarde={num(data, 'diameterMillimeters')} onWijzig={n => zet({ diameterMillimeters: n })} />
            : <>
              <Lengte label="Lengte" basis="mm" waarde={num(data, 'lengthMillimeters')} onWijzig={n => zet({ lengthMillimeters: n })} />
              <Lengte label="Breedte" basis="mm" waarde={num(data, 'widthMillimeters')} onWijzig={n => zet({ widthMillimeters: n })} />
            </>}
        </Groep>
        <Groep titel="Opstand">
          <Lengte label="Lengte opstand" basis="mm" waarde={num(data, 'upstandLengthMillimeters')} onWijzig={n => zet({ upstandLengthMillimeters: n })} />
          <Lengte label="Breedte opstand" basis="mm" waarde={num(data, 'upstandWidthMillimeters')} onWijzig={n => zet({ upstandWidthMillimeters: n })} />
          <Lengte label="Ontwikkelde maat dakbedekking" basis="mm" waarde={num(data, 'developedRoofingMeasureMillimeters')} onWijzig={n => zet({ developedRoofingMeasureMillimeters: n })} />
        </Groep>
        <Groep titel="Materiaal / uitvoering">
          {matMenu('Materiaal opstand', 'customUpstandMaterial', opstandMat, 'Nieuw materiaal opstand')}
          {matMenu('Materiaal lichtkoepel', 'customDomeMaterial', koepelMat, 'Nieuw materiaal lichtkoepel')}
          <Menu label="Uitvoering" namen={standaardUitvoering} anders={ANDERS} eigen={eigenU}
            naam={eigenU ? str(data, 'customExecution') : naamVan(uitvoeringen, u)} placeholder="Nieuwe uitvoering"
            onKies={(naam, e) => zet({ execution: e ? 'other' : (uitvoeringen.find(([, l]) => l === naam)?.[0] ?? 'other'), customExecution: naam })} />
        </Groep>
        <Groep titel="Bruto/netto">
          <Segment label="Aftrekken van bruto dakoppervlak" opties={[['ja', 'Ja'], ['nee', 'Nee']]} waarde={aftrek ? 'ja' : 'nee'}
            onWijzig={w => zet({ deductFromGrossArea: w === 'ja' })} />
          {fp ? <>
            <Rij label="Footprint per stuk" waarde={fmt.m2(r2(fp.m2))} />
            <Rij label="Aantal" waarde={String(aantal)} />
            <Rij label="Totale aftrek" waarde={fmt.m2(r2(aftrek ? fp.m2 * aantal : 0))} />
            <Rij label="Footprintbron" waarde={fp.bron} />
          </> : <Uitleg waarschuwing>Aftrekoppervlak nog niet berekenbaar</Uitleg>}
        </Groep>
        <Groep titel="Conditie en opmerking">
          <Keuze label="Scheuren / beschadiging" opties={waarnemingJNO} waarde={str(data, 'hasCracksOrDamage') || 'unknown'} onWijzig={w => zet({ hasCracksOrDamage: w })} />
          <Keuze label="Lekkagesporen" opties={waarnemingJNO} waarde={str(data, 'hasLeakageTraces') || 'unknown'} onWijzig={w => zet({ hasLeakageTraces: w })} />
          <Keuze label="Vervuiling" opties={waarnemingJNO} waarde={str(data, 'hasPollution') || 'unknown'} onWijzig={w => zet({ hasPollution: w })} />
          <Keuze label="Conditie" opties={conditie} waarde={str(data, 'condition') || 'unknown'} onWijzig={w => zet({ condition: w })} />
          <Notitie label="Advies/opmerking opnemer" waarde={str(data, 'surveyorNote')} onWijzig={x => zet({ surveyorNote: x })} />
        </Groep>
      </>
    );
  },
};
