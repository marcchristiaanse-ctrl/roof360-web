// Doorvoeren (iOS RoofPenetration + RoofPenetrationDetailView), code DO-NN.
// Maat kiezen gaat via een lijst met zoeken (enkelvoudige diameters en combinatiematen), of "Andere maat invoeren…".
import { useEffect, useState } from 'react';
import {
  IonButton, IonButtons, IonContent, IonHeader, IonInput, IonItem, IonLabel, IonList, IonModal, IonNote,
  IonSearchbar, IonSegment, IonSegmentButton, IonText, IonTitle, IonToolbar,
} from '@ionic/react';
import { Aantal, Groep, Keuze, Rij, Tekst, num, str } from '../velden';
import { stukSuffix, twee, type Soort } from '../soort';
import { naamVan, type Opt } from './gedeeld';
import type { Data } from '../opslag';
import { biebToevoegen, haalBieb, haalVoorkeuren, voorkeurToevoegen, voorkeurVerwijderen, type BiebItem, type Voorkeur } from '../media';
import { locale } from '../../taal';

const types: Opt = [['ventilation', 'Ventilatiedoorvoer'], ['anjo', 'Anjo'], ['vent', 'Ontluchting'], ['cable', 'Kabeldoorvoer'],
  ['empty', 'Loze doorvoer'], ['air_conditioning', 'Aircodoorvoer'], ['other', 'Anders'], ['not_assessed', 'Niet beoordeeld']];
const uitvoeringen: Opt = [['single_wall', 'Enkelwandig'], ['double_wall', 'Dubbelwandig'], ['not_assessed', 'Niet beoordeeld']];
const kappen: Opt = [['aluminum', 'Aluminium'], ['plastic', 'Kunststof'], ['no_cap', 'Geen kap aanwezig'], ['not_assessed', 'Niet beoordeeld']];

type Maat = { a: number; b: number | null; naam?: string | null };
const ENKEL = [30, 40, 50, 60, 70, 80, 90, 100, 110, 120, 125, 130, 140, 150, 160, 170, 180, 200, 220, 250, 300, 350, 400, 450, 500, 600, 700, 800];
const COMBI: [number, number][] = [[70, 80], [90, 100], [110, 125], [150, 160]];
const deel = (n: number) => Number.isInteger(n) ? String(n) : n.toLocaleString(locale(), { maximumFractionDigits: 1 });
const sleutelDeel = (n: number) => Number.isInteger(n) ? String(n) : n.toFixed(3).replace(/0+$/, '').replace(/\.$/, '');
const sleutel = (m: Maat) => m.b != null ? `${sleutelDeel(m.a)}/${sleutelDeel(m.b)}` : sleutelDeel(m.a);
const maatNaam = (m: Maat) => m.naam || (m.b != null ? `Ø ${deel(m.a)}/${deel(m.b)} mm` : `Ø ${deel(m.a)} mm`);
const zoekNorm = (t: string) => t.replace(/[Øø ]/g, '').replace(/mm/gi, '').trim();
const past = (m: Maat, t: string) => { const z = zoekNorm(t); return !z || sleutel(m).replace('/', '').includes(z) || sleutel(m).includes(z); };
const exact = (m: Maat, t: string) => { const z = zoekNorm(t); return !!z && (sleutel(m) === z || sleutel(m).replace('/', '') === z); };
const sorteer = (l: Maat[]) => [...l].sort((x, y) => x.a - y.a || (x.b ?? -1) - (y.b ?? -1));
// iOS RoofPenetrationSizeOption.parse: "110", "Ø 110 mm", "110/125"
function leesMaat(t: string): Maat | null | 'fout' {
  const n = zoekNorm(t); if (!n) return null;
  const delen = n.split('/'); if (delen.length > 2) return 'fout';
  const w = delen.map(p => Number(p.replace(',', '.')));
  if (w.some(x => !isFinite(x) || x <= 0) || (w.length === 2 && w[0] === w[1])) return 'fout';
  return { a: w[0], b: w.length === 2 ? w[1] : null };
}
const maatVan = (d: Data): Maat | null => num(d, 'primaryDiameterMillimeters') != null
  ? { a: num(d, 'primaryDiameterMillimeters')!, b: num(d, 'secondaryDiameterMillimeters'), naam: str(d, 'sizeDisplayName') || null } : null;
