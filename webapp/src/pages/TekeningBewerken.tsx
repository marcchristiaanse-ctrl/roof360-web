// Daktekening aanpassen op de luchtfoto: tik een dakdeel aan en sleep de hoekpunten naar de echte dakrand.
// De luchtfoto is een hulpmiddel: jij beslist waar de rand ligt. Opslaan maakt een nieuwe versie
// ("Gecorrigeerd"); de oude versie blijft bewaard.
import {
  IonBackButton, IonButton, IonButtons, IonContent, IonHeader, IonPage, IonSpinner, IonTitle, IonToolbar,
} from '@ionic/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useHistory, useLocation, useParams } from 'react-router-dom';
import { korteNaam, lijnen as alleLijnen, naam, nakijken, oppervlakte, zelfdeLijn } from '../components/DakTekening';
import {
  besteVersie, haalGebouw, haalTekening, haalVersies,
  type DakDeel, type MeetLijn, type RDPunt, type Tekening, type TekeningVersie,
} from '../gegevens';
import { bewaarTekening } from '../opslaan';
import { haalBuren, haalPandOpId, type BagPand } from '../bag';
import {
  AANSLUIT_MARGE, binnen, bijwerken, deelOp, deelOpp, deelWeg, groep, sluitAan, voegPandToe, haalWeg, kopie, LUCHTFOTO_BRON, luchtfotoUrl, springNaar, verplaats, voegToe,
  type PuntRef, type Vak,
} from '../bewerken';
import { useBedrijf } from '../useBedrijf';
import { Melding, NietIngelogd } from './Gebouwen';
import './Gebouwen.css';
import './TekeningBewerken.css';
import { locale } from '../taal';

type Stand = { delen: DakDeel[]; metingen: MeetLijn[] };
type Kijk = { x: number; y: number; w: number; h: number }; // viewBox; in de SVG is y = -RD y (noord boven)
type Sleep =
  | { soort: 'punt'; refs: PuntRef[]; pointer: number; waar: RDPunt }
  | { soort: 'schuif'; pointer: number; vorig: { x: number; y: number }; bewogen: number; start: { x: number; y: number } }
  | { soort: 'knijp' };
const VINGER = 14; // px: zo dichtbij springt een punt naar een hoek of lijn

