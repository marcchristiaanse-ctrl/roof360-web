// Eén werkbon: de melding, regels (uren, reistijd, materiaal, overig), foto's en de oplossing.
// Materiaal kies je uit de materiaallijsten van je bedrijf: typ een paar letters en kies een
// treffer. De lijst zelf is nergens in zijn geheel te zien.
import { GebouwBalk } from '../components/GebouwBalk';
import { GebouwKiezer } from '../components/GebouwKiezer';
import {
  IonBackButton, IonButton, IonButtons, IonContent, IonHeader, IonInput, IonItem, IonLabel, IonList,
  IonNote, IonPage, IonSegment, IonSegmentButton, IonSelect, IonSelectOption, IonSpinner, IonText,
  IonTextarea, IonTitle, IonToggle, IonToolbar,
} from '@ionic/react';
import { useEffect, useRef, useState } from 'react';
import { useHistory, useParams } from 'react-router-dom';
import { gebouwTitel, haalGebouw, type GebouwLink } from '../gegevens';
import { links } from '../details/media';
import {
  haalMelding, haalRegels, haalWerkbon, haalWerkbonFotos, regelSoorten, regelToevoegen, regelVerwijderen,
  soortNaam, statusNamen, urgentieNamen, werkbonBewaren, werkbonFotoToevoegen, werkbonFotoVerwijderen,
  zoekArtikelen, type Artikel, type Melding as MeldingT, type Regel, type RegelSoort, type Werkbon,
  type WerkbonFoto, type WerkbonStatus, haalMedewerkers, magToewijzen, toewijzingNamen, werkbonAntwoord,
  werkbonToewijzen, type Medewerker, ontvangstBericht, whatsappLink, whatsappNummer,
  euro, magPrijzenZien, werkbonPrijs, type Prijs, blokNamen, urenTussen,
  haalReisInstellingen, type ReisInstellingen, haalTelefoon, werkbonBericht, werkbonFotoToelichting,
  haalVeelgebruikt, werkbonFotoFase, werkbonFotoVervangen, faseNamen, lokaleFotos, type FotoFase,
  werkbonVerwijderen, meldingBewaren, regelWijzigen, regelPrijsZetten, werkbonAftekenen, aftekeningWeg,
  werkbonVerplaatsen,
} from '../werkbon';
import { metCache } from '../offline';
import { OpdrachtbonBlok } from './KlantKantoor';
import { NaarDeKlant } from './NaarDeKlant';
import { FotoBewerken } from '../components/FotoBewerken';
import { Inklap, KantoorGegevens, Lekplekken, OfflineBalk, Vervolg } from './WerkbonDelen';
import { leesGetal } from '../components/GetalInvoer';
import { useBedrijf } from '../useBedrijf';
import { useBreed } from '../useBreed';
import { Melding, NietIngelogd } from './Gebouwen';
import { datum } from '../taal';
import './Account.css';
import './Gebouwen.css';
import '../details/details.css';
import './Werkbon.css';

const vandaag = () => new Date().toISOString().slice(0, 10);
const getal = (n: number) => n.toLocaleString('nl-NL', { maximumFractionDigits: 2 });

export default function WerkbonScherm() {
  const { id } = useParams<{ id: string }>();
  const [nummer, setNummer] = useState<string | null>(null);
  return (
    <IonPage>
      <IonHeader translucent>
        <IonToolbar>
          <IonButtons slot="start"><IonBackButton defaultHref="/werkbonnen" text="" /></IonButtons>
          <IonTitle>{nummer ?? 'Werkbon'}</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent fullscreen className="r360-form">
        <WerkbonInhoud id={id} opNummer={setNummer} />
      </IonContent>
    </IonPage>
  );
}

