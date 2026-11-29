// Rookgasafvoeren (iOS RoofFlueGasOutlet + RoofFlueGasOutletDetailView), code RGA-NN
import { Aantal, Getal, Groep, Keuze, Rij, Uitleg, fmt, num, str } from '../velden';
import { stukSuffix, twee, type Soort } from '../soort';
import { conditie, naamVan, ongeldigeMaat } from './gedeeld';

const REGEL = 'Bij na-isoleren: gehele rookgasafvoer verhogen door installateur.';

export const rookgas: Soort = {
  soort: 'flue_gas_outlet', naam: 'Rookgasafvoeren', enkelvoud: 'Rookgasafvoer', code: n => `RGA-${twee(n)}`,
  lijstKop: 'Rookgasafvoeren', leeg: 'Nog geen rookgasafvoeren geregistreerd', geen: 'Geen rookgasafvoeren geregistreerd',
  toevoegen: '+ Rookgasafvoer toevoegen',
  verwijderTekst: c => `Alleen ${c} wordt verwijderd. Foto's van deze rookgasafvoer worden niet gekopieerd.`,
  nieuw: () => ({ condition: 'unknown' }),
  regel: d => {
    const c = str(d.data, 'condition') || 'unknown';
    const t = [d.quantity > 1 ? `${d.quantity} st.` : '', num(d.data, 'clearDiameterMillimeters') != null ? `ø ${fmt.mm(num(d.data, 'clearDiameterMillimeters')!)}` : '',
      c === 'unknown' ? '' : naamVan(conditie, c)].filter(Boolean).join(' · ');
    return { kop: d.code, sub: t ? [t] : [], let: REGEL };
  },
  suffix: stukSuffix,
  nvtKan: ds => ds.length === 0,
  controleer: d => ongeldigeMaat(d, ['clearDiameterMillimeters']) ? 'Waarde moet groter zijn dan 0.' : null,
  Formulier: ({ data, zet, aantal, zetAantal, code }) => (
    <>
      <Groep titel="Algemeen">
        <Rij label="Code" waarde={code} />
        <Aantal waarde={aantal} onWijzig={zetAantal} />
      </Groep>
      <Groep titel="Afmeting">
        <Getal label="Vrije diameter" eenheid="mm" waarde={num(data, 'clearDiameterMillimeters')} onWijzig={n => zet({ clearDiameterMillimeters: n })} />
      </Groep>
      <Groep titel="Kwaliteit">
        <Keuze label="Kwaliteit" opties={conditie} waarde={str(data, 'condition') || 'unknown'} onWijzig={w => zet({ condition: w })} />
      </Groep>
      <Groep titel="Renovatieregel">
        <Uitleg waarschuwing><b>{REGEL}</b></Uitleg>
      </Groep>
    </>
  ),
};
