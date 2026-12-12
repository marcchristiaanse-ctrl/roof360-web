// Eén gebouw: adres, daktekening en de versies ervan.
// Op de tekening kun je een lijn aantikken en de echte maat invullen: die lijn krijgt precies die lengte en de
// tekening rekt daar plaatselijk mee (rekken.ts). De rest van het gebouw blijft staan.
import {
  IonBackButton, IonButtons, IonContent, IonHeader, IonItem, IonLabel, IonList, IonNote,
  IonPage, IonSpinner, IonTitle, IonToolbar, IonButton, useIonViewWillEnter,
} from '@ionic/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { IonInput, IonText } from '@ionic/react';
import { lijnen, naam, zelfdeLijn, type Lijn } from '../components/DakTekening';
import { controleerMaat, TOEGESTANE_AFWIJKING } from '../schaal';
import { rekken } from '../rekken';
import { leesGetal } from '../components/GetalInvoer';
import { bewaarTekening } from '../opslaan';
import { bagPandVanGebouw, startTekeningUitBag } from '../bagTekening';
import { startTekeningUitHerkenning } from '../dakherkenning';
import { useHistory, useParams } from 'react-router-dom';
import { DakTekening, deelId, geenDakbedekking, kleur, korteNaam, LaagKnoppen, LAGEN_BIJ_OPENEN, nakijken, oppervlakte, schuinOppervlakte, type Lagen } from '../components/DakTekening';
import { haalPandOpId } from '../bag';
import { maakDaktekeningPdf } from '../daktekeningPdf';
import type { HerkenBronnen, RDPunt } from '../gegevens';
import {
  adresRegel, besteVersie, bronNaam, gebouwTitel, haalGebouw, haalTekening, haalVersies,
  type GebouwLink, type MeetLijn, type Tekening, type TekeningVersie,
} from '../gegevens';
import { useBedrijf } from '../useBedrijf';
import { magPrijzenZien } from '../werkbon';
import { GebouwOpdrachtgevers } from './GebouwOpdrachtgevers';
import { GebouwAfspraken } from './Agenda';
import { GebouwDocumenten, GebouwHistorie, GebouwKnoppen, GebouwNuLopend, isOpen, useGebouwWerk } from './GebouwWerk';
import type { Stip } from '../components/DakTekening';
import { importInfo } from '../gebouwImport';
import { KANTOOR } from '../rollen';
import { haalProjecten, type Project } from '../opslaan';
import { datumKort } from './Projecten';
import { Melding, NietIngelogd } from './Gebouwen';
import './Account.css';
import './Gebouwen.css';
import { locale } from '../taal';