/** De werkbon zelf, zonder kop. Op de computer staat deze rechts naast de lijst met werkbonnen. */
export function WerkbonInhoud({ id, opNummer, gewijzigd }: { id: string; opNummer?: (n: string | null) => void; gewijzigd?: (b: Werkbon) => void }) {
  const { sessie, laden, fout: bedrijfFout, bedrijf } = useBedrijf();
  const t = bedrijf?.tenant_id;
  const [bon, setBon] = useState<Werkbon | null | undefined>(undefined);
  // Op de computer staat het invulblok voor uren/materiaal pas open na een klik: rustiger beeld.
  const breed = useBreed();
  const [toevoegen, setToevoegen] = useState(false);
  const [melding, setMelding] = useState<MeldingT | null>(null);
  const [gebouw, setGebouw] = useState<GebouwLink | null>(null);
  const [regels, setRegels] = useState<Regel[]>([]);
  const [fout, setFout] = useState<string | null>(null);
  const [bewerkRegel, setBewerkRegel] = useState<string | null>(null);
  const [statusSleutel, setStatusSleutel] = useState(0);
  const [details, setDetails] = useState(false);          // afgeronde bon: uren, foto's en oplossing open?
  const [bevindingen, setBevindingen] = useState(false);  // extra veld Bevindingen open?
  const [kantoorOpen, setKantoorOpen] = useState(false);
  const [verplaatsen, setVerplaatsen] = useState(false);  // gebouw centraal (0043): verkeerd pand gekozen
  const [monteurNaam, setMonteurNaam] = useState<string | null>(null);
  const [opdrachtgeverNaam, setOpdrachtgeverNaam] = useState<string | null>(null);
  const [totaalPrijs, setTotaalPrijs] = useState<number | null>(null);
  const bonNu = useRef<Werkbon | null | undefined>(bon);
  bonNu.current = bon;
  useEffect(() => { opNummer?.(bon?.number ?? null); if (bon) gewijzigd?.(bon); }, [bon]);

  async function laad() {
    try {
      const w = await haalWerkbon(id); setBon(w);
      if (!w) return;
      setRegels(await haalRegels(id));
      if (w.incident_id) haalMelding(w.incident_id).then(setMelding).catch(() => {});
      if (t) metCache(`gebouw:${t}:${w.building_id}`, () => haalGebouw(t, w.building_id)).then(setGebouw).catch(() => {});
    } catch (x) { setFout((x as Error).message); setBon(null); }
  }
  useEffect(() => { if (t) laad(); }, [id, t]);
  // Kantoorblok vanzelf open als er nog geen monteur is (of hij heeft geweigerd).
  useEffect(() => {
    if (bon) setKantoorOpen(!bon.assigned_user_id || bon.assignment_status === 'declined'
      || (bon.assigned_user_id === sessie?.user.id && bon.assignment_status === 'pending'));
  }, [bon?.id]);

  // Voor de onderdelen: geeft de fout door, zodat ze hem zelf kunnen tonen.
  async function bewaarOfFout(velden: Partial<Werkbon>) {
    const b = bonNu.current;
    if (!t || !b) return;
    const n = await werkbonBewaren(t, b, velden);
    setBon(n); bonNu.current = n;
  }
  async function bewaarVeld(velden: Partial<Werkbon>) {
    try { await bewaarOfFout(velden); setFout(null); }
    catch (x) { setFout((x as Error).message); }
  }
  const kantoor = magPrijzenZien(bedrijf?.role);
  const history = useHistory();
  async function weggooien() {
    const b = bonNu.current;
    if (!t || !b) return;
    if (!window.confirm(`Werkbon ${b.number ?? ''} weggooien? Hij verdwijnt uit alle lijsten.`)) return;
    try { await werkbonVerwijderen(t, b); history.replace('/werkbonnen'); }
    catch (x) { setFout((x as Error).message); }
  }

  // Afronden met een korte check: wat ontbreekt er nog? Toch afronden mag.
  async function afronden() {
    const b = bonNu.current;
    if (!t || !b) return;
    const mist: string[] = [];
    if (!regels.some(r => r.line_type === 'labour')) mist.push('er staan nog geen uren op');
    if (!(b.solution?.trim() || b.work_performed?.trim())) mist.push('"Oplossing / uitgevoerd werk" is nog leeg');
    if (!b.signed_by_name) mist.push('de klant heeft nog niet afgetekend');
    if (mist.length && !window.confirm(`Werkbon afronden?\n\nLet op:\n- ${mist.join('\n- ')}\n\nToch afronden?`)) {
      setStatusSleutel(k => k + 1); // keuzelijst terug naar de oude status
      return;
    }
    await bewaarVeld({ status: 'completed', completed_at: new Date().toISOString() });
  }

  const totaal = (s: RegelSoort) => regels.filter(r => r.line_type === s).reduce((n, r) => n + Number(r.quantity), 0);

  // Status kiezen via de stappen. Terug van afgerond vraagt eerst even.
  function kiesStatus(s: WerkbonStatus) {
    const b = bonNu.current;
    if (!b || s === b.status) return;
    if (s === 'completed') { afronden(); return; }
    if (['completed', 'invoiced'].includes(b.status) && !window.confirm('Werkbon weer openzetten?')) return;
    bewaarVeld({ status: s, completed_at: s === 'invoiced' ? b.completed_at : null });
  }

  const klaar = !!bon && ['completed', 'invoiced', 'cancelled'].includes(bon.status);
  const open = !!bon && !klaar;
  // Monteur: het toewijzingsblok alleen als hij iets moet doen (accepteren of nog weigeren).
  const toewijzingVraag = !!bon && !!sessie && bon.assigned_user_id === sessie.user.id
    && (bon.assignment_status === 'pending' || (bon.assignment_status === 'accepted' && ['draft', 'planned'].includes(bon.status)));
  const adres = gebouw ? gebouwTitel(gebouw) : '';

  const werk = bon && t ? <>
    <div className="r360-section">Uren, reistijd en materiaal</div>
    <IonList inset>
      {regels.length === 0 && <IonItem><IonLabel className="r360-small">Nog niets toegevoegd.</IonLabel></IonItem>}
      {regels.map(r => (
        <RegelRij key={r.id} t={t} r={r} open={bewerkRegel === r.id} openen={v => setBewerkRegel(v ? r.id : null)}
          gewijzigd={n => setRegels(l => l.map(x => x.id === n.id ? n : x))}
          weg={async () => {
            if (!window.confirm(`"${r.description}" weghalen?`)) return;
            try { await regelVerwijderen(t, r); setRegels(l => l.filter(x => x.id !== r.id)); } catch (x) { setFout((x as Error).message); }
          }} />
      ))}
      {(totaal('labour') > 0 || totaal('travel') > 0) && (
        <IonItem lines="none">
          <IonLabel className="r360-small">
            Totaal: {getal(totaal('labour'))} uur werk{totaal('travel') > 0 ? `, ${getal(totaal('travel'))} uur reistijd` : ''}
          </IonLabel>
        </IonItem>
      )}
    </IonList>
    {sessie && breed && !toevoegen ? <div className="r360-form__actions r360-wb-toevoegknop">
      <IonButton fill="outline" onClick={() => setToevoegen(true)}>+ Uren, reistijd of materiaal toevoegen</IonButton>
    </div> : sessie && <NieuweRegel t={t} mij={sessie.user.id} werkbonId={bon.id} volgorde={regels.reduce((m, r) => Math.max(m, r.sort_order), -1) + 1}
      toegevoegd={r => setRegels(l => [...l, r])} />}

    <WerkbonFotos t={t} werkbonId={bon.id} />
    <Lekplekken t={t} bon={bon} bewaar={bewaarOfFout} rol={bedrijf?.role} gebouw={gebouw?.building} />

    <div className="r360-section">Oplossing</div>
    <IonList inset>
      <Tekstveld label="Oorzaak" waarde={bon.cause} bewaar={v => bewaarVeld({ cause: v })} />
      <Tekstveld label="Oplossing / uitgevoerd werk" waarde={bon.solution} bewaar={v => bewaarVeld({ solution: v })} />
      {bevindingen || bon.findings
        ? <Tekstveld label="Bevindingen (extra)" waarde={bon.findings} bewaar={v => bewaarVeld({ findings: v })} />
        : <IonItem lines="none"><IonButton fill="clear" size="small" onClick={() => setBevindingen(true)}>+ Bevindingen toevoegen</IonButton></IonItem>}
      <IonItem>
        <IonLabel className="r360-small">Herstel</IonLabel>
        <IonSegment value={bon.repair_type ?? ''} onIonChange={e => bewaarVeld({ repair_type: (e.detail.value || null) as Werkbon['repair_type'] })}>
          <IonSegmentButton value="temporary"><IonLabel>Tijdelijk</IonLabel></IonSegmentButton>
          <IonSegmentButton value="permanent"><IonLabel>Definitief</IonLabel></IonSegmentButton>
        </IonSegment>
      </IonItem>
      <IonItem lines={bon.follow_up_needed ? 'none' : undefined}>
        <IonToggle checked={bon.follow_up_needed} onIonChange={e => bewaarVeld({ follow_up_needed: e.detail.checked })}>Vervolg nodig</IonToggle>
      </IonItem>
      {bon.follow_up_needed && <Tekstveld label="Wat moet er nog gebeuren?" waarde={bon.follow_up_note} bewaar={v => bewaarVeld({ follow_up_note: v })} />}
      <Vervolg t={t} bon={bon} melding={melding} />
    </IonList>

    <Aftekenen t={t} bon={bon} setBon={n => { setBon(n); bonNu.current = n; }} />
  </> : null;

  const naarKlant = bon && t && bon.status !== 'cancelled' ? <NaarDeKlant t={t} bon={bon} melding={melding} adres={adres}
    bedrijf={bedrijf?.tenant_name ?? ''} regels={regels} kantoor={kantoor} ligging={gebouw?.building}
    verversSleutel={`${bon.cause ?? ''}|${bon.findings ?? ''}|${bon.solution ?? ''}|${bon.work_performed ?? ''}|${bon.follow_up_needed ? 1 : 0}|${bon.follow_up_note ?? ''}|${bon.status}`} /> : null;

  // Kantoor: monteur, opdrachtgever/planning, prijs en status onder één kop. Ingeklapt zie je het belangrijkste.
  const kantoorBlok = bon && t && sessie ? (
    <Inklap titel="Kantoor" open={kantoorOpen} zet={setKantoorOpen} altijd
      samenvatting={[monteurNaam ?? 'nog geen monteur', opdrachtgeverNaam, totaalPrijs != null ? euro(totaalPrijs) : null].filter(Boolean).join(' · ')}>
      <Toewijzing t={t} bon={bon} setBon={setBon} rol={bedrijf?.role} mij={sessie.user.id} kort={setMonteurNaam} />
      <KantoorGegevens t={t} bon={bon} kantoor bewaar={bewaarOfFout} kort={setOpdrachtgeverNaam} />
      <PrijsBlok t={t} werkbonId={bon.id} sleutel={regels.map(r => r.id + r.version).join()} kort={setTotaalPrijs} />
      <div className="r360-section">Status (kantoor)</div>
      <IonList inset>
        <IonItem lines="none">
          <IonSelect key={statusSleutel} label="Status" value={bon.status} interface="action-sheet" onIonChange={e => kiesStatus(e.detail.value as WerkbonStatus)}>
            {(['draft', 'planned', 'en_route', 'on_site', 'completed', 'invoiced', 'cancelled'] as const).map(s =>
              <IonSelectOption key={s} value={s}>{statusNamen[s]}</IonSelectOption>)}
          </IonSelect>
        </IonItem>
        {bon.status !== 'invoiced' && !verplaatsen && <IonItem lines="none">
          <IonButton fill="clear" size="small" onClick={() => setVerplaatsen(true)} data-testid="ander-gebouw">Ander gebouw kiezen</IonButton>
        </IonItem>}
        {bon.status !== 'invoiced' && <IonItem lines="none">
          <IonButton fill="clear" color="danger" size="small" onClick={weggooien}>Werkbon weggooien</IonButton>
        </IonItem>}
      </IonList>
      {verplaatsen && <GebouwKiezer t={t} niet={bon.building_id}
        uitleg="Verkeerd pand gekozen? De werkbon en zijn melding gaan naar het gekozen gebouw. Lekplekken op de tekening vervallen (die horen bij het oude dak)."
        onKies={async (gebouwId, titel) => {
          if (!window.confirm(`Werkbon ${bon.number} verplaatsen naar ${titel}?`)) return;
          await werkbonVerplaatsen(t, bon.id, gebouwId);
          setVerplaatsen(false); await laad();
        }}
        onAnnuleer={() => setVerplaatsen(false)} />}
    </Inklap>
  ) : null;

  return (
        <div className="r360-form__body">
          <OfflineBalk />
          {laden ? <div className="r360-midden"><IonSpinner name="crescent" /></div>
            : !sessie ? <NietIngelogd />
            : bedrijfFout ? <Melding tekst={bedrijfFout} />
            : bon === undefined ? <div className="r360-midden"><IonSpinner name="crescent" /></div>
            : bon === null ? <Melding tekst={fout ?? 'Deze werkbon bestaat niet (meer).'} />
            : <>
              <GebouwBalk t={t} rol={bedrijf?.role} gebouwId={bon.building_id} adres={adres} huidigeBon={bon.id} />
              <IonList inset className="r360-wb-kop">
                <IonItem lines="none">
                  <IonLabel className="ion-text-wrap">
                    <h1 className="r360-wb-titel">{bon.title}</h1>
                    <p>{bon.number}{gebouw ? ` · ${gebouwTitel(gebouw)}` : ''}</p>
                    {melding && <p>Melding {melding.number} · {urgentieNamen[melding.urgency]} · {datum(melding.reported_at, { day: 'numeric', month: 'short' })}</p>}
                  </IonLabel>
                </IonItem>
                {melding && t && <Contact t={t} melding={melding} kantoor={kantoor} gewijzigd={setMelding} />}
                {melding && !klaar && whatsappNummer(melding.contact_phone) && (
                  <IonItem lines="none">
                    <IonButton size="small" fill="outline" target="_blank" rel="noopener"
                      href={whatsappLink(whatsappNummer(melding.contact_phone)!,
                        ontvangstBericht(melding, gebouw ? gebouwTitel(gebouw) : '', bedrijf?.tenant_name ?? ''))}>
                      WhatsApp: melding ontvangen
                    </IonButton>
                  </IonItem>
                )}
              </IonList>
              {/* Wat de monteur vóór het werk nodig heeft: de opdrachtbon en de planning. */}
              {t && melding?.intake_message_id && <OpdrachtbonBlok t={t} aanvraagId={melding.intake_message_id} werkbonId={bon.id} />}
              {t && !kantoor && <KantoorGegevens t={t} bon={bon} kantoor={false} bewaar={bewaarOfFout} />}
              {t && !kantoor && (toewijzingVraag || magToewijzen(bedrijf?.role)) && <Toewijzing t={t} bon={bon} setBon={setBon} rol={bedrijf?.role} mij={sessie.user.id} />}

              {/* Status als stappen, met de klok erbij zolang de bon open is. */}
              <div className="r360-section">Status</div>
              <IonList inset>
                <IonItem lines="none">
                  <StatusStappen bon={bon} kies={kiesStatus} />
                </IonItem>
                {t && open && <Klokken t={t} bon={bon} regels={regels} volgorde={regels.reduce((m, r) => Math.max(m, r.sort_order), -1) + 1}
                  toegevoegd={r => setRegels(l => [...l, r])} status={s => bewaarVeld({ status: s, completed_at: null })} />}
                {klaar && <IonItem lines="none">
                  <IonLabel className="ion-text-wrap r360-small r360-wb-samenvatting">
                    {[bon.completed_at ? `Afgerond op ${datum(bon.completed_at, { day: 'numeric', month: 'long' })}` : null,
                      totaal('labour') > 0 ? `${getal(totaal('labour'))} uur werk` : null,
                      bon.signed_by_name ? `afgetekend door ${bon.signed_by_name}` : null].filter(Boolean).join(' · ')}
                    {(bon.cause || bon.findings) && <span><b>Oorzaak:</b> {bon.cause || bon.findings}</span>}
                    {(bon.solution || bon.work_performed) && <span><b>Oplossing:</b> {bon.solution || bon.work_performed}</span>}
                    {bon.follow_up_needed && <span><b>Vervolg:</b> {bon.follow_up_note || 'nodig'}</span>}
                  </IonLabel>
                </IonItem>}
              </IonList>

              {fout && <IonList inset><IonItem><IonText color="danger" className="r360-small ion-text-wrap">{fout}</IonText></IonItem></IonList>}

              {/* Afgerond: eerst naar de klant, de rest ingeklapt. */}
              {klaar && t && bon.status !== 'cancelled' && naarKlant}
              {klaar && t && kantoor && kantoorBlok}

              {klaar ? <Inklap key={bon.status} titel="Uren, foto's en oplossing" open={details} zet={setDetails}
                samenvatting={[`${regels.length} ${regels.length === 1 ? 'regel' : 'regels'}`, bon.signed_by_name ? 'afgetekend' : null].filter(Boolean).join(' · ')}>
                {werk}
              </Inklap> : <>
                {t && kantoor && kantoorBlok}
                {werk}
                {!['completed', 'invoiced', 'cancelled'].includes(bon.status) && (
                  <div className="r360-form__actions">
                    <IonButton expand="block" onClick={afronden}>Werkbon afronden</IonButton>
                  </div>
                )}
                {t && naarKlant}
              </>}
            </>}
        </div>
  );
}