const maatData = (m: Maat): Data => ({
  primaryDiameterMillimeters: m.a, secondaryDiameterMillimeters: m.b, sizeDisplayName: maatNaam(m),
  ...(m.b == null ? { execution: 'not_assessed', capMaterial: 'not_assessed' } : {}),
});
const typeNaam = (d: Data) => { const t = str(d, 'type') || 'not_assessed'; return t === 'other' ? str(d, 'customTypeDescription').trim() : naamVan(types, t); };

// iOS RoofPenetrationSizeCatalog.uniqueOptions(standaard + matenlijst + gekozen maat)
const uniek = (l: Maat[]) => { const z = new Set<string>(); return l.filter(m => !z.has(sleutel(m)) && !!z.add(sleutel(m))); };
const uitBieb = (b: BiebItem[]): Maat[] => b.map(x => leesMaat(x.display_name)).filter((m): m is Maat => !!m && m !== 'fout');

function MaatKiezer({ open, sluit, gekozen, kies, extra, voorkeur }: {
  open: boolean; sluit: () => void; gekozen: Maat | null; kies: (m: Maat) => void; extra: Maat[]; voorkeur: Set<string>;
}) {
  const [zoek, setZoek] = useState('');
  const alle: Maat[] = uniek([...ENKEL.map(a => ({ a, b: null })), ...COMBI.map(([a, b]) => ({ a, b })), ...extra, ...(gekozen ? [gekozen] : [])]);
  const rijen = (l: Maat[]) => l.map(m => (
    <IonItem key={sleutel(m)} button detail={false} onClick={() => { kies(m); sluit(); }}>
      <IonLabel>{maatNaam(m)}</IonLabel>{gekozen && sleutel(gekozen) === sleutel(m) && <IonText color="primary" slot="end">✓</IonText>}
    </IonItem>
  ));
  const t = zoek.trim();
  const vk = (m: Maat) => voorkeur.has(sleutel(m));
  const ex = sorteer(alle.filter(m => exact(m, t)));
  const vkPast = sorteer(alle.filter(m => vk(m) && past(m, t) && !exact(m, t))), rest = sorteer(alle.filter(m => !vk(m) && past(m, t) && !exact(m, t)));
  return (
    <IonModal isOpen={open} onDidDismiss={() => { setZoek(''); sluit(); }}>
      <IonHeader><IonToolbar>
        <IonButtons slot="start"><IonButton onClick={sluit}>Annuleren</IonButton></IonButtons>
        <IonTitle>Maat</IonTitle>
      </IonToolbar>
        <IonToolbar><IonSearchbar placeholder="Zoeken" value={zoek} onIonInput={e => setZoek(String(e.detail.value ?? ''))} inputmode="decimal" /></IonToolbar>
      </IonHeader>
      <IonContent className="r360-form">
        {!t ? <>
          {alle.some(vk) && <><div className="r360-section">Voorkeursmaten</div><IonList inset>{rijen(sorteer(alle.filter(vk)))}</IonList></>}
          <div className="r360-section">Enkelvoudige diameters</div><IonList inset>{rijen(sorteer(alle.filter(m => m.b == null)))}</IonList>
          <div className="r360-section">Combinatiematen</div><IonList inset>{rijen(sorteer(alle.filter(m => m.b != null)))}</IonList>
        </> : <>
          {ex.length > 0 && <><div className="r360-section">Exacte overeenkomsten</div><IonList inset>{rijen(ex)}</IonList></>}
          {vkPast.length > 0 && <><div className="r360-section">Passende voorkeursmaten</div><IonList inset>{rijen(vkPast)}</IonList></>}
          {rest.length > 0 && <><div className="r360-section">Overige passende maten</div><IonList inset>{rijen(rest)}</IonList></>}
        </>}
      </IonContent>
    </IonModal>
  );
}

