// Grind (iOS RoofGravelArea + RoofGravelAreaDetailView)
import { Berekend, Getal, Groep, Keuze, Notitie, Rij, Segment, Tekst, Uitleg, fmt, num, str, bool, pos } from '../velden';
import { twee, type Omgeving, type Soort } from '../soort';
import { brutoOppervlak, naamVan, ongeldigeMaat, type Opt } from './gedeeld';
import { koepelFootprint } from './lichtkoepel';
import type { Data, Detail } from '../opslag';
import { IonButton, IonItem } from '@ionic/react';

const korrels: Opt = [['unknown', 'Onbekend / Blanco'], ['8_16', '8/16 mm'], ['16_22', '16/22 mm'], ['16_32', '16/32 mm'],
  ['20_40', '20/40 mm'], ['30_60', '30/60 mm – Spoorweggrind'], ['other', 'Anders']];
const advies: Record<string, number> = { '8_16': 1.55, '16_22': 1.50, '16_32': 1.55, '20_40': 1.60, '30_60': 1.55 };
const jaNee: Opt = [['yes', 'Ja'], ['no', 'Nee']];

// Automatische oppervlakte: bruto dakoppervlak min de lichtkoepels die van bruto af gaan.
export function automatisch(o: Omgeving): { m2: number; bron: string } | null {
  const bruto = brutoOppervlak(o.dakvlak);
  if (bruto == null) return null;
  const aftrek = o.details.filter(d => d.section_type === 'light_dome' && (bool(d.data, 'deductFromGrossArea') ?? true))
    .reduce((s, d) => { const fp = koepelFootprint(d.data); return s + (fp ? fp.m2 * Math.max(1, d.quantity) : 0); }, 0);
  if (aftrek > 0 && aftrek <= bruto) return { m2: bruto - aftrek, bron: 'Automatisch uit netto dakoppervlak' };
  return { m2: bruto, bron: 'Automatisch uit bruto dakoppervlak' };
}
const modus = (d: Data) => str(d, 'areaMode') || (num(d, 'areaSquareMeters') == null ? 'automatic' : 'manual');
const oppervlak = (d: Data, o: Omgeving) => modus(d) === 'automatic' ? automatisch(o)?.m2 ?? null : num(d, 'areaSquareMeters');
const volume = (d: Data, o: Omgeving) => { const a = oppervlak(d, o), t = num(d, 'layerThicknessMillimeters'); return pos(a) && pos(t) ? a! * t! / 1000 : null; };
const stort = (d: Data) => { const k = str(d, 'grainSize') || 'unknown'; return !bool(d, 'usesCustomBulkDensity') && advies[k] ? advies[k] : num(d, 'bulkDensityTonsPerCubicMeter'); };
const gewicht = (d: Data, o: Omgeving) => { const v = volume(d, o), s = stort(d); return v != null && pos(s) ? v * s! : null; };
const korrelNaam = (d: Data) => { const k = str(d, 'grainSize') || 'unknown'; return k === 'other' ? str(d, 'customGrainSize').trim() : naamVan(korrels, k); };
const alle = (ds: Detail[], f: (d: Detail) => number | null) => {
  const w = ds.map(f); return ds.length && w.every(x => x != null && isFinite(x) && x > 0) ? (w as number[]).reduce((a, b) => a + b, 0) : null;
};