function Tekstveld({ label, waarde, bewaar }: { label: string; waarde: string | null; bewaar: (v: string | null) => void }) {
  const [tekst, setTekst] = useState(waarde ?? '');
  useEffect(() => setTekst(waarde ?? ''), [waarde]);
  return (
    <IonItem>
      <IonTextarea label={label} labelPlacement="stacked" autoGrow rows={2} value={tekst}
        onIonInput={e => setTekst(String(e.detail.value ?? ''))}
        onIonBlur={() => { const v = tekst.trim() || null; if (v !== (waarde ?? null)) bewaar(v); }} />
    </IonItem>
  );
}

// De keuzelijst: Uren / Reistijd / Materiaal / Overig, met daaronder de juiste velden.
function NieuweRegel({ t, mij, werkbonId, volgorde, toegevoegd }: {
  t: string; mij: string; werkbonId: string; volgorde: number; toegevoegd: (r: Regel) => void;
}) {
  // Wat deze monteur (en anders het bedrijf) het vaakst gebruikt, bovenaan bij Materiaal.
  const [vaak, setVaak] = useState<Artikel[]>([]);
  const [vaakSleutel, setVaakSleutel] = useState(0);
  useEffect(() => { metCache(`veelgebruikt:${t}:${mij}`, () => haalVeelgebruikt(mij, 8, t)).then(setVaak).catch(() => setVaak([])); }, [t, mij, vaakSleutel]);
  const [soort, setSoort] = useState<RegelSoort>('labour');
  const [aantal, setAantal] = useState('');
  const [personen, setPersonen] = useState(() => leesPersonen(werkbonId));
  const [eenheid, setEenheid] = useState('uur');
  const [omschrijving, setOmschrijving] = useState('');
  const [dag, setDag] = useState(vandaag());
  const [begin, setBegin] = useState('');
  const [eind, setEind] = useState('');
  // Uren: invullen met van–tot (telt het juiste tarief) of gewoon een aantal uren.
  const [invoer, setInvoer] = useState<'tijd' | 'uren'>('tijd');
  const [zoek, setZoek] = useState('');
  const [treffers, setTreffers] = useState<Artikel[]>([]);
  const [zoeken, setZoeken] = useState(false);
  const [artikel, setArtikel] = useState<Artikel | null>(null);
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState<string | null>(null);
  const klok = useRef<number>();
  const [reis, setReis] = useState<ReisInstellingen>({ travel_hours: true, travel_km: true });
  useEffect(() => { haalReisInstellingen(t).then(setReis); }, [t]);
  const reisEenheden = [...(reis.travel_hours ? ['uur'] : []), ...(reis.travel_km ? ['km'] : [])];
  const soorten = regelSoorten
    .filter(s => s.code !== 'travel' || reisEenheden.length > 0)
    .map(s => s.code === 'travel' && !reis.travel_hours ? { ...s, naam: 'Reisafstand (km)', eenheid: 'km' } : s);

  function kiesSoort(s: RegelSoort) {
    setSoort(s); setEenheid(soorten.find(x => x.code === s)!.eenheid);
    setArtikel(null); setZoek(''); setTreffers([]); setOmschrijving(''); setFout(null);
  }
  useEffect(() => {
    if (soort !== 'material' || artikel) return;
    window.clearTimeout(klok.current);
    if (zoek.trim().length < 2) { setTreffers([]); return; }
    klok.current = window.setTimeout(async () => {
      setZoeken(true);
      try { setTreffers(await zoekArtikelen(t, zoek)); setFout(null); }
      catch (x) { setFout((x as Error).message); }
      finally { setZoeken(false); }
    }, 250);
  }, [zoek, soort, artikel]);

  function kiesArtikel(a: Artikel) {
    setArtikel(a); setOmschrijving(a.name); setEenheid(a.unit || 'st'); setTreffers([]);
  }

  const metTijd = soort === 'labour' || (soort === 'travel' && eenheid === 'uur');
  const tijdUren = metTijd && invoer === 'tijd' && begin && eind ? urenTussen(begin, eind) : null;
  // Uren en reistijd: per persoon ingevuld (of van/tot), keer het aantal man.
  const perPersoon = metTijd && invoer === 'tijd' ? tijdUren : leesGetal(aantal);
  const man = metTijd ? personen : 1;
  const n = perPersoon === null ? null : (metTijd ? perPersoon * man : perPersoon);
  const beschrijving = soort === 'labour' ? (omschrijving.trim() || 'Uren')
    : soort === 'travel' ? (omschrijving.trim() || 'Reistijd')
    : soort === 'material' ? (artikel?.name ?? zoek.trim())
    : omschrijving.trim();
  const klaar = n !== null && n > 0 && beschrijving.length > 0;

  async function voegToe() {
    if (!klaar) return;
    setBezig(true); setFout(null);
    try {
      const r = await regelToevoegen(t, werkbonId, {
        soort, omschrijving: beschrijving, aantal: n!, eenheid,
        datum: soort === 'labour' || soort === 'travel' ? dag : null, artikel, volgorde,
        begin: tijdUren ? begin : null, eind: tijdUren ? eind : null, personen: man,
      });
      toegevoegd(r);
      if (soort === 'material' && artikel) setVaakSleutel(k => k + 1);
      setAantal(''); setOmschrijving(''); setZoek(''); setArtikel(null); setBegin(''); setEind('');
      if (soort === 'material') setEenheid('st');
    } catch (x) { setFout((x as Error).message); }
    finally { setBezig(false); }
  }

  return (
    <IonList inset className="r360-wb-nieuw">
      <IonItem>
        <IonSelect label="Toevoegen" value={soort} interface="popover" onIonChange={e => kiesSoort(e.detail.value)}>
          {soorten.map(s => <IonSelectOption key={s.code} value={s.code}>{s.naam}</IonSelectOption>)}
        </IonSelect>
      </IonItem>

      {soort === 'material' && (artikel ? (
        <IonItem>
          <IonLabel className="ion-text-wrap"><h3 className="r360-row-title">{artikel.name}</h3><p>{[artikel.code, artikel.list_name].filter(Boolean).join(' · ')}</p></IonLabel>
          <IonButton slot="end" fill="clear" onClick={() => { setArtikel(null); setOmschrijving(''); }}>Wijzig</IonButton>
        </IonItem>
      ) : <>
        <IonItem>
          <IonInput label="Zoek materiaal" labelPlacement="stacked" placeholder="Typ artikelnummer of een deel van de naam"
            value={zoek} onIonInput={e => setZoek(String(e.detail.value ?? ''))} clearInput />
          {zoeken && <IonSpinner slot="end" name="crescent" />}
        </IonItem>
        {zoek.trim().length < 2 && vaak.length > 0 && (
          <div className="r360-wb-vaak" aria-label="Veelgebruikt">
            <div className="r360-small">Veelgebruikt</div>
            {vaak.map(a => (
              <button key={a.id} type="button" onClick={() => kiesArtikel(a)} title={a.code}>{a.name}</button>
            ))}
          </div>
        )}
        {treffers.map(a => (
          <IonItem key={a.id} button detail={false} onClick={() => kiesArtikel(a)}>
            <IonLabel className="ion-text-wrap"><h3>{a.often_used ? "⭐ " : ""}{a.name}</h3><p>{a.code}{a.unit ? ` · per ${a.unit}` : ''}{a.category ? ` · ${a.category}` : ''}</p></IonLabel>
          </IonItem>
        ))}
        {zoek.trim().length >= 2 && !zoeken && treffers.length === 0 && !fout && (
          <IonItem lines="none"><IonLabel className="r360-small ion-text-wrap">Niets gevonden in de materiaallijsten. Je kunt het toch toevoegen met deze omschrijving.</IonLabel></IonItem>
        )}
      </>)}

      {(soort === 'labour' || soort === 'travel' || soort === 'other') && (
        <IonItem>
          <IonInput label={soort === 'other' ? 'Omschrijving' : 'Omschrijving (niet verplicht)'} labelPlacement="stacked"
            placeholder={soort === 'labour' ? 'Bijvoorbeeld: dakbedekking hersteld' : soort === 'travel' ? 'Bijvoorbeeld: heen en terug' : 'Bijvoorbeeld: hoogwerker'}
            value={omschrijving} onIonInput={e => setOmschrijving(String(e.detail.value ?? ''))} />
        </IonItem>
      )}
      {metTijd ? <>
        {soort === 'travel' && (
          <IonItem>
            <IonSelect label="Eenheid" value={eenheid} onIonChange={e => setEenheid(e.detail.value)}>
              {reisEenheden.map(e => <IonSelectOption key={e} value={e}>{e}</IonSelectOption>)}
            </IonSelect>
          </IonItem>
        )}
        <IonItem>
          <IonInput label="Datum" type="date" value={dag} onIonInput={e => setDag(String(e.detail.value ?? vandaag()))} />
        </IonItem>
        <IonItem lines="none">
          <IonSegment value={invoer} onIonChange={e => {
            const v = e.detail.value === 'uren' ? 'uren' : 'tijd';
            setInvoer(v);
            if (v === 'uren') { setBegin(''); setEind(''); } else setAantal('');
          }}>
            <IonSegmentButton value="tijd"><IonLabel>Van – tot</IonLabel></IonSegmentButton>
            <IonSegmentButton value="uren"><IonLabel>Aantal uren</IonLabel></IonSegmentButton>
          </IonSegment>
        </IonItem>
        {invoer === 'tijd' ? <>
          <IonItem>
            <IonInput label="Van" type="time" value={begin} onIonInput={e => setBegin(String(e.detail.value ?? ''))} />
          </IonItem>
          <IonItem>
            <IonInput label="Tot" type="time" value={eind} onIonInput={e => setEind(String(e.detail.value ?? ''))} />
          </IonItem>
        </> : (
          <IonItem>
            <IonInput label={personen > 1 ? 'Uren per man' : 'Uren'} inputmode="decimal" placeholder="bijv. 4 of 2,5"
              value={aantal} onIonInput={e => setAantal(String(e.detail.value ?? ''))} />
          </IonItem>
        )}
        <IonItem lines="none"><PersonenKeuze waarde={personen} kies={setPersonen} /></IonItem>
        <IonItem lines="none">
          <IonLabel className="ion-text-wrap">
            {perPersoon !== null && perPersoon > 0
              ? <b>{man > 1 ? `${getal(perPersoon)} uur × ${man} man = ` : ''}{getal(perPersoon * man)} uur op de bon{tijdUren && eind <= begin ? ' (tot de volgende dag)' : ''}</b>
              : <span className="r360-small">{invoer === 'tijd' ? 'Vul in hoe laat je begon en stopte. Avond- en weekendtarief rekent de app dan zelf.' : 'Vul het aantal uren in.'}</span>}
          </IonLabel>
        </IonItem>
      </> : (
        <div className="r360-wb-rij">
          <IonItem>
            <IonInput label={soort === 'travel' ? 'Aantal' : 'Hoeveelheid'} labelPlacement="stacked" inputmode={soort === 'material' ? 'text' : 'decimal'}
              placeholder={soort === 'material' ? 'bijv. 1/4' : '0'} value={aantal} onIonInput={e => setAantal(String(e.detail.value ?? ''))} />
          </IonItem>
          <IonItem>
            {soort === 'travel'
              ? <IonSelect label="Eenheid" labelPlacement="stacked" value={eenheid} onIonChange={e => setEenheid(e.detail.value)}>
                  {reisEenheden.map(e => <IonSelectOption key={e} value={e}>{e}</IonSelectOption>)}
                </IonSelect>
              : <IonInput label="Eenheid" labelPlacement="stacked" value={eenheid}
                  onIonInput={e => setEenheid(String(e.detail.value ?? ''))} />}
          </IonItem>
          {soort === 'travel' && (
            <IonItem>
              <IonInput label="Datum" labelPlacement="stacked" type="date" value={dag} onIonInput={e => setDag(String(e.detail.value ?? vandaag()))} />
            </IonItem>
          )}
        </div>
      )}
      {soort === 'material' && (
        <div className="r360-wb-snel" aria-label="Snel kiezen">
          {['1/4', '1/2', '3/4', '1', '2', '5'].map(w => (
            <IonButton key={w} size="small" fill={aantal === w ? 'solid' : 'outline'} onClick={() => setAantal(w)}>
              {w.replace('1/4', '¼').replace('1/2', '½').replace('3/4', '¾')}
            </IonButton>
          ))}
          {n !== null && n > 0 && <span className="r360-small">= {getal(n)} {eenheid}</span>}
        </div>
      )}
      {fout && <IonItem lines="none"><IonText color="danger" className="r360-small ion-text-wrap">{fout}</IonText></IonItem>}
      <IonItem lines="none">
        <IonButton slot="end" disabled={!klaar || bezig} onClick={voegToe}>{bezig ? <IonSpinner name="crescent" /> : 'Toevoegen'}</IonButton>
      </IonItem>
    </IonList>
  );
}