function AndereMaat({ open, sluit, begin, kies }: { open: boolean; sluit: () => void; begin: Maat | null; kies: (m: Maat) => void }) {
  const [soort, setSoort] = useState<'single' | 'combination'>('single');
  const [d, setD] = useState(''); const [d1, setD1] = useState(''); const [d2, setD2] = useState('');
  const [fout, setFout] = useState<string | null>(null);
  const laad = () => {
    setFout(null);
    if (begin?.b != null) { setSoort('combination'); setD1(deel(begin.a)); setD2(deel(begin.b)); }
    else if (begin) { setSoort('single'); setD(deel(begin.a)); }
  };
  const huidig = () => leesMaat(soort === 'single' ? d : `${d1}/${d2}`);
  const voorbeeld = huidig();
  const overnemen = () => { const m = huidig(); if (!m || m === 'fout') { setFout('Vul een getal groter dan 0 in.'); return; } kies(m); sluit(); };
  const veld = (label: string, w: string, zet: (t: string) => void) => (
    <IonItem><IonInput aria-label={label} placeholder={label} inputmode="decimal" value={w} onIonInput={e => { zet(String(e.detail.value ?? '')); setFout(null); }} /></IonItem>
  );
  return (
    <IonModal isOpen={open} onWillPresent={laad} onDidDismiss={sluit}>
      <IonHeader><IonToolbar>
        <IonButtons slot="start"><IonButton onClick={sluit}>Annuleren</IonButton></IonButtons>
        <IonTitle>Andere maat invoeren…</IonTitle>
        <IonButtons slot="end"><IonButton strong onClick={overnemen}>Maat overnemen</IonButton></IonButtons>
      </IonToolbar></IonHeader>
      <IonContent className="r360-form">
        <div className="r360-section">Maatvoering</div>
        <IonList inset>
          <IonItem><IonSegment value={soort} onIonChange={e => setSoort(e.detail.value as 'single' | 'combination')}>
            <IonSegmentButton value="single">Enkelvoudige maat</IonSegmentButton>
            <IonSegmentButton value="combination">Combinatiemaat</IonSegmentButton>
          </IonSegment></IonItem>
          {soort === 'single' ? veld('Diameter (mm)', d, setD) : <>
            {veld('Diameter 1 (mm)', d1, setD1)}
            {veld('Diameter 2 (mm)', d2, setD2)}
            <Rij label="Voorbeeld" waarde={voorbeeld && voorbeeld !== 'fout' ? maatNaam(voorbeeld) : 'Ø -/- mm'} />
          </>}
          {fout && <IonItem><IonText color="danger" className="r360-small">{fout}</IonText></IonItem>}
        </IonList>
      </IonContent>
    </IonModal>
  );
}

