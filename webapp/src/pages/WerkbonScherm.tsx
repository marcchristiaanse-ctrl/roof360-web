// Eén werkbon: de melding, regels (uren, reistijd, materiaal, overig), foto's en de oplossing.
// Materiaal kies je uit de materiaallijsten van je bedrijf: typ een paar letters en kies een
// treffer. De lijst zelf is nergens in zijn geheel te zien.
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
  haalVeelgebruikt, werkbonFotoFase, werkbonFotoVervangen, faseNamen, lokaleFotos, haalOpdrachtgevers, type FotoFase,
  werkbonVerwijderen,
} from '../werkbon';
import { deelOfBewaar, maakWerkbonPdf } from '../werkbonPdf';
import { metCache } from '../offline';
import { KlantpaginaBlok, OpdrachtbonBlok } from './KlantKantoor';
import { haalKlantLink, klantLinkAdres } from '../klantpagina';
import { pdfTekening } from '../bonTekening';
import { FotoBewerken } from '../components/FotoBewerken';
import { KantoorGegevens, Lekplekken, OfflineBalk, Vervolg } from './WerkbonDelen';
import { leesGetal } from '../components/GetalInvoer';
import { useBedrijf } from '../useBedrijf';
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
  const { sessie, laden, fout: bedrijfFout, bedrijf } = useBedrijf();
  const t = bedrijf?.tenant_id;
  const [bon, setBon] = useState<Werkbon | null | undefined>(undefined);
  const [melding, setMelding] = useState<MeldingT | null>(null);
  const [gebouw, setGebouw] = useState<GebouwLink | null>(null);
  const [regels, setRegels] = useState<Regel[]>([]);
  const [fout, setFout] = useState<string | null>(null);
  const bonNu = useRef<Werkbon | null | undefined>(bon);
  bonNu.current = bon;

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

  const totaal = (s: RegelSoort) => regels.filter(r => r.line_type === s).reduce((n, r) => n + Number(r.quantity), 0);

  return (
    <IonPage>
      <IonHeader translucent>
        <IonToolbar>
          <IonButtons slot="start"><IonBackButton defaultHref="/werkbonnen" text="" /></IonButtons>
          <IonTitle>{bon?.number ?? 'Werkbon'}</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent fullscreen className="r360-form">
        <div className="r360-form__body">
          <OfflineBalk />
          {laden ? <div className="r360-midden"><IonSpinner name="crescent" /></div>
            : !sessie ? <NietIngelogd />
            : bedrijfFout ? <Melding tekst={bedrijfFout} />
            : bon === undefined ? <div className="r360-midden"><IonSpinner name="crescent" /></div>
            : bon === null ? <Melding tekst={fout ?? 'Deze werkbon bestaat niet (meer).'} />
            : <>
              <IonList inset>
                <IonItem lines="none">
                  <IonLabel className="ion-text-wrap">
                    <h1 className="r360-wb-titel">{bon.title}</h1>
                    <p>{bon.number}{gebouw ? ` · ${gebouwTitel(gebouw)}` : ''}</p>
                    {melding && <p>Melding {melding.number} · {urgentieNamen[melding.urgency]} · {datum(melding.reported_at, { day: 'numeric', month: 'short' })}</p>}
                  </IonLabel>
                </IonItem>
                {melding?.description && <IonItem lines="none"><IonText className="r360-small ion-text-wrap">{melding.description}</IonText></IonItem>}
                {(melding?.contact_name || melding?.contact_phone) && (
                  <IonItem lines="none">
                    <IonLabel className="r360-small">Contact: {melding.contact_name}
                      {melding.contact_phone && <> · <a href={`tel:${melding.contact_phone}`}>{melding.contact_phone}</a></>}
                    </IonLabel>
                  </IonItem>
                )}
                {melding && whatsappNummer(melding.contact_phone) && (
                  <IonItem lines="none">
                    <IonButton size="small" fill="outline" target="_blank" rel="noopener"
                      href={whatsappLink(whatsappNummer(melding.contact_phone)!,
                        ontvangstBericht(melding, gebouw ? gebouwTitel(gebouw) : '', bedrijf?.tenant_name ?? ''))}>
                      WhatsApp: melding ontvangen
                    </IonButton>
                  </IonItem>
                )}
                <IonItem>
                  <IonSelect label="Status" value={bon.status} interface="action-sheet"
                    onIonChange={e => {
                      const s = e.detail.value as WerkbonStatus;
                      bewaarVeld({ status: s, completed_at: s === 'completed' ? new Date().toISOString() : bon.completed_at });
                    }}>
                    {(['planned', 'en_route', 'on_site', 'completed', ...(kantoor || bon.status === 'invoiced' ? ['invoiced' as const] : []), 'cancelled'] as const).map(s =>
                      <IonSelectOption key={s} value={s}>{statusNamen[s]}</IonSelectOption>)}
                  </IonSelect>
                </IonItem>
              </IonList>

              {t && <Toewijzing t={t} bon={bon} setBon={setBon} rol={bedrijf?.role} mij={sessie.user.id} />}
              {t && <KantoorGegevens t={t} bon={bon} kantoor={kantoor} bewaar={bewaarOfFout} />}

              {fout && <IonList inset><IonItem><IonText color="danger" className="r360-small ion-text-wrap">{fout}</IonText></IonItem></IonList>}

              <div className="r360-section">Uren, reistijd en materiaal</div>
              <IonList inset>
                {regels.length === 0 && <IonItem><IonLabel className="r360-small">Nog niets toegevoegd.</IonLabel></IonItem>}
                {regels.map(r => (
                  <IonItem key={r.id}>
                    <IonLabel className="ion-text-wrap">
                      <h3 className="r360-row-title">{r.description}</h3>
                      <p>{soortNaam(r.line_type)}{r.article_code ? ` · ${r.article_code}` : ''}{r.work_date ? ` · ${datum(r.work_date, { day: 'numeric', month: 'short' })}` : ''}{r.start_time && r.end_time ? ` · ${r.start_time.slice(0, 5)}-${r.end_time.slice(0, 5)}` : ''}</p>
                    </IonLabel>
                    <IonNote slot="end" className="r360-wb-aantal">{getal(Number(r.quantity))} {r.unit ?? ''}</IonNote>
                    <IonButton slot="end" fill="clear" color="danger" size="small" aria-label="Regel verwijderen"
                      onClick={async () => { if (!t) return; try { await regelVerwijderen(t, r); setRegels(regels.filter(x => x.id !== r.id)); } catch (x) { setFout((x as Error).message); } }}>
                      ✕
                    </IonButton>
                  </IonItem>
                ))}
                {(totaal('labour') > 0 || totaal('travel') > 0) && (
                  <IonItem lines="none">
                    <IonLabel className="r360-small">
                      Totaal: {getal(totaal('labour'))} uur werk{totaal('travel') > 0 ? `, ${getal(totaal('travel'))} uur reistijd` : ''}
                    </IonLabel>
                  </IonItem>
                )}
              </IonList>
              {t && <NieuweRegel t={t} mij={sessie.user.id} werkbonId={bon.id} volgorde={regels.reduce((m, r) => Math.max(m, r.sort_order), -1) + 1}
                toegevoegd={r => setRegels([...regels, r])} />}

              {t && magPrijzenZien(bedrijf?.role) && <PrijsBlok t={t} werkbonId={bon.id} sleutel={regels.map(r => r.id + r.version).join()} />}

              <WerkbonFotos t={t!} werkbonId={bon.id} />
              {t && <Lekplekken t={t} bon={bon} bewaar={bewaarOfFout} rol={bedrijf?.role} gebouw={gebouw?.building} />}

              <div className="r360-section">Oplossing</div>
              <IonList inset>
                <Tekstveld label="Bevindingen" waarde={bon.findings} bewaar={v => bewaarVeld({ findings: v })} />
                <Tekstveld label="Oorzaak" waarde={bon.cause} bewaar={v => bewaarVeld({ cause: v })} />
                <Tekstveld label="Oplossing / uitgevoerd werk" waarde={bon.solution} bewaar={v => bewaarVeld({ solution: v })} />
                <IonItem lines="none"><IonLabel className="r360-small">Soort herstel</IonLabel></IonItem>
                <IonItem>
                  <IonSegment value={bon.repair_type ?? ''} onIonChange={e => bewaarVeld({ repair_type: (e.detail.value || null) as Werkbon['repair_type'] })}>
                    <IonSegmentButton value="temporary"><IonLabel>Tijdelijk</IonLabel></IonSegmentButton>
                    <IonSegmentButton value="permanent"><IonLabel>Definitief</IonLabel></IonSegmentButton>
                  </IonSegment>
                </IonItem>
                <IonItem>
                  <IonToggle checked={bon.follow_up_needed} onIonChange={e => bewaarVeld({ follow_up_needed: e.detail.checked })}>Vervolg nodig</IonToggle>
                </IonItem>
                {bon.follow_up_needed && <Tekstveld label="Wat moet er nog gebeuren?" waarde={bon.follow_up_note} bewaar={v => bewaarVeld({ follow_up_note: v })} />}
              </IonList>
              {t && <Vervolg t={t} bon={bon} melding={melding} />}

              {bon.status !== 'completed' && (
                <div className="r360-form__actions">
                  <IonButton expand="block" onClick={() => bewaarVeld({ status: 'completed', completed_at: new Date().toISOString() })}>
                    Werkbon afronden
                  </IonButton>
                </div>
              )}
              {t && <Klantversie t={t} bon={bon} melding={melding} adres={gebouw ? gebouwTitel(gebouw) : ''}
                bedrijf={bedrijf?.tenant_name ?? ''} regels={regels} kantoor={kantoor} />}
              {t && kantoor && melding?.intake_message_id && <OpdrachtbonBlok t={t} aanvraagId={melding.intake_message_id} />}
              {t && kantoor && <KlantpaginaBlok t={t} gebouwId={bon.building_id} adres={gebouw ? gebouwTitel(gebouw) : ''}
                bedrijf={bedrijf?.tenant_name ?? ''} contact={{ naam: melding?.contact_name, telefoon: melding?.contact_phone }} ligging={gebouw?.building} />}
              {t && kantoor && bon.status !== 'invoiced' && <div className="r360-form__actions">
                <IonButton expand="block" fill="clear" color="danger" onClick={weggooien}>Werkbon weggooien</IonButton>
              </div>}
            </>}
        </div>
      </IonContent>
    </IonPage>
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
  // Wat deze monteur het vaakst gebruikt, bovenaan bij Materiaal.
  const [vaak, setVaak] = useState<Artikel[]>([]);
  const [vaakSleutel, setVaakSleutel] = useState(0);
  useEffect(() => { metCache(`veelgebruikt:${mij}`, () => haalVeelgebruikt(mij)).then(setVaak).catch(() => setVaak([])); }, [mij, vaakSleutel]);
  const [soort, setSoort] = useState<RegelSoort>('labour');
  const [aantal, setAantal] = useState('');
  const [eenheid, setEenheid] = useState('uur');
  const [omschrijving, setOmschrijving] = useState('');
  const [dag, setDag] = useState(vandaag());
  const [begin, setBegin] = useState('');
  const [eind, setEind] = useState('');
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
  const tijdUren = metTijd && begin && eind ? urenTussen(begin, eind) : null;
  const n = tijdUren ?? leesGetal(aantal);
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
        begin: tijdUren ? begin : null, eind: tijdUren ? eind : null,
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
            <div className="r360-small">Veelgebruikt door jou</div>
            {vaak.map(a => (
              <button key={a.id} type="button" onClick={() => kiesArtikel(a)} title={a.code}>{a.name}</button>
            ))}
          </div>
        )}
        {treffers.map(a => (
          <IonItem key={a.id} button detail={false} onClick={() => kiesArtikel(a)}>
            <IonLabel className="ion-text-wrap"><h3>{a.name}</h3><p>{a.code}{a.unit ? ` · per ${a.unit}` : ''}{a.category ? ` · ${a.category}` : ''}</p></IonLabel>
          </IonItem>
        ))}
        {zoek.trim().length >= 2 && !zoeken && treffers.length === 0 && !fout && (
          <IonItem lines="none"><IonLabel className="r360-small ion-text-wrap">Niets gevonden in de materiaallijsten. Je kunt het toch toevoegen met deze omschrijving.</IonLabel></IonItem>
        )}
      </>)}

      {(soort === 'labour' || soort === 'travel' || soort === 'other') && (
        <IonItem>
          <IonInput label={soort === 'other' ? 'Omschrijving' : 'Omschrijving (niet verplicht)'} labelPlacement="stacked"
            placeholder={soort === 'labour' ? 'Bijvoorbeeld: 2 man' : soort === 'travel' ? 'Bijvoorbeeld: heen en terug' : 'Bijvoorbeeld: hoogwerker'}
            value={omschrijving} onIonInput={e => setOmschrijving(String(e.detail.value ?? ''))} />
        </IonItem>
      )}
      <div className="r360-wb-rij">
        <IonItem>
          <IonInput label={soort === 'labour' || soort === 'travel' ? 'Aantal' : 'Hoeveelheid'} labelPlacement="stacked" inputmode={soort === 'material' ? 'text' : 'decimal'}
            placeholder={soort === 'material' ? 'bijv. 1/4' : '0'} value={tijdUren != null ? String(tijdUren).replace('.', ',') : aantal} readonly={tijdUren != null} onIonInput={e => setAantal(String(e.detail.value ?? ''))} />
        </IonItem>
        <IonItem>
          {soort === 'travel'
            ? <IonSelect label="Eenheid" labelPlacement="stacked" value={eenheid} onIonChange={e => setEenheid(e.detail.value)}>
                {reisEenheden.map(e => <IonSelectOption key={e} value={e}>{e}</IonSelectOption>)}
              </IonSelect>
            : <IonInput label="Eenheid" labelPlacement="stacked" value={eenheid} readonly={soort === 'labour'}
                onIonInput={e => setEenheid(String(e.detail.value ?? ''))} />}
        </IonItem>
        {(soort === 'labour' || soort === 'travel') && (
          <IonItem>
            <IonInput label="Datum" labelPlacement="stacked" type="date" value={dag} onIonInput={e => setDag(String(e.detail.value ?? vandaag()))} />
          </IonItem>
        )}
      </div>
      {metTijd && (
        <div className="r360-wb-rij">
          <IonItem>
            <IonInput label="Van" labelPlacement="stacked" type="time" value={begin} onIonInput={e => setBegin(String(e.detail.value ?? ''))} />
          </IonItem>
          <IonItem>
            <IonInput label="Tot" labelPlacement="stacked" type="time" value={eind} onIonInput={e => setEind(String(e.detail.value ?? ''))} />
          </IonItem>
          <IonItem lines="none">
            <IonLabel className="r360-small ion-text-wrap">
              {tijdUren ? `= ${getal(tijdUren)} uur${eind <= begin ? ' (tot de volgende dag)' : ''}` : 'Van/tot invullen: dan telt het juiste uurtarief (avond, weekend, feestdag).'}
            </IonLabel>
          </IonItem>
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
              onClick={async () => { try { await werkbonFotoVerwijderen(t, f); await laad(); } catch (x) { setFout((x as Error).message); } }}>✕</button>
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

// Klantversie: de werkbon als PDF, met of zonder bedragen (bedragen alleen voor kantoor).
function Klantversie({ t, bon, melding, adres, bedrijf, regels, kantoor }: {
  t: string; bon: Werkbon; melding: MeldingT | null; adres: string; bedrijf: string; regels: Regel[]; kantoor: boolean;
}) {
  const [metPrijzen, setMetPrijzen] = useState(kantoor);
  const [bezig, setBezig] = useState(false);
  const [klaar, setKlaar] = useState<string | null>(null);
  const [fout, setFout] = useState<string | null>(null);
  async function maak() {
    setBezig(true); setFout(null); setKlaar(null);
    try {
      const [fotos, prijs, mensen, opdrachtgevers] = await Promise.all([
        haalWerkbonFotos(bon.id),
        kantoor && metPrijzen ? werkbonPrijs(t, bon.id) : Promise.resolve(null),
        bon.assigned_user_id ? haalMedewerkers(t).catch(() => [] as Medewerker[]) : Promise.resolve([] as Medewerker[]),
        kantoor && bon.client_party_id ? haalOpdrachtgevers(t).catch(() => []) : Promise.resolve([]),
      ]);
      const u = { ...(await links(fotos.map(f => f.storage_path)).catch(() => ({}))), ...(await lokaleFotos(bon.id)) } as Record<string, string>;
      const pdf = await maakWerkbonPdf({
        bon, melding, adres, bedrijf, regels, prijs,
        monteur: mensen.find(m => m.user_id === bon.assigned_user_id)?.name ?? null,
        opdrachtgever: opdrachtgevers.find(o => o.id === bon.client_party_id) ?? null,
        tekening: await pdfTekening(t, bon),
        // Kantoor: link naar de klantpagina van dit pand (wordt gemaakt als die er nog niet is).
        klantLink: kantoor ? await haalKlantLink(t, bon.building_id, true, { naam: melding?.contact_name, telefoon: melding?.contact_phone })
          .then(l => l ? klantLinkAdres(l.token) : null).catch(() => null) : null,
        fotos: fotos.filter(f => u[f.storage_path]).map(f => ({ url: u[f.storage_path], toelichting: f.caption, fase: f.phase ?? null })),
      });
      const r = await deelOfBewaar(pdf, `Werkbon ${bon.number}${adres ? ` - ${adres}` : ''}`);
      setKlaar(r === 'gedeeld' ? 'Gedeeld.' : r === 'bewaard' ? 'De PDF staat in je downloads.' : null);
    } catch (x) { setFout((x as Error).message); }
    finally { setBezig(false); }
  }
  return <>
    <div className="r360-section">Klantversie</div>
    <IonList inset>
      {kantoor && <IonItem>
        <IonToggle checked={metPrijzen} onIonChange={e => setMetPrijzen(e.detail.checked)}>Kosten tonen (prijzen, btw en totaal)</IonToggle>
      </IonItem>}
      <IonItem lines="none">
        <IonLabel className="ion-text-wrap r360-small">Een nette PDF met adres, melding, bevindingen, uren, materiaal en foto's met toelichting, om als bevestiging naar de opdrachtgever te sturen. Op de telefoon kies je daarna zelf: mail, WhatsApp of bewaren.</IonLabel>
      </IonItem>
      <IonItem lines="none">
        {klaar && <IonLabel className="r360-small">{klaar}</IonLabel>}
        <IonButton slot="end" disabled={bezig} onClick={maak}>{bezig ? <IonSpinner name="crescent" /> : 'PDF delen'}</IonButton>
      </IonItem>
      {fout && <IonItem lines="none"><IonText color="danger" className="r360-small ion-text-wrap">{fout}</IonText></IonItem>}
    </IonList>
  </>;
}

// Wie doet de klus. De planner kiest een medewerker; die accepteert of weigert (met reden),
// zodat de planner bij weigeren iemand anders kan kiezen.
function Toewijzing({ t, bon, setBon, rol, mij }: {
  t: string; bon: Werkbon; setBon: (w: Werkbon) => void; rol?: string; mij: string;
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
function PrijsBlok({ t, werkbonId, sleutel }: { t: string; werkbonId: string; sleutel: string }) {
  const [prijs, setPrijs] = useState<Prijs | null>(null);
  const [fout, setFout] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => { werkbonPrijs(t, werkbonId).then(p => { setPrijs(p); setFout(null); }).catch(e => setFout(e.message)); }, [t, werkbonId, sleutel]);
  return <>
    <div className="r360-section">Prijs (alleen kantoor, ex btw)</div>
    <IonList inset>
      {fout ? <IonItem lines="none"><IonText color="danger" className="r360-small ion-text-wrap">{fout}</IonText></IonItem>
        : !prijs ? <IonItem lines="none"><IonSpinner name="crescent" /></IonItem>
        : <>
          {open && prijs.lines.map((l, i) => (
            <IonItem key={l.id ?? `x${i}`}>
              <IonLabel className="ion-text-wrap">
                <h3>{l.description}{l.block && l.block !== 'normal' ? ` (${blokNamen[l.block]})` : ''}</h3>
                <p>{getal(Number(l.quantity))} {l.unit ?? ''} × {l.unit_price == null ? 'geen prijs' : euro(Number(l.unit_price))}</p>
              </IonLabel>
              <IonNote slot="end" color={l.amount == null ? 'warning' : undefined}>{euro(l.amount == null ? null : Number(l.amount))}</IonNote>
            </IonItem>
          ))}
          <IonItem button detail={false} onClick={() => setOpen(!open)}>
            <IonLabel>Subtotaal{!open ? ' (tik voor de regels)' : ''}</IonLabel>
            <IonNote slot="end">{euro(Number(prijs.subtotal))}</IonNote>
          </IonItem>
          <IonItem><IonLabel>Btw {getal(Number(prijs.vat_pct))}%</IonLabel><IonNote slot="end">{euro(Number(prijs.vat))}</IonNote></IonItem>
          <IonItem lines="none"><IonLabel><strong>Totaal</strong></IonLabel><IonNote slot="end"><strong>{euro(Number(prijs.total))}</strong></IonNote></IonItem>
          {prijs.missing_prices > 0 && (
            <IonItem lines="none"><IonText color="warning" className="r360-small ion-text-wrap">
              {prijs.missing_prices === 1 ? '1 regel heeft' : `${prijs.missing_prices} regels hebben`} nog geen prijs (bijvoorbeeld Overig of materiaal dat niet in een lijst staat). Die tellen niet mee.
            </IonText></IonItem>
          )}
        </>}
    </IonList>
  </>;
}