function WerkbonFotos({ t, werkbonId }: { t: string; werkbonId: string }) {
  const [fotos, setFotos] = useState<WerkbonFoto[]>([]);
  const [url, setUrl] = useState<Record<string, string>>({});
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState<string | null>(null);
  const [fase, setFase] = useState<FotoFase | null>(null);
  const [bewerk, setBewerk] = useState<{ f: WerkbonFoto; url: string } | null>(null);
  const camera = useRef<HTMLInputElement>(null);
  const album = useRef<HTMLInputElement>(null);

  async function laad() {
    try {
      const f = await haalWerkbonFotos(werkbonId); setFotos(f);
      // Nieuwe foto's krijgen dezelfde fase als de laatste; de eerste is "voor".
      setFase(v => v ?? (f.length ? (f[f.length - 1].phase ?? null) : 'before'));
      const [server, lokaal] = await Promise.all([links(f.map(x => x.thumbnail_path ?? x.storage_path)).catch(() => ({})), lokaleFotos(werkbonId)]);
      setUrl({ ...server, ...lokaal });
    } catch (x) { setFout((x as Error).message); }
  }
  useEffect(() => { laad(); }, [werkbonId]);

  async function toevoegen(lijst: FileList | null) {
    if (!lijst?.length) return;
    setBezig(true); setFout(null);
    let volgorde = fotos.reduce((m, f) => Math.max(m, f.sort_order), -1) + 1;
    for (const b of Array.from(lijst)) {
      try { await werkbonFotoToevoegen(t, werkbonId, b, volgorde++, { phase: fase }); }
      catch (x) { setFout(`Foto kon niet worden toegevoegd: ${(x as Error).message}`); }
    }
    await laad();
    setBezig(false);
    if (camera.current) camera.current.value = '';
    if (album.current) album.current.value = '';
  }
  async function openBewerken(f: WerkbonFoto) {
    setFout(null);
    try {
      const lokaal = await lokaleFotos(werkbonId);
      const u = lokaal[f.storage_path] ?? (await links([f.storage_path]))[f.storage_path];
      if (!u) throw new Error('De foto is niet beschikbaar.');
      setBewerk({ f, url: u });
    } catch (x) { setFout((x as Error).message); }
  }
  async function zetFase(f: WerkbonFoto, nieuw: FotoFase) {
    const v = f.phase === nieuw ? null : nieuw;
    try { const n = await werkbonFotoFase(t, f, v); setFotos(l => l.map(x => x.id === f.id ? { ...x, ...n, phase: v } : x)); }
    catch (x) { setFout((x as Error).message); }
  }

  return <>
    <div className="r360-section">Foto's ({fotos.length})</div>
    <IonList inset>
      {fotos.map(f => (
        <IonItem key={f.id} className="r360-wb-fotorij">
          <div className="r360-wb-foto r360-wb-foto--klein" slot="start">
            {url[f.thumbnail_path ?? f.storage_path] ? <img src={url[f.thumbnail_path ?? f.storage_path]} alt="Foto" loading="lazy" onClick={() => openBewerken(f)} /> : <IonSpinner name="crescent" />}
            <button type="button" aria-label="Foto verwijderen"
              onClick={async () => { if (!window.confirm('Deze foto weghalen?')) return; try { await werkbonFotoVerwijderen(t, f); await laad(); } catch (x) { setFout((x as Error).message); } }}>✕</button>
          </div>
          <div className="r360-wb-fotodetails">
            <div className="r360-wb-fase" role="group" aria-label="Voor, tijdens of na">
              {(['before', 'during', 'after'] as const).map(k => (
                <button key={k} type="button" className={f.phase === k ? 'is-aan' : ''} onClick={() => zetFase(f, k)}>{faseNamen[k]}</button>
              ))}
              <button type="button" className="r360-wb-fase__bewerk" onClick={() => openBewerken(f)}>✎ Pijl/cirkel</button>
            </div>
            <FotoToelichting waarde={f.caption} bewaar={async v => {
              try { const n = await werkbonFotoToelichting(t, f, v); setFotos(l => l.map(x => x.id === f.id ? { ...x, ...n } : x)); }
              catch (x) { setFout((x as Error).message); }
            }} />
          </div>
        </IonItem>
      ))}
      <IonItem lines="none">
        <div className="r360-wb-fase r360-wb-fase--nieuw" role="group" aria-label="Nieuwe foto's zijn">
          <span className="r360-small">Nieuwe foto's:</span>
          {(['before', 'during', 'after'] as const).map(k => (
            <button key={k} type="button" className={fase === k ? 'is-aan' : ''} onClick={() => setFase(k)}>{faseNamen[k]}</button>
          ))}
        </div>
      </IonItem>
      <IonItem>
        <div className="r360-fotoknoppen">
          <IonButton fill="clear" size="small" disabled={bezig} onClick={() => camera.current?.click()}>Foto maken</IonButton>
          <IonButton fill="clear" size="small" disabled={bezig} onClick={() => album.current?.click()}>Uit Foto's</IonButton>
          {bezig && <IonSpinner name="crescent" />}
        </div>
      </IonItem>
      {fout && <IonItem lines="none"><IonText color="danger" className="r360-small ion-text-wrap">{fout}</IonText></IonItem>}
    </IonList>
    <input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={e => toevoegen(e.target.files)} />
    <input ref={album} type="file" accept="image/*" multiple hidden onChange={e => toevoegen(e.target.files)} />
    <FotoBewerken open={!!bewerk} url={bewerk?.url ?? null} sluit={() => setBewerk(null)}
      bewaar={async blob => { if (!bewerk) return; await werkbonFotoVervangen(t, bewerk.f, blob); await laad(); }} />
  </>;
}

