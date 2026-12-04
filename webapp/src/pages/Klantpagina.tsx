// De klantpagina (zonder inloggen): "Uw pand" met dak en historie, wat we voor u kunnen doen,
// en "Heeft u nog een pand?". Zie klantpagina.ts voor hoe de geheime link werkt.
import { IonContent, IonPage, IonSpinner } from '@ionic/react';
import { useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { DakTekening, welkDak, type Stip } from '../components/DakTekening';
import { haalPanden, volledigAdres, zoekAdressen, type BagAdres } from '../bag';
import { tekeningUitPand } from '../bagTekening';
import { herkenDak } from '../dakherkenning';
import type { DakDeel } from '../gegevens';
import { aanvraagNamen, haalKlantPand, stuurAanvraag, type AanvraagSoort, type KlantHistorie, type KlantPand } from '../klantpagina';
import './Klantpagina.css';

const dag = (iso: string) => new Date(iso).toLocaleDateString('nl-NL', { day: 'numeric', month: 'long', year: 'numeric' });
const maand = (iso: string) => new Date(iso).toLocaleDateString('nl-NL', { month: 'long', year: 'numeric' });
const kort = (n: string) => n.replace(/^WB-\d{4}-0*/, '#');

function statusVoorKlant(h: KlantHistorie): { tekst: string; soort: 'klaar' | 'bezig' | 'gepland' } {
  if (h.status === 'completed' || h.status === 'invoiced') return { tekst: 'Opgelost', soort: 'klaar' };
  if (h.status === 'en_route' || h.status === 'on_site') return { tekst: 'Monteur is bezig', soort: 'bezig' };
  return { tekst: 'Ingepland', soort: 'gepland' };
}

type Keuze = { soort: AanvraagSoort; anderPand?: { adres: string; bag_pand?: string | null; lat?: number | null; lon?: number | null }; delen?: DakDeel[] };

export default function Klantpagina() {
  const { code } = useParams<{ code: string }>();
  const [pand, setPand] = useState<KlantPand | null | undefined>(undefined);
  const [fout, setFout] = useState<string | null>(null);
  const [keuze, setKeuze] = useState<Keuze | null>(null);
  const [verstuurd, setVerstuurd] = useState<string | null>(null);

  useEffect(() => {
    document.title = 'Uw dak';
    haalKlantPand(code).then(p => { setPand(p); document.title = `Uw dak · ${p.bedrijf}`; })
      .catch(x => { setFout((x as Error).message); setPand(null); });
  }, [code]);

  const stippen: Stip[] = useMemo(() => {
    const met = (pand?.historie ?? []).filter(h => h.x != null && h.y != null);
    // Per werkbon alle plekken; het nummer van de bon alleen bij de eerste stip.
    return met.flatMap((h, i) => (h.plekken?.length ? h.plekken : [{ x: h.x!, y: h.y! }])
      .map((p, j) => ({ p: { x: p.x, y: p.y }, label: j === 0 ? kort(h.nummer) : '', nu: i === 0 })));
  }, [pand]);

  if (pand === undefined) return <IonPage><IonContent className="r360-klant"><div className="r360-klant__midden"><IonSpinner name="crescent" /></div></IonContent></IonPage>;
  if (!pand) return (
    <IonPage><IonContent className="r360-klant">
      <div className="r360-klant__body"><div className="r360-klant__kaart r360-klant__kaart--fout">
        <h2>Deze pagina kan niet worden geopend</h2><p>{fout}</p>
      </div></div>
    </IonContent></IonPage>
  );

  const adres = pand.adres.straat || pand.adres.volledig || 'Uw pand';
  const plaats = [pand.adres.postcode, pand.adres.plaats].filter(Boolean).join(' ');
  const delen = pand.tekening?.parts ?? [];
  const open = (k: Keuze) => { setVerstuurd(null); setKeuze(k); };

  return (
    <IonPage>
      <IonContent className="r360-klant">
        <header className="r360-klant__kop">
          <div className="r360-klant__bedrijf">{pand.bedrijf}</div>
          <h1>Uw dak in één oogopslag</h1>
          <p>{adres}{plaats ? `, ${plaats}` : ''}</p>
        </header>

        <div className="r360-klant__body">
          {verstuurd && <div className="r360-klant__bedankt" role="status">
            <strong>Dank u wel!</strong> {verstuurd}
          </div>}

          {/* ---------------- Deel 1: uw pand ---------------- */}
          <section className="r360-klant__kaart">
            <h2>Uw pand</h2>
            {pand.contract.actief ? (
              <div className="r360-klant__contract">
                <span className="r360-klant__vink" aria-hidden>✓</span>
                <div>
                  <strong>Uw dak is in goede handen</strong>
                  <p>U heeft een onderhoudscontract bij {pand.bedrijf}.
                    {pand.contract.volgende ? ` De volgende onderhoudsbeurt staat gepland in ${maand(pand.contract.volgende)}.` : ''}</p>
                </div>
              </div>
            ) : null}

            {delen.length > 0 && <>
              <div className="r360-klant__dak">
                <DakTekening detectie={{ parts: delen }} schaal={1} dakvlakken={[]} stippen={stippen} lagen={LAGEN_KLANT} />
              </div>
              <p className="r360-klant__klein">
                {stippen.length > 0 ? <>De stippen zijn de plekken waar wij een lekkage hebben verholpen; oranje is de laatste. </> : null}
                {pand.tekening?.automatisch ? 'Bovenaanzicht van uw dak, automatisch gemaakt; kleine afwijkingen zijn mogelijk.' : 'Bovenaanzicht van uw dak, noorden boven.'}
              </p>
            </>}

            {pand.historie.length > 0 ? <>
              <h3>Wat we voor u hebben gedaan</h3>
              <ol className="r360-klant__historie">
                {pand.historie.map(h => {
                  const s = statusVoorKlant(h);
                  return (
                    <li key={h.nummer}>
                      <div className="r360-klant__regel">
                        <span className="r360-klant__datum">{dag(h.klaar ?? h.datum)}</span>
                        <span className={`r360-klant__status is-${s.soort}`}>{s.tekst}</span>
                      </div>
                      <div className="r360-klant__titel">{h.titel}{h.x != null ? <span className="r360-klant__nr"> · {(h.plekken?.length ?? 1) > 1 ? `${h.plekken!.length} stippen` : 'stip'} {kort(h.nummer)}</span> : null}</div>
                      {h.wat && <p>{h.wat}</p>}
                      {h.herstel === 'temporary' && <p className="r360-klant__klein">Tijdelijk hersteld; we komen terug voor de definitieve oplossing.</p>}
                    </li>
                  );
                })}
              </ol>
            </> : <p className="r360-klant__klein">Hier ziet u straks alles wat wij aan uw dak hebben gedaan.</p>}
          </section>

          <section className="r360-klant__kaart">
            <h2>Wat kunnen we voor u doen?</h2>
            <div className="r360-klant__knoppen">
              <button type="button" onClick={() => open({ soort: 'leak', delen })}>
                <strong>Nieuwe lekkage of schade melden</strong><span>We komen zo snel mogelijk kijken.</span>
              </button>
              <button type="button" onClick={() => open({ soort: 'repair_quote' })}>
                <strong>Offerte voor kleine werkzaamheden</strong><span>Iets dat gerepareerd of beter moet, zonder haast.</span>
              </button>
              {!pand.contract.actief && <button type="button" onClick={() => open({ soort: 'maintenance' })}>
                <strong>Zorgeloos een droog dak?</strong><span>Vraag naar onderhoud op maat.</span>
              </button>}
              <button type="button" onClick={() => open({ soort: 'renovation' })}>
                <strong>Denkt u aan een nieuw dak?</strong><span>Wij denken graag met u mee.</span>
              </button>
            </div>
          </section>

          {/* ---------------- Deel 2: ander pand ---------------- */}
          <AnderPand code={code} bedrijf={pand.bedrijf} kies={open} />

          <p className="r360-klant__voet">
            Deze pagina is alleen voor u gemaakt door {pand.bedrijf}. Deel de link liever niet met anderen.<br />Mogelijk gemaakt door Roof360.
          </p>
        </div>

        {keuze && <Formulier code={code} keuze={keuze} pand={pand} sluit={() => setKeuze(null)}
          klaar={() => { setKeuze(null); setVerstuurd(`${pand.bedrijf} heeft uw aanvraag ontvangen en neemt zo snel mogelijk contact met u op.`); }} />}
      </IonContent>
    </IonPage>
  );
}

const LAGEN_KLANT = { bag: false, herkend: true, legenda: false, daknummers: false, maatvoering: false };

function AnderPand({ code, bedrijf, kies }: { code: string; bedrijf: string; kies: (k: Keuze) => void }) {
  // Het dak van het andere pand: eerst de BAG-omtrek ophalen, dan onze dakherkenning erop loslaten,
  // en pas als die klaar is de tekening laten zien (lukt de herkenning niet, dan de BAG-omtrek).
  const [dak, setDak] = useState<{ delen: DakDeel[]; herkend: boolean } | 'bezig' | null>(null);
  const [zoek, setZoek] = useState('');
  const [lijst, setLijst] = useState<BagAdres[]>([]);
  const [gekozen, setGekozen] = useState<{ adres: string; bag_pand?: string | null; lat?: number | null; lon?: number | null } | null>(null);
  const [bezig, setBezig] = useState(false);
  const [f, setF] = useState<string | null>(null);

  useEffect(() => {
    if (gekozen || zoek.trim().length < 4) { setLijst([]); return; }
    const t = setTimeout(() => {
      setBezig(true);
      zoekAdressen(zoek).then(l => { setLijst(l); setF(l.length ? null : 'Geen adres gevonden. Probeer straat, huisnummer en plaats.'); })
        .catch(() => setF('Zoeken lukt nu niet. Typ het adres helemaal uit, dan kunt u het toch versturen.'))
        .finally(() => setBezig(false));
    }, 350);
    return () => clearTimeout(t);
  }, [zoek, gekozen]);

  async function neem(a: BagAdres) {
    setGekozen({ adres: volledigAdres(a), lat: a.lat, lon: a.lon }); setLijst([]); setF(null); setDak('bezig');
    try {
      const r = await haalPanden(a);
      const p = r.panden[0];
      setGekozen({ adres: volledigAdres(a), lat: a.lat, lon: a.lon, bag_pand: p?.id ?? null });
      if (!p) { setDak(null); return; }
      let bag: DakDeel[] = [];
      try { bag = tekeningUitPand(p).parts ?? []; } catch { /* geen bruikbare omtrek */ }
      try { setDak({ delen: (await herkenDak(p.id, { klantCode: code })).parts ?? [], herkend: true }); }
      catch { setDak(bag.length ? { delen: bag, herkend: false } : null); }
    } catch { setDak(null); /* zonder tekening en pandnummer kan de aanvraag ook */ }
  }
  const opp = dak && dak !== 'bezig'
    ? Math.round(dak.delen.filter(d => d.kind === 'roof').reduce((s, d) => s + (d.areaSquareMeters ?? 0), 0)) : 0;

  return (
    <section className="r360-klant__kaart">
      <h2>Heeft u nog een pand?</h2>
      <p>Ook voor uw andere panden staat {bedrijf} voor u klaar.</p>
      {!gekozen ? <>
        <label className="r360-klant__label" htmlFor="ander-adres">Adres van het pand</label>
        <input id="ander-adres" className="r360-klant__invoer" value={zoek} placeholder="Bijvoorbeeld Kerkstraat 5 Gorinchem"
          autoComplete="street-address" onChange={e => setZoek(e.target.value)} />
        {bezig && <p className="r360-klant__klein">Zoeken…</p>}
        {lijst.length > 0 && <ul className="r360-klant__adressen">
          {lijst.map(a => <li key={a.id}><button type="button" onClick={() => neem(a)}>{a.weergavenaam}</button></li>)}
        </ul>}
        {f && <p className="r360-klant__klein">{f}</p>}
        {f && zoek.trim().length >= 6 && <button type="button" className="r360-klant__link"
          onClick={() => setGekozen({ adres: zoek.trim() })}>Toch dit adres gebruiken</button>}
      </> : <>
        <div className="r360-klant__gekozen">
          <span>{gekozen.adres}</span>
          <button type="button" className="r360-klant__link" onClick={() => { setGekozen(null); setZoek(''); setDak(null); }}>Ander adres</button>
        </div>
        {dak === 'bezig' && <div className="r360-klant__tekenen"><IonSpinner name="crescent" /><span>We tekenen uw dak met onze dakherkenning…</span></div>}
        {dak && dak !== 'bezig' && dak.delen.length > 0 && <>
          <div className="r360-klant__dak">
            <DakTekening detectie={{ parts: dak.delen }} schaal={1} dakvlakken={[]} lagen={LAGEN_KLANT} />
          </div>
          <p className="r360-klant__klein">
            Dit is uw dak{opp > 0 ? `, ongeveer ${opp.toLocaleString('nl-NL')} m²` : ''}.
            {dak.herkend ? ' Automatisch getekend uit hoogtemetingen en luchtfoto\'s; kleine afwijkingen zijn mogelijk.' : ' Buitenrand uit het kadaster (BAG).'}
          </p>
        </>}
        <div className="r360-klant__knoppen">
          <button type="button" onClick={() => kies({ soort: 'other_leak', anderPand: gekozen, delen: dak && dak !== 'bezig' ? dak.delen : [] })}>
            <strong>Lekkage of schade melden</strong><span>Wijs op de tekening aan waar het lekt.</span>
          </button>
          <button type="button" onClick={() => kies({ soort: 'other_look', anderPand: gekozen })}>
            <strong>Dak vrijblijvend laten bekijken</strong><span>We kijken en vertellen u eerlijk hoe het ervoor staat.</span>
          </button>
          <button type="button" onClick={() => kies({ soort: 'other_repair_quote', anderPand: gekozen })}>
            <strong>Offerte voor kleine werkzaamheden</strong><span>Iets dat gerepareerd of beter moet.</span>
          </button>
          <button type="button" onClick={() => kies({ soort: 'other_renovation', anderPand: gekozen })}>
            <strong>Offerte voor een nieuw dak</strong><span>Renovatie of verduurzamen.</span>
          </button>
        </div>
      </>}
    </section>
  );
}

function Formulier({ code, keuze, pand, sluit, klaar }: { code: string; keuze: Keuze; pand: KlantPand; sluit: () => void; klaar: () => void }) {
  const [bericht, setBericht] = useState('');
  const [naam, setNaam] = useState(pand.contact.naam ?? '');
  const [telefoon, setTelefoon] = useState(pand.contact.telefoon ?? '');
  const [email, setEmail] = useState(pand.contact.email ?? '');
  const [bezig, setBezig] = useState(false);
  const [f, setF] = useState<string | null>(null);
  const lek = keuze.soort === 'leak' || keuze.soort === 'other_leak';
  const klus = keuze.soort === 'repair_quote' || keuze.soort === 'other_repair_quote';
  const delen = lek ? (keuze.delen ?? []).filter(d => d.rings?.[0]?.length >= 3) : [];
  // Lekkage: de klant tikt op de tekening waar het lekt (of zegt dat hij het niet precies weet).
  const [plek, setPlek] = useState<{ dakdeel: string | null; punt: { x: number; y: number } } | null>(null);
  const [weetNiet, setWeetNiet] = useState(false);
  const vraag = lek ? 'Wat ziet u? (bijvoorbeeld water in de hal, een vochtplek op het plafond)'
    : klus ? 'Wat moet er gerepareerd of gedaan worden?'
    : keuze.soort === 'maintenance' ? 'Iets dat we moeten weten? (mag leeg)'
    : 'Vertel kort wat u in gedachten heeft (mag leeg)';
  const mist = klus && bericht.trim().length < 3 ? 'Vul in wat er gerepareerd of gedaan moet worden.'
    : delen.length > 0 && !plek && !weetNiet ? 'Tik op de tekening waar u denkt dat het lekt.' : null;

  async function stuur() {
    if (mist) { setF(mist); return; }
    setBezig(true); setF(null);
    try { await stuurAanvraag(code, { soort: keuze.soort, bericht, naam, telefoon, email, anderPand: keuze.anderPand ?? null, plek }); klaar(); }
    catch (x) { setF((x as Error).message); }
    finally { setBezig(false); }
  }

  return (
    <div className="r360-klant__laag" role="dialog" aria-modal="true" aria-labelledby="formulier-titel" onClick={e => { if (e.target === e.currentTarget) sluit(); }}>
      <div className="r360-klant__formulier">
        <button type="button" className="r360-klant__sluit" aria-label="Sluiten" onClick={sluit}>✕</button>
        <h2 id="formulier-titel">{aanvraagNamen[keuze.soort]}</h2>
        <p className="r360-klant__klein">{keuze.anderPand ? keuze.anderPand.adres : [pand.adres.straat, pand.adres.plaats].filter(Boolean).join(', ')}</p>
        {delen.length > 0 && <>
          <p className="r360-klant__label">Waar zit de lekkage? Tik op het deel van het dak.</p>
          <div className="r360-klant__dak r360-klant__dak--kies">
            <DakTekening detectie={{ parts: delen }} schaal={1} dakvlakken={[]} lagen={{ ...LAGEN_KLANT, daknummers: true }} vrijTikken
              stippen={plek ? [{ p: plek.punt, label: '', nu: true }] : []}
              onTik={p => { setPlek({ dakdeel: welkDak(p, delen), punt: { x: Math.round(p.x * 100) / 100, y: Math.round(p.y * 100) / 100 } }); setWeetNiet(false); setF(null); }} />
          </div>
          <div className="r360-klant__plek">
            {plek ? <span>U wees aan: <strong>{plek.dakdeel ?? 'naast het dak'}</strong></span>
              : weetNiet ? <span>Geen plek aangewezen; we zoeken het ter plekke uit.</span>
              : <span className="r360-klant__klein">Nog geen plek aangewezen.</span>}
            {!plek && !weetNiet && <button type="button" className="r360-klant__link" onClick={() => { setWeetNiet(true); setF(null); }}>Weet ik niet precies</button>}
            {plek && <button type="button" className="r360-klant__link" onClick={() => setPlek(null)}>Opnieuw</button>}
          </div>
        </>}
        <label className="r360-klant__label" htmlFor="f-bericht">{vraag}{klus ? ' *' : ''}</label>
        <textarea id="f-bericht" className="r360-klant__invoer" rows={3} maxLength={2000} value={bericht} onChange={e => setBericht(e.target.value)} />
        <label className="r360-klant__label" htmlFor="f-naam">Uw naam</label>
        <input id="f-naam" className="r360-klant__invoer" autoComplete="name" value={naam} onChange={e => setNaam(e.target.value)} />
        <label className="r360-klant__label" htmlFor="f-tel">Telefoon</label>
        <input id="f-tel" className="r360-klant__invoer" type="tel" autoComplete="tel" value={telefoon} onChange={e => setTelefoon(e.target.value)} />
        <label className="r360-klant__label" htmlFor="f-mail">E-mail</label>
        <input id="f-mail" className="r360-klant__invoer" type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} />
        {f && <p className="r360-klant__fout">{f}</p>}
        <button type="button" className="r360-klant__verstuur" disabled={bezig} onClick={stuur}>{bezig ? 'Versturen…' : 'Versturen'}</button>
      </div>
    </div>
  );
}