export const doorvoer: Soort = {
  soort: 'penetration', naam: 'Doorvoeren', enkelvoud: 'Doorvoer', code: n => `DO-${twee(n)}`,
  lijstKop: 'Doorvoeren', leeg: 'Nog geen doorvoeren geregistreerd', geen: 'Geen doorvoeren geregistreerd', toevoegen: '+ Doorvoer toevoegen',
  verwijderTekst: c => `Alleen ${c} wordt verwijderd. Foto's van deze doorvoer worden niet gekopieerd.`,
  notitie: true,
  nieuw: () => ({ type: 'not_assessed', customTypeDescription: '', execution: 'not_assessed', capMaterial: 'not_assessed' }),
  // iOS copyTechnicalValues: uitvoering en kap alleen bij een combinatiemaat
  kopie: d => maatVan(d)?.b != null ? d : { ...d, execution: 'not_assessed', capMaterial: 'not_assessed' },
  regel: d => {
    const m = maatVan(d.data);
    return { kop: `${d.code}   ${typeNaam(d.data)}`, sub: [`${m ? maatNaam(m) : 'Niet beoordeeld'}   ${d.quantity} st.`] };
  },
  suffix: stukSuffix,
  nvtKan: ds => ds.length === 0,
  Formulier: ({ data, zet, aantal, zetAantal, code, omgeving }) => {
    const [kiezen, setKiezen] = useState(false);
    const [ander, setAnder] = useState(false);
    const m = maatVan(data);
    // Matenlijst (gedeeld binnen het bedrijf) en persoonlijke voorkeursmaten
    const [bieb, setBieb] = useState<BiebItem[]>([]);
    const [vk, setVk] = useState<Voorkeur[]>([]);
    const [maatFout, setMaatFout] = useState<string | null>(null);
    const [maatBezig, setMaatBezig] = useState(false);
    const laadMaten = async () => {
      try { const [b, v] = await Promise.all([haalBieb('roof_penetration_size'), haalVoorkeuren()]); setBieb(b); setVk(v.filter(x => x.user_id === omgeving.gebruiker)); }
      catch (e) { setMaatFout((e as Error).message); }
    };
    useEffect(() => { laadMaten(); }, [omgeving.t, omgeving.gebruiker]);
    const extra = uitBieb(bieb);
    const voorkeur = new Set(vk.map(v => v.normalized_size_key));
    const inLijst = !!m && extra.some(x => sleutel(x) === sleutel(m));
    const isVk = !!m && voorkeur.has(sleutel(m));
    async function maatActie(actie: () => Promise<unknown>) {
      setMaatFout(null); setMaatBezig(true);
      try { await actie(); await laadMaten(); } catch (e) { setMaatFout((e as Error).message); } finally { setMaatBezig(false); }
    }
    const t = str(data, 'type') || 'not_assessed';
    return (
      <>
        <Groep titel="Algemeen">
          <Rij label="Code" waarde={code} />
          <Aantal waarde={aantal} onWijzig={zetAantal} />
          <Keuze label="Type doorvoer" opties={types} waarde={t} onWijzig={w => zet({ type: w })} />
          {t === 'other' && <Tekst boven={false} label="Omschrijving" waarde={str(data, 'customTypeDescription')} onWijzig={x => zet({ customTypeDescription: x })} />}
        </Groep>
        <Groep titel="Maatvoering">
          <IonItem button detail={false} onClick={() => setKiezen(true)}>
            <IonLabel color="primary">Maat kiezen</IonLabel><IonNote slot="end">{m ? maatNaam(m) : 'Kies'}</IonNote>
          </IonItem>
          <IonItem button detail={false} onClick={() => setAnder(true)}><IonLabel color="primary">Andere maat invoeren…</IonLabel></IonItem>
          {m && <>
            <IonItem button detail={false} disabled={inLijst || maatBezig}
              onClick={() => maatActie(() => biebToevoegen(omgeving.t, 'roof_penetration_size', maatNaam({ a: m.a, b: m.b }), bieb))}>
              <IonLabel color="primary">Toevoegen aan matenlijst</IonLabel></IonItem>
            {omgeving.gebruiker && <IonItem button detail={false} disabled={maatBezig}
              onClick={() => maatActie(() => isVk ? voorkeurVerwijderen(omgeving.t, sleutel(m), vk) : voorkeurToevoegen(omgeving.t, omgeving.gebruiker!, sleutel(m), vk))}>
              <IonLabel color="primary">{isVk ? 'Uit persoonlijke voorkeursmaten verwijderen' : 'Instellen als voorkeursmaat'}</IonLabel></IonItem>}
          </>}
          {maatFout && <IonItem lines="none"><IonText color="danger" className="r360-small ion-text-wrap">{maatFout}</IonText></IonItem>}
        </Groep>
        {m?.b != null && (
          <Groep titel="Uitvoering en kap">
            <Keuze label="Uitvoering" opties={uitvoeringen} waarde={str(data, 'execution') || 'not_assessed'} onWijzig={w => zet({ execution: w })} />
            <Keuze label="Kapmateriaal" opties={kappen} waarde={str(data, 'capMaterial') || 'not_assessed'} onWijzig={w => zet({ capMaterial: w })} />
          </Groep>
        )}
        <MaatKiezer open={kiezen} sluit={() => setKiezen(false)} gekozen={m} kies={x => zet(maatData(x))} extra={extra} voorkeur={voorkeur} />
        <AndereMaat open={ander} sluit={() => setAnder(false)} begin={m} kies={x => zet(maatData(x))} />
      </>
    );
  },
};