function FotoToelichting({ waarde, bewaar }: { waarde: string; bewaar: (v: string) => void }) {
  const [tekst, setTekst] = useState(waarde);
  useEffect(() => setTekst(waarde), [waarde]);
  return (
    <IonTextarea aria-label="Toelichting bij de foto" placeholder="Toelichting, bijv. 'naad bij lichtkoepel open'" autoGrow rows={2}
      maxlength={2000} value={tekst} onIonInput={e => setTekst(String(e.detail.value ?? ''))}
      onIonBlur={() => { if (tekst.trim() !== waarde) bewaar(tekst); }} />
  );
}

// Wie doet de klus. De planner kiest een medewerker; die accepteert of weigert (met reden),
// zodat de planner bij weigeren iemand anders kan kiezen.
function Toewijzing({ t, bon, setBon, rol, mij, kort }: {
  t: string; bon: Werkbon; setBon: (w: Werkbon) => void; rol?: string; mij: string; kort?: (naam: string | null) => void;
}) {
  const [mensen, setMensen] = useState<Medewerker[] | null>(null);
  const [fout, setFout] = useState<string | null>(null);
  const [bezig, setBezig] = useState(false);
  const [weigeren, setWeigeren] = useState(false);
  const [reden, setReden] = useState('');
  useEffect(() => { haalMedewerkers(t).then(setMensen).catch(e => { setFout(e.message); setMensen([]); }); }, [t]);
  // Mobiel nummer van de gekozen monteur (migratie 0019), voor de WhatsApp-knop van kantoor.
  const [tel, setTel] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    setTel(undefined);
    if (!bon.assigned_user_id || !magToewijzen(rol)) return;
    haalTelefoon(bon.assigned_user_id).then(setTel);
  }, [bon.assigned_user_id, rol]);

  const status = bon.assignment_status ?? 'none';
  const wie = bon.assigned_user_id ? (mensen?.find(m => m.user_id === bon.assigned_user_id)?.name ?? 'Medewerker') : null;
  const ikBen = bon.assigned_user_id === mij;
  useEffect(() => { kort?.(wie && status !== 'declined' ? wie : null); }, [wie, status]);
  const open = !['completed', 'invoiced', 'cancelled'].includes(bon.status);
  const magWeigeren = ikBen && open && ['draft', 'planned'].includes(bon.status) && ['pending', 'accepted'].includes(status);

  async function doe(actie: () => Promise<Werkbon>) {
    setBezig(true); setFout(null);
    try { setBon(await actie()); setWeigeren(false); setReden(''); }
    catch (x) { setFout((x as Error).message); }
    finally { setBezig(false); }
  }

  return <>
    <div className="r360-section">Monteur</div>
    <IonList inset>
      <IonItem lines={magToewijzen(rol) && open ? 'full' : 'none'}>
        <IonLabel className="ion-text-wrap">
          <h3 className="r360-row-title">{wie ? (ikBen ? `${wie} (jij)` : wie) : 'Nog niemand'}</h3>
          {status === 'declined' && bon.assignment_note && <p>Reden: {bon.assignment_note}</p>}
          {status === 'declined' && magToewijzen(rol) && <p>Kies hieronder een andere monteur.</p>}
        </IonLabel>
        {wie && <IonNote slot="end" className={`r360-wb-toewijzing r360-wb-toewijzing--${status}`}>{toewijzingNamen[status]}</IonNote>}
      </IonItem>
      {magToewijzen(rol) && open && mensen && mensen.length > 0 && (
        <IonItem lines={magWeigeren || (ikBen && status === 'pending') ? 'full' : 'none'}>
          <IonSelect label={bon.assigned_user_id ? 'Andere monteur' : 'Toewijzen aan'} interface="action-sheet" disabled={bezig}
            value={bon.assigned_user_id ?? ''} placeholder="Kies"
            onIonChange={e => { const v = String(e.detail.value ?? ''); if (v !== (bon.assigned_user_id ?? '')) doe(() => werkbonToewijzen(t, bon.id, v || null)); }}>
            <IonSelectOption value="">Niemand</IonSelectOption>
            {mensen.map(m => <IonSelectOption key={m.user_id} value={m.user_id}>{m.name}{m.user_id === mij ? ' (jij)' : ''}</IonSelectOption>)}
          </IonSelect>
        </IonItem>
      )}
      {magToewijzen(rol) && open && !ikBen && wie && status === 'pending' && tel !== undefined && (
        <IonItem lines="none">
          {whatsappNummer(tel)
            ? <IonButton slot="start" fill="outline" href={whatsappLink(whatsappNummer(tel)!, werkbonBericht(bon, wie))} target="_blank">WhatsApp naar {wie.split(' ')[0]}</IonButton>
            : <IonLabel className="r360-small ion-text-wrap">Geen mobiel nummer bekend. {wie.split(' ')[0]} kan het invullen onder Account.</IonLabel>}
        </IonItem>
      )}
      {ikBen && status === 'pending' && !weigeren && (
        <IonItem lines="none">
          <IonButton slot="start" disabled={bezig} onClick={() => doe(() => werkbonAntwoord(t, bon.id, true))}>Accepteren</IonButton>
          {magWeigeren && <IonButton slot="end" fill="outline" color="danger" disabled={bezig} onClick={() => setWeigeren(true)}>Weigeren</IonButton>}
        </IonItem>
      )}
      {magWeigeren && status === 'accepted' && !weigeren && (
        <IonItem lines="none">
          <IonButton fill="clear" color="danger" size="small" onClick={() => setWeigeren(true)}>Toch weigeren</IonButton>
        </IonItem>
      )}
      {weigeren && <>
        <IonItem>
          <IonTextarea className="r360-wb-reden" label="Waarom kun je niet? (niet verplicht)" labelPlacement="stacked" autoGrow maxlength={500}
            value={reden} onIonInput={e => setReden(String(e.detail.value ?? ''))} />
        </IonItem>
        <IonItem lines="none">
          <IonButton slot="start" color="danger" disabled={bezig} onClick={() => doe(() => werkbonAntwoord(t, bon.id, false, reden))}>Weigering versturen</IonButton>
          <IonButton slot="end" fill="clear" onClick={() => { setWeigeren(false); setReden(''); }}>Annuleren</IonButton>
        </IonItem>
      </>}
      {fout && <IonItem lines="none"><IonText color="danger" className="r360-small ion-text-wrap">{fout}</IonText></IonItem>}
    </IonList>
  </>;
}

// Wat kost deze werkbon (alleen kantoor). De database rekent; hier alleen tonen.
// Regels zonder prijs (Overig, materiaal buiten de lijst, km) kun je hier een prijs geven.
function PrijsBlok({ t, werkbonId, sleutel, kort }: { t: string; werkbonId: string; sleutel: string; kort?: (totaal: number | null) => void }) {
  const [prijs, setPrijs] = useState<Prijs | null>(null);
  const [fout, setFout] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [kies, setKies] = useState<string | null>(null);
  const [invoer, setInvoer] = useState('');
  const [bezig, setBezig] = useState(false);
  const [teller, setTeller] = useState(0);
  useEffect(() => { werkbonPrijs(t, werkbonId).then(p => { setPrijs(p); setFout(null); kort?.(Number(p.total)); if (p.missing_prices > 0) setOpen(true); }).catch(e => setFout(e.message)); }, [t, werkbonId, sleutel, teller]);
  // Uren en reistijd in uren volgen het uurtarief; de rest mag een eigen prijs krijgen.
  const magPrijs = (l: Prijs['lines'][number]) => !!l.id && (l.line_type === 'material' || l.line_type === 'other' || (l.line_type === 'travel' && (l.unit ?? '').toLowerCase() === 'km'));
  async function zet(id: string, waarde: number | null) {
    setBezig(true); setFout(null);
    try { await regelPrijsZetten(t, id, waarde); setKies(null); setTeller(n => n + 1); }
    catch (x) { setFout((x as Error).message); }
    finally { setBezig(false); }
  }
  return <>
    <div className="r360-section">Prijs (ex btw)</div>
    <IonList inset>
      {fout && <IonItem lines="none"><IonText color="danger" className="r360-small ion-text-wrap">{fout}</IonText></IonItem>}
      {!prijs ? (!fout && <IonItem lines="none"><IonSpinner name="crescent" /></IonItem>)
        : <>
          {open && prijs.lines.map((l, i) => <div key={l.id ? `${l.id}-${l.block ?? ''}` : `x${i}`}>
            <IonItem button={magPrijs(l)} detail={false} lines={kies === l.id ? 'none' : undefined}
              onClick={() => { if (!magPrijs(l)) return; setKies(kies === l.id ? null : l.id!); setInvoer(l.unit_price == null ? '' : String(l.unit_price).replace('.', ',')); }}>
              <IonLabel className="ion-text-wrap">
                <h3>{l.description}{l.block && l.block !== 'normal' ? ` (${blokNamen[l.block]})` : ''}</h3>
                <p>{getal(Number(l.quantity))} {l.unit ?? ''} × {l.unit_price == null ? 'geen prijs' : euro(Number(l.unit_price))}
                  {magPrijs(l) ? (l.unit_price == null ? ' · tik om een prijs in te vullen' : ' · tik om aan te passen') : ''}</p>
              </IonLabel>
              <IonNote slot="end" color={l.amount == null ? 'warning' : undefined}>{euro(l.amount == null ? null : Number(l.amount))}</IonNote>
            </IonItem>
            {kies === l.id && <div className="r360-wb-prijsin">
              <IonInput aria-label="Prijs per eenheid" label={`€ per ${l.unit || 'stuk'}`} labelPlacement="stacked" inputmode="decimal"
                value={invoer} onIonInput={e => setInvoer(String(e.detail.value ?? ''))} />
              <IonButton size="small" disabled={bezig || leesGetal(invoer) == null} onClick={() => zet(l.id!, leesGetal(invoer))}>Bewaren</IonButton>
              {l.unit_price != null && <IonButton size="small" fill="clear" color="medium" disabled={bezig} onClick={() => zet(l.id!, null)}>Prijs weghalen</IonButton>}
            </div>}
          </div>)}
          <IonItem button detail={false} onClick={() => setOpen(!open)}>
            <IonLabel>Subtotaal{!open ? ' (tik voor de regels)' : ''}</IonLabel>
            <IonNote slot="end">{euro(Number(prijs.subtotal))}</IonNote>
          </IonItem>
          <IonItem><IonLabel>{prijs.vat_reverse_charge ? 'Btw verlegd (opdrachtgever)' : `Btw ${getal(Number(prijs.vat_pct))}%`}</IonLabel><IonNote slot="end">{euro(Number(prijs.vat))}</IonNote></IonItem>
          <IonItem lines="none"><IonLabel><strong>Totaal</strong></IonLabel><IonNote slot="end"><strong>{euro(Number(prijs.total))}</strong></IonNote></IonItem>
          {prijs.party_rates && <IonItem lines="none"><IonLabel className="r360-small ion-text-wrap">Met de afgesproken tarieven van deze opdrachtgever.</IonLabel></IonItem>}
          {prijs.missing_prices > 0 && (
            <IonItem lines="none"><IonText color="warning" className="r360-small ion-text-wrap">
              {prijs.missing_prices === 1 ? '1 regel heeft' : `${prijs.missing_prices} regels hebben`} nog geen prijs. Tik op de regel hierboven om een prijs in te vullen; tot die tijd telt hij niet mee.
            </IonText></IonItem>
          )}
        </>}
    </IonList>
  </>;
}

