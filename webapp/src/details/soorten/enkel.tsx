// Onderdelen met één invulscherm per dakvlak (iOS RoofLightningProtection, RoofAirConditioning, RoofHatch,
// RoofSafety, RoofKoolader, RoofPVPanels). Elk begint met "... aanwezig?".
import { IonButton, IonItem, IonLabel } from '@ionic/react';
import { Aantal, Getal, Groep, JaNee, Keuze, Lengte, Rij, Schakelaar, Uitleg, bool, fmt, num, str } from '../velden';
import type { Soort } from '../soort';
import { naamVan, ongeldigeMaat, type Opt } from './gedeeld';
import type { Data, Detail } from '../opslag';

const eerste = (ds: Detail[]) => ds[0]?.data;
const aanwezig = (d: Data | undefined) => d ? bool(d, 'isPresent') : null;
// iOS isSurveySectionStatusSelectable: N.v.t. alleen als "aanwezig" op Nee staat (bliksem: niet op Ja; airco: nooit)
const nvtKan = (ds: Detail[]) => aanwezig(eerste(ds)) === false;
const getalFout = (d: Data) => ongeldigeMaat(d, Object.keys(d)) ? 'Controleer de rood gemarkeerde getallen.' : null;
const basis = (naam: string, soort: string, code: string): Pick<Soort, 'soort' | 'naam' | 'enkelvoud' | 'enkel' | 'code' | 'lijstKop' | 'leeg' | 'geen' | 'toevoegen' | 'regel' | 'nvtKan' | 'notitie' | 'heeftAantal'> => ({
  soort, naam, enkelvoud: naam, enkel: true, code: () => code, lijstKop: naam, leeg: '', geen: '', toevoegen: '',
  regel: d => ({ kop: d.code, sub: [] }), nvtKan, notitie: true, heeftAantal: false,
});

// "... aanwezig?" met de grijze uitleg eronder (iOS)
function Aanwezig({ titel, vraag, nee, data, zet, bijJa }: { titel: string; vraag: string; nee: string; data: Data; zet: (w: Data) => void; bijJa?: (d: Data) => Data }) {
  const a = bool(data, 'isPresent');
  return (
    <Groep titel={titel}>
      <JaNee label={vraag} waarde={a} onWijzig={b => zet(b ? { isPresent: true, ...(bijJa?.(data) ?? {}) } : { isPresent: false })} />
      {a === false && <Uitleg>{nee}</Uitleg>}
      {a == null && <Uitleg>Aanwezigheid nog niet beantwoord.</Uitleg>}
    </Groep>
  );
}

// ---------------- Bliksembeveiliging ----------------
export const bliksem: Soort = {
  ...basis('Bliksembeveiliging', 'lightning_protection', 'BB'),
  nvtKan: ds => aanwezig(eerste(ds)) !== true,
  gereed: ds => {
    const d = eerste(ds), a = aanwezig(d);
    if (a == null) return 'Beantwoord aanwezigheid en vul bij Ja alle zichtbare gegevens voor Bliksembeveiliging in voordat je Gereed meldt.';
    return a && (num(d!, 'roofLineLengthMeters') == null || num(d!, 'rodCount') == null || num(d!, 'downConductorCount') == null || bool(d!, 'isOnBlocks') == null)
      ? 'Beantwoord aanwezigheid en vul bij Ja alle zichtbare gegevens voor Bliksembeveiliging in voordat je Gereed meldt.' : null;
  },
  nieuw: () => ({ isPresent: null }),
  suffix: ds => {
    const d = eerste(ds); if (!d) return '';
    if (aanwezig(d) === false) return ' · Niet aanwezig';
    return aanwezig(d) === true && num(d, 'roofLineLengthMeters') != null ? ` · ${fmt.m1(num(d, 'roofLineLengthMeters')!)}` : '';
  },
  controleer: getalFout,
  Formulier: ({ data, zet }) => {
    const a = bool(data, 'isPresent');
    return (
      <Groep titel="Bliksembeveiliging">
        <JaNee label="Bliksembeveiliging aanwezig" waarde={a} onWijzig={b => zet({ isPresent: b })} />
        {a === true ? <>
          <Getal label="Lengte leiding op het dak" eenheid="m¹" waarde={num(data, 'roofLineLengthMeters')} onWijzig={n => zet({ roofLineLengthMeters: n })} />
          <Getal label="Aantal sprieten" eenheid="st." geheel nulMag waarde={num(data, 'rodCount')} onWijzig={n => zet({ rodCount: n })} />
          <Getal label="Aantal afgaanders vanaf het dak naar beneden" eenheid="st." geheel nulMag waarde={num(data, 'downConductorCount')} onWijzig={n => zet({ downConductorCount: n })} />
          <JaNee label="Ligt de bliksembeveiliging op blokjes?" waarde={bool(data, 'isOnBlocks')} onWijzig={b => zet({ isOnBlocks: b })} />
        </> : <Uitleg>{a === false ? 'Niet aanwezig' : 'Aanwezigheid nog niet beantwoord'}</Uitleg>}
      </Groep>
    );
  },
};

