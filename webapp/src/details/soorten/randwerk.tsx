// Randwerk onder lood (RL-) en Randwerk gevel (RG-) (iOS RoofLeadEdgeDetail / RoofFacadeEdgeDetail)
import { Groep, JaNee, Keuze, Lengte, Notitie, Rij, Schakelaar, Tekst, Uitleg, bool, fmt, num, str } from '../velden';
import { twee, type Soort } from '../soort';
import { conditie, naamVan, ongeldigeMaat, waarnemingJNO, type Opt } from './gedeeld';
import type { Data, Detail } from '../opslag';

const ondergronden: Opt = [['stone', 'Steen'], ['concrete', 'Beton'], ['wood', 'Hout'], ['steel', 'Staal'], ['other', 'Anders']];
const ondergrondNaam = (d: Data) => str(d, 'substrate') === 'other' ? str(d, 'customSubstrate').trim() : naamVan(ondergronden, str(d, 'substrate'));
const hoofdTekst = (d: Data) => [ondergrondNaam(d), num(d, 'lengthMeters') != null ? fmt.m1(num(d, 'lengthMeters')!) : ''].filter(Boolean).join(' · ');
const lengteSuffix = (ds: Detail[]) => {
  if (ds.length === 0) return '';
  const l = ds.reduce((s, d) => s + (num(d.data, 'lengthMeters') ?? 0), 0);
  return l > 0 ? ` · ${ds.length} · ${fmt.m1(l)}` : ` · ${ds.length}`;
};
const mm = (d: Data, k: string, label: string) => num(d, k) != null ? `${label} ${fmt.mm(num(d, k)!)}` : '';
const fout = (d: Data) => ongeldigeMaat(d, ['lengthMeters', 'developedEdgeMeasureMillimeters', 'developedLeadMeasureMillimeters', 'upstandHeightMillimeters'])
  ? 'Waarde moet groter zijn dan 0.' : null;

function Ondergrond({ data, zet }: { data: Data; zet: (w: Data) => void }) {
  return (
    <Groep titel="Ondergrond">
      <Keuze label="Ondergrond" opties={ondergronden} kies="Kies" waarde={str(data, 'substrate') || null} onWijzig={w => zet({ substrate: w })} />
      {str(data, 'substrate') === 'other' && <Tekst boven={false} label="Afwijkende ondergrond" waarde={str(data, 'customSubstrate')} onWijzig={x => zet({ customSubstrate: x })} />}
    </Groep>
  );
}
function Slot({ data, zet }: { data: Data; zet: (w: Data) => void }) {
  return (
    <>
      <Groep titel="Brandgevaar aanwezig">
        <JaNee label="Brandgevaar aanwezig" waarde={bool(data, 'fireRisk')} onWijzig={b => zet({ fireRisk: b })} />
      </Groep>
      <Groep titel="Conditie">
        <Keuze label="Conditie" opties={conditie} waarde={str(data, 'condition') || 'unknown'} onWijzig={w => zet({ condition: w })} />
      </Groep>
      <Groep titel="Advies / opmerking">
        <Notitie label="Advies / opmerking" waarde={str(data, 'adviceNotes')} onWijzig={x => zet({ adviceNotes: x })} />
      </Groep>
    </>
  );
}
// Bij opslaan: verborgen velden leeg maken (iOS saveValues)
const opschonenLood = (d: Data): Data => ({
  ...d, customSubstrate: str(d, 'substrate') === 'other' ? str(d, 'customSubstrate') : '',
  clampingStripType: d.hasClampingStrip === true ? str(d, 'clampingStripType') : '',
});

export const randwerkLood: Soort = {
  soort: 'flashing_under_lead', naam: 'Randwerk onder lood', enkelvoud: 'Randwerk onder lood', code: n => `RL-${twee(n)}`,
  lijstKop: 'Randwerk onder lood', leeg: 'Nog geen randwerk onder lood geregistreerd', geen: 'Geen randwerk onder lood geregistreerd',
  toevoegen: '+ Randwerk onder lood toevoegen', heeftAantal: false,
  verwijderTekst: c => `Alleen ${c} wordt verwijderd. Foto's van dit randwerk onder lood worden niet gekopieerd.`,
  nieuw: () => ({ substrate: null, customSubstrate: '', hasClampingStrip: null, clampingStripType: '', leadCracks: 'unknown', fireRisk: null, condition: 'unknown', adviceNotes: '' }),
  regel: d => ({
    kop: d.code,
    sub: [hoofdTekst(d.data), [mm(d.data, 'developedEdgeMeasureMillimeters', 'Randwerk'), mm(d.data, 'developedLeadMeasureMillimeters', 'Lood')].filter(Boolean).join(' · ')].filter(Boolean),
  }),
  suffix: lengteSuffix,
  nvtKan: ds => ds.length === 0,
  controleer: d => fout(d),
  Formulier: ({ data, zet, code }) => {
    const knel = data.hasClampingStrip === true;
    const z = (w: Data) => zet(opschonenLood({ ...data, ...w }));
    return (
      <>
        <Groep titel="Algemeen">
          <Rij label="Code" waarde={code} />
          <Lengte label="Lengte" basis="m" standaard="m" waarde={num(data, 'lengthMeters')} onWijzig={n => zet({ lengthMeters: n })} />
        </Groep>
        <Ondergrond data={data} zet={z} />
        <Groep titel="Maten">
          <Lengte label="Ontwikkelde maat randwerk" basis="mm" waarde={num(data, 'developedEdgeMeasureMillimeters')} onWijzig={n => zet({ developedEdgeMeasureMillimeters: n })} />
          <Lengte label="Ontwikkelde maat lood" basis="mm" waarde={num(data, 'developedLeadMeasureMillimeters')} onWijzig={n => zet({ developedLeadMeasureMillimeters: n })} />
        </Groep>
        <Groep titel="Knelstrip">
          <Schakelaar label="Knelstrip aanwezig" aan={knel} onWijzig={b => z({ hasClampingStrip: b })} />
          {knel && <Tekst boven={false} label="Type knelstrip" waarde={str(data, 'clampingStripType')} onWijzig={x => zet({ clampingStripType: x })} />}
        </Groep>
        <Groep titel="Scheuren in het lood">
          <Keuze label="Scheuren in het lood" opties={waarnemingJNO} waarde={str(data, 'leadCracks') || 'unknown'} onWijzig={w => zet({ leadCracks: w })} />
        </Groep>
        <Slot data={data} zet={zet} />
      </>
    );
  },
};