// Eén regel. Tik erop om omschrijving, aantal, datum of tijden aan te passen.
function RegelRij({ t, r, open, openen, gewijzigd, weg }: {
  t: string; r: Regel; open: boolean; openen: (v: boolean) => void; gewijzigd: (r: Regel) => void; weg: () => void;
}) {
  const [oms, setOms] = useState(r.description);
  const [aantal, setAantal] = useState(String(r.quantity).replace('.', ','));
  const [eenheid, setEenheid] = useState(r.unit ?? '');
  const [dag, setDag] = useState(r.work_date ?? '');
  const [begin, setBegin] = useState(r.start_time?.slice(0, 5) ?? '');
  const [eind, setEind] = useState(r.end_time?.slice(0, 5) ?? '');
  const [personen, setPersonen] = useState(r.persons ?? 1);
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState<string | null>(null);
  useEffect(() => {
    if (!open) return;
    setOms(r.description); setAantal(String(r.quantity).replace('.', ',')); setEenheid(r.unit ?? '');
    setDag(r.work_date ?? ''); setBegin(r.start_time?.slice(0, 5) ?? ''); setEind(r.end_time?.slice(0, 5) ?? ''); setPersonen(r.persons ?? 1); setFout(null);
  }, [open]);
  const metTijd = !!(r.start_time && r.end_time);
  const metDag = r.line_type === 'labour' || r.line_type === 'travel';
  const tijdUren = metTijd && begin && eind ? urenTussen(begin, eind) : null;
  // Met van/tot: tijd × aantal man. Zonder tijden is het aantal het totaal.
  const n = metTijd ? (tijdUren === null ? null : tijdUren * personen) : leesGetal(aantal);
  const klaar = n !== null && n > 0 && oms.trim().length > 0;

  async function bewaren() {
    if (!klaar) return;
    setBezig(true); setFout(null);
    try {
      const velden: Partial<Regel> = { description: oms.trim(), quantity: n!, unit: r.line_type === 'labour' ? r.unit : (eenheid.trim() || null) };
      if (metDag) velden.work_date = dag || null;
      if (metTijd) { velden.start_time = begin; velden.end_time = eind; }
      if (metDag && personen !== (r.persons ?? 1)) velden.persons = personen;
      gewijzigd(await regelWijzigen(t, r, velden));
      openen(false);
    } catch (x) { setFout((x as Error).message); }
    finally { setBezig(false); }
  }

  return <>
    <IonItem button={!open} detail={false} onClick={() => !open && openen(true)} lines={open ? 'none' : undefined}>
      <IonLabel className="ion-text-wrap">
        <h3 className="r360-row-title">{r.description}</h3>
        <p>{soortNaam(r.line_type)}{r.article_code ? ` · ${r.article_code}` : ''}{r.work_date ? ` · ${datum(r.work_date, { day: 'numeric', month: 'short' })}` : ''}{r.start_time && r.end_time ? ` · ${r.start_time.slice(0, 5)}-${r.end_time.slice(0, 5)}` : ''}</p>
      </IonLabel>
      <IonNote slot="end" className="r360-wb-aantal">{getal(Number(r.quantity))} {r.unit ?? ''}{(r.persons ?? 1) > 1 ? ` (${manTekst(r.persons!)})` : ''}</IonNote>
      <IonButton slot="end" fill="clear" color="danger" size="small" aria-label="Regel verwijderen"
        onClick={e => { e.stopPropagation(); weg(); }}>✕</IonButton>
    </IonItem>
    {open && <div className="r360-wb-regelbewerk">
      <IonItem>
        <IonInput label="Omschrijving" labelPlacement="stacked" value={oms} onIonInput={e => setOms(String(e.detail.value ?? ''))} />
      </IonItem>
      <div className="r360-wb-rij">
        {metTijd ? <>
          <IonItem><IonInput label="Van" labelPlacement="stacked" type="time" value={begin} onIonInput={e => setBegin(String(e.detail.value ?? ''))} /></IonItem>
          <IonItem><IonInput label="Tot" labelPlacement="stacked" type="time" value={eind} onIonInput={e => setEind(String(e.detail.value ?? ''))} /></IonItem>
        </> : <>
          <IonItem><IonInput label="Aantal" labelPlacement="stacked" inputmode={r.line_type === 'material' ? 'text' : 'decimal'} value={aantal} onIonInput={e => setAantal(String(e.detail.value ?? ''))} /></IonItem>
          <IonItem><IonInput label="Eenheid" labelPlacement="stacked" value={eenheid} readonly={r.line_type === 'labour' || r.line_type === 'travel'} onIonInput={e => setEenheid(String(e.detail.value ?? ''))} /></IonItem>
        </>}
        {metDag && <IonItem><IonInput label="Datum" labelPlacement="stacked" type="date" value={dag} onIonInput={e => setDag(String(e.detail.value ?? ''))} /></IonItem>}
      </div>
      {metDag && metTijd && <IonItem lines="none"><PersonenKeuze waarde={personen} kies={setPersonen} /></IonItem>}
      {metTijd && tijdUren != null && <IonItem lines="none"><IonLabel className="r360-small">= {getal(tijdUren)} uur{personen > 1 ? ` × ${personen} man = ${getal(tijdUren * personen)} uur` : ''}</IonLabel></IonItem>}
      {fout && <IonItem lines="none"><IonText color="danger" className="r360-small ion-text-wrap">{fout}</IonText></IonItem>}
      <IonItem lines="full">
        <IonButton slot="start" disabled={!klaar || bezig} onClick={bewaren}>{bezig ? <IonSpinner name="crescent" /> : 'Bewaren'}</IonButton>
        <IonButton slot="end" fill="clear" onClick={() => openen(false)}>Annuleren</IonButton>
      </IonItem>
    </div>}
  </>;
}