// ---------------- Airco ----------------
export const airco: Soort = {
  ...basis('Airco', 'air_conditioning', 'AC'),
  nvtKan: () => false,
  gereed: (ds, o) => {
    const d = eerste(ds), a = aanwezig(d);
    if (a == null || (a && !((num(d!, 'quantity') ?? 0) >= 1))) return 'Beantwoord aanwezigheid en vul bij Ja een geldig aantal voor Airco in voordat je Gereed meldt.';
    return a && ds[0] && !(o.fotos[ds[0].id] > 0) ? 'Voeg minimaal één foto toe voordat je Airco Gereed meldt.' : null;
  },
  nieuw: () => ({ isPresent: null, quantity: null }),
  suffix: ds => {
    const d = eerste(ds); if (!d) return '';
    if (aanwezig(d) === false) return ' · Geen airco aanwezig';
    const n = num(d, 'quantity');
    return aanwezig(d) === true && n != null && n >= 1 ? (n === 1 ? ' · 1 airco' : ` · ${n} airco’s`) : '';
  },
  Formulier: ({ data, zet }) => {
    const a = bool(data, 'isPresent');
    return (
      <Groep titel="Airco">
        <JaNee label="Airco aanwezig?" waarde={a} onWijzig={b => zet(b ? { isPresent: true, quantity: num(data, 'quantity') ?? 1 } : { isPresent: false })} />
        {a === true ? <Aantal waarde={Math.max(1, num(data, 'quantity') ?? 1)} onWijzig={n => zet({ quantity: n })} />
          : <Uitleg>{a === false ? 'Geen airco aanwezig.' : 'Aanwezigheid nog niet beantwoord.'}</Uitleg>}
      </Groep>
    );
  },
};