export const randwerkGevel: Soort = {
  soort: 'facade_edge_work', naam: 'Randwerk gevel', enkelvoud: 'Randwerk gevel', code: n => `RG-${twee(n)}`,
  lijstKop: 'Randwerk gevel', leeg: 'Nog geen randwerk gevel geregistreerd', geen: 'Geen randwerk gevel geregistreerd',
  toevoegen: '+ Randwerk gevel toevoegen', heeftAantal: false,
  verwijderTekst: c => `Alleen ${c} wordt verwijderd. Foto's van dit randwerk gevel worden niet gekopieerd.`,
  nieuw: () => ({ substrate: null, customSubstrate: '', leadPresent: null, leadCracked: null, preserveLead: null, facadePartsDemolitionRequired: null, fireRisk: null, condition: 'unknown', adviceNotes: '' }),
  regel: d => ({ kop: d.code, sub: [hoofdTekst(d.data), mm(d.data, 'upstandHeightMillimeters', 'Hoogte opstand')].filter(Boolean) }),
  suffix: lengteSuffix,
  nvtKan: ds => ds.length === 0,
  // iOS roofFacadeEdgeDemolitionPhotoRequired: geen lood + demontage nodig = minimaal één foto
  gereed: (ds, o) => ds.some(d => d.data.leadPresent === false && d.data.facadePartsDemolitionRequired === true && !(o.fotos[d.id] > 0))
    ? 'Voeg minimaal één foto toe waarop de montage van de geveldelen zichtbaar is voordat je Randwerk gevel Gereed meldt.' : null,
  controleer: d => fout(d),
  Formulier: ({ data, zet, code }) => {
    const lood = bool(data, 'leadPresent');
    // iOS normalizeLeadDependentState: wat bij het andere antwoord hoort, wordt leeg gemaakt
    const zetLood = (b: boolean) => zet(b ? { leadPresent: true, facadePartsDemolitionRequired: null } : { leadPresent: false, leadCracked: null, preserveLead: null });
    return (
      <>
        <Groep titel="Algemeen">
          <Rij label="Code" waarde={code} />
          <Lengte label="Lengte" basis="m" standaard="m" waarde={num(data, 'lengthMeters')} onWijzig={n => zet({ lengthMeters: n })} />
          <Lengte label="Hoogte opstand" basis="mm" waarde={num(data, 'upstandHeightMillimeters')} onWijzig={n => zet({ upstandHeightMillimeters: n })} />
        </Groep>
        <Ondergrond data={data} zet={w => zet({ ...w, ...(w.substrate && w.substrate !== 'other' ? { customSubstrate: '' } : {}) })} />
        <Groep titel="Lood aanwezig ter hoogte van geveldelen">
          <JaNee label="Lood aanwezig ter hoogte van geveldelen" waarde={lood} onWijzig={zetLood} />
        </Groep>
        {lood === true && (
          <Groep titel="Lood">
            <JaNee label="Lood gescheurd" waarde={bool(data, 'leadCracked')} onWijzig={b => zet({ leadCracked: b })} />
            <JaNee label="Lood conserveren" waarde={bool(data, 'preserveLead')} onWijzig={b => zet({ preserveLead: b })} />
          </Groep>
        )}
        {lood === false && (
          <Groep titel="Geveldelen – demontage noodzakelijk">
            <JaNee label="Geveldelen – demontage noodzakelijk" waarde={bool(data, 'facadePartsDemolitionRequired')} onWijzig={b => zet({ facadePartsDemolitionRequired: b })} />
            {data.facadePartsDemolitionRequired === true && <Uitleg waarschuwing>Foto montage geveldelen verplicht voor Gereed</Uitleg>}
          </Groep>
        )}
        <Slot data={data} zet={zet} />
      </>
    );
  },
};
