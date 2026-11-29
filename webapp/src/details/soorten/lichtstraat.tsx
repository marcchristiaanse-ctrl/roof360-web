// Lichtstraten (iOS RoofLightStrip + RoofLightStripView), code LS-NN
import { Getal, Groep, JaNee, Keuze, Lengte, Notitie, Rij, Schakelaar, Tekst, bool, fmt, num, str } from '../velden';
import { twee, type Soort } from '../soort';
import { conditie, naamVan, ongeldigeMaat, type Opt } from './gedeeld';
import type { Data } from '../opslag';

const materialen: Opt = [['polycarbonate', 'Polycarbonaat'], ['polyester', 'Polyester'], ['glass', 'Glas'], ['other', 'Anders']];
const alleMaterialen: Opt = [...materialen, ['acrylic_pmma', 'Acrylaat (PMMA)']];
const afwerkingen: Opt = [['lead', 'Lood op opstand lichtstraat'], ['other', 'Anders op opstand lichtstraat']];
const schades: Opt = [['holes', 'Gaten'], ['cracks', 'Scheuren']];
const vervangingen: Opt = [['damaged_plates', 'Beschadigde platen vervangen'], ['full_strip', 'Gehele lichtstraat vervangen']];

const materiaalNaam = (d: Data) => str(d, 'material') === 'other' ? str(d, 'customMaterial').trim() : naamVan(alleMaterialen, str(d, 'material'));
const lijst = (d: Data) => Array.isArray(d.damageTypes) ? (d.damageTypes as string[]) : [];