// ---------------- Dakluik ----------------
type Luik = { id: string; quantity: number | null; lengthMillimeters: number | null; widthMillimeters: number | null; upstandMeasureMillimeters: number | null };
const luiken = (d: Data): Luik[] => Array.isArray(d.items) ? d.items as Luik[] : [];
const nieuwLuik = (): Luik => ({ id: crypto.randomUUID(), quantity: 1, lengthMillimeters: null, widthMillimeters: null, upstandMeasureMillimeters: null });
export const dakluik: Soort = {
  ...basis('Dakluik', 'roof_hatch', 'DL'),
  gereed: ds => {
    const d = eerste(ds), a = aanwezig(d);
    if (a == null) return 'Beantwoord aanwezigheid van Dakluik voordat je Gereed meldt.';
    const ok = (n: number | null) => n != null && isFinite(n) && n > 0;
    return a && (luiken(d!).length === 0 || !luiken(d!).every(x => ok(x.quantity) && ok(x.lengthMillimeters) && ok(x.widthMillimeters) && ok(x.upstandMeasureMillimeters)))
      ? 'Voeg minimaal één dakluikregel toe en vul per regel aantal, lengte, breedte en opstandmaat in voordat je Gereed meldt.' : null;
  },
  nieuw: () => ({ isPresent: null, items: [] }),
  suffix: ds => {
    const d = eerste(ds); if (!d) return '';
    if (aanwezig(d) === false) return ' · Geen dakluik aanwezig';
    if (aanwezig(d) !== true) return '';
    const l = luiken(d), tot = l.reduce((s, x) => s + (x.quantity ?? 0), 0);
    if (tot > 1) return ` · ${tot} dakluiken`;
    if (l[0]?.lengthMillimeters != null && l[0]?.widthMillimeters != null) return ` · ${fmt.mm(l[0].lengthMillimeters)} × ${fmt.mm(l[0].widthMillimeters)}`;
    return '';
  },
  controleer: d => luiken(d).some(x => [x.quantity, x.lengthMillimeters, x.widthMillimeters, x.upstandMeasureMillimeters].some(v => typeof v === 'number' && Number.isNaN(v)))
    ? 'Waarde moet groter zijn dan 0.' : null,
  Formulier: ({ data, zet }) => {
    const l = luiken(data);
    const zetLuik = (i: number, w: Partial<Luik>) => zet({ items: l.map((x, j) => j === i ? { ...x, ...w } : x) });
    const totaal = l.reduce((s, x) => s + (x.quantity != null && !Number.isNaN(x.quantity) ? x.quantity : 0), 0);
    return (
      <>
        <Aanwezig titel="Dakluik" vraag="Dakluik aanwezig?" nee="Geen dakluik aanwezig." data={data} zet={zet}
          bijJa={d => luiken(d).length === 0 ? { items: [nieuwLuik()] } : {}} />
        {bool(data, 'isPresent') === true && (
          <Groep titel="Dakluiken">
            {l.map((x, i) => (
              <div key={x.id} className="r360-kaart">
                <IonItem lines="none">
                  <IonLabel><b>Dakluikregel</b></IonLabel>
                  <IonButton slot="end" fill="clear" color="danger" size="small" aria-label="Verwijder dakluikregel"
                    onClick={() => zet({ items: l.filter((_, j) => j !== i) })}>Verwijder</IonButton>
                </IonItem>
                <Getal label="Aantal" eenheid="st." geheel waarde={x.quantity} onWijzig={n => zetLuik(i, { quantity: n })} />
                <Lengte label="Lengte" basis="mm" waarde={x.lengthMillimeters} onWijzig={n => zetLuik(i, { lengthMillimeters: n })} />
                <Lengte label="Breedte" basis="mm" waarde={x.widthMillimeters} onWijzig={n => zetLuik(i, { widthMillimeters: n })} />
                <Getal label="Opstandmaat" eenheid="mm" waarde={x.upstandMeasureMillimeters} onWijzig={n => zetLuik(i, { upstandMeasureMillimeters: n })} />
              </div>
            ))}
            <IonItem button detail={false} onClick={() => zet({ items: [...l, nieuwLuik()] })}><IonLabel color="primary">+ Dakluik toevoegen</IonLabel></IonItem>
            <Uitleg>{`Totaal aantal dakluiken: ${totaal} st.`}</Uitleg>
          </Groep>
        )}
      </>
    );
  },
};