const datum = (iso: string) =>
  new Date(iso).toLocaleString(locale(), { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

export default function Gebouw() {
  const { id } = useParams<{ id: string }>();
  const { sessie, laden, fout: bedrijfFout, bedrijf } = useBedrijf();
  const [link, setLink] = useState<GebouwLink | null | undefined>(undefined);
  const [versies, setVersies] = useState<TekeningVersie[]>([]);
  const [gekozen, setGekozen] = useState<string | null>(null);
  const [tekening, setTekening] = useState<Tekening | null>(null);
  // Met de hand gemeten lijnen; wijzigingen blijven eerst hier tot je op Opslaan tikt.
  const [metingen, setMetingen] = useState<MeetLijn[]>([]);
  const [gewijzigd, setGewijzigd] = useState(false);
  const [lijn, setLijn] = useState<Lijn | null>(null);
  const [maat, setMaat] = useState('');
  const [maatFout, setMaatFout] = useState<string | null>(null);
  const [opslaan, setOpslaan] = useState<'bezig' | 'klaar' | null>(null);
  const [herladen, setHerladen] = useState(0);
  const [fout, setFout] = useState<string | null>(null);
  const [projecten, setProjecten] = useState<Project[]>([]);
  // Gebouw zonder tekening: het BAG-pand om mee te beginnen (null = geen BAG-pand bekend).
  const [bagPand, setBagPand] = useState<string | null | undefined>(undefined);
  const [bagBezig, setBagBezig] = useState(false);
  const [bagFout, setBagFout] = useState<string | null>(null);
  const [herkenBezig, setHerkenBezig] = useState(false);
  // Lagen in de tekening (zoals iOS): bij openen alleen BAG en Herkend.
  const [lagen, setLagen] = useState<Lagen>(LAGEN_BIJ_OPENEN);
  const [bagRingen, setBagRingen] = useState<RDPunt[][]>([]);
  // Ingezoomd op één dak (daknummer of legenda aangetikt); null = hele tekening.
  const [focus, setFocus] = useState<string | null>(null);
  const kader = useRef<HTMLDivElement>(null);
  const [pdfBezig, setPdfBezig] = useState(false);
  const [pdfFout, setPdfFout] = useState<string | null>(null);
  // Terug van "Tekening aanpassen": opnieuw laden, zodat de nieuwe versie er staat.
  const eerder = useRef(false);
  useIonViewWillEnter(() => { if (eerder.current) setHerladen(h => h + 1); eerder.current = true; });
  const history = useHistory();
  // Gebouw centraal: werkbonnen, aanvragen en lekplekken van dit pand (GebouwWerk.tsx).
  const werk = useGebouwWerk(bedrijf?.tenant_id, bedrijf?.role, id, herladen);
  const [lekkenTonen, setLekkenTonen] = useState(true);

  useEffect(() => {
    if (!bedrijf) return;
    let actief = true;
    setFout(null); setLink(undefined);
    Promise.all([haalGebouw(bedrijf.tenant_id, id), haalVersies(bedrijf.tenant_id, id)])
      .then(([l, v]) => {
        if (!actief) return;
        setLink(l); setVersies(v); setGekozen(besteVersie(v)?.id ?? null);
        setBagPand(undefined);
        if (v.length === 0) bagPandVanGebouw(id).then(p => actief && setBagPand(p));
        setGewijzigd(false);
      })
      .then(() => haalProjecten(bedrijf.tenant_id, id).then(p => actief && setProjecten(p)).catch(() => setProjecten([])))
      .catch(e => actief && setFout(e.message));
    return () => { actief = false; };
  }, [bedrijf?.tenant_id, id, herladen]);

  useEffect(() => {
    if (!gekozen) { setTekening(null); return; }
    let actief = true;
    setTekening(null); setFocus(null);
    setLijn(null); setMaat(''); setMaatFout(null);
    haalTekening(gekozen).then(t => {
      if (!actief) return;
      setTekening(t); setMetingen(t.detectie?.measuredEdges ?? []); setGewijzigd(false);
    }).catch(e => actief && setFout(e.message));
    return () => { actief = false; };
  }, [gekozen]);

  // Esc op de computer: terug naar de hele tekening.
  useEffect(() => {
    if (!focus) return;
    const toets = (e: KeyboardEvent) => e.key === 'Escape' && setFocus(null);
    window.addEventListener('keydown', toets);
    return () => window.removeEventListener('keydown', toets);
  }, [focus]);
  function zoomNaar(id: string | null, scroll = false) {
    setFocus(f => (f === id ? null : id));
    if (scroll) kader.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
  const versie = versies.find(v => v.id === gekozen);
  const b = link?.building;

  // De BAG-omtrek voor de laag "BAG": uit de dakherkenning zelf, anders even bij PDOK opvragen.
  useEffect(() => {
    setBagRingen([]);
    const d = tekening?.detectie;
    if (!d) return;
    const eigen = d.bagRings as RDPunt[][] | undefined;
    if (Array.isArray(eigen) && eigen.length) { setBagRingen(eigen); return; }
    const pand = versie?.bag_pand_id ?? d.pandID;
    if (!pand) return;
    let actief = true;
    haalPandOpId(pand, { lat: b?.latitude ?? null, lon: b?.longitude ?? null })
      .then(p => actief && p && setBagRingen(p.vlakken.flat()))
      .catch(() => undefined);
    return () => { actief = false; };
  }, [tekening]);

  // De herkende tekening staat in echte meters. Elke ingevulde maat rekt de tekening daar plaatselijk op
  // (geen schaal meer voor het hele gebouw). Metingen bewaren we met de punten van de tekening zoals die was.
  const origineel = useMemo(() => tekening?.detectie?.parts ?? [], [tekening]);
  const gerekt = useMemo(() => rekken(origineel, metingen), [origineel, metingen]);
  const delen = gerekt.delen;
  const schaal = 1;
  const focusDeel = focus ? delen.find(d => deelId(d) === focus) : undefined;
  const alleLijnen = useMemo(() => lijnen(delen), [delen]);
  // Alleen metingen op lijnen die nog in de tekening staan tellen mee (zoals in de iOS-app).
  const actief = metingen
    .map(m => ({ m, l: alleLijnen.find(l => zelfdeLijn(l, gerekt.naar(m.start), gerekt.naar(m.end))) }))
    .filter((x): x is { m: MeetLijn; l: Lijn } => !!x.l);
  const opTekening = (m: MeetLijn): MeetLijn => ({ ...m, start: gerekt.naar(m.start), end: gerekt.naar(m.end) });
  // Past een maat niet (twee maten die elkaar tegenspreken), dan waarschuwen.
  const verschil = (x: { m: MeetLijn; l: Lijn }) => Math.abs(x.l.lengte - x.m.lengthMeters) / x.m.lengthMeters;
  const afwijkend = actief.filter(x => !x.m.isDeviationConfirmed && verschil(x) > TOEGESTANE_AFWIJKING);
  const lijnMeting = lijn ? metingen.find(m => zelfdeLijn(lijn, gerekt.naar(m.start), gerekt.naar(m.end))) : undefined;
  const totaal = delen.filter(d => d.kind === 'roof').reduce((t, d) => t + oppervlakte(d, schaal, tekening?.dakvlakken ?? []), 0);
  const totaalSchuin = delen.filter(d => d.kind === 'roof')
    .reduce((t, d) => t + (schuinOppervlakte(d, schaal, tekening?.dakvlakken ?? []) ?? oppervlakte(d, schaal, tekening?.dakvlakken ?? [])), 0);
  // Lichtstraten en glas: geen dakbedekking, dus van het totaal af (netto dakbedekking).
  const openingen = delen.filter(geenDakbedekking).reduce((t, d) => t + oppervlakte(d, schaal, tekening?.dakvlakken ?? []), 0);
  const nogNakijken = delen.filter(nakijken).length;
  const bronnenRegel = herkendMet(tekening?.detectie?.bronnen);
  // Alleen de BAG-omtrek (nog niet herkend): dan kan de dakherkenning het alsnog doen.
  const alleenBagContour = tekening?.detectie?.source === 'bag_contour' && versie?.source_type === 'auto_detected';
  const pandVanVersie = versie?.bag_pand_id ?? tekening?.detectie?.pandID ?? null;
  // Lekplekken van alle werkbonnen op het dak: oranje = nog open, blauw = afgerond. Tik = die werkbon.
  const lekStippen: Stip[] = lekkenTonen ? werk.lekken.map(l => ({
    p: { x: l.leak_x, y: l.leak_y }, nu: isOpen(l),
    label: (l.spot_nr ?? 1) === 1 ? l.number.replace(/^WB-\d{4}-0*/, '#') : '',
    onKies: () => history.push(`/werkbonnen/${l.work_order_id}`),
  })) : [];

  // PDF van de tekening zoals hij nu in beeld staat (met de lagen die aan staan).
  async function pdfMaken() {
    // De PDF krijgt altijd de hele tekening, ook als je net ingezoomd was.
    if (focus) flushSync(() => setFocus(null));
    const svg = kader.current?.querySelector('svg');
    if (!svg || !b || !tekening?.detectie) return;
    setPdfBezig(true); setPdfFout(null);
    try {
      const dv = tekening.dakvlakken;
      const m2 = (n: number) => `${Math.round(n).toLocaleString(locale())} m²`;
      const titel = link ? gebouwTitel(link) : adresRegel(b);
      const regels: [string, string][] = [
        ['Roof360-code', b.roof360_building_id],
        ...(versie?.bag_pand_id ? [['BAG-pand', versie.bag_pand_id] as [string, string]] : []),
        ...(versie ? [['Tekening', `versie ${versie.version_number} · ${bronNaam[versie.source_type]} · ${datum(versie.created_at)}`] as [string, string]] : []),
        ['Maten', actief.length ? `${actief.length} ${actief.length === 1 ? 'maat' : 'maten'} ingemeten, tekening daar op maat gebracht` : 'nog geen maat ingemeten (lengtes uit de tekening)'],
      ];
      const rijen = delen.map(d => {
        const schuin = schuinOppervlakte(d, schaal, dv);
        const boven = oppervlakte(d, schaal, dv);
        return { naam: naam(d) + (nakijken(d) ? ' (controleren)' : ''), helling: d.slopeDegrees ? `${Math.round(d.slopeDegrees)}°` : '-', vanBoven: m2(boven), echt: m2(schuin ?? boven) };
      });
      const totalen: [string, string][] = [['Totaal daken, van boven', m2(gewijzigd ? totaal : versie?.total_area_m2 ?? totaal)]];
      if (totaalSchuin > totaal * 1.01) totalen.push(['Totaal echt dakvlak', m2(totaalSchuin)]);
      if (openingen > 0) {
        totalen.push(['Min lichtstraten en glas', `- ${m2(openingen)}`]);
        totalen.push(['Netto dakbedekking', m2(totaalSchuin - openingen)]);
      }
      if (bronnenRegel) regels.push(['Herkend met', bronnenRegel]);
      const veilig = titel.replace(/[^\p{L}\p{N} ,.-]+/gu, '').trim().slice(0, 60) || 'gebouw';
      await maakDaktekeningPdf(svg, {
        bedrijf: bedrijf?.tenant_name, adres: titel === adresRegel(b) ? titel : `${titel}\n${adresRegel(b)}`,
        regels, rijen, totalen, bestandsnaam: `Daktekening ${veilig}${versie ? ` v${versie.version_number}` : ''}.pdf`,
      });
    } catch (e) { setPdfFout(`De PDF kon niet worden gemaakt: ${(e as Error).message}`); } finally { setPdfBezig(false); }
  }

  function kiesLijn(l: Lijn) {
    setLijn(l); setMaatFout(null); setOpslaan(null);
    const m = metingen.find(x => zelfdeLijn(l, gerekt.naar(x.start), gerekt.naar(x.end)));
    setMaat(m ? String(m.lengthMeters).replace('.', ',') : '');
  }
  function maatZetten() {
    if (!lijn) return;
    const g = leesGetal(maat);
    const f = controleerMaat(g, lijn.lengte);
    if (f) { setMaatFout(f); return; }
    const oud = metingen.find(x => zelfdeLijn(lijn, gerekt.naar(x.start), gerekt.naar(x.end)));
    setMetingen([...metingen.filter(x => x !== oud),
      { start: gerekt.terug(lijn.start), end: gerekt.terug(lijn.end), lengthMeters: g!, measuredAt: oud?.measuredAt ?? new Date().toISOString(), isDeviationConfirmed: false }]);
    setGewijzigd(true); setLijn(null); setMaat(''); setMaatFout(null);
  }
  function maatWissen() {
    if (!lijn) return;
    setMetingen(metingen.filter(x => !zelfdeLijn(lijn, gerekt.naar(x.start), gerekt.naar(x.end))));
    setGewijzigd(true); setLijn(null); setMaat('');
  }
  function bevestig(m: MeetLijn) {
    setMetingen(metingen.map(x => x === m ? { ...x, isDeviationConfirmed: true } : x));
    setGewijzigd(true);
  }
  // "Dak automatisch herkennen" (zoals in de iOS-app): een nieuwe tekeningversie uit de AHN-hoogtekaart.
  async function herkennen(pandId: string | null | undefined) {
    if (!bedrijf || !b || !pandId) return;
    setHerkenBezig(true); setBagFout(null);
    try {
      await bewaarTekening(bedrijf.tenant_id, b.id, await startTekeningUitHerkenning(pandId));
      setHerladen(h => h + 1);
    } catch (e) { setBagFout((e as Error).message); } finally { setHerkenBezig(false); }
  }

  async function beginMetBag() {
    if (!bedrijf || !b || !bagPand) return;
    setBagBezig(true); setBagFout(null);
    try {
      await bewaarTekening(bedrijf.tenant_id, b.id, await startTekeningUitBag(bagPand, { lat: b.latitude, lon: b.longitude }));
      setHerladen(h => h + 1);
    } catch (e) { setBagFout((e as Error).message); } finally { setBagBezig(false); }
  }

  async function tekeningOpslaan() {
    if (!bedrijf || !b || !tekening?.detectie || !versie) return;
    setOpslaan('bezig'); setFout(null);
    try {
      // De opgerekte tekening bewaren, met de maten op de nieuwe punten. Opnieuw rekken verandert dan niets meer;
      // de eerste herkenning blijft in original_detection_json.
      const detectie = { ...tekening.detectie, parts: delen, measuredEdges: metingen.map(opTekening) };
      await bewaarTekening(bedrijf.tenant_id, b.id, {
        source_type: versie.source_type === 'measured' ? 'measured' : metingen.length || detectie.isEdited ? 'corrected' : versie.source_type,
        source_app: 'measure_web',
        bag_pand_id: versie.bag_pand_id ?? detectie.pandID ?? null,
        detection_json: detectie,
        original_detection_json: tekening.origineel ?? null,
        roof_planes_json: tekening.dakvlakken,
        scale_factor: schaal,
        total_area_m2: totaal,
        client_created_at: new Date().toISOString(),
      });
      setOpslaan('klaar'); setHerladen(h => h + 1);
    } catch (e) { setFout((e as Error).message); setOpslaan(null); }
  }

  return (
    <IonPage>
      <IonHeader translucent>
        <IonToolbar>
          <IonButtons slot="start"><IonBackButton defaultHref="/gebouwen" text="Gebouwen" /></IonButtons>
          <IonTitle>Gebouw</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent fullscreen className="r360-form">
        <div className="r360-form__body r360-gb__body">
          {laden ? <div className="r360-midden"><IonSpinner name="crescent" /></div>
            : !sessie ? <NietIngelogd />
            : bedrijfFout ? <Melding tekst={bedrijfFout} />
            : fout ? <Melding tekst={fout} />
            : link === undefined ? <div className="r360-midden"><IonSpinner name="crescent" /></div>
            : !link || !b ? <Melding tekst="Dit gebouw is niet gevonden bij je bedrijf." />
            : (
              <>
                <h1 className="r360-paginakop">{gebouwTitel(link)}</h1>
                {bedrijf && <GebouwKnoppen t={bedrijf.tenant_id} rol={bedrijf.role} b={b} />}
                <GebouwNuLopend bonnen={werk.bonnen} aanvragen={werk.aanvragen} />
                {/* Op de computer: gegevens links, daktekening rechts (zie Gebouwen.css). Op de telefoon onder elkaar. */}
                <div className="r360-gb">
                <div className="r360-gb__links">
                <GebouwHistorie bonnen={werk.bonnen} aanvragen={werk.aanvragen} projecten={projecten} />
                <div className="r360-section">Gebouw</div>
                <IonList inset>
                  <Rij label="Adres" waarde={adresRegel(b)} />
                  {b.name && <Rij label="Naam" waarde={b.name} />}
                  {b.complex_name && <Rij label="Complex" waarde={b.complex_name} />}
                  <Rij label="Roof360-code" waarde={b.roof360_building_id} />
                  {link.legacy_local_code && <Rij label="Eigen nummer" waarde={link.legacy_local_code} />}
                  {versie?.bag_pand_id && <Rij label="BAG-pand" waarde={versie.bag_pand_id} />}
                  {b.latitude != null && b.longitude != null && (
                    <IonItem href={`https://www.openstreetmap.org/?mlat=${b.latitude}&mlon=${b.longitude}#map=19/${b.latitude}/${b.longitude}`} target="_blank" detail>
                      <IonLabel>Op de kaart</IonLabel>
                    </IonItem>
                  )}
                </IonList>

                {bedrijf && KANTOOR.includes(bedrijf.role) && <GebouwImportGegevens t={bedrijf.tenant_id} gebouwId={b.id} />}

                {bedrijf && magPrijzenZien(bedrijf.role) && <GebouwOpdrachtgevers t={bedrijf.tenant_id} gebouwId={b.id} />}

                {bedrijf && <GebouwAfspraken t={bedrijf.tenant_id} gebouwId={b.id} />}

                <div className="r360-section">Projecten bij dit gebouw</div>
                {projecten.length > 0 && (
                  <IonList inset>
                    {projecten.map(p => (
                      <IonItem key={p.id} button detail routerLink={`/projecten/${p.id}`}>
                        <IonLabel><h2 className="r360-row-title">{p.name}</h2><p>{p.organization_name_snapshot}</p></IonLabel>
                        <IonNote slot="end">{datumKort(p.updated_at)}</IonNote>
                      </IonItem>
                    ))}
                  </IonList>
                )}
                <div className="r360-form__actions">
                  <IonButton expand="block" fill="outline" routerLink={`/nieuw-project?gebouw=${b.id}`}>Nieuw project bij dit gebouw</IonButton>
                </div>

                <GebouwDocumenten aanvragen={werk.aanvragen} />

                </div>
                <div className="r360-gb__rechts">
                <div className="r360-section">Daktekening</div>
                {versies.length === 0 ? (
                  <>
                    <Melding tekst={bagPand
                      ? 'Voor dit gebouw is nog geen daktekening. Laat de daken automatisch herkennen uit de hoogtekaart (AHN), of begin met alleen de omtrek van het pand uit de BAG.'
                      : 'Voor dit gebouw is nog geen daktekening opgeslagen.'} />
                    {bagFout && <Melding tekst={bagFout} />}
                    {herkenBezig && <p className="r360-uitleg">Daken herkennen... dit duurt meestal een paar seconden, bij grote gebouwen tot een halve minuut.</p>}
                    {bagPand && (
                      <div className="r360-form__actions r360-knoppen">
                        <IonButton expand="block" onClick={() => herkennen(bagPand)} disabled={herkenBezig || bagBezig} data-testid="herken-dak">
                          {herkenBezig ? <IonSpinner name="crescent" /> : 'Dak automatisch herkennen'}
                        </IonButton>
                        <IonButton expand="block" fill="outline" onClick={beginMetBag} disabled={bagBezig || herkenBezig} data-testid="begin-bag">
                          {bagBezig ? <IonSpinner name="crescent" /> : 'Begin met BAG-contour'}
                        </IonButton>
                      </div>
                    )}
                  </>
                ) : (
                  <>
                    {tekening?.detectie && <LaagKnoppen lagen={lagen} onWijzig={setLagen} metBag={bagRingen.length > 0}
                      extra={werk.lekken.length ? { tekst: `Lekplekken (${werk.lekken.length})`, aan: lekkenTonen, onWissel: () => setLekkenTonen(x => !x) } : undefined} />}
                    {focusDeel && (
                      <div className="r360-zoombalk" data-testid="zoombalk">
                        <IonButton size="small" fill="outline" onClick={() => setFocus(null)} data-testid="hele-dak">← Hele dak</IonButton>
                        <div className="r360-zoombalk__titel">{naam(focusDeel)}<span>{Math.round(oppervlakte(focusDeel, schaal, tekening?.dakvlakken ?? []))} m²</span></div>
                      </div>
                    )}
                    <div className="r360-tekening-kader" ref={kader}>
                      {!tekening ? <div className="r360-midden"><IonSpinner name="crescent" /></div>
                        : tekening.detectie ? <DakTekening detectie={{ ...tekening.detectie, parts: delen }} schaal={schaal} dakvlakken={tekening.dakvlakken}
                            metingen={metingen.map(opTekening)} gekozen={lijn} onKiesLijn={kiesLijn} waarschuwing={afwijkend.map(x => opTekening(x.m))} opSchaal={false}
                            lagen={lagen} bagRingen={bagRingen} focus={focus} onKiesNaam={d => zoomNaar(deelId(d))} stippen={lekStippen} />
                        : <p className="r360-leeg">Deze versie heeft geen tekening om te tonen.</p>}
                    </div>
                    {tekening?.detectie && delen.length > 0 && (
                      <>
                        <p className="r360-uitleg">
                          {lijn ? 'Vul de echte lengte van de blauwe lijn in.' : focusDeel ? 'Ingezoomd op dit dak. Tik op een lijn om een maat in te vullen, of op "Hele dak" om terug te gaan.' : 'Tik op een dak of daknummer om in te zoomen. Tik op een lijn in de tekening en vul de echte maat in. Die lijn krijgt precies die lengte; lijnen die eraan vastzitten rekken mee, de rest blijft staan.'}
                        </p>
                        {lijn && (
                          <IonList inset>
                            <IonItem>
                              <IonLabel>Volgens de tekening</IonLabel>
                              <IonNote slot="end">{(lijn.lengte * schaal).toLocaleString(locale(), { maximumFractionDigits: 2 })} m</IonNote>
                            </IonItem>
                            <IonItem>
                              <IonInput label="Echte maat (m)" type="text" inputmode="decimal" value={maat} autofocus
                                onIonInput={e => setMaat(String(e.detail.value ?? ''))}
                                onKeyDown={e => e.key === 'Enter' && maatZetten()} />
                              <IonButton slot="end" size="small" onClick={maatZetten} disabled={!maat}>Klaar</IonButton>
                            </IonItem>
                            {maatFout && <IonItem><IonText color="danger" className="r360-small">{maatFout}</IonText></IonItem>}
                            <IonItem>
                              {lijnMeting && <IonButton fill="clear" color="danger" size="small" onClick={maatWissen}>Maat wissen</IonButton>}
                              <IonButton slot="end" fill="clear" size="small" onClick={() => { setLijn(null); setMaatFout(null); }}>Annuleren</IonButton>
                            </IonItem>
                          </IonList>
                        )}
                        <IonList inset>
                          <IonItem>
                            <IonLabel>Ingemeten maten</IonLabel>
                            <IonNote slot="end">{actief.length === 0 ? 'Nog geen maat ingevuld' : `${actief.length} ${actief.length === 1 ? 'maat' : 'maten'}, tekening op maat`}</IonNote>
                          </IonItem>
                          {afwijkend.map(x => (
                            <IonItem key={x.m.start.x + ',' + x.m.start.y}>
                              <IonLabel className="ion-text-wrap">
                                <IonText className="r360-waarschuwing"><p>Deze maat ({x.m.lengthMeters.toLocaleString(locale())} m) past niet bij de andere maten: de lijn
                                  wordt {x.l.lengte.toLocaleString(locale(), { maximumFractionDigits: 2 })} m. Controleer de lijn en de maten.</p></IonText>
                              </IonLabel>
                              <IonButton slot="end" size="small" fill="outline" onClick={() => bevestig(x.m)}>Klopt</IonButton>
                            </IonItem>
                          ))}
                        </IonList>
                        {(gewijzigd || opslaan === 'klaar') && (
                          <div className="r360-form__actions">
                            <IonButton expand="block" onClick={tekeningOpslaan} disabled={!gewijzigd || opslaan === 'bezig'}>
                              {opslaan === 'bezig' ? <IonSpinner name="crescent" /> : gewijzigd ? 'Maten opslaan (nieuwe versie)' : 'Opgeslagen ✓'}
                            </IonButton>
                          </div>
                        )}
                      </>
                    )}
                    {tekening?.detectie?.parts && lagen.herkend && lagen.legenda && (
                      <IonList inset data-testid="legenda">
                        {tekening.detectie.parts.map((d, i) => {
                          const schuin = schuinOppervlakte(d, schaal, tekening.dakvlakken);
                          return (
                            <IonItem key={`${d.kind}-${d.number}`} button detail={false} onClick={() => zoomNaar(deelId(d), true)}
                              className={focus === deelId(d) ? 'r360-legenda-rij--focus' : undefined} data-testid={`legenda-${deelId(d)}`}>
                              <IonLabel>
                                <span className="r360-kleurvak" style={{ background: kleur(d, i) + '5C', borderColor: kleur(d, i) }} />
                                {naam(d)}{korteNaam(d) !== naam(d) && <span className="r360-small"> ({korteNaam(d)})</span>}
                                {schuin != null && <p>schuin dak, {Math.round(d.slopeDegrees ?? 0)}°</p>}
                                {d.maten && geenDakbedekking(d) && <p>{maat2(d.maten.lengte)} × {maat2(d.maten.breedte)} m, geen dakbedekking</p>}
                                {nakijken(d) && <IonText className="r360-waarschuwing"><p className="ion-text-wrap">Controleren{d.toelichting ? `: ${d.toelichting}` : ' op het dak'}</p></IonText>}
                                {!nakijken(d) && d.toelichting && !geenDakbedekking(d) && <p className="ion-text-wrap">{d.toelichting}</p>}
                              </IonLabel>
                              <IonNote slot="end">
                                {schuin != null
                                  ? <>{Math.round(schuin)} m²<br /><span className="r360-small">van boven {Math.round(oppervlakte(d, schaal, tekening.dakvlakken))} m²</span></>
                                  : `${Math.round(oppervlakte(d, schaal, tekening.dakvlakken))} m²`}
                              </IonNote>
                            </IonItem>
                          );
                        })}
                        {(versie?.total_area_m2 != null || totaal > 0) && (
                          <IonItem>
                            <IonLabel className="r360-row-title">{totaalSchuin > totaal * 1.01 ? 'Totaal daken, van boven' : 'Totaal daken'}</IonLabel>
                            <IonNote slot="end" className="r360-row-title">{Math.round(gewijzigd ? totaal : versie?.total_area_m2 ?? totaal)} m²</IonNote>
                          </IonItem>
                        )}
                        {totaalSchuin > totaal * 1.01 && (
                          <IonItem>
                            <IonLabel className="ion-text-wrap">Totaal echt dakvlak<p>schuine daken op ware grootte</p></IonLabel>
                            <IonNote slot="end" className="r360-row-title">{Math.round(totaalSchuin)} m²</IonNote>
                          </IonItem>
                        )}
                        {openingen > 0 && (
                          <>
                            <IonItem>
                              <IonLabel className="ion-text-wrap">Min lichtstraten en glas<p>daar komt geen dakbedekking</p></IonLabel>
                              <IonNote slot="end">- {Math.round(openingen)} m²</IonNote>
                            </IonItem>
                            <IonItem data-testid="netto">
                              <IonLabel className="r360-row-title">Netto dakbedekking</IonLabel>
                              <IonNote slot="end" className="r360-row-title">{Math.round(totaalSchuin - openingen)} m²</IonNote>
                            </IonItem>
                          </>
                        )}
                        {nogNakijken > 0 && (
                          <IonItem lines="none">
                            <IonLabel className="ion-text-wrap r360-waarschuwing">
                              {nogNakijken === 1 ? '1 deel' : `${nogNakijken} delen`} met een stippellijn: de herkenning twijfelt, controleer op het dak.
                            </IonLabel>
                          </IonItem>
                        )}
                        {bronnenRegel && (
                          <IonItem lines="none">
                            <IonLabel className="ion-text-wrap"><p className="r360-small">Herkend met {bronnenRegel}</p></IonLabel>
                          </IonItem>
                        )}
                      </IonList>
                    )}

                    {tekening?.detectie && delen.length > 0 && !alleenBagContour && (
                      <>
                        <div className="r360-form__actions">
                          <IonButton expand="block" fill="outline" routerLink={`/gebouwen/${b.id}/aanpassen?versie=${gekozen}`} data-testid="tekening-aanpassen">
                            Tekening aanpassen op luchtfoto
                          </IonButton>
                        </div>
                        <p className="r360-uitleg">Sleep de hoeken van een dakdeel naar de echte dakrand op de luchtfoto. Wordt een nieuwe versie.</p>
                      </>
                    )}
                    {tekening?.detectie && delen.length > 0 && (
                      <>
                        {pdfFout && <Melding tekst={pdfFout} />}
                        <div className="r360-form__actions">
                          <IonButton expand="block" fill="outline" onClick={pdfMaken} disabled={pdfBezig} data-testid="pdf-maken">
                            {pdfBezig ? <IonSpinner name="crescent" /> : 'PDF van de daktekening'}
                          </IonButton>
                        </div>
                        <p className="r360-uitleg">De PDF toont de tekening met de lagen die nu aan staan. Zet bijvoorbeeld Maatvoering en Daknummers aan voor een tekening met alle maten.</p>
                      </>
                    )}
                    {!alleenBagContour && versie?.source_type === 'auto_detected' && pandVanVersie && (
                      <>
                        {bagFout && <Melding tekst={bagFout} />}
                        <div className="r360-form__actions">
                          <IonButton expand="block" fill="outline" onClick={() => herkennen(pandVanVersie)} disabled={herkenBezig} data-testid="opnieuw-herkennen">
                            {herkenBezig ? <IonSpinner name="crescent" /> : 'Dak opnieuw herkennen'}
                          </IonButton>
                        </div>
                        <p className="r360-uitleg">Maakt een nieuwe versie met de nieuwste herkenning. De huidige versie blijft bewaard.</p>
                      </>
                    )}
                    {alleenBagContour && pandVanVersie && (
                      <>
                        <Melding tekst="Deze tekening is alleen de omtrek van het pand uit de BAG. Laat de daken automatisch herkennen voor een tekening met alle dakdelen en luifels (wordt een nieuwe versie)." />
                        {bagFout && <Melding tekst={bagFout} />}
                        <div className="r360-form__actions">
                          <IonButton expand="block" onClick={() => herkennen(pandVanVersie)} disabled={herkenBezig} data-testid="herken-dak">
                            {herkenBezig ? <IonSpinner name="crescent" /> : 'Dak automatisch herkennen'}
                          </IonButton>
                        </div>
                      </>
                    )}

                    <div className="r360-section">Versies</div>
                    <IonList inset>
                      {versies.map(v => (
                        <IonItem key={v.id} button detail={false} onClick={() => setGekozen(v.id)}
                          className={v.id === gekozen ? 'r360-gekozen' : ''}>
                          <IonLabel>
                            <h2 className="r360-row-title">Versie {v.version_number} · {bronNaam[v.source_type]}</h2>
                            <p>{datum(v.created_at)}{v.state === 'published' ? ' · huidige' : ''}</p>
                          </IonLabel>
                          {v.id === gekozen && <IonNote slot="end">Getoond</IonNote>}
                        </IonItem>
                      ))}
                    </IonList>
                  </>
                )}
                </div>
                </div>
              </>
            )}
        </div>
      </IonContent>
    </IonPage>
  );
}

function Rij({ label, waarde }: { label: string; waarde: string }) {
  return (
    <IonItem>
      <IonLabel>{label}</IonLabel>
      <IonNote slot="end" className="r360-waarde">{waarde}</IonNote>
    </IonItem>
  );
}

const maat2 = (m: number) => m.toLocaleString(locale(), { minimumFractionDigits: 1, maximumFractionDigits: 1 });

// "AHN hoogtekaart, 3D BAG (meting 2022) en luchtfoto PDOK (alle CC BY 4.0)" voor onder de legenda en in de PDF.
function herkendMet(b: HerkenBronnen | undefined): string | null {
  if (!b || (!b.bag3d && !b.luchtfoto)) return null;
  const namen = ['AHN-hoogtekaart'];
  if (b.bag3d) namen.push(`3D BAG van TU Delft${b.bag3d.jaar ? ` (meting ${b.bag3d.jaar})` : ''}`);
  if (b.luchtfoto) namen.push('luchtfoto van PDOK');
  return `${namen.slice(0, -1).join(', ')} en ${namen[namen.length - 1]} (alle CC BY 4.0)`;
}

// Kolommen uit een ingelezen gebouwenlijst die nergens anders bij horen (alleen kantoor).
function GebouwImportGegevens({ t, gebouwId }: { t: string; gebouwId: string }) {
  const [info, setInfo] = useState<Awaited<ReturnType<typeof importInfo>>>([]);
  useEffect(() => { importInfo(t, gebouwId).then(setInfo).catch(() => setInfo([])); }, [t, gebouwId]);
  if (info.length === 0) return null;
  return (
    <>
      <div className="r360-section">Uit ingelezen lijst</div>
      <IonList inset>
        {info.flatMap((i, n) => Object.entries(i.extra).map(([k, v]) => <Rij key={`${n}-${k}`} label={k} waarde={v} />))}
      </IonList>
      <p className="r360-uitleg">Uit {info.map(i => i.bestand || 'lijst').filter((x, n, a) => a.indexOf(x) === n).join(', ')}.</p>
    </>
  );
}