export const lichtstraat: Soort = {
  soort: 'roof_light', naam: 'Lichtstraten', enkelvoud: 'Lichtstraat', code: n => `LS-${twee(n)}`,
  lijstKop: 'Lichtstraten', leeg: 'Nog geen lichtstraten geregistreerd', geen: 'Geen lichtstraten geregistreerd',
  toevoegen: '+ Lichtstraat toevoegen', heeftAantal: false,
  verwijderTekst: c => `Alleen ${c} wordt verwijderd. Foto's van deze lichtstraat worden niet gekopieerd.`,
  nieuw: () => ({ material: null, customMaterial: '', connectionStripMaterial: null, customConnectionStripMaterial: '', damagePresent: null, damageTypes: [], damagedPlateCount: null, replacement: null, condition: 'unknown', adviceNotes: '' }),
  // iOS copyTechnicalValues: "Geen" afwerking wordt niet meegekopieerd
  kopie: d => ({ ...d, connectionStripMaterial: str(d, 'connectionStripMaterial') === 'none' ? null : d.connectionStripMaterial ?? null }),
  regel: d => {
    const maat = [num(d.data, 'lengthMeters') != null ? fmt.m1(num(d.data, 'lengthMeters')!) : '', num(d.data, 'widthMillimeters') != null ? fmt.mm(num(d.data, 'widthMillimeters')!) : ''].filter(Boolean).join(' × ');
    const n = num(d.data, 'damagedPlateCount');
    const extra = [materiaalNaam(d.data), d.data.damagePresent === true && n != null ? `${n} beschadigde platen` : ''].filter(Boolean).join(' · ');
    return { kop: d.code, sub: [maat, extra].filter(Boolean) };
  },
  suffix: ds => {
    if (ds.length === 0) return '';
    const l = ds.reduce((s, d) => s + (num(d.data, 'lengthMeters') ?? 0), 0);
    return l > 0 ? ` · ${ds.length} · ${fmt.m1(l)}` : ` · ${ds.length}`;
  },
  nvtKan: ds => ds.length === 0,
  // iOS validateRoofLightStripsCanComplete
  gereed: ds => {
    for (const d of ds) {
      const a = str(d.data, 'connectionStripMaterial');
      if (a !== 'lead' && a !== 'other') continue;
      if (a === 'other' && !str(d.data, 'customConnectionStripMaterial').trim()) return 'Vul in wat de andere afwerking op de opstand van de lichtstraat is.';
      const m = num(d.data, 'connectionStripDevelopedMeasureMillimeters');
      if (!(m != null && isFinite(m) && m > 0)) return 'Vul een ontwikkelde maat groter dan 0 mm in voor de afwerking op de opstand van de lichtstraat voordat je Lichtstraten Gereed meldt.';
    }
    return null;
  },
  controleer: d => {
    if (ongeldigeMaat(d, ['lengthMeters', 'widthMillimeters', 'developedUpstandMeasureMillimeters', 'developedCurveMeasureMillimeters', 'connectionStripDevelopedMeasureMillimeters', 'damagedPlateCount']))
      return 'Waarde moet groter zijn dan 0.';
    if (str(d, 'material') === 'other' && !str(d, 'customMaterial').trim()) return 'Vul het afwijkende materiaal van de lichtstraat in.';
    return null;
  },
  Formulier: ({ data, zet, code }) => {
    const mat = str(data, 'material');
    const afw = str(data, 'connectionStripMaterial');
    const schade = bool(data, 'damagePresent');
    const types = lijst(data);
    // iOS normalizeDamageDependentState: zonder beschadiging geen soort, aantal en vervanging
    const zetSchade = (b: boolean) => zet(b ? { damagePresent: true } : { damagePresent: false, damageTypes: [], damagedPlateCount: null, replacement: null });
    return (
      <>
        <Groep titel="Algemeen">
          <Rij label="Code" waarde={code} />
          <Lengte label="Lengte" basis="m" standaard="m" waarde={num(data, 'lengthMeters')} onWijzig={n => zet({ lengthMeters: n })} />
          <Lengte label="Breedte" basis="mm" waarde={num(data, 'widthMillimeters')} onWijzig={n => zet({ widthMillimeters: n })} />
          <Lengte label="Ontwikkelde maat opstand" basis="mm" waarde={num(data, 'developedUpstandMeasureMillimeters')} onWijzig={n => zet({ developedUpstandMeasureMillimeters: n })} />
          <Lengte label="Ontwikkelde maat over bolling" basis="mm" waarde={num(data, 'developedCurveMeasureMillimeters')} onWijzig={n => zet({ developedCurveMeasureMillimeters: n })} />
        </Groep>
        <Groep titel="Materiaal lichtstraat">
          <Keuze label="Materiaal" opties={materialen} kies="Kies" waarde={mat === 'acrylic_pmma' ? 'other' : mat || null}
            onWijzig={w => zet({ material: w, customMaterial: '' })} />
          {(mat === 'other' || mat === 'acrylic_pmma') && <Tekst boven={false} label="Afwijkend materiaal" waarde={mat === 'acrylic_pmma' ? 'Acrylaat (PMMA)' : str(data, 'customMaterial')}
            onWijzig={x => zet({ material: 'other', customMaterial: x })} />}
        </Groep>
        <Groep titel="Afwerking op opstand lichtstraat">
          <Keuze label="Afwerking" opties={afwerkingen} kies="Kies" waarde={afw === 'lead' || afw === 'other' ? afw : null}
            onWijzig={w => zet({ connectionStripMaterial: w, customConnectionStripMaterial: '' })} />
          {afw === 'other' && <Tekst boven={false} label="Wat is anders?" waarde={str(data, 'customConnectionStripMaterial')} onWijzig={x => zet({ customConnectionStripMaterial: x })} />}
          {(afw === 'lead' || afw === 'other') && <Lengte nulMag label={afw === 'other' ? 'Ontwikkelde maat andere afwerking' : 'Ontwikkelde maat lood'} basis="mm"
            waarde={num(data, 'connectionStripDevelopedMeasureMillimeters')} onWijzig={n => zet({ connectionStripDevelopedMeasureMillimeters: n })} />}
        </Groep>
        <Groep titel="Beschadigingen aanwezig">
          <JaNee label="Beschadigingen aanwezig" waarde={schade} onWijzig={zetSchade} />
        </Groep>
        {schade === true && (
          <Groep titel="Beschadiging">
            {schades.map(([k, l]) => <Schakelaar key={k} label={l} aan={types.includes(k)}
              onWijzig={b => zet({ damageTypes: (b ? [...types, k] : types.filter(x => x !== k)).sort() })} />)}
            <Getal label="Aantal beschadigde platen" geheel waarde={num(data, 'damagedPlateCount')} onWijzig={n => zet({ damagedPlateCount: n })} />
            <Keuze label="Vervanging" opties={vervangingen} kies="Kies" waarde={str(data, 'replacement') || null} onWijzig={w => zet({ replacement: w })} />
          </Groep>
        )}
        <Groep titel="Conditie">
          <Keuze label="Conditie" opties={conditie} waarde={str(data, 'condition') || 'unknown'} onWijzig={w => zet({ condition: w })} />
        </Groep>
        <Groep titel="Advies / opmerking">
          <Notitie label="Advies / opmerking" waarde={str(data, 'adviceNotes')} onWijzig={x => zet({ adviceNotes: x })} />
        </Groep>
      </>
    );
  },
};