// ---------------- Dakveiligheid ----------------
const veiligMateriaal: Opt = [['steel', 'Staal'], ['stainlessSteel', 'RVS'], ['other', 'Anders']];
const TYPEN = [
  { titel: 'Losse ankerpunten', sleutel: 'looseAnchorPoints', materiaal: 'Materiaal losse ankerpunten' },
  { titel: 'Kabelsysteem', sleutel: 'cableSystemType', materiaal: 'Materiaal kabelsysteem' },
  { titel: 'Losse ankerpunten + kabelsysteem', sleutel: 'looseAnchorPointsWithCableSystem', materiaal: 'Materiaal combinatie' },
];
type Hek = { id: string; sequenceNumber: number; code: string; lengthMeters: number | null };
const hekken = (d: Data): Hek[] => Array.isArray(d.guardrails) ? d.guardrails as Hek[] : [];
const hekTotaal = (d: Data) => bool(d, 'guardrailPresent') === true ? hekken(d).reduce((s, h) => s + (h.lengthMeters != null && !Number.isNaN(h.lengthMeters) ? h.lengthMeters : 0), 0) : 0;
export const dakveiligheid: Soort = {
  ...basis('Dakveiligheid', 'roof_safety', 'DVZ'),
  gereed: ds => aanwezig(eerste(ds)) == null ? 'Beantwoord aanwezigheid van Dakveiligheid voordat je Gereed meldt.' : null,
  nieuw: () => ({ isPresent: null, condition: 'notAssessed', guardrails: [] }),
  suffix: ds => {
    const d = eerste(ds); if (!d) return '';
    if (aanwezig(d) === false) return ' · Geen dakveiligheid aanwezig';
    if (aanwezig(d) !== true) return '';
    const t = hekTotaal(d);
    if (t > 0) return ` · ${fmt.m1(t)} hekwerk`;
    return num(d, 'anchorCount') != null ? ` · ${num(d, 'anchorCount')} palen/ankers` : '';
  },
  controleer: d => getalFout(d) ?? (hekken(d).some(h => h.lengthMeters != null && Number.isNaN(h.lengthMeters)) ? 'Waarde moet groter zijn dan 0.' : null),
  Formulier: ({ data, zet }) => {
    const h = hekken(data);
    const volgend = h.reduce((m, x) => Math.max(m, x.sequenceNumber), 0) + 1;
    return (
      <>
        <Aanwezig titel="Dakveiligheid" vraag="Dakveiligheid aanwezig?" nee="Geen dakveiligheid aanwezig." data={data} zet={zet} />
        {bool(data, 'isPresent') === true && <>
          <Groep titel="Dakveiligheidstypen">
            {TYPEN.map(t => {
              const aan = data[`${t.sleutel}Present`] === true;
              return (
                <div key={t.sleutel}>
                  <Schakelaar label={t.titel} aan={aan} onWijzig={b => zet(b ? { [`${t.sleutel}Present`]: true }
                    : { [`${t.sleutel}Present`]: false, [`${t.sleutel}MaterialRawValue`]: null, [`${t.sleutel}AnchorCount`]: null })} />
                  {aan && <>
                    <Keuze label={t.materiaal} opties={veiligMateriaal} kies="Kies" waarde={str(data, `${t.sleutel}MaterialRawValue`) || null}
                      onWijzig={w => zet({ [`${t.sleutel}MaterialRawValue`]: w })} />
                    <Getal label="Aantal ankerpunten" eenheid="st." geheel waarde={num(data, `${t.sleutel}AnchorCount`)} onWijzig={n => zet({ [`${t.sleutel}AnchorCount`]: n })} />
                  </>}
                </div>
              );
            })}
          </Groep>
          <Groep titel="Keuring">
            <JaNee label="Keuring aanwezig?" waarde={bool(data, 'inspectionPresent')} onWijzig={b => zet(b ? { inspectionPresent: true } : { inspectionPresent: false, inspectionYear: null })} />
            {data.inspectionPresent === true && <Getal label="Jaar keuring" geheel waarde={num(data, 'inspectionYear')} onWijzig={n => zet({ inspectionYear: n })} />}
          </Groep>
          <Groep titel="Hekwerk">
            <JaNee label="Hekwerk aanwezig?" waarde={bool(data, 'guardrailPresent')} onWijzig={b => zet({ guardrailPresent: b })} />
            {data.guardrailPresent === true && <>
              {h.map((x, i) => (
                <div key={x.id} className="r360-kaart">
                  <IonItem lines="none">
                    <IonLabel>{x.code}</IonLabel>
                    <IonButton slot="end" fill="clear" color="danger" size="small" onClick={() => zet({ guardrails: h.filter((_, j) => j !== i) })}>Verwijder</IonButton>
                  </IonItem>
                  <Getal label="Lengte hekwerk" eenheid="m¹" waarde={x.lengthMeters} onWijzig={n => zet({ guardrails: h.map((y, j) => j === i ? { ...y, lengthMeters: n } : y) })} />
                </div>
              ))}
              <IonItem button detail={false} onClick={() => zet({ guardrails: [...h, { id: crypto.randomUUID(), sequenceNumber: volgend, code: `Hekwerk ${volgend}`, lengthMeters: null }] })}>
                <IonLabel color="primary">Hekwerk toevoegen</IonLabel>
              </IonItem>
              {hekTotaal(data) > 0 && <Rij label="Totaal hekwerk" waarde={fmt.m1(hekTotaal(data))} />}
            </>}
          </Groep>
        </>}
      </>
    );
  },
};