export default function TekeningBewerken() {
  const { id } = useParams<{ id: string }>();
  const zoek = new URLSearchParams(useLocation().search);
  const history = useHistory();
  const { sessie, laden, fout: bedrijfFout, bedrijf } = useBedrijf();
  const [versie, setVersie] = useState<TekeningVersie | null | undefined>(undefined);
  const [tekening, setTekening] = useState<Tekening | null>(null);
  const [fout, setFout] = useState<string | null>(null);
  const [delen, setDelen] = useState<DakDeel[]>([]);
  const [metingen, setMetingen] = useState<MeetLijn[]>([]); // ingemeten maten schuiven mee met hun hoekpunten
  const [terug, setTerug] = useState<Stand[]>([]); // voor "Ongedaan maken"
  const [gekozen, setGekozen] = useState<number | null>(null);
  const [punt, setPunt] = useState<RDPunt | null>(null);
  const [sprong, setSprong] = useState<RDPunt | null>(null);
  const [kijk, setKijk] = useState<Kijk | null>(null);
  const [foto, setFoto] = useState(true);
  const [fotoFout, setFotoFout] = useState(false);
  const [bagAan, setBagAan] = useState(true);
  // Andere BAG-panden vlak naast de tekening: soms is een gebouw twee panden en herkent de server er maar één.
  const [buren, setBuren] = useState<BagPand[]>([]);
  const [buur, setBuur] = useState<BagPand | null>(null);
  const [bagRingen, setBagRingen] = useState<RDPunt[][]>([]);
  const [fotoSchuif, setFotoSchuif] = useState({ x: 0, y: 0 });
  const [schuifOpen, setSchuifOpen] = useState(false);
  const [opslaan, setOpslaan] = useState<'bezig' | 'klaar' | null>(null);
  const [melding, setMelding] = useState<string | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const [maat, setMaat] = useState({ b: 1, h: 1 });
  const sleep = useRef<Sleep | null>(null);
  const vingers = useRef(new Map<number, { x: number; y: number }>());

  // Versie laden: die uit de link, anders de beste (zoals op het gebouwscherm).
  useEffect(() => {
    if (!bedrijf) return;
    let actief = true;
    Promise.all([haalGebouw(bedrijf.tenant_id, id), haalVersies(bedrijf.tenant_id, id)])
      .then(async ([link, versies]) => {
        if (!link) throw new Error('Dit gebouw is niet gevonden bij je bedrijf.');
        const v = versies.find(x => x.id === zoek.get('versie')) ?? besteVersie(versies) ?? null;
        if (!actief) return;
        setVersie(v);
        if (!v) return;
        const t = await haalTekening(v.id);
        if (!actief) return;
        setTekening(t);
        setDelen(kopie((t.detectie?.parts ?? []).filter(d => d.rings?.[0]?.length >= 3)));
        setMetingen(t.detectie?.measuredEdges ?? []);
        const eigen = t.detectie?.bagRings as RDPunt[][] | undefined;
        if (Array.isArray(eigen) && eigen.length) setBagRingen(eigen);
        else if (v.bag_pand_id) haalPandOpId(v.bag_pand_id, { lat: link.building?.latitude ?? null, lon: link.building?.longitude ?? null })
          .then(p => actief && p && setBagRingen(p.vlakken.flat())).catch(() => undefined);
      })
      .catch(e => actief && setFout((e as Error).message));
    return () => { actief = false; };
  }, [bedrijf?.tenant_id, id]);

  // Het vak om het dak (+15 m) bepaalt de luchtfoto en de eerste uitsnede. Eén keer, zodat de foto niet steeds opnieuw laadt.
  useEffect(() => {
    const ringen = (tekening?.detectie?.parts ?? []).map(d => d.rings?.[0] ?? []).filter(r => r.length >= 3);
    if (!ringen.length) return;
    let actief = true;
    haalBuren([{ id: tekening?.detectie?.pandID ?? '', status: null, bouwjaar: null, vlakken: ringen.map(r => [r]) }], 40)
      .then(b => {
        if (!actief) return;
        const ps = ringen.flat();
        const [x0, x1, y0, y1] = [Math.min(...ps.map(q => q.x)), Math.max(...ps.map(q => q.x)), Math.min(...ps.map(q => q.y)), Math.max(...ps.map(q => q.y))];
        // Alleen panden die tegen de tekening aan liggen (binnen 5 m), groter dan 20 m².
        setBuren(b.filter(p => {
          const q = p.vlakken.flat(2);
          const opp = p.vlakken.reduce((t, v) => t + deelOpp({ rings: v } as DakDeel), 0);
          return opp > 20 && Math.min(...q.map(a => a.x)) < x1 + 5 && Math.max(...q.map(a => a.x)) > x0 - 5
            && Math.min(...q.map(a => a.y)) < y1 + 5 && Math.max(...q.map(a => a.y)) > y0 - 5;
        }));
      });
    return () => { actief = false; };
  }, [tekening]);

  const vak = useMemo<Vak | null>(() => {
    const p = [...(tekening?.detectie?.parts ?? []).flatMap(d => d.rings?.flat() ?? []), ...buren.flatMap(b => b.vlakken.flat(2))];
    if (!p.length) return null;
    const r = (v: number, naarBoven: boolean) => (naarBoven ? Math.ceil(v) : Math.floor(v));
    return {
      minX: r(Math.min(...p.map(q => q.x)) - 15, false), minY: r(Math.min(...p.map(q => q.y)) - 15, false),
      maxX: r(Math.max(...p.map(q => q.x)) + 15, true), maxY: r(Math.max(...p.map(q => q.y)) + 15, true),
    };
  }, [tekening, buren]);
  const passend = (): Kijk | null => vak && { x: vak.minX + 10, y: -vak.maxY + 10, w: vak.maxX - vak.minX - 20, h: vak.maxY - vak.minY - 20 };
  useEffect(() => { setKijk(passend()); }, [vak]);

  // Grootte van de tekening op het scherm, voor het omrekenen van vinger-pixels naar meters.
  useEffect(() => {
    const el = svgRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setMaat({ b: el.clientWidth || 1, h: el.clientHeight || 1 }));
    ro.observe(el);
    return () => ro.disconnect();
  }, [kijk != null]);
  const mpp = kijk ? Math.max(kijk.w / maat.b, kijk.h / maat.h) : 0.05; // meter per pixel

  const naarRD = (cx: number, cy: number): RDPunt | null => {
    const m = svgRef.current?.getScreenCTM();
    if (!m) return null;
    const p = new DOMPoint(cx, cy).matrixTransform(m.inverse());
    return { x: p.x, y: -p.y };
  };

  const bewaarStand = () => setTerug(t => [...t.slice(-30), { delen, metingen }]);
  function wijzig(nieuw: DakDeel[]) {
    bewaarStand();
    setDelen(nieuw);
    setOpslaan(null);
  }
  function ongedaan() {
    if (!terug.length) return;
    setDelen(terug[terug.length - 1].delen);
    setMetingen(terug[terug.length - 1].metingen);
    setTerug(t => t.slice(0, -1));
    setPunt(null); setOpslaan(null);
  }

  // Waar een gesleept punt naartoe mag springen: hoeken en lijnen van de andere delen en van de BAG-omtrek.
  function springDoelen(refs: PuntRef[]) {
    const eigen = new Set(refs.map(r => `${r.d}/${r.r}/${r.i}`));
    const hoeken: RDPunt[] = [], lijnen: [RDPunt, RDPunt][] = [];
    delen.forEach((deel, d) => deel.rings.forEach((ring, r) => ring.forEach((q, i) => {
      const j = (i + 1) % ring.length;
      if (!eigen.has(`${d}/${r}/${i}`)) hoeken.push(q);
      if (!eigen.has(`${d}/${r}/${i}`) && !eigen.has(`${d}/${r}/${j}`)) lijnen.push([q, ring[j]]);
    })));
    if (bagAan) for (const ring of bagRingen) ring.forEach((q, i) => { hoeken.push(q); lijnen.push([q, ring[(i + 1) % ring.length]]); });
    return { hoeken, lijnen };
  }

  function omlaag(e: React.PointerEvent<SVGSVGElement>) {
    const el = e.currentTarget;
    el.setPointerCapture(e.pointerId);
    vingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (vingers.current.size >= 2) { sleep.current = { soort: 'knijp' }; return; }
    const doel = (e.target as Element).closest('[data-punt],[data-midden]') as SVGElement | null;
    const p = naarRD(e.clientX, e.clientY);
    if (doel && p && gekozen != null) {
      const [d, r, i] = (doel.dataset.punt ?? doel.dataset.midden!).split('/').map(Number);
      const ring = delen[d].rings[r];
      let nu = delen, plek = ring[i];
      if (doel.dataset.midden) { // nieuw punt midden op de lijn, en meteen slepen
        const a = ring[i], b = ring[(i + 1) % ring.length];
        plek = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        nu = voegToe(delen, a, b, plek);
      }
      bewaarStand();
      setDelen(nu);
      setPunt(plek); setOpslaan(null);
      sleep.current = { soort: 'punt', refs: groep(nu, plek), pointer: e.pointerId, waar: plek };
      return;
    }
    sleep.current = { soort: 'schuif', pointer: e.pointerId, vorig: { x: e.clientX, y: e.clientY }, bewogen: 0, start: { x: e.clientX, y: e.clientY } };
  }

  function beweeg(e: React.PointerEvent<SVGSVGElement>) {
    const oud = vingers.current.get(e.pointerId);
    if (!oud) return;
    const s = sleep.current;
    if (s?.soort === 'knijp' && vingers.current.size >= 2 && kijk) {
      const [a, b] = [...vingers.current.entries()].map(([k, v]) => k === e.pointerId ? { x: e.clientX, y: e.clientY } : v);
      const [a0, b0] = [...vingers.current.values()];
      const d0 = Math.hypot(a0.x - b0.x, a0.y - b0.y), d1 = Math.hypot(a.x - b.x, a.y - b.y);
      const m0 = naarRD((a0.x + b0.x) / 2, (a0.y + b0.y) / 2), m1 = naarRD((a.x + b.x) / 2, (a.y + b.y) / 2);
      if (m0 && m1 && d1 > 0) zoom(d0 / d1, m1, { x: m0.x - m1.x, y: m0.y - m1.y });
    } else if (s?.soort === 'punt' && s.pointer === e.pointerId) {
      const p = naarRD(e.clientX, e.clientY);
      if (p) {
        const { hoeken, lijnen } = springDoelen(s.refs);
        const doel = springNaar(p, hoeken, lijnen, VINGER * mpp);
        setDelen(d => verplaats(d, s.refs, doel.punt));
        const van = s.waar, op = (q: RDPunt) => Math.hypot(q.x - van.x, q.y - van.y) <= 0.01;
        setMetingen(ms => ms.map(m => op(m.start) || op(m.end)
          ? { ...m, start: op(m.start) ? { ...doel.punt } : m.start, end: op(m.end) ? { ...doel.punt } : m.end } : m));
        s.waar = doel.punt;
        setPunt(doel.punt);
        setSprong(doel.soort ? doel.punt : null);
      }
    } else if (s?.soort === 'schuif' && s.pointer === e.pointerId && kijk) {
      const a = naarRD(s.vorig.x, s.vorig.y), b = naarRD(e.clientX, e.clientY);
      s.bewogen = Math.max(s.bewogen, Math.hypot(e.clientX - s.start.x, e.clientY - s.start.y));
      s.vorig = { x: e.clientX, y: e.clientY };
      if (a && b && s.bewogen > 6) setKijk(k => k && { ...k, x: k.x - (b.x - a.x), y: k.y + (b.y - a.y) });
    }
    vingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
  }

  function omhoog(e: React.PointerEvent<SVGSVGElement>) {
    const s = sleep.current;
    vingers.current.delete(e.pointerId);
    if (s?.soort === 'schuif' && s.bewogen <= 6) { // tik: dakdeel kiezen of loslaten
      const p = naarRD(e.clientX, e.clientY);
      const d = p ? deelOp(delen, p) : null;
      setGekozen(d); setPunt(null); setMelding(null);
      // Geen dakdeel aangetikt: misschien een BAG-pand ernaast dat nog niet in de tekening staat.
      setBuur(d == null && p && bagAan ? zichtbareBuren.find(b => b.vlakken.some(v => binnen(p, { rings: v } as DakDeel))) ?? null : null);
      if (d != null && d !== gekozen) toonDeel(delen[d]);
    }
    if (s?.soort === 'punt') setSprong(null);
    if (vingers.current.size === 0) sleep.current = null;
  }

  // Inzoomen rond punt m (RD); verschuiving = extra schuiven (bij knijpen met twee vingers).
  function zoom(factor: number, m: RDPunt, verschuiving = { x: 0, y: 0 }) {
    setKijk(k => {
      if (!k || !vak) return k;
      const max = Math.max(vak.maxX - vak.minX, vak.maxY - vak.minY) * 1.5;
      const w = Math.min(max, Math.max(4, k.w * factor)), f = w / k.w;
      const mx = m.x, my = -m.y;
      return { x: mx - (mx - k.x) * f + verschuiving.x, y: my - (my - k.y) * f - verschuiving.y, w, h: k.h * f };
    });
  }
  function wiel(e: React.WheelEvent<SVGSVGElement>) {
    const p = naarRD(e.clientX, e.clientY);
    if (p) zoom(e.deltaY > 0 ? 1.15 : 1 / 1.15, p);
  }
  // Inzoomen op een gekozen dakdeel, zodat je de hoeken goed kunt pakken (alleen inzoomen, nooit uit).
  function toonDeel(d: DakDeel) {
    const ps = d.rings.flat();
    const minX = Math.min(...ps.map(q => q.x)), maxX = Math.max(...ps.map(q => q.x));
    const minY = Math.min(...ps.map(q => q.y)), maxY = Math.max(...ps.map(q => q.y));
    const rand = Math.max(maxX - minX, maxY - minY) * 0.15 + 2;
    setKijk(k => {
      if (!k) return k;
      const f = Math.min(1, Math.max((maxX - minX + 2 * rand) / k.w, (maxY - minY + 2 * rand) / k.h));
      const w = k.w * f, h = k.h * f;
      return { x: (minX + maxX) / 2 - w / 2, y: -(minY + maxY) / 2 - h / 2, w, h };
    });
  }
  const midden = (): RDPunt => kijk ? { x: kijk.x + kijk.w / 2, y: -(kijk.y + kijk.h / 2) } : { x: 0, y: 0 };

  function puntWeg() {
    if (!punt) return;
    const nieuw = haalWeg(delen, punt);
    if (!nieuw) { setMelding('Dit punt kan niet weg: een dakdeel heeft minstens 3 hoeken nodig.'); return; }
    wijzig(nieuw); setPunt(null); setMelding(null);
  }
  // Een deel dat er niet hoort (bijvoorbeeld een koelunit die als lichtstraat is herkend) helemaal weghalen.
  function deelWeghalen() {
    if (gekozen == null) return;
    wijzig(deelWeg(delen, gekozen));
    setGekozen(null); setPunt(null); setMelding(null);
  }
  function pandToevoegen() {
    if (!buur) return;
    const nieuw = voegPandToe(delen, buur.id, buur.vlakken);
    wijzig(nieuw);
    setBuur(null); setGekozen(nieuw.length - 1);
  }
  // Een los dakdeel laten aansluiten op de delen ernaast (gaten tot 3 m dicht), zodat ze een rand delen.
  function deelAansluiten() {
    if (gekozen == null) return;
    const anderen = delen.filter((_, i) => i !== gekozen);
    const [aangepast, vast] = sluitAan(anderen, delen[gekozen], AANSLUIT_MARGE);
    if (JSON.stringify(vast.rings) === JSON.stringify(delen[gekozen].rings) && JSON.stringify(aangepast) === JSON.stringify(anderen)) {
      setMelding(`Geen ander dakdeel binnen ${AANSLUIT_MARGE} m van dit deel.`); return;
    }
    const nieuw = [...aangepast];
    nieuw.splice(gekozen, 0, bijwerken([], [vast])[0]);
    wijzig(nieuw); setMelding(null);
  }
  function deelKlopt() {
    if (gekozen == null) return;
    wijzig(delen.map((d, i) => i === gekozen ? { ...d, zekerheid: 'zeker', toelichting: undefined } : d));
  }

  const zichtbareBuren = buren.filter(b => {
    const ps = b.vlakken.flat(2);
    const m = ps.reduce((t, q) => ({ x: t.x + q.x / ps.length, y: t.y + q.y / ps.length }), { x: 0, y: 0 });
    return deelOp(delen, m) == null; // al (deels) getekend? dan niet meer aanbieden
  });
  const origineel = useMemo(() => (tekening?.detectie?.parts ?? []).filter(d => d.rings?.[0]?.length >= 3), [tekening]);
  const gewijzigd = JSON.stringify(delen) !== JSON.stringify(origineel);
  // Een verschoven maat die niet meer past bij de getekende lengte wordt op het gebouwscherm vanzelf oranje gemeld.

  async function bewaar() {
    if (!bedrijf || !versie || !tekening?.detectie) return;
    setOpslaan('bezig'); setFout(null);
    try {
      const nieuw = bijwerken(origineel, delen);
      const lijnenNu = alleLijnen(nieuw);
      // Ingemeten maten schuiven mee met hun hoekpunten; een lijn die je in tweeën knipt, verliest zijn maat.
      const maten = metingen.filter(m => lijnenNu.some(l => zelfdeLijn(l, m.start, m.end)));
      const schaal = versie.scale_factor ?? 1;
      const detectie = { ...tekening.detectie, parts: nieuw, measuredEdges: maten, isEdited: true };
      const totaal = nieuw.filter(d => d.kind === 'roof').reduce((t, d) => t + oppervlakte(d, schaal, tekening.dakvlakken), 0);
      await bewaarTekening(bedrijf.tenant_id, id, {
        source_type: versie.source_type === 'measured' ? 'measured' : 'corrected',
        source_app: 'measure_web',
        bag_pand_id: versie.bag_pand_id ?? tekening.detectie.pandID ?? null,
        detection_json: detectie,
        original_detection_json: tekening.origineel ?? tekening.detectie,
        roof_planes_json: tekening.dakvlakken,
        scale_factor: schaal,
        total_area_m2: totaal,
        client_created_at: new Date().toISOString(),
      });
      setOpslaan('klaar');
      history.goBack(); // terug naar het gebouw; dat laadt de nieuwe versie
    } catch (e) { setFout((e as Error).message); setOpslaan(null); }
  }

  const deel = gekozen != null ? delen[gekozen] : null;
  const r = VINGER * 0.6 * mpp; // straal van een hoekpunt op het scherm (ca. 8 px)
  const pad = (ringen: RDPunt[][]) => ringen.map(q => 'M' + q.map(p => `${p.x.toFixed(2)},${(-p.y).toFixed(2)}`).join('L') + 'Z').join(' ');

  return (
    <IonPage>
      <IonHeader translucent>
        <IonToolbar>
          <IonButtons slot="start"><IonBackButton defaultHref={`/gebouwen/${id}`} text="Gebouw" /></IonButtons>
          <IonTitle>Tekening aanpassen</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent fullscreen className="r360-form">
        <div className="r360-form__body">
          {laden ? <div className="r360-midden"><IonSpinner name="crescent" /></div>
            : !sessie ? <NietIngelogd />
            : bedrijfFout ? <Melding tekst={bedrijfFout} />
            : fout && !tekening ? <Melding tekst={fout} />
            : versie === null ? <Melding tekst="Dit gebouw heeft nog geen daktekening om aan te passen." />
            : !tekening || !kijk || !vak ? <div className="r360-midden"><IonSpinner name="crescent" /></div>
            : (
              <>
                <div className="r360-lagen" role="group" aria-label="Lagen">
                  {([['foto', 'Luchtfoto', foto, setFoto], ['bag', 'BAG', bagAan, setBagAan]] as const).map(([k, tekst, aan, zet]) => (
                    (k !== 'bag' || bagRingen.length > 0) &&
                    <button key={k} type="button" className={aan ? 'r360-laag r360-laag--aan' : 'r360-laag'} aria-pressed={aan}
                      data-testid={`laag-${k}`} onClick={() => zet(!aan)}>
                      <span className="r360-laag__vink" aria-hidden="true">{aan ? '✓' : ''}</span>{tekst}
                    </button>
                  ))}
                  {foto && <button type="button" className="r360-laag" onClick={() => setSchuifOpen(!schuifOpen)} data-testid="foto-schuiven">Foto ligt scheef?</button>}
                </div>
                {foto && schuifOpen && (
                  <div className="r360-fotoschuif">
                    <span>Schuif de foto tot de dakranden op de BAG-lijn vallen (de foto is soms iets scheef gefotografeerd).</span>
                    <div className="r360-fotoschuif__knoppen">
                      {([['←', -0.25, 0], ['↑', 0, 0.25], ['↓', 0, -0.25], ['→', 0.25, 0]] as const).map(([t, dx, dy]) => (
                        <button key={t} type="button" onClick={() => setFotoSchuif(s => ({ x: s.x + dx, y: s.y + dy }))}>{t}</button>
                      ))}
                      <button type="button" onClick={() => setFotoSchuif({ x: 0, y: 0 })}>Terug</button>
                    </div>
                    {(fotoSchuif.x !== 0 || fotoSchuif.y !== 0) && <span className="r360-small">
                      {Math.abs(fotoSchuif.x).toLocaleString(locale())} m {fotoSchuif.x >= 0 ? 'oost' : 'west'}, {Math.abs(fotoSchuif.y).toLocaleString(locale())} m {fotoSchuif.y >= 0 ? 'noord' : 'zuid'}</span>}
                  </div>
                )}
                <div className="r360-bewerk-kader">
                  <svg ref={svgRef} className="r360-bewerk" viewBox={`${kijk.x} ${kijk.y} ${kijk.w} ${kijk.h}`}
                    onPointerDown={omlaag} onPointerMove={beweeg} onPointerUp={omhoog} onPointerCancel={omhoog} onWheel={wiel}
                    data-testid="bewerk-tekening" role="img" aria-label="Daktekening op de luchtfoto">
                    <rect x={vak.minX} y={-vak.maxY} width={vak.maxX - vak.minX} height={vak.maxY - vak.minY} className="r360-bewerk__grond" />
                    {foto && !fotoFout && <image href={luchtfotoUrl(vak)} x={vak.minX + fotoSchuif.x} y={-vak.maxY - fotoSchuif.y}
                      width={vak.maxX - vak.minX} height={vak.maxY - vak.minY} preserveAspectRatio="none" onError={() => setFotoFout(true)} />}
                    {bagAan && zichtbareBuren.map(b => <path key={b.id} d={pad(b.vlakken.flat())} fillRule="evenodd" vectorEffect="non-scaling-stroke"
                      className={b === buur ? 'r360-bewerk__buur r360-bewerk__buur--gekozen' : 'r360-bewerk__buur'} />)}
                    {bagAan && bagRingen.map((ring, i) => <path key={i} d={pad([ring])} className="r360-bewerk__bag" vectorEffect="non-scaling-stroke" />)}
                    {delen.map((d, i) => (
                      <path key={i} d={pad(d.rings)} fillRule="evenodd" vectorEffect="non-scaling-stroke"
                        className={['r360-bewerk__deel', i === gekozen && 'r360-bewerk__deel--gekozen', nakijken(d) && 'r360-bewerk__deel--nakijken', d.kind === 'canopy' && 'r360-bewerk__deel--luifel'].filter(Boolean).join(' ')} />
                    ))}
                    {delen.map((d, i) => (
                      <text key={`n${i}`} x={d.labelPoint.x} y={-d.labelPoint.y} fontSize={13 * mpp} textAnchor="middle" className="r360-bewerk__naam" pointerEvents="none">{korteNaam(d)}</text>
                    ))}
                    {deel && gekozen != null && deel.rings.map((ring, ri) => ring.map((a, i) => {
                      const b = ring[(i + 1) % ring.length];
                      const lang = Math.hypot(b.x - a.x, b.y - a.y) / mpp > 44; // alleen een +-knop als er ruimte is
                      return lang && (
                        <g key={`m${ri}-${i}`} data-midden={`${gekozen}/${ri}/${i}`} className="r360-bewerk__midden">
                          <circle cx={(a.x + b.x) / 2} cy={-(a.y + b.y) / 2} r={r * 0.8} />
                          <path d={`M${(a.x + b.x) / 2 - r * 0.45},${-(a.y + b.y) / 2}h${r * 0.9}M${(a.x + b.x) / 2},${-(a.y + b.y) / 2 - r * 0.45}v${r * 0.9}`} vectorEffect="non-scaling-stroke" />
                        </g>
                      );
                    }))}
                    {deel && gekozen != null && (() => {
                      // Liggen hoeken op het scherm bijna op elkaar (zoals bij een zigzag-rand), dan tonen we er één;
                      // zoom in om de andere te pakken.
                      const getoond: RDPunt[] = [];
                      return deel.rings.map((ring, ri) => ring.map((p, i) => {
                      const actief = punt && Math.hypot(p.x - punt.x, p.y - punt.y) < 0.01;
                      if (!actief && getoond.some(q => Math.hypot(q.x - p.x, q.y - p.y) < r * 1.8)) return null;
                      getoond.push(p);
                      return <circle key={`p${ri}-${i}`} data-punt={`${gekozen}/${ri}/${i}`} cx={p.x} cy={-p.y} r={actief ? r * 1.3 : r}
                        className={actief ? 'r360-bewerk__punt r360-bewerk__punt--actief' : 'r360-bewerk__punt'} vectorEffect="non-scaling-stroke" />;
                    }));
                    })()}
                    {sprong && <circle cx={sprong.x} cy={-sprong.y} r={r * 2} className="r360-bewerk__sprong" vectorEffect="non-scaling-stroke" pointerEvents="none" />}
                  </svg>
                  <div className="r360-bewerk__zoom">
                    <button type="button" aria-label="Inzoomen" onClick={() => zoom(1 / 1.5, midden())}>+</button>
                    <button type="button" aria-label="Uitzoomen" onClick={() => zoom(1.5, midden())}>−</button>
                    <button type="button" aria-label="Hele dak" onClick={() => setKijk(passend())}>⤢</button>
                  </div>
                </div>
                {foto && <p className="r360-bron">{fotoFout ? 'De luchtfoto kon niet worden geladen. Controleer je internet of probeer het later opnieuw.' : LUCHTFOTO_BRON}</p>}

                <div className="r360-bewerk__paneel" data-testid="bewerk-paneel">
                  {buur ? (
                    <>
                      <p><b>BAG-pand {buur.id}</b>{buur.bouwjaar ? ` · bouwjaar ${buur.bouwjaar}` : ''} · {Math.round(buur.vlakken.reduce((t, v) => t + deelOpp({ rings: v } as DakDeel), 0))} m²</p>
                      <p className="r360-small">Dit pand staat nog niet in de tekening. Hoort het bij dit gebouw, voeg het dan toe als dak.
                        Je krijgt de omtrek uit de BAG; pas de hoeken daarna aan op de foto.</p>
                      <div className="r360-bewerk__acties">
                        <IonButton size="small" onClick={pandToevoegen} data-testid="pand-toevoegen">Toevoegen als dak</IonButton>
                        <IonButton size="small" fill="clear" onClick={() => setBuur(null)}>Annuleren</IonButton>
                      </div>
                    </>
                  ) : !deel ? (
                    <p>Tik op een dakdeel. Sleep dan de blauwe punten naar de echte dakrand op de foto. Met <b>+</b> midden op een lijn
                      maak je een extra hoek. Zoom in met twee vingers of met de knoppen.
                      {zichtbareBuren.length > 0 && <> Grijze vlakken zijn BAG-panden ernaast: tik erop om er een dak bij te maken.</>}</p>
                  ) : (
                    <>
                      <p><b>{naam(deel)}</b> · {Math.round(deelOpp(deel))} m²
                        {nakijken(deel) && <span className="r360-waarschuwing"> · controleren{deel.toelichting ? `: ${deel.toelichting}` : ''}</span>}</p>
                      <p className="r360-small">{punt ? 'Sleep het punt. Het springt naar een hoek of lijn van een ander dakdeel of de BAG-omtrek in de buurt.' : 'Sleep een blauw punt, of tik op + voor een extra hoek.'}</p>
                      <div className="r360-bewerk__acties">
                        {punt && <IonButton size="small" fill="outline" color="danger" onClick={puntWeg} data-testid="punt-weg">Punt weghalen</IonButton>}
                        {nakijken(deel) && <IonButton size="small" fill="outline" onClick={deelKlopt} data-testid="deel-klopt">Dit deel klopt</IonButton>}
                        <IonButton size="small" fill="outline" onClick={deelAansluiten} data-testid="deel-aansluiten">Aansluiten op buren</IonButton>
                        <IonButton size="small" fill="outline" color="danger" onClick={deelWeghalen} data-testid="deel-weg">Deel weghalen</IonButton>
                        <IonButton size="small" fill="clear" onClick={() => { setGekozen(null); setPunt(null); }}>Klaar met dit deel</IonButton>
                      </div>
                    </>
                  )}
                  {melding && <p className="r360-waarschuwing">{melding}</p>}
                </div>
                {fout && <Melding tekst={fout} />}
                <div className="r360-form__actions r360-knoppen">
                  <IonButton expand="block" onClick={bewaar} disabled={!gewijzigd || opslaan === 'bezig'} data-testid="bewerk-opslaan">
                    {opslaan === 'bezig' ? <IonSpinner name="crescent" /> : 'Opslaan (nieuwe versie)'}
                  </IonButton>
                  <IonButton expand="block" fill="outline" onClick={ongedaan} disabled={!terug.length} data-testid="ongedaan">Ongedaan maken</IonButton>
                </div>
                <p className="r360-uitleg">De luchtfoto is een hulpmiddel: controleer op het dak wat je niet van boven ziet. De huidige versie
                  blijft bewaard. Een ingemeten maat schuift mee; past hij daarna niet meer, dan meldt het gebouwscherm dat.</p>
              </>
            )}
        </div>
      </IonContent>
    </IonPage>
  );
}