// Aftekenen: de klant zet naam en handtekening op de telefoon. Komt op de PDF.
function Aftekenen({ t, bon, setBon }: { t: string; bon: Werkbon; setBon: (w: Werkbon) => void }) {
  const [naam, setNaam] = useState('');
  const [getekend, setGetekend] = useState(false);
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState<string | null>(null);
  const [plaatje, setPlaatje] = useState<string | null>(null);
  const doek = useRef<HTMLCanvasElement>(null);
  const pen = useRef<{ x: number; y: number } | null>(null);
  const getekendBon = !!bon.signed_by_name;

  useEffect(() => {
    setPlaatje(null);
    if (bon.signature_path) links([bon.signature_path]).then(u => setPlaatje(u[bon.signature_path!] ?? null)).catch(() => {});
  }, [bon.signature_path]);

  // Doek klaarmaken: wit, scherp op telefoons.
  useEffect(() => {
    const c = doek.current;
    if (!c || getekendBon) return;
    const r = window.devicePixelRatio || 1;
    c.width = c.clientWidth * r; c.height = c.clientHeight * r;
    const g = c.getContext('2d')!;
    g.scale(r, r); g.fillStyle = '#fff'; g.fillRect(0, 0, c.clientWidth, c.clientHeight);
    g.lineWidth = 2.2; g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = '#012142';
    setGetekend(false);
  }, [getekendBon]);

  const punt = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const b = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - b.left, y: e.clientY - b.top };
  };
  function neer(e: React.PointerEvent<HTMLCanvasElement>) {
    e.currentTarget.setPointerCapture(e.pointerId); pen.current = punt(e);
  }
  function beweeg(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!pen.current) return;
    const p = punt(e), g = e.currentTarget.getContext('2d')!;
    g.beginPath(); g.moveTo(pen.current.x, pen.current.y); g.lineTo(p.x, p.y); g.stroke();
    pen.current = p; if (!getekend) setGetekend(true);
  }
  function wissen() {
    const c = doek.current; if (!c) return;
    const g = c.getContext('2d')!;
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.clientWidth, c.clientHeight); setGetekend(false);
  }
  async function bewaren() {
    const c = doek.current; if (!c || !naam.trim() || !getekend) return;
    setBezig(true); setFout(null);
    try {
      const blob = await new Promise<Blob>((ok, nee) => c.toBlob(b => b ? ok(b) : nee(new Error('De handtekening kon niet worden gemaakt.')), 'image/jpeg', 0.9));
      setBon(await werkbonAftekenen(t, bon, naam, blob));
      setNaam('');
    } catch (x) { setFout((x as Error).message); }
    finally { setBezig(false); }
  }
  async function opnieuw() {
    if (!window.confirm('Handtekening weghalen en opnieuw laten tekenen?')) return;
    setBezig(true); setFout(null);
    try { setBon(await aftekeningWeg(t, bon)); } catch (x) { setFout((x as Error).message); }
    finally { setBezig(false); }
  }

  return <>
    <div className="r360-section">Aftekenen door de klant</div>
    <IonList inset>
      {getekendBon ? <>
        <IonItem lines="none">
          <IonLabel className="ion-text-wrap">
            <h3 className="r360-row-title">Afgetekend door {bon.signed_by_name}</h3>
            {bon.signed_at && <p>{datum(bon.signed_at, { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}</p>}
          </IonLabel>
        </IonItem>
        {plaatje && <IonItem lines="none"><img className="r360-wb-handtekening" src={plaatje} alt="Handtekening" /></IonItem>}
        {!['invoiced'].includes(bon.status) && <IonItem lines="none">
          <IonButton slot="end" fill="clear" size="small" disabled={bezig} onClick={opnieuw}>Opnieuw laten tekenen</IonButton>
        </IonItem>}
      </> : <>
        <IonItem>
          <IonInput label="Naam van de klant" labelPlacement="stacked" placeholder="Voor- en achternaam" value={naam}
            maxlength={120} onIonInput={e => setNaam(String(e.detail.value ?? ''))} />
        </IonItem>
        <div className="r360-wb-tekenvlak">
          {!getekend && <span className="r360-wb-tekenvlak__hint">Klant tekent hier met een vinger</span>}
          <canvas ref={doek} aria-label="Handtekening" onPointerDown={neer} onPointerMove={beweeg}
            onPointerUp={() => { pen.current = null; }} onPointerCancel={() => { pen.current = null; }} />
        </div>
        {getekend && !naam.trim() && <IonItem lines="none"><IonText color="warning" className="r360-small">Vul nog de naam van de klant in (bovenaan).</IonText></IonItem>}
        <IonItem lines="none">
          <IonButton slot="start" fill="clear" size="small" disabled={bezig || !getekend} onClick={wissen}>Wissen</IonButton>
          <IonButton slot="end" disabled={bezig || !getekend || !naam.trim()} onClick={bewaren}>{bezig ? <IonSpinner name="crescent" /> : 'Aftekenen'}</IonButton>
        </IonItem>
      </>}
      {fout && <IonItem lines="none"><IonText color="danger" className="r360-small ion-text-wrap">{fout}</IonText></IonItem>}
    </IonList>
  </>;
}

// Klokken: één tik op Start en Stop; de uren komen met van/tot op de bon (dan telt het juiste
// uurtarief per blok). De lopende klok staat op de telefoon zelf, dus werkt ook zonder bereik.
type LopendeKlok = { soort: 'labour' | 'travel'; start: string };
const klokSleutel = (id: string) => `roof360:klok:${id}`;
function leesKlok(id: string): LopendeKlok | null {
  try { const v = localStorage.getItem(klokSleutel(id)); return v ? JSON.parse(v) as LopendeKlok : null; } catch { return null; }
}
function zetKlok(id: string, k: LopendeKlok | null) {
  try { if (k) localStorage.setItem(klokSleutel(id), JSON.stringify(k)); else localStorage.removeItem(klokSleutel(id)); } catch { /* privé-venster */ }
}
// Met hoeveel man wordt er gewerkt? Uren en reistijd tellen keer dit aantal (2 man 8-12 = 8 uur).
const personenSleutel = (id: string) => `roof360:personen:${id}`;
function leesPersonen(id: string): number {
  try { const n = Number(localStorage.getItem(personenSleutel(id))); return n >= 1 && n <= 20 ? n : 1; } catch { return 1; }
}
function zetPersonen(id: string, n: number) {
  try { if (n > 1) localStorage.setItem(personenSleutel(id), String(n)); else localStorage.removeItem(personenSleutel(id)); } catch { /* privé-venster */ }
}
const manTekst = (n: number) => (n > 1 ? `${n} man` : '1 man');
function PersonenKeuze({ waarde, kies }: { waarde: number; kies: (n: number) => void }) {
  return (
    <div className="r360-wb-personen" role="group" aria-label="Met hoeveel man">
      <span className="r360-small">Met hoeveel man?</span>
      {[1, 2, 3, 4].map(n => (
        <IonButton key={n} size="small" fill={waarde === n ? 'solid' : 'outline'} onClick={() => kies(n)}>{n}</IonButton>
      ))}
      {waarde > 4 && <IonButton size="small" fill="solid">{waarde}</IonButton>}
      <IonButton size="small" fill="clear" onClick={() => kies(Math.min(20, waarde + 1))} aria-label="Eén persoon meer">+</IonButton>
    </div>
  );
}

// Pauze: alleen een geheugensteun op de telefoon (sinds wanneer). De uren van voor de pauze staan al op de bon.
const pauzeSleutel = (id: string) => `roof360:pauze:${id}`;
function leesPauze(id: string): string | null {
  try { return localStorage.getItem(pauzeSleutel(id)); } catch { return null; }
}
function zetPauze(id: string, sinds: string | null) {
  try { if (sinds) localStorage.setItem(pauzeSleutel(id), sinds); else localStorage.removeItem(pauzeSleutel(id)); } catch { /* privé-venster */ }
}
/** Afronden op het dichtstbijzijnde kwartier. */
function kwartier(d: Date): Date {
  const n = new Date(d); const m = n.getMinutes() + n.getSeconds() / 60;
  n.setMinutes(Math.round(m / 15) * 15, 0, 0); return n;
}
const hhmm = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
const dagVan = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const duur = (ms: number) => { const m = Math.max(0, Math.floor(ms / 60000)); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} u ${String(m % 60).padStart(2, '0')} min`; };

function Klokken({ t, bon, regels, volgorde, toegevoegd, status }: {
  t: string; bon: Werkbon; regels: Regel[]; volgorde: number; toegevoegd: (r: Regel) => void; status: (s: WerkbonStatus) => void;
}) {
  const [klok, setKlok] = useState<LopendeKlok | null>(() => leesKlok(bon.id));
  const [pauze, setPauze] = useState<string | null>(() => leesPauze(bon.id));
  const [personen, setPersonenState] = useState(() => leesPersonen(bon.id));
  const setPersonen = (n: number) => { zetPersonen(bon.id, n); setPersonenState(n); };
  const [nu, setNu] = useState(Date.now());
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState<string | null>(null);
  const [klaar, setKlaar] = useState<string | null>(null);
  const [reis, setReis] = useState<ReisInstellingen>({ travel_hours: true, travel_km: true });
  useEffect(() => { haalReisInstellingen(t).then(setReis); }, [t]);
  useEffect(() => { setKlok(leesKlok(bon.id)); setPauze(leesPauze(bon.id)); setPersonenState(leesPersonen(bon.id)); }, [bon.id]);
  useEffect(() => { if (!klok && !pauze) return; const i = window.setInterval(() => setNu(Date.now()), 20_000); return () => window.clearInterval(i); }, [klok, pauze]);

  function start(soort: LopendeKlok['soort']) {
    const k = { soort, start: new Date().toISOString() };
    zetKlok(bon.id, k); setKlok(k); setNu(Date.now()); setFout(null); setKlaar(null);
    zetPauze(bon.id, null); setPauze(null);
    const s: WerkbonStatus = soort === 'travel' ? 'en_route' : 'on_site';
    if (bon.status !== s) status(s);
  }
  /** Stopt de lopende klok en zet de regel op de bon. Geeft true als het gelukt is. */
  async function stop(): Promise<boolean> {
    if (!klok) return true;
    setBezig(true); setFout(null);
    try {
      const b = kwartier(new Date(klok.start));
      let e = kwartier(new Date());
      if (e.getTime() <= b.getTime()) e = new Date(b.getTime() + 15 * 60000);  // minstens een kwartier
      const begin = hhmm(b), eind = hhmm(e);
      const tijd = urenTussen(begin, eind) ?? Math.round((e.getTime() - b.getTime()) / 900000) / 4;
      const uren = tijd * personen;
      const r = await regelToevoegen(t, bon.id, {
        soort: klok.soort, omschrijving: klok.soort === 'labour' ? 'Uren' : 'Reistijd', aantal: uren, eenheid: 'uur',
        datum: dagVan(b), volgorde, begin, eind, personen,
      });
      toegevoegd(r);
      zetKlok(bon.id, null); setKlok(null);
      setKlaar(`${klok.soort === 'labour' ? 'Uren' : 'Reistijd'} ${begin}-${eind} (${personen > 1 ? `${getal(tijd)} uur × ${personen} man = ` : ''}${getal(uren)} uur) staat op de bon.`);
      return true;
    } catch (x) { setFout((x as Error).message); return false; }
    finally { setBezig(false); }
  }
  async function aangekomen() { if (await stop()) start('labour'); }
  async function pauzeNemen() {
    const sinds = new Date().toISOString();
    if (await stop()) { zetPauze(bon.id, sinds); setPauze(sinds); setNu(Date.now()); setKlaar(null); }
  }
  function pauzeKlaar() { zetPauze(bon.id, null); setPauze(null); }

  // Wat er vandaag al op de bon staat (uren en reistijd met van/tot), zodat zichtbaar is dat het bewaard is.
  const vandaagDag = dagVan(new Date());
  const vandaag = regels
    .filter(r => !r.deleted_at && r.work_date === vandaagDag && (r.line_type === 'labour' || r.line_type === 'travel') && r.start_time && r.end_time)
    .sort((a, b) => (a.start_time ?? '').localeCompare(b.start_time ?? ''));
  const somVandaag = (soort: RegelSoort) => vandaag.filter(r => r.line_type === soort).reduce((n, r) => n + Number(r.quantity || 0), 0);
  const alGewerkt = somVandaag('labour') > 0;
  function vergeten() {
    if (!window.confirm('Klok stoppen zonder uren op de bon te zetten?')) return;
    zetKlok(bon.id, null); setKlok(null);
  }

  return <>
      <IonItem lines="none"><PersonenKeuze waarde={personen} kies={setPersonen} /></IonItem>
      {klok ? <>
        <IonItem lines="none">
          <IonLabel className="ion-text-wrap">
            <h3 className="r360-row-title r360-wb-klok-loopt">● {klok.soort === 'labour' ? 'Aan het werk' : 'Onderweg'} sinds {hhmm(new Date(klok.start))}</h3>
            <p>{duur(nu - new Date(klok.start).getTime())}{personen > 1 ? ` × ${personen} man` : ''} · wordt afgerond op het kwartier</p>
          </IonLabel>
        </IonItem>
        <IonItem lines="none">
          {klok.soort === 'travel' && <IonButton slot="start" disabled={bezig} onClick={aangekomen}>Aangekomen: start werk</IonButton>}
          {klok.soort === 'labour' && <IonButton slot="start" fill="outline" disabled={bezig} onClick={pauzeNemen}>⏸ Pauze</IonButton>}
          <IonButton slot="end" color="danger" disabled={bezig} onClick={stop}>{bezig ? <IonSpinner name="crescent" /> : '■ Stop'}</IonButton>
        </IonItem>
        <IonItem lines="none"><IonButton fill="clear" size="small" color="medium" onClick={vergeten}>Klok per ongeluk aangezet</IonButton></IonItem>
      </> : pauze ? <>
        <IonItem lines="none">
          <IonLabel className="ion-text-wrap">
            <h3 className="r360-row-title r360-wb-pauze">⏸ Pauze sinds {hhmm(new Date(pauze))} ({duur(nu - new Date(pauze).getTime())})</h3>
            <p>Je uren van voor de pauze staan op de bon. Tik op <b>Verder na pauze</b> als je weer begint.</p>
          </IonLabel>
        </IonItem>
        <IonItem lines="none">
          <IonButton slot="start" onClick={() => start('labour')}>▶ Verder na pauze</IonButton>
          <IonButton slot="end" fill="clear" color="medium" onClick={pauzeKlaar}>Klaar voor vandaag</IonButton>
        </IonItem>
      </> : <>
        <IonItem lines="none">
          {reis.travel_hours && <IonButton slot="start" fill="outline" onClick={() => start('travel')}>▶ Start rijden</IonButton>}
          <IonButton slot="end" onClick={() => start('labour')}>{alGewerkt ? '▶ Verder met werk' : '▶ Start werk'}</IonButton>
        </IonItem>
      </>}
      {vandaag.length > 0 && (
        <IonItem lines="none">
          <IonLabel className="ion-text-wrap r360-small">
            <b>Vandaag op de bon</b>
            {vandaag.map(r => (
              <span key={r.id} className="r360-wb-blok">
                {r.line_type === 'labour' ? 'Werk' : 'Reistijd'} {r.start_time!.slice(0, 5)}–{r.end_time!.slice(0, 5)}{(r.persons ?? 1) > 1 ? ` · ${manTekst(r.persons!)}` : ''} ({getal(Number(r.quantity))} uur)
              </span>
            ))}
            <span className="r360-wb-blok"><b>Totaal werk {getal(somVandaag('labour'))} uur</b>
              {somVandaag('travel') > 0 ? ` · reistijd ${getal(somVandaag('travel'))} uur` : ''}</span>
          </IonLabel>
        </IonItem>
      )}
      {klaar && <IonItem lines="none"><IonText color="success" className="r360-small ion-text-wrap">{klaar}</IonText></IonItem>}
      {fout && <IonItem lines="none"><IonText color="danger" className="r360-small ion-text-wrap">{fout}</IonText></IonItem>}
  </>;
}

// Status als stappen. De monteur tikt een stap aan; afgerond loopt via de afrond-check.
// Gefactureerd en geannuleerd zet alleen kantoor (in het kantoorblok).
const STAPPEN: { s: WerkbonStatus; naam: string }[] = [
  { s: 'planned', naam: 'Gepland' }, { s: 'en_route', naam: 'Onderweg' }, { s: 'on_site', naam: 'Op locatie' }, { s: 'completed', naam: 'Afgerond' },
];
function StatusStappen({ bon, kies }: { bon: Werkbon; kies: (s: WerkbonStatus) => void }) {
  if (bon.status === 'cancelled' || bon.status === 'invoiced')
    return <div className="r360-stappen"><span className={`r360-wb-status is-${bon.status}`}>{statusNamen[bon.status]}</span>
      {bon.status === 'invoiced' && bon.invoiced_at && <span className="r360-small"> op {datum(bon.invoiced_at, { day: 'numeric', month: 'long' })}</span>}</div>;
  const nu = STAPPEN.findIndex(x => x.s === bon.status);   // concept = -1: nog niets
  return (
    <div className="r360-stappen" role="group" aria-label="Status">
      {STAPPEN.map((x, i) => (
        <button key={x.s} type="button"
          className={`r360-stap${i < nu ? ' is-gedaan' : ''}${i === nu ? ' is-nu' : ''}`}
          aria-current={i === nu ? 'step' : undefined} onClick={() => kies(x.s)}>
          <span className="r360-stap__bol">{i < nu ? '✓' : i + 1}</span>
          <span className="r360-stap__naam">{x.naam}</span>
        </button>
      ))}
    </div>
  );
}

// Melding en contactpersoon. Kantoor kan de tekst, naam en telefoon aanpassen (typfout, verkeerd nummer).
function Contact({ t, melding, kantoor, gewijzigd }: { t: string; melding: MeldingT; kantoor: boolean; gewijzigd: (m: MeldingT) => void }) {
  const [bewerk, setBewerk] = useState(false);
  const [naam, setNaam] = useState(melding.contact_name ?? '');
  const [tel, setTel] = useState(melding.contact_phone ?? '');
  const [tekst, setTekst] = useState(melding.description ?? '');
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState<string | null>(null);
  useEffect(() => { if (bewerk) { setNaam(melding.contact_name ?? ''); setTel(melding.contact_phone ?? ''); setTekst(melding.description ?? ''); setFout(null); } }, [bewerk]);
  async function bewaren() {
    setBezig(true); setFout(null);
    if (!tekst.trim()) { setFout('De melding mag niet leeg zijn.'); setBezig(false); return; }
    try { gewijzigd({ ...melding, ...await meldingBewaren(t, melding, { description: tekst.trim(), contact_name: naam.trim() || null, contact_phone: tel.trim() || null }) }); setBewerk(false); }
    catch (x) { setFout((x as Error).message); }
    finally { setBezig(false); }
  }
  if (bewerk) return <>
    <IonItem><IonTextarea label="Melding" labelPlacement="stacked" autoGrow rows={2} maxlength={2000} value={tekst} onIonInput={e => setTekst(String(e.detail.value ?? ''))} /></IonItem>
    <div className="r360-wb-rij">
      <IonItem><IonInput label="Contactpersoon" labelPlacement="stacked" value={naam} maxlength={120} onIonInput={e => setNaam(String(e.detail.value ?? ''))} /></IonItem>
      <IonItem><IonInput label="Telefoon" labelPlacement="stacked" type="tel" inputmode="tel" value={tel} maxlength={30} onIonInput={e => setTel(String(e.detail.value ?? ''))} /></IonItem>
    </div>
    {fout && <IonItem lines="none"><IonText color="danger" className="r360-small ion-text-wrap">{fout}</IonText></IonItem>}
    <IonItem lines="none">
      <IonButton slot="start" size="small" disabled={bezig} onClick={bewaren}>{bezig ? <IonSpinner name="crescent" /> : 'Bewaren'}</IonButton>
      <IonButton slot="end" size="small" fill="clear" onClick={() => setBewerk(false)}>Annuleren</IonButton>
    </IonItem>
  </>;
  return <>
    {melding.description && <IonItem lines="none"><IonText className="r360-small ion-text-wrap">{melding.description}</IonText></IonItem>}
    {(melding.contact_name || melding.contact_phone || kantoor) && <IonItem lines="none">
      <IonLabel className="r360-small ion-text-wrap">
        {melding.contact_name || melding.contact_phone ? <>Contact: {melding.contact_name}
          {melding.contact_phone && <> · <a href={`tel:${melding.contact_phone}`}>{melding.contact_phone}</a></>}</> : 'Nog geen contactpersoon.'}
      </IonLabel>
      {kantoor && <IonButton slot="end" size="small" fill="clear" onClick={() => setBewerk(true)}>Aanpassen</IonButton>}
    </IonItem>}
  </>;
}