// ---------------- Kooiladder ----------------
const keuring: Opt = [['yes', 'Ja'], ['no', 'Nee'], ['unknown', 'Onbekend']];
const MAANDEN = ['januari', 'februari', 'maart', 'april', 'mei', 'juni', 'juli', 'augustus', 'september', 'oktober', 'november', 'december'];
const maanden: Opt = MAANDEN.map((m, i) => [String(i + 1), m] as const);
export const kooiladder: Soort = {
  ...basis('Kooiladder', 'koolader', 'KL'),
  gereed: ds => {
    const d = eerste(ds), a = aanwezig(d), f = 'Beantwoord aanwezigheid van Kooiladder en vul bij Gekeurd Ja maand en jaar in voordat je Gereed meldt.';
    if (a == null) return f;
    if (!a) return null;
    const s = str(d!, 'inspectionStatus');
    return !s || (s === 'yes' && (num(d!, 'inspectionMonth') == null || num(d!, 'inspectionYear') == null)) ? f : null;
  },
  nieuw: () => ({ isPresent: null, inspectionStatus: null, inspectionMonth: null, inspectionYear: null }),
  suffix: ds => {
    const d = eerste(ds); if (!d) return '';
    if (aanwezig(d) === false) return ' · Geen kooiladder aanwezig';
    if (aanwezig(d) !== true) return '';
    const s = str(d, 'inspectionStatus'), m = num(d, 'inspectionMonth'), j = num(d, 'inspectionYear');
    if (s === 'yes' && m != null && j != null) return ` · Gekeurd ${MAANDEN[m - 1]} ${j}`;
    return s ? ` · Gekeurd: ${naamVan(keuring, s)}` : '';
  },
  controleer: getalFout,
  Formulier: ({ data, zet }) => (
    <>
      <Aanwezig titel="Kooiladder" vraag="Kooiladder aanwezig?" nee="Geen kooiladder aanwezig." data={data}
        zet={w => zet(w.isPresent === true ? w : { ...w, inspectionStatus: null, inspectionMonth: null, inspectionYear: null })} />
      {bool(data, 'isPresent') === true && (
        <Groep titel="Keuring">
          <Keuze label="Gekeurd?" opties={keuring} kies="Kies" waarde={str(data, 'inspectionStatus') || null}
            onWijzig={w => zet(w === 'yes' ? { inspectionStatus: w } : { inspectionStatus: w, inspectionMonth: null, inspectionYear: null })} />
        </Groep>
      )}
      {bool(data, 'isPresent') === true && str(data, 'inspectionStatus') === 'yes' && (
        <Groep titel="Keuringsdatum">
          <Keuze label="Maand keuring" opties={maanden} kies="Kies" waarde={num(data, 'inspectionMonth') != null ? String(num(data, 'inspectionMonth')) : null}
            onWijzig={w => zet({ inspectionMonth: Number(w) })} />
          <Getal label="Jaar keuring" geheel waarde={num(data, 'inspectionYear')} onWijzig={n => zet({ inspectionYear: n })} />
        </Groep>
      )}
    </>
  ),
};

// ---------------- PV panelen ----------------
export const pv: Soort = {
  ...basis('PV panelen', 'pv_panels', 'PV'), notitieKop: 'Opmerking / advies',
  gereed: ds => {
    const d = eerste(ds), a = aanwezig(d);
    return a == null || (a && d!.shouldRecordPanelCount === true && num(d!, 'panelCount') == null)
      ? 'Beantwoord aanwezigheid van PV panelen en vul bij aantal vastleggen een geldig aantal in voordat je Gereed meldt.' : null;
  },
  nieuw: () => ({ isPresent: null, shouldRecordPanelCount: false, panelCount: null }),
  suffix: ds => {
    const d = eerste(ds); if (!d) return '';
    if (aanwezig(d) === false) return ' · Geen PV panelen aanwezig';
    const n = num(d, 'panelCount');
    return aanwezig(d) === true && d.shouldRecordPanelCount === true && n != null ? (n === 1 ? ' · 1 paneel' : ` · ${n} panelen`) : '';
  },
  controleer: getalFout,
  Formulier: ({ data, zet }) => (
    <>
      <Aanwezig titel="PV panelen" vraag="PV panelen aanwezig?" nee="Geen PV panelen aanwezig." data={data}
        zet={w => zet(w.isPresent === true ? w : { ...w, shouldRecordPanelCount: false, panelCount: null })} />
      {bool(data, 'isPresent') === true && (
        <Groep titel="Aantal">
          <Schakelaar label="Aantal panelen vastleggen" aan={data.shouldRecordPanelCount === true}
            onWijzig={b => zet(b ? { shouldRecordPanelCount: true } : { shouldRecordPanelCount: false, panelCount: null })} />
          {data.shouldRecordPanelCount === true && <Getal label="Aantal panelen" geheel waarde={num(data, 'panelCount')} onWijzig={n => zet({ panelCount: n })} />}
        </Groep>
      )}
    </>
  ),
};
