// Opstanden (iOS RoofUpstandDetail + RoofUpstandDetailView), code OP-NN
import { Aantal, Groep, Keuze, Lengte, Notitie, Rij, Uitleg, fmt, num, pos, str } from '../velden';
import { twee, type Soort } from '../soort';
import { conditie, naamVan, ongeldigeMaat, type Opt } from './gedeeld';
import type { Data } from '../opslag';

const uitvoeringen: Opt = [['around', 'Rondom'], ['single', 'Enkele opstand']];
// Lengte per stuk: rondom = 2 × lengte + 2 × breedte, enkel = lengte
const perStuk = (d: Data) => {
  const l = num(d, 'lengthMeters'), b = num(d, 'widthMillimeters');
  if (str(d, 'execution') === 'around') return pos(l) && pos(b) ? 2 * l! + 2 * (b! / 1000) : null;
  if (str(d, 'execution') === 'single') return pos(l) ? l : null;
  return null;
};
const toon = (n: number | null) => n == null ? '—' : fmt.m1(n);

export const opstand: Soort = {
  soort: 'upstands', naam: 'Opstanden', enkelvoud: 'Opstand', code: n => `OP-${twee(n)}`,
  lijstKop: 'Opstanden', leeg: 'Nog geen opstanden geregistreerd', geen: 'Geen opstanden geregistreerd', toevoegen: '+ Opstand toevoegen',
  verwijderTekst: c => `Alleen ${c} wordt verwijderd. Foto's van deze opstand worden niet gekopieerd.`,
  nieuw: () => ({ execution: null, condition: 'unknown', adviceNotes: '' }),
  regel: d => {
    const p = perStuk(d.data);
    const around = str(d.data, 'execution') === 'around';
    const delen = [
      naamVan(uitvoeringen, str(d.data, 'execution')),
      d.quantity > 1 ? `${d.quantity} st.` : '',
      num(d.data, 'lengthMeters') != null ? fmt.m1(num(d.data, 'lengthMeters')!) : '',
      around && num(d.data, 'widthMillimeters') != null ? fmt.mm(num(d.data, 'widthMillimeters')!) : '',
      p != null ? `Totale lengte ${fmt.m1(p * Math.max(1, d.quantity))}` : '',
      num(d.data, 'developedUpstandMeasureMillimeters') != null ? `Ontwikkelde maat opstand ${fmt.mm(num(d.data, 'developedUpstandMeasureMillimeters')!)}` : '',
    ].filter(Boolean).join(' · ');
    return { kop: d.code, sub: delen ? [delen] : [] };
  },
  suffix: ds => {
    if (ds.length === 0) return '';
    const l = ds.reduce((s, d) => s + (num(d.data, 'lengthMeters') ?? 0), 0);
    return l > 0 ? ` · ${ds.length} · ${fmt.m1(l)}` : ` · ${ds.length}`;
  },
  nvtKan: ds => ds.length === 0,
  controleer: d => ongeldigeMaat(d, ['lengthMeters', 'widthMillimeters', 'developedUpstandMeasureMillimeters']) ? 'Waarde moet groter zijn dan 0.' : null,
  Formulier: ({ data, zet, aantal, zetAantal, code }) => {
    const u = str(data, 'execution');
    const p = perStuk(data);
    return (
      <>
        <Groep titel="Algemeen">
          <Rij label="Code" waarde={code} />
          <Aantal waarde={aantal} onWijzig={zetAantal} />
        </Groep>
        <Groep titel="Uitvoering opstand">
          <Keuze label="Uitvoering opstand" opties={uitvoeringen} kies="Kies" waarde={u || null} onWijzig={w => zet({ execution: w })} />
        </Groep>
        <Groep titel="Opstanden">
          {u === 'around' || u === 'single' ? <>
            <Lengte label="Lengte" basis="m" standaard="m" waarde={num(data, 'lengthMeters')} onWijzig={n => zet({ lengthMeters: n })} />
            {u === 'around' && <Lengte label="Breedte" basis="mm" waarde={num(data, 'widthMillimeters')} onWijzig={n => zet({ widthMillimeters: n })} />}
            <Lengte label="Ontwikkelde maat opstand" basis="mm" waarde={num(data, 'developedUpstandMeasureMillimeters')} onWijzig={n => zet({ developedUpstandMeasureMillimeters: n })} />
            {u === 'around' && <Rij label="Lengte rondom per stuk" waarde={toon(p)} />}
            <Rij label="Totale lengte" waarde={toon(p == null ? null : p * aantal)} />
          </> : <Uitleg>Kies</Uitleg>}
        </Groep>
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