export const grind: Soort = {
  soort: 'gravel', naam: 'Grind', enkelvoud: 'Grindzone', heeftAantal: false,
  code: n => `GR-${twee(n)}`,
  lijstKop: 'Grind', leeg: 'Nog geen grindzones geregistreerd', geen: 'Geen grindzones geregistreerd', toevoegen: '+ Grind toevoegen',
  verwijderTekst: c => `Alleen ${c} wordt verwijderd. Foto's van deze grindzone worden niet gekopieerd.`,
  nieuw: () => ({ areaMode: 'automatic', grainSize: 'unknown', customGrainSize: '', bulkDensityTonsPerCubicMeter: null,
    usesCustomBulkDensity: false, pollution: null, vegetation: null, adviceNotes: '' }),
  regel: (d, o) => {
    const a = oppervlak(d.data, o), t = num(d.data, 'layerThicknessMillimeters'), v = volume(d.data, o), g = gewicht(d.data, o);
    const sub = [korrelNaam(d.data), `${a != null ? fmt.m2(a) : '—'} · ${t != null ? fmt.mm(t) : '—'} · ${v != null ? fmt.m3(v) : '—'}`];
    if (g != null) sub.push(fmt.ton(g));
    return { kop: d.code, sub };
  },
  samenvatting: (ds, o) => {
    if (!ds.length) return [{ tekst: 'Geen grindzones geregistreerd' }];
    const uit: { label?: string; tekst: string; grijs?: boolean }[] = [];
    const a = alle(ds, d => oppervlak(d.data, o)); if (a != null) uit.push({ label: 'Oppervlakte', tekst: fmt.m2(a) });
    const v = alle(ds, d => volume(d.data, o));
    uit.push(v != null ? { label: 'Grindvolume', tekst: fmt.m3(v) } : { tekst: 'Grindvolume niet volledig berekenbaar', grijs: true });
    const g = alle(ds, d => gewicht(d.data, o));
    uit.push(g != null ? { label: 'Berekend gewicht', tekst: fmt.ton(g) } : { tekst: 'Gewicht niet volledig berekenbaar', grijs: true });
    return uit;
  },
  suffix: (ds, o) => {
    if (!ds.length) return '';
    const v = alle(ds, d => volume(d.data, o));
    return v != null ? ` · ${ds.length} · ${fmt.m3(v)}` : ` · ${ds.length}`;
  },
  nvtKan: ds => ds.length === 0,
  controleer: d => {
    if (ongeldigeMaat(d, ['areaSquareMeters', 'layerThicknessMillimeters', 'bulkDensityTonsPerCubicMeter'])) return 'Waarde moet groter zijn dan 0.';
    for (const [s, p] of [['pollution', 'pollutionPercentage'], ['vegetation', 'vegetationPercentage']])
      if (str(d, s) === 'yes') { const n = num(d, p); if (!pos(n) || n! > 100) return 'Waarde moet groter zijn dan 0.'; }
    return null;
  },
  // Voor opslaan: percentages en stortgewicht net als iOS saveValues
  Formulier: ({ data, zet, code, omgeving }) => {
    const m = modus(data);
    const auto = automatisch(omgeving);
    const k = str(data, 'grainSize') || 'unknown';
    const adv = advies[k] ?? null;
    const eigenStort = bool(data, 'usesCustomBulkDensity') ?? false;
    const bewerkStort = k === 'other' || adv == null || eigenStort;
    const v = volume(data, omgeving), s = stort(data), t = num(data, 'layerThicknessMillimeters');
    const a = oppervlak(data, omgeving);
    const waarneming = (veld: string, pveld: string, titel: string, plabel: string, olabel: string) => (
      <Groep titel={titel}>
        <Keuze label={titel} opties={jaNee} kies="Kies" waarde={str(data, veld) || null}
          onWijzig={w => zet({ [veld]: w, [pveld]: w === 'no' ? 0 : num(data, pveld) })} />
        {str(data, veld) === 'yes' && <>
          <Getal label={plabel} eenheid="%" waarde={num(data, pveld)} onWijzig={n => zet({ [pveld]: n })} />
          <Berekend label={olabel} waarde={(() => { const p = num(data, pveld); return pos(a) && p != null && p >= 0 && isFinite(p) ? fmt.m2(a! * Math.min(p, 100) / 100) : null; })()} />
        </>}
      </Groep>
    );
    return (
      <>
        <Groep titel="Algemeen">
          <Rij label="Code" waarde={code} />
          <Segment label="Oppervlakte" opties={[['automatic', 'Automatisch'], ['manual', 'Handmatig']]} waarde={m} onWijzig={w => zet({ areaMode: w })} />
          {m === 'automatic' ? <>
            <Berekend label="Oppervlakte" waarde={auto ? fmt.m2(auto.m2) : null} />
            <Uitleg>{auto?.bron ?? 'Automatisch dakoppervlak niet beschikbaar'}</Uitleg>
          </> : <Getal label="Oppervlakte" eenheid="m²" waarde={num(data, 'areaSquareMeters')} onWijzig={n => zet({ areaSquareMeters: n })} />}
          <Getal label="Laagdikte" eenheid="mm" waarde={t} onWijzig={n => zet({ layerThicknessMillimeters: n })} />
          <Berekend label="Grindvolume" waarde={v != null ? fmt.m3(v) : null} />
        </Groep>
        <Groep titel="Grind">
          <Keuze label="Korrelmaat" opties={korrels} waarde={k}
            onWijzig={w => zet({ grainSize: w, usesCustomBulkDensity: false, bulkDensityTonsPerCubicMeter: advies[w] ?? null })} />
          {k === 'other' && <Tekst label="Afwijkende korrelmaat" boven={false} waarde={str(data, 'customGrainSize')} onWijzig={x => zet({ customGrainSize: x })} />}
        </Groep>
        <Groep titel="Berekend gewicht">
          {bewerkStort ? <>
            <Getal label="Rekenwaarde stortgewicht" eenheid="t/m³" waarde={num(data, 'bulkDensityTonsPerCubicMeter')}
              onWijzig={n => zet({ bulkDensityTonsPerCubicMeter: n, usesCustomBulkDensity: adv != null ? true : n != null })} />
            {eigenStort && adv != null && <>
              <Uitleg>Handmatige afwijking actief</Uitleg>
              <IonItem><IonButton fill="outline" size="small" onClick={() => zet({ usesCustomBulkDensity: false, bulkDensityTonsPerCubicMeter: adv })}>Gebruik advieswaarde</IonButton></IonItem>
            </>}
          </> : <>
            <Rij label="Rekenwaarde stortgewicht" waarde={adv != null ? fmt.tm3(adv) : '—'} />
            <IonItem><IonButton fill="outline" size="small" onClick={() => zet({ usesCustomBulkDensity: true, bulkDensityTonsPerCubicMeter: adv })}>Rekenwaarde wijzigen</IonButton></IonItem>
          </>}
          <Berekend label="Gewicht per m²" waarde={pos(t) && pos(s) ? fmt.kgm2(t! * s!) : null} />
          <Berekend label="Berekend gewicht" waarde={v != null && pos(s) ? fmt.ton(v * s!) : null} />
        </Groep>
        {waarneming('pollution', 'pollutionPercentage', 'Vervuiling', 'Percentage vervuild', 'Vervuild oppervlak')}
        {waarneming('vegetation', 'vegetationPercentage', 'Begroeiing', 'Percentage begroeid', 'Begroeid oppervlak')}
        <Groep titel="Advies/opmerking opnemer">
          <Notitie label="Advies/opmerking opnemer" waarde={str(data, 'adviceNotes')} onWijzig={x => zet({ adviceNotes: x })} />
        </Groep>
      </>
    );
  },
};
