// Tegels (iOS RoofTileArea + RoofTileAreaDetailView)
import { Aantal, Berekend, Getal, Groep, Keuze, Menu, Notitie, Rij, Uitleg, fmt, num, str, pos } from '../velden';
import { totaalAantal, twee, type Soort } from '../soort';
import { conditie, naamVan, ongeldigeMaat, waarnemingJNO, type Opt } from './gedeeld';
import type { Data } from '../opslag';
import { locale } from '../../taal';

const tegelTypes = ['Betontegel', 'Grindtegel', 'Draintegel', 'Keramische tegel', 'Natuursteen', 'Rubbertegel', 'Terrastegel'];
const plaatsingen: Opt = [['no_carrier', 'Geen tegeldrager'], ['bituminous_carrier', 'Bitumineuze tegeldrager'], ['rubber_granulate_carrier', 'Rubber granulaattegeldrager']];
const opp = (d: Data, aantal: number) => { const l = num(d, 'lengthMillimeters'), b = num(d, 'widthMillimeters'); return aantal >= 1 && pos(l) && pos(b) ? aantal * l! * b! / 1e6 : null; };
const nl0 = (n: number | null) => n == null || Number.isNaN(n) ? '-' : n.toLocaleString(locale(), { maximumFractionDigits: 0 });

export const tegels: Soort = {
  soort: 'tiles', naam: 'Tegels', enkelvoud: 'Tegels', code: n => `TE-${twee(n)}`,
  lijstKop: 'Tegels', leeg: 'Nog geen tegels geregistreerd', geen: 'Geen tegels geregistreerd', toevoegen: '+ Tegels toevoegen',
  nieuw: () => ({ customTileTypeName: '', placement: null, damage: 'unknown', pollution: 'unknown', vegetation: 'unknown', condition: 'unknown', surveyorNote: '' }),
  regel: d => {
    const a = opp(d.data, d.quantity);
    const areaText = a != null ? fmt.m2(a) : 'Oppervlakte onbekend';
    const pl = naamVan(plaatsingen, str(d.data, 'placement'));
    const drager = str(d.data, 'placement') === 'rubber_granulate_carrier' && ['carrierLengthMillimeters', 'carrierWidthMillimeters', 'carrierThicknessMillimeters'].every(k => num(d.data, k) != null)
      ? ` · ${nl0(num(d.data, 'carrierLengthMillimeters'))} × ${nl0(num(d.data, 'carrierWidthMillimeters'))} × ${nl0(num(d.data, 'carrierThicknessMillimeters'))} mm` : '';
    const t = str(d.data, 'customTileTypeName').trim();
    return { kop: `${d.code}   ${t || 'Type onbekend'}`, sub: [`${areaText}   ${d.quantity} st.${pl ? `   ${pl}${drager}` : ''}`] };
  },
  samenvatting: ds => {
    const n = totaalAantal(ds), a = ds.reduce((s, d) => s + (opp(d.data, d.quantity) ?? 0), 0);
    return [{ tekst: n === 0 ? 'Geen tegels geregistreerd' : a > 0 ? `${n} st. · ${fmt.m2(a)}` : `${n} st.` }];
  },
  suffix: ds => {
    const n = totaalAantal(ds), a = ds.reduce((s, d) => s + (opp(d.data, d.quantity) ?? 0), 0);
    return n > 0 && a > 0 ? ` · ${n} st. · ${fmt.m2(a)}` : n > 0 ? ` · ${n} st.` : '';
  },
  nvtKan: ds => ds.length === 0,
  controleer: d => ongeldigeMaat(d, ['lengthMillimeters', 'widthMillimeters', 'thicknessMillimeters', 'carrierLengthMillimeters',
    'carrierWidthMillimeters', 'carrierThicknessMillimeters']) ? 'Waarde moet groter zijn dan 0.' : null,
  Formulier: ({ data, zet, aantal, zetAantal, code }) => {
    const a = opp(data, aantal);
    const t = str(data, 'customTileTypeName');
    return (
      <>
        <Groep titel="Algemeen">
          <Rij label="Code" waarde={code} />
          <Aantal waarde={aantal} onWijzig={zetAantal} />
          <Berekend label="Oppervlakte (m²)" waarde={a != null ? a.toLocaleString(locale(), { maximumFractionDigits: 2 }) : null} />
        </Groep>
        <Groep titel="Tegelmaat">
          <Uitleg>L × B × dikte</Uitleg>
          <Getal label="Lengte" eenheid="mm" waarde={num(data, 'lengthMillimeters')} onWijzig={n => zet({ lengthMillimeters: n })} />
          <Getal label="Breedte" eenheid="mm" waarde={num(data, 'widthMillimeters')} onWijzig={n => zet({ widthMillimeters: n })} />
          <Getal label="Dikte" eenheid="mm" waarde={num(data, 'thicknessMillimeters')} onWijzig={n => zet({ thicknessMillimeters: n })} />
        </Groep>
        <Groep titel="Type en plaatsing">
          <Menu label="Type tegel" namen={tegelTypes} anders="+ Nieuw type toevoegen" leegTekst="Nog niet gekozen"
            naam={t} eigen={!!t && !tegelTypes.includes(t)} placeholder="Nieuw type tegel" onKies={naam => zet({ customTileTypeName: naam })} />
          <Keuze label="Plaatsing" opties={plaatsingen} kies="Nog niet gekozen" waarde={str(data, 'placement') || null} onWijzig={w => zet({ placement: w })} />
          {str(data, 'placement') === 'rubber_granulate_carrier' && <>
            <Uitleg>Afmeting drager · L × B (mm)</Uitleg>
            <Getal label="Lengte drager" eenheid="mm" waarde={num(data, 'carrierLengthMillimeters')} onWijzig={n => zet({ carrierLengthMillimeters: n })} />
            <Getal label="Breedte drager" eenheid="mm" waarde={num(data, 'carrierWidthMillimeters')} onWijzig={n => zet({ carrierWidthMillimeters: n })} />
            <Getal label="Dikte drager" eenheid="mm" waarde={num(data, 'carrierThicknessMillimeters')} onWijzig={n => zet({ carrierThicknessMillimeters: n })} />
          </>}
        </Groep>
        <Groep titel="Conditie">
          <Keuze label="Beschadiging" opties={waarnemingJNO} waarde={str(data, 'damage') || 'unknown'} onWijzig={w => zet({ damage: w })} />
          <Keuze label="Vervuiling" opties={waarnemingJNO} waarde={str(data, 'pollution') || 'unknown'} onWijzig={w => zet({ pollution: w })} />
          <Keuze label="Begroeiing" opties={waarnemingJNO} waarde={str(data, 'vegetation') || 'unknown'} onWijzig={w => zet({ vegetation: w })} />
          <Keuze label="Conditie" opties={conditie} waarde={str(data, 'condition') || 'unknown'} onWijzig={w => zet({ condition: w })} />
          <Notitie label="Advies/opmerking opnemer" waarde={str(data, 'surveyorNote')} onWijzig={x => zet({ surveyorNote: x })} />
        </Groep>
      </>
    );
  },
};
