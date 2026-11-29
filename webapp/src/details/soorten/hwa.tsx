// Hemelwaterafvoeren (iOS RoofDrain + RoofDrainDetailView)
import { Aantal, Getal, Groep, Keuze, Menu, Notitie, Rij, Schakelaar, Tekst, fmt, num, str, bool } from '../velden';
import { stukSuffix, totaalAantal, twee, type Soort } from '../soort';
import { conditie, waarnemingJNO, type Opt, naamVan, ongeldigeMaat } from './gedeeld';

const types: Opt = [['under_outlet', 'Onderuitloop'], ['city_outlet', 'Stadsuitloop'], ['side_outlet', 'Zijuitloop'],
  ['pluvia', 'Pluvia'], ['unknown', 'Onbekend'], ['other', 'Anders'], ['blank', 'Blanco / Nieuw detail']];
const standaardTypes = ['Onderuitloop', 'Stadsuitloop', 'Zijuitloop', 'Pluvia', 'Onbekend', 'Anders'];
const vormen: Opt = [['round', 'Rond'], ['rectangular', 'Rechthoekig'], ['other', 'Anders']];
const materialen = ['Lood', 'Aluminium', 'Onbekend', 'Anders'];

export function hwaType(d: Record<string, unknown>) {
  const t = str(d, 'type') || 'under_outlet';
  return t === 'other' || t === 'blank' ? str(d, 'customTypeName').trim() : naamVan(types, t);
}
export function maatSamenvatting(d: Record<string, unknown>, vorm: string, rondLabel = 'diameterMillimeters') {
  if (vorm === 'round') { const n = num(d, rondLabel); if (n != null) return `Ø ${fmt.mm(n)}`; }
  else if (vorm === 'rectangular') { const b = num(d, 'widthMillimeters'), h = num(d, 'heightMillimeters'); if (b != null && h != null) return `${fmt.mm(b)} × ${fmt.mm(h)}`; }
  return '';
}

export const hwa: Soort = {
  soort: 'rainwater_outlet', naam: 'Hemelwaterafvoeren', enkelvoud: 'Hemelwaterafvoer',
  code: n => `HWA-${twee(n)}`,
  lijstKop: 'Hemelwaterafvoeren', leeg: 'Nog geen hemelwaterafvoeren geregistreerd',
  geen: 'Geen hemelwaterafvoeren geregistreerd', toevoegen: '+ Hemelwaterafvoer toevoegen',
  nieuw: () => ({ type: 'under_outlet', customTypeName: '', shape: 'round', customShapeName: '', customMaterial: '',
    solderedInPlace: false, hasLeafGuard: 'unknown', blockedQuantity: 0, condition: 'unknown', surveyorNote: '' }),
  regel: d => {
    const vorm = str(d.data, 'shape') || 'round';
    const maat = vorm === 'other' ? str(d.data, 'customShapeName').trim() : maatSamenvatting(d.data, vorm);
    return { kop: `${d.code}   ${hwaType(d.data) || 'Type onbekend'}`, sub: [`${maat || 'Maat onbekend'}   ${d.quantity} st.`] };
  },
  samenvatting: ds => [{ tekst: totaalAantal(ds) > 0 ? `${totaalAantal(ds)} st.` : 'Geen hemelwaterafvoeren geregistreerd' }],
  suffix: stukSuffix,
  controleer: (d, aantal) => {
    if (ongeldigeMaat(d, ['diameterMillimeters', 'widthMillimeters', 'heightMillimeters', 'projectionLengthMillimeters'])) return 'Maatvoering moet groter zijn dan 0.';
    const v = num(d, 'blockedQuantity') ?? 0;
    if (Number.isNaN(v) || v < 0 || v > aantal || !Number.isInteger(v)) return `Aantal verstopte HWA's moet minimaal 0 zijn en maximaal ${aantal}.`;
    return null;
  },
  Formulier: ({ data, zet, aantal, zetAantal, code }) => {
    const type = str(data, 'type') || 'under_outlet';
    const eigenType = type === 'other' || type === 'blank';
    const vorm = str(data, 'shape') || 'round';
    return (
      <>
        <Groep titel="Algemeen">
          <Rij label="Code" waarde={code} />
          <Aantal waarde={aantal} onWijzig={n => {
            zetAantal(n);
            const v = num(data, 'blockedQuantity');
            if (v != null && v > n) zet({ blockedQuantity: n });
          }} />
          <Menu label="Type" namen={standaardTypes} naam={eigenType ? str(data, 'customTypeName') : naamVan(types, type)} eigen={eigenType}
            placeholder="Nieuw type HWA"
            onKies={(naam, eigen) => {
              const t = eigen ? 'other' : (types.find(([, l]) => l === naam)?.[0] ?? 'other');
              zet({ type: t, customTypeName: naam });
            }} />
          <Keuze label="Vorm" opties={vormen} waarde={vorm} onWijzig={w => zet({ shape: w })} />
          {vorm === 'other' && <Tekst label="Nieuwe vorm" waarde={str(data, 'customShapeName')} onWijzig={t => zet({ customShapeName: t })} />}
        </Groep>
        <Groep titel="Maatvoering">
          {vorm === 'round' && <Getal label="ø" eenheid="mm" waarde={num(data, 'diameterMillimeters')} onWijzig={n => zet({ diameterMillimeters: n })} />}
          {vorm === 'rectangular' && <>
            <Getal label="Breedte" eenheid="mm" waarde={num(data, 'widthMillimeters')} onWijzig={n => zet({ widthMillimeters: n })} />
            <Getal label="Hoogte" eenheid="mm" waarde={num(data, 'heightMillimeters')} onWijzig={n => zet({ heightMillimeters: n })} />
          </>}
          <Getal label="Steek" eenheid="mm" waarde={num(data, 'projectionLengthMillimeters')} onWijzig={n => zet({ projectionLengthMillimeters: n })} />
        </Groep>
        <Groep titel="Materiaal / aansluiting">
          <Menu label="Materiaal HWA" namen={materialen} naam={str(data, 'customMaterial')} eigen={!!str(data, 'customMaterial') && !materialen.includes(str(data, 'customMaterial'))}
            placeholder="Nieuw materiaal HWA" onKies={naam => zet({ customMaterial: naam })} />
          <Schakelaar label="In het werk solderen" aan={bool(data, 'solderedInPlace') ?? false} onWijzig={b => zet({ solderedInPlace: b })} />
          <Keuze label="Bladvanger aanwezig" opties={waarnemingJNO} waarde={str(data, 'hasLeafGuard') || 'unknown'} onWijzig={w => zet({ hasLeafGuard: w })} />
        </Groep>
        <Groep>
          <Keuze label="Conditie" opties={conditie} waarde={str(data, 'condition') || 'unknown'} onWijzig={w => zet({ condition: w })} />
          <Notitie label="Advies/opmerking opnemer" waarde={str(data, 'surveyorNote')} onWijzig={t => zet({ surveyorNote: t })} />
          <Getal label="Aantal verstopte HWA's" eenheid="st." geheel nulMag waarde={num(data, 'blockedQuantity')} onWijzig={n => zet({ blockedQuantity: n })} />
        </Groep>
      </>
    );
  },
};
