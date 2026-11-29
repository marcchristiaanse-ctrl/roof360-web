// Noodoverlopen / spuwers (iOS RoofOverflow + RoofOverflowDetailView)
import { Aantal, Getal, Groep, Keuze, Menu, Notitie, Rij, Tekst, num, str } from '../velden';
import { stukSuffix, totaalAantal, twee, type Soort } from '../soort';
import { conditie, naamVan, ongeldigeMaat, type Opt } from './gedeeld';
import { maatSamenvatting } from './hwa';

const functies: Opt = [['emergency_overflow', 'Noodoverloop'], ['spout', 'Spuwer'], ['unknown', 'Onbekend'], ['other', 'Anders'], ['blank', 'Blanco / Nieuw detail']];
const standaard = ['Noodoverloop', 'Spuwer', 'Onbekend', 'Anders'];
const vormen: Opt = [['rectangular', 'Rechthoekig'], ['round', 'Rond'], ['other', 'Anders']];
const plaatsing: Opt = [['facade', 'Gevel'], ['roof_plane', 'Dakvlak']];
const materialen = ['Lood', 'Aluminium', 'RVS', 'Kunststof', 'Onbekend', 'Anders'];

const functieNaam = (d: Record<string, unknown>) => {
  const f = str(d, 'function') || 'emergency_overflow';
  return f === 'other' || f === 'blank' ? str(d, 'customFunctionName').trim() : naamVan(functies, f);
};

export const noodoverloop: Soort = {
  soort: 'emergency_overflow', naam: 'Noodoverlopen', enkelvoud: 'Noodoverloop / spuwer',
  code: n => `NO-${twee(n)}`, kopieer: 'Kopieer noodoverloop / spuwer',
  lijstKop: 'Noodoverlopen / spuwers', leeg: 'Nog geen noodoverlopen of spuwers geregistreerd',
  geen: 'Geen noodoverlopen of spuwers geregistreerd', toevoegen: '+ Noodoverloop / spuwer toevoegen',
  nieuw: () => ({ function: 'emergency_overflow', customFunctionName: '', shape: 'rectangular', customShapeDescription: '',
    placement: 'facade', customMaterial: '', condition: 'unknown', surveyorNote: '' }),
  regel: d => {
    const vorm = str(d.data, 'shape') || 'rectangular';
    const maat = vorm === 'other' ? str(d.data, 'customShapeDescription').trim() : maatSamenvatting(d.data, vorm);
    return { kop: `${d.code}   ${functieNaam(d.data) || 'Type onbekend'}`,
      sub: [`${maat || 'Maat onbekend'}   ${naamVan(plaatsing, str(d.data, 'placement') || 'facade')}   ${d.quantity} st.`] };
  },
  samenvatting: ds => [{ tekst: totaalAantal(ds) > 0 ? `${totaalAantal(ds)} st.` : 'Geen noodoverlopen of spuwers geregistreerd' }],
  suffix: stukSuffix,
  controleer: d => ongeldigeMaat(d, ['widthMillimeters', 'heightMillimeters', 'diameterMillimeters',
    'lowerEdgeHeightAboveWaterLevelMillimeters', 'projectionLengthMillimeters']) ? 'Maatvoering moet groter zijn dan 0.' : null,
  Formulier: ({ data, zet, aantal, zetAantal, code }) => {
    const f = str(data, 'function') || 'emergency_overflow';
    const eigen = f === 'other' || f === 'blank';
    const vorm = str(data, 'shape') || 'rectangular';
    return (
      <>
        <Groep titel="Algemeen">
          <Rij label="Code" waarde={code} />
          <Aantal waarde={aantal} onWijzig={zetAantal} />
          <Menu label="Type" namen={standaard} naam={eigen ? str(data, 'customFunctionName') : naamVan(functies, f)} eigen={eigen}
            placeholder="Nieuw type noodoverloop / spuwer"
            onKies={(naam, e) => zet({ function: e ? 'other' : (functies.find(([, l]) => l === naam)?.[0] ?? 'other'), customFunctionName: naam })} />
          <Keuze label="Vorm" opties={vormen} waarde={vorm} onWijzig={w => zet({ shape: w })} />
          <Keuze label="Plaatsing" opties={plaatsing} waarde={str(data, 'placement') || 'facade'} onWijzig={w => zet({ placement: w })} />
        </Groep>
        <Groep titel="Maatvoering">
          {vorm === 'rectangular' ? <>
            <Getal label="Breedte" eenheid="mm" waarde={num(data, 'widthMillimeters')} onWijzig={n => zet({ widthMillimeters: n })} />
            <Getal label="Hoogte" eenheid="mm" waarde={num(data, 'heightMillimeters')} onWijzig={n => zet({ heightMillimeters: n })} />
          </> : vorm === 'round'
            ? <Getal label="ø" eenheid="mm" waarde={num(data, 'diameterMillimeters')} onWijzig={n => zet({ diameterMillimeters: n })} />
            : <Tekst label="Maatvoering / omschrijving" waarde={str(data, 'customShapeDescription')} onWijzig={t => zet({ customShapeDescription: t })} />}
          <Getal label="Hoogte onderzijde noodoverloop vanaf watervoerend niveau (mm)" eenheid=""
            waarde={num(data, 'lowerEdgeHeightAboveWaterLevelMillimeters')} onWijzig={n => zet({ lowerEdgeHeightAboveWaterLevelMillimeters: n })} />
          <Getal label="Steek" eenheid="mm" waarde={num(data, 'projectionLengthMillimeters')} onWijzig={n => zet({ projectionLengthMillimeters: n })} />
        </Groep>
        <Groep titel="Materiaal">
          <Menu label="Materiaal" namen={materialen} naam={str(data, 'customMaterial')} eigen={!!str(data, 'customMaterial') && !materialen.includes(str(data, 'customMaterial'))}
            placeholder="Nieuw materiaal" onKies={naam => zet({ customMaterial: naam })} />
        </Groep>
        <Groep titel="Conditie">
          <Keuze label="Conditie" opties={conditie} waarde={str(data, 'condition') || 'unknown'} onWijzig={w => zet({ condition: w })} />
          <Notitie label="Advies/opmerking opnemer" waarde={str(data, 'surveyorNote')} onWijzig={t => zet({ surveyorNote: t })} />
        </Groep>
      </>
    );
  },
};
