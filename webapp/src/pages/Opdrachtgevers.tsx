// Opdrachtgevers (kantoor): lijst met zoeken, een opdrachtgever toevoegen of wijzigen,
// contactpersonen en de werkbonnen die op deze opdrachtgever staan.
import {
  IonBackButton, IonButton, IonButtons, IonCheckbox, IonContent, IonHeader, IonIcon, IonInput, IonItem, IonLabel, IonList,
  IonNote, IonPage, IonSearchbar, IonSegment, IonSegmentButton, IonSelect, IonSelectOption, IonSpinner, IonText, IonTextarea, IonTitle, IonToggle, IonToolbar, useIonViewWillEnter,
} from '@ionic/react';
import { add } from 'ionicons/icons';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { HEEL_BREED, useBreed } from '../useBreed';
import { useHistory, useParams } from 'react-router-dom';
import { useBedrijf } from '../useBedrijf';
import {
  adresRegels, contactNaam, contactOpslaan, contactVerwijderen, haalAlleOpdrachtgevers, haalBonnenVanOpdrachtgever,
  haalContactpersonen, haalOpdrachtgever, leegOpdrachtgever, opdrachtgeverArchiveren, opdrachtgeverOpslaan,
  factuurMist, mogelijkeDubbelen, soortNamen, type OpdrachtgeverSoort, haalGebouwenVanPartij, rolNamen, type PartijGebouw,
  haalVestigingen, vestigingOpslaan, type Vestiging,
  type BonVanOpdrachtgever, type Contactpersoon, type InvulVeld, type OpdrachtgeverVol,
} from '../opdrachtgevers';
import { magPrijzenZien, statusNamen, whatsappLink, whatsappNummer } from '../werkbon';
import { gebouwTitel, haalGebouwen, type GebouwLink } from '../gegevens';
import { metCache } from '../offline';
import { zoekOpPostcode } from '../bag';
import { Melding, NietIngelogd } from './Gebouwen';
import { datumKort } from './Projecten';
import { KlantInlogBlok, KoppelAanGebouwenVan } from './KlantToegang';
import { t as vertaalTekst } from '../taal';
import './Account.css';
import './Gebouwen.css';
import './Werkbon.css';

const emailGoed = (e: string) => !e.trim() || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e.trim());

/** Gemeenschappelijke rand: inloggen, bedrijf en alleen voor kantoor. */
function useKantoor() {
  const b = useBedrijf();
  const kantoor = magPrijzenZien(b.bedrijf?.role);
  const blok = b.laden ? <div className="r360-midden"><IonSpinner name="crescent" /></div>
    : !b.sessie ? <NietIngelogd />
    : b.fout ? <Melding tekst={b.fout} />
    : !b.bedrijf ? <Melding tekst={vertaalTekst('company.noActiveMembership')} />
    : !kantoor ? <Melding tekst="Opdrachtgevers zijn alleen voor kantoor (eigenaar, beheerder of planner)." />
    : null;
  return { ...b, t: b.bedrijf?.tenant_id, blok };
}

// ---------------- Lijst ----------------
export default function Opdrachtgevers() {
  const { t, blok } = useKantoor();
  const [lijst, setLijst] = useState<OpdrachtgeverVol[] | null>(null);
  const [fout, setFout] = useState<string | null>(null);
  const [zoek, setZoek] = useState('');
  const [archief, setArchief] = useState(false);
  // Computer: lijst links, gekozen opdrachtgever rechts ernaast.
  const breed = useBreed(HEEL_BREED);
  // Donkerblauwe kaarten vanaf computerbreedte, net als gebouwen en werkbonnen (12-12). Telefoon blijft de gewone lijst.
  const kaarten = useBreed();
  const history = useHistory();
  const [gekozen, setGekozen] = useState<string | null>(null);

  const ophalen = useCallback(() => {
    if (!t) return;
    setFout(null);
    metCache(`opdrachtgevers-alle:${t}`, () => haalAlleOpdrachtgevers(t)).then(setLijst).catch(e => { setFout(e.message); setLijst(l => l ?? []); });
  }, [t]);
  useEffect(ophalen, [ophalen]);
  useIonViewWillEnter(ophalen, [ophalen]);

  const actief = (lijst ?? []).filter(o => !o.is_archived), gearchiveerd = (lijst ?? []).filter(o => o.is_archived);
  const zichtbaar = useMemo(() => {
    const z = zoek.trim().toLowerCase();
    return (archief ? gearchiveerd : actief).filter(o => !z || [o.company_name, o.customer_number, o.city, o.email_address, o.invoice_email_address, o.street]
      .some(x => x?.toLowerCase().includes(z)));
  }, [lijst, zoek, archief]);

  return (
    <IonPage>
      <IonHeader translucent>
        <IonToolbar>
          <IonButtons slot="start"><IonBackButton defaultHref="/" text={vertaalTekst('common.start')} /></IonButtons>
          <IonTitle>Opdrachtgevers</IonTitle>
          {!blok && <IonButtons slot="end">
            <IonButton routerLink="/opdrachtgevers/nieuw" aria-label="Nieuwe opdrachtgever"><IonIcon icon={add} /></IonButton>
          </IonButtons>}
        </IonToolbar>
        {!blok && lijst && lijst.length > 0 && <IonToolbar>
          <IonSearchbar placeholder="Zoek op naam, plaats of klantnummer" value={zoek} onIonInput={e => setZoek(String(e.detail.value ?? ''))} />
        </IonToolbar>}
      </IonHeader>
      <IonContent fullscreen className="r360-form">
        <div className={`r360-form__body${breed ? ' r360-form__body--breed' : ''}`}>
          {blok ?? (lijst === null ? <div className="r360-midden"><IonSpinner name="crescent" /></div> : <div className={breed ? 'r360-wbs' : undefined}><div className={breed ? 'r360-wbs__lijst' : undefined}>
            {fout && <Melding tekst={fout} />}
            {gearchiveerd.length > 0 && <IonSegment value={archief ? 'archief' : 'actief'} onIonChange={e => setArchief(e.detail.value === 'archief')} className="r360-wb-filter">
              <IonSegmentButton value="actief">Actief ({actief.length})</IonSegmentButton>
              <IonSegmentButton value="archief">Archief ({gearchiveerd.length})</IonSegmentButton>
            </IonSegment>}
            <div className="r360-section">{archief ? 'Gearchiveerd' : actief.length === 1 ? '1 opdrachtgever' : `${actief.length} opdrachtgevers`}</div>
            {lijst.length === 0 ? <p className="r360-uitleg">
                Nog geen opdrachtgevers. Een opdrachtgever is wie de rekening krijgt: een VvE, beheerder, bedrijf of particulier.
                Voeg de eerste toe met de knop hieronder. Op een werkbon kies je daarna de opdrachtgever.
              </p>
              : zichtbaar.length === 0 ? <Melding tekst="Geen opdrachtgever gevonden." />
              : kaarten ? <div className="r360-wbk">
                {zichtbaar.map(o => {
                  const mist = factuurMist(o).length > 0;
                  const contact = o.invoice_email_address || o.email_address || o.phone_number;
                  return <button key={o.id} type="button" onClick={() => breed ? setGekozen(o.id) : history.push(`/opdrachtgevers/${o.id}`)}
                    className={`r360-wbk__kaart${breed && o.id === (gekozen ?? zichtbaar[0]?.id) ? ' is-gekozen' : ''}`}>
                    <span className="r360-wbk__boven">
                      <span className="r360-wbk__nr">{[o.party_kind ? soortNamen[o.party_kind] : null, o.customer_number && `Klantnr. ${o.customer_number}`].filter(Boolean).join(' · ') || 'Opdrachtgever'}</span>
                      {mist ? <span className="r360-wbk__vraag is-pending">Nog niet klaar voor factuur</span>
                        : <span className="r360-wbk__status is-completed">Klaar voor factuur</span>}
                    </span>
                    <span className="r360-wbk__titel">{o.company_name}</span>
                    <span className="r360-wbk__sub">{o.city || 'Geen adres'}</span>
                    {contact && <span className="r360-wbk__onder"><span>{contact}</span></span>}
                  </button>;
                })}
              </div>
              : <IonList inset>
                {zichtbaar.map(o => (
                  <IonItem key={o.id} button detail={!breed} routerLink={breed ? undefined : `/opdrachtgevers/${o.id}`}
                    onClick={breed ? () => setGekozen(o.id) : undefined}
                    className={breed && o.id === (gekozen ?? zichtbaar[0]?.id) ? 'r360-wbs__gekozen' : undefined}>
                    <IonLabel>
                      <h2 className="r360-row-title">{o.company_name}</h2>
                      <p>{[o.party_kind && o.party_kind !== 'business' ? soortNamen[o.party_kind] : null, o.customer_number && `Klantnr. ${o.customer_number}`, o.city].filter(Boolean).join(' · ') || 'Geen adres'}</p>
                      {factuurMist(o).length > 0 && <p className="r360-og-mist">Nog niet klaar voor factuur</p>}
                      {(o.invoice_email_address || o.email_address || o.phone_number) &&
                        <p>{o.invoice_email_address || o.email_address || o.phone_number}</p>}
                    </IonLabel>
                  </IonItem>
                ))}
              </IonList>}
            {/* Op de computer staat de knop al rechtsboven (+). */}
            {(!kaarten || lijst.length === 0) && <div className="r360-form__actions">
              <IonButton expand="block" routerLink="/opdrachtgevers/nieuw">Nieuwe opdrachtgever</IonButton>
            </div>}
            </div>
            {breed && (() => {
              const id = gekozen && zichtbaar.some(o => o.id === gekozen) ? gekozen : zichtbaar[0]?.id;
              return <div className="r360-wbs__detail">
                {id ? <OpdrachtgeverInhoud key={id} id={id} opgeslagen={ophalen} /> : <p className="r360-uitleg">Kies links een opdrachtgever.</p>}
              </div>;
            })()}
          </div>)}
        </div>
      </IonContent>
    </IonPage>
  );
}

// ---------------- Eén opdrachtgever ----------------
const veldNamen: { veld: InvulVeld; label: string; type?: 'email' | 'tel'; placeholder?: string; uitleg?: string }[] = [
  { veld: 'company_name', label: 'Naam (bedrijf, VvE of particulier) *' },
];
const factuurVelden: { veld: InvulVeld; label: string; type?: 'email' | 'tel'; placeholder?: string }[] = [
  { veld: 'customer_number', label: 'Klantnummer', placeholder: 'relatiecode zoals in SnelStart' },
  { veld: 'invoice_email_address', label: 'E-mail voor facturen', type: 'email', placeholder: 'leeg = zelfde als het gewone e-mailadres' },
  { veld: 'company_registration_number', label: 'KvK-nummer' },
  { veld: 'vat_number', label: 'Btw-nummer', placeholder: 'bijvoorbeeld NL001234567B01' },
];
const adresVelden: { veld: InvulVeld; label: string; placeholder?: string }[] = [
  { veld: 'street', label: 'Straat' },
  { veld: 'city', label: 'Plaats' },
  { veld: 'post_office_box_number', label: 'Postbus', placeholder: 'alleen als de post naar een postbus gaat' },
];
const contactVelden: { veld: InvulVeld; label: string; type: 'email' | 'tel'; placeholder?: string }[] = [
  { veld: 'email_address', label: 'E-mail', type: 'email' },
  { veld: 'phone_number', label: 'Telefoon', type: 'tel' },
  { veld: 'mobile_phone_number', label: 'Mobiel', type: 'tel' },
];

export function OpdrachtgeverScherm() {
  const { id } = useParams<{ id: string }>();
  const [titel, setTitel] = useState<string | null>(null);
  return (
    <IonPage>
      <IonHeader translucent>
        <IonToolbar>
          <IonButtons slot="start"><IonBackButton defaultHref="/opdrachtgevers" text="Terug" /></IonButtons>
          <IonTitle>{id === 'nieuw' ? 'Nieuwe opdrachtgever' : titel ?? 'Opdrachtgever'}</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent fullscreen className="r360-form">
        <OpdrachtgeverInhoud id={id} opNaam={setTitel} />
      </IonContent>
    </IonPage>
  );
}

/** Eén opdrachtgever zonder kop. Op de computer staat deze rechts naast de lijst met opdrachtgevers. */
export function OpdrachtgeverInhoud({ id, opNaam, opgeslagen }: { id: string; opNaam?: (n: string | null) => void; opgeslagen?: () => void }) {
  const nieuw = id === 'nieuw';
  const history = useHistory();
  const { t, blok, bedrijf } = useKantoor();
  const [o, setO] = useState<OpdrachtgeverVol | null>(nieuw ? leegOpdrachtgever() : null);
  const [concept, setConcept] = useState<OpdrachtgeverVol>(leegOpdrachtgever());
  const [contacten, setContacten] = useState<Contactpersoon[]>([]);
  const [vestigingen, setVestigingen] = useState<Vestiging[]>([]);
  const [bonnen, setBonnen] = useState<BonVanOpdrachtgever[] | null>(null);
  const [gebouwen, setGebouwen] = useState<Record<string, GebouwLink>>({});
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState<string | null>(null);
  const [melding, setMelding] = useState<string | null>(null);
  const [weg, setWeg] = useState(false);
  const [bewerken, setBewerken] = useState(false);
  const [alle, setAlle] = useState<OpdrachtgeverVol[]>([]);
  const [adresZoek, setAdresZoek] = useState<string | null>(null);
  const [koppelingen, setKoppelingen] = useState<PartijGebouw[]>([]);
  const eerste = useRef(true);
  useEffect(() => {
    opNaam?.(o?.company_name ?? null);
    if (o && !nieuw) { if (eerste.current) eerste.current = false; else opgeslagen?.(); }
  }, [o]);

  useEffect(() => {
    if (!t) return;
    metCache(`opdrachtgevers-alle:${t}`, () => haalAlleOpdrachtgevers(t)).then(setAlle).catch(() => setAlle([]));
    if (nieuw) { const l = leegOpdrachtgever(); setO(l); setConcept(l); return; }
    haalOpdrachtgever(t, id).then(r => { if (!r) setWeg(true); else { const v = { ...leegOpdrachtgever(), ...r }; setO(v); setConcept(v); } }).catch(x => setFout(x.message));
    haalContactpersonen(t, id).then(setContacten).catch(() => setContacten([]));
    haalVestigingen(t, id).then(setVestigingen).catch(() => setVestigingen([]));
    haalBonnenVanOpdrachtgever(t, id).then(setBonnen).catch(() => setBonnen([]));
    haalGebouwenVanPartij(t, id).then(setKoppelingen).catch(() => setKoppelingen([]));
    metCache(`gebouwen:${t}`, () => haalGebouwen(t)).then(l => setGebouwen(Object.fromEntries(l.filter(g => g.building).map(g => [g.building!.id, g])))).catch(() => {});
  }, [t, id]);

  const gewijzigd = !!o && (Object.keys(concept) as (keyof OpdrachtgeverVol)[]).some(k => (concept[k] ?? '') !== (o[k] ?? ''));
  const zet = (v: InvulVeld, w: string) => { setConcept(c => ({ ...c, [v]: w })); setMelding(null); };
  const zetW = <K extends keyof OpdrachtgeverVol>(k: K, w: OpdrachtgeverVol[K]) => { setConcept(c => ({ ...c, [k]: w })); setMelding(null); };
  const dubbelen = (nieuw || bewerken) ? mogelijkeDubbelen(concept, alle) : [];
  const gebouwIds = [...new Set([...koppelingen.filter(k => !k.tot).map(k => k.building_id), ...(bonnen ?? []).map(b => b.building_id), ...koppelingen.map(k => k.building_id)])];
  // Adres invullen met postcode + huisnummer (PDOK, gratis, geen sleutel).
  async function zoekAdres() {
    setAdresZoek('bezig');
    try {
      const { exact, varianten } = await zoekOpPostcode(concept.postal_code, concept.house_number, concept.house_number_addition);
      const a = exact ?? (varianten.length === 1 ? varianten[0] : null);
      if (!a) { setAdresZoek(varianten.length ? 'Kies een toevoeging: ' + varianten.slice(0, 6).map(v => [v.huisletter, v.toevoeging].filter(Boolean).join('') || '(geen)').join(', ') : 'Adres niet gevonden.'); return; }
      setConcept(c => ({ ...c, street: a.straat ?? c.street, city: a.woonplaats ?? c.city, postal_code: a.postcode ? a.postcode.replace(/^(\d{4})\s*([A-Z]{2})$/, '$1 $2') : c.postal_code,
        house_number_addition: [a.huisletter, a.toevoeging].filter(Boolean).join('') || c.house_number_addition, country_code: c.country_code || 'NL' }));
      setAdresZoek(null);
    } catch (x) { setAdresZoek((x as Error).message); }
  }
  const foutInvoer = !concept.company_name.trim() ? 'Vul een naam in.'
    : !emailGoed(concept.email_address) || !emailGoed(concept.invoice_email_address) ? 'Een e-mailadres klopt niet.'
    : concept.payment_days != null && (concept.payment_days < 0 || concept.payment_days > 365) ? 'Betaaltermijn is 0 tot 365 dagen.' : null;

  async function opslaan() {
    if (!t || foutInvoer) return;
    setBezig(true); setFout(null); setMelding(null);
    try {
      const r = await opdrachtgeverOpslaan(t, concept);
      if (nieuw) { history.replace(`/opdrachtgevers/${r.id}`); return; }
      const v = { ...leegOpdrachtgever(), ...r }; setO(v); setConcept(v); setBewerken(false); setMelding('Opgeslagen.');
    } catch (x) { setFout((x as Error).message); }
    finally { setBezig(false); }
  }
  async function archiveer(archief: boolean) {
    if (!t || !o) return;
    if (archief && !window.confirm(`${o.company_name} archiveren? Je kunt hem dan niet meer kiezen op een nieuwe werkbon. Oude werkbonnen blijven gewoon staan, en je kunt hem later terugzetten.`)) return;
    setBezig(true); setFout(null);
    try { const r = await opdrachtgeverArchiveren(t, o, archief); setO(r); setConcept(r); setMelding(archief ? 'Gearchiveerd.' : 'Weer actief.'); }
    catch (x) { setFout((x as Error).message); }
    finally { setBezig(false); }
  }

  const invoer = (v: { veld: InvulVeld; label: string; type?: string; placeholder?: string }) => (
    <IonItem key={v.veld}>
      <IonInput label={v.label} labelPlacement="stacked" type={(v.type as 'text') ?? 'text'} placeholder={v.placeholder}
        inputmode={v.type === 'email' ? 'email' : v.type === 'tel' ? 'tel' : undefined}
        autocapitalize={v.type === 'email' ? 'off' : 'sentences'}
        value={concept[v.veld]} onIonInput={e => zet(v.veld, String(e.detail.value ?? ''))} />
    </IonItem>
  );

  const tel = o?.mobile_phone_number || o?.phone_number || '';
  const wa = whatsappNummer(o?.mobile_phone_number || null);
  const mail = o?.email_address || o?.invoice_email_address || '';

  return (
        <div className="r360-form__body">
          {blok ?? (weg ? <Melding tekst="Deze opdrachtgever bestaat niet (meer)." />
            : !o ? (fout ? <Melding tekst={fout} /> : <div className="r360-midden"><IonSpinner name="crescent" /></div>) : <>
            {!nieuw && <>
              {o.is_archived && <p className="r360-uitleg">Gearchiveerd: niet meer te kiezen op een nieuwe werkbon.</p>}
              <IonList inset className="r360-wb-kop">
                <IonItem lines="none">
                  <IonLabel className="ion-text-wrap">
                    <h2 className="r360-row-title">{o.company_name}</h2>
                    {o.party_kind && <p>{soortNamen[o.party_kind]}</p>}
                    {adresRegels(o).map(r => <p key={r}>{r}</p>)}
                    {[o.phone_number, o.mobile_phone_number].filter(Boolean).map(x => <p key={x}>{x}</p>)}
                    {o.email_address && <p>{o.email_address}</p>}
                  </IonLabel>
                </IonItem>
                {(tel || mail || wa) && <IonItem lines="none" className="r360-wb-knoppen">
                  {tel && <IonButton size="small" fill="outline" href={`tel:${tel}`}>Bellen</IonButton>}
                  {wa && <IonButton size="small" fill="outline" href={whatsappLink(wa, '')} target="_blank" rel="noopener">WhatsApp</IonButton>}
                  {mail && <IonButton size="small" fill="outline" href={`mailto:${mail}`}>Mail</IonButton>}
                </IonItem>}
                {!bewerken && <IonItem lines="none" className="r360-wb-knoppen">
                  <IonButton size="small" onClick={() => { setBewerken(true); setMelding(null); }}>Gegevens wijzigen</IonButton>
                </IonItem>}
              </IonList>
              {!bewerken && <>
                <div className="r360-section">Facturatie</div>
                <IonList inset>
                  {factuurMist(o).length > 0 && <IonItem lines="none" className="r360-og-waarschuwing"><IonLabel className="ion-text-wrap">
                    <strong>Nog niet klaar voor factuur.</strong> Mist: {factuurMist(o).join(', ')}.</IonLabel></IonItem>}
                  <IonItem><IonLabel>Klantnummer</IonLabel><IonNote slot="end">{o.customer_number || '—'}</IonNote></IonItem>
                  <IonItem><IonLabel className="ion-text-wrap">E-mail voor facturen</IonLabel><IonNote slot="end" className="r360-og-waarde">
                    {o.invoice_email_address || (o.email_address ? `${o.email_address} (gewone)` : '—')}</IonNote></IonItem>
                  <IonItem><IonLabel>KvK</IonLabel><IonNote slot="end">{o.company_registration_number || '—'}</IonNote></IonItem>
                  <IonItem><IonLabel>Btw</IonLabel><IonNote slot="end">{o.vat_reverse_charge ? 'verlegd' : 'normaal'}{o.vat_number ? ` · ${o.vat_number}` : ''}</IonNote></IonItem>
                  <IonItem><IonLabel>Betaaltermijn</IonLabel><IonNote slot="end">{o.payment_days != null ? `${o.payment_days} dagen` : 'standaard'}</IonNote></IonItem>
                  <IonItem lines="none"><IonLabel className="ion-text-wrap">Referentie verplicht</IonLabel><IonNote slot="end">{o.reference_required ? 'ja' : 'nee'}</IonNote></IonItem>
                </IonList>
                {o.notes?.trim() && <>
                  <div className="r360-section">Vaste afspraken</div>
                  <IonList inset><IonItem lines="none"><IonLabel className="ion-text-wrap r360-og-notitie">{o.notes}</IonLabel></IonItem></IonList>
                </>}
              </>}
            </>}

            {melding && !bewerken && <IonList inset><IonItem lines="none"><IonText color="success" className="r360-small ion-text-wrap">{melding}</IonText></IonItem></IonList>}
            {(nieuw || bewerken) && <>
            <div className="r360-section">Gegevens</div>
            <IonList inset>
              {veldNamen.map(invoer)}
              <IonItem lines="none">
                <IonSegment value={concept.party_kind} onIonChange={e => zetW('party_kind', String(e.detail.value) as OpdrachtgeverSoort)}>
                  {(Object.keys(soortNamen) as OpdrachtgeverSoort[]).map(k => <IonSegmentButton key={k} value={k}><IonLabel>{soortNamen[k]}</IonLabel></IonSegmentButton>)}
                </IonSegment>
              </IonItem>
            </IonList>
            {dubbelen.length > 0 && <IonList inset>
              <IonItem lines="none" className="r360-og-waarschuwing"><IonLabel className="ion-text-wrap"><strong>Bestaat deze al?</strong> Er is al een opdrachtgever die erop lijkt:</IonLabel></IonItem>
              {dubbelen.map(d => <IonItem key={d.o.id} detail routerLink={`/opdrachtgevers/${d.o.id}`}>
                <IonLabel className="ion-text-wrap"><h3>{d.o.company_name}{d.o.is_archived ? ' (gearchiveerd)' : ''}</h3><p>{d.waarom}{d.o.city ? ` · ${d.o.city}` : ''}</p></IonLabel>
              </IonItem>)}
            </IonList>}
            <div className="r360-section">Adres</div>
            <IonList inset>
              <div className="r360-wb-rij">
                {invoer({ veld: 'postal_code', label: 'Postcode' })}
                {invoer({ veld: 'house_number', label: 'Huisnummer' })}
                {invoer({ veld: 'house_number_addition', label: 'Toev.' })}
              </div>
              <IonItem lines="none">
                <IonButton size="small" fill="outline" disabled={adresZoek === 'bezig' || !concept.postal_code.trim() || !concept.house_number.trim()} onClick={zoekAdres}>
                  {adresZoek === 'bezig' ? 'Zoeken…' : 'Straat en plaats invullen'}</IonButton>
              </IonItem>
              {adresZoek && adresZoek !== 'bezig' && <IonItem lines="none"><IonText color="warning" className="r360-small ion-text-wrap">{adresZoek}</IonText></IonItem>}
              {adresVelden.map(invoer)}
            </IonList>
            <div className="r360-section">Bereikbaar</div>
            <IonList inset>{contactVelden.map(invoer)}</IonList>
            <div className="r360-section">Facturatie</div>
            <IonList inset>
              {factuurVelden.map(invoer)}
              <IonItem>
                <IonToggle className="r360-og-toggle" checked={concept.vat_reverse_charge} onIonChange={e => zetW('vat_reverse_charge', e.detail.checked)}>
                  <span className="ion-text-wrap">Btw verlegd<br /><span className="r360-small">Wij werken als onderaannemer; de opdrachtgever draagt de btw af.</span></span>
                </IonToggle>
              </IonItem>
              <IonItem>
                <IonInput label="Betaaltermijn (dagen)" labelPlacement="stacked" type="number" inputmode="numeric" min={0} max={365}
                  placeholder="leeg = standaard termijn" value={concept.payment_days ?? ''}
                  onIonInput={e => { const v = String(e.detail.value ?? '').trim(); zetW('payment_days', v === '' ? null : Math.round(Number(v))); }} />
              </IonItem>
              <IonItem lines="none">
                <IonToggle className="r360-og-toggle" checked={concept.reference_required} onIonChange={e => zetW('reference_required', e.detail.checked)}>
                  <span className="ion-text-wrap">Referentie verplicht<br /><span className="r360-small">Hun inkoop- of ordernummer moet op elke factuur.</span></span>
                </IonToggle>
              </IonItem>
            </IonList>
            <div className="r360-section">Vaste afspraken</div>
            <IonList inset>
              <IonItem lines="none">
                <IonTextarea aria-label="Vaste afspraken" autoGrow rows={2} maxlength={2000} placeholder="Bijvoorbeeld: sleutel bij de beheerder, altijd eerst bellen"
                  value={concept.notes} onIonInput={e => zet('notes', String(e.detail.value ?? ''))} />
              </IonItem>
            </IonList>

            {fout && <IonList inset><IonItem lines="none"><IonText color="danger" className="r360-small ion-text-wrap">{fout}</IonText></IonItem></IonList>}
            {(nieuw || gewijzigd) && foutInvoer && concept.company_name && <p className="r360-uitleg">{foutInvoer}</p>}
            <div className="r360-form__actions">
              <IonButton expand="block" disabled={bezig || !!foutInvoer || (!nieuw && !gewijzigd)} onClick={opslaan}>
                {bezig ? 'Bezig…' : nieuw ? 'Opdrachtgever toevoegen' : 'Wijzigingen opslaan'}
              </IonButton>
              {!nieuw && <IonButton expand="block" fill="clear" disabled={bezig} onClick={() => { setConcept(o); setBewerken(false); setFout(null); }}>Annuleren</IonButton>}
            </div>
            </>}
            {!nieuw && !bewerken && fout && <IonList inset><IonItem lines="none"><IonText color="danger" className="r360-small ion-text-wrap">{fout}</IonText></IonItem></IonList>}

            {!nieuw && t && <>
              <Vestigingen t={t} partyId={o.id} lijst={vestigingen} setLijst={setVestigingen} contacten={contacten} />
              <Contactpersonen t={t} partyId={o.id} lijst={contacten} setLijst={setContacten} vestigingen={vestigingen} />
              <KlantInlogBlok t={t} partij={o} bedrijfNaam={bedrijf?.tenant_name ?? 'ons'} contacten={contacten} koppelingen={koppelingen} gebouwen={gebouwen} />

              {gebouwIds.length === 0 && <div className="r360-section">Gebouwen</div>}
              {gebouwIds.length > 0 && <>
                <div className="r360-section">{gebouwIds.length === 1 ? '1 gebouw' : `${gebouwIds.length} gebouwen`}</div>
                <IonList inset>
                  {gebouwIds.map(g => {
                    const n = (bonnen ?? []).filter(b => b.building_id === g);
                    const open = n.filter(b => !['completed', 'invoiced', 'cancelled'].includes(b.status)).length;
                    return <IonItem key={g} button detail routerLink={`/gebouwen/${g}`}>
                      <IonLabel className="ion-text-wrap">
                        <h3>{gebouwen[g] ? gebouwTitel(gebouwen[g]) : 'Gebouw'}</h3>
                        {koppelingen.filter(k => k.building_id === g).map(k => <p key={k.id}>{k.tot
                          ? `Vroeger ${rolNamen[k.rol].toLowerCase()} (tot ${datumKort(k.tot)})`
                          : `${rolNamen[k.rol]}${k.betaalt ? ' · betaalt standaard' : ''}`}</p>)}
                        <p>{n.length === 0 ? 'Nog geen werkbonnen' : n.length === 1 ? '1 werkbon' : `${n.length} werkbonnen`}{open ? ` · ${open} open` : ''}</p>
                      </IonLabel>
                    </IonItem>;
                  })}
                </IonList>
              </>}
              {!o.is_archived && <KoppelAanGebouwenVan t={t} partij={o} alle={alle}
                klaar={() => haalGebouwenVanPartij(t, o.id).then(setKoppelingen).catch(() => undefined)} />}

              <div className="r360-section">{bonnen === null ? 'Werkbonnen' : bonnen.length === 1 ? '1 werkbon' : `${bonnen.length} werkbonnen`}</div>
              {bonnen === null ? <div className="r360-midden"><IonSpinner name="crescent" /></div>
                : bonnen.length === 0 ? <p className="r360-uitleg">Nog geen werkbonnen voor deze opdrachtgever. Op een werkbon kies je bij "Opdrachtgever en planning" wie betaalt.</p>
                : <IonList inset>
                  {bonnen.map(b => (
                    <IonItem key={b.id} button detail routerLink={`/werkbonnen/${b.id}`}>
                      <IonLabel>
                        <h2 className="r360-row-title">{b.title}</h2>
                        <p>{b.number}{gebouwen[b.building_id] ? ` · ${gebouwTitel(gebouwen[b.building_id])}` : ''}</p>
                        <p><span className={`r360-wb-status is-${b.status}`}>{statusNamen[b.status]}</span>
                          {b.client_reference ? ` · Ref. ${b.client_reference}` : ''}</p>
                      </IonLabel>
                      <IonNote slot="end">{datumKort(b.created_at)}</IonNote>
                    </IonItem>
                  ))}
                </IonList>}
              {!o.is_archived && <div className="r360-form__actions">
                <IonButton expand="block" fill="outline" routerLink={`/werkbonnen/nieuw?opdrachtgever=${o.id}`}>Nieuwe werkbon voor {o.company_name}</IonButton>
              </div>}

              <div className="r360-section">Archief</div>
              <div className="r360-form__actions">
                <IonButton expand="block" fill="clear" color={o.is_archived ? 'primary' : 'danger'} disabled={bezig} onClick={() => archiveer(!o.is_archived)}>
                  {o.is_archived ? 'Weer actief maken' : 'Archiveren'}
                </IonButton>
              </div>
            </>}
          </>)}
        </div>
  );
}

// ---------------- Contactpersonen ----------------
type ContactConcept = { id?: string; version?: number; display_name: string; job_title: string; phone_number: string; mobile_phone_number: string; email_address: string; is_primary: boolean; location_id: string | null };
const leegContact = (): ContactConcept => ({ display_name: '', job_title: '', phone_number: '', mobile_phone_number: '', email_address: '', is_primary: false, location_id: null });

function Contactpersonen({ t, partyId, lijst, setLijst, vestigingen }: {
  t: string; partyId: string; lijst: Contactpersoon[]; setLijst: (l: Contactpersoon[]) => void; vestigingen: Vestiging[];
}) {
  const vestigingNaam = (id: string | null) => vestigingen.find(v => v.id === id)?.name;
  const [bewerk, setBewerk] = useState<ContactConcept | null>(null);
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState<string | null>(null);

  async function bewaarContact() {
    if (!bewerk || !bewerk.display_name.trim() || !emailGoed(bewerk.email_address)) return;
    setBezig(true); setFout(null);
    try {
      const r = await contactOpslaan(t, { ...bewerk, party_id: partyId });
      // Eén hoofdcontact: de vorige zetten we terug.
      let n = [...lijst.filter(c => c.id !== r.id), r];
      if (r.is_primary) {
        for (const c of n.filter(c => c.is_primary && c.id !== r.id)) {
          const c2 = await contactOpslaan(t, { ...c, is_primary: false }).catch(() => c);
          n = n.map(x => x.id === c.id ? c2 : x);
        }
      }
      setLijst(n.sort((a, b) => Number(b.is_primary) - Number(a.is_primary) || contactNaam(a).localeCompare(contactNaam(b))));
      setBewerk(null);
    } catch (x) { setFout((x as Error).message); }
    finally { setBezig(false); }
  }
  async function weg(c: Contactpersoon) {
    if (!window.confirm(`${contactNaam(c)} verwijderen als contactpersoon?`)) return;
    setBezig(true); setFout(null);
    try { await contactVerwijderen(t, c); setLijst(lijst.filter(x => x.id !== c.id)); setBewerk(null); }
    catch (x) { setFout((x as Error).message); }
    finally { setBezig(false); }
  }
  const veld = (k: keyof ContactConcept, label: string, type: 'text' | 'email' | 'tel' = 'text') => (
    <IonItem>
      <IonInput label={label} labelPlacement="stacked" type={type} inputmode={type === 'text' ? undefined : type}
        autocapitalize={type === 'email' ? 'off' : 'sentences'}
        value={bewerk![k] as string} onIonInput={e => setBewerk(b => b && ({ ...b, [k]: String(e.detail.value ?? '') }))} />
    </IonItem>
  );

  return <>
    <div className="r360-section">Contactpersonen</div>
    {lijst.length === 0 && !bewerk && <p className="r360-uitleg">Nog geen contactpersonen. Bijvoorbeeld de beheerder of iemand van de VvE.</p>}
    {lijst.length > 0 && <IonList inset>
      {lijst.map(c => (
        <IonItem key={c.id} button detail={false} onClick={() => setBewerk({ ...c })}>
          <IonLabel className="ion-text-wrap">
            <h2 className="r360-row-title">{contactNaam(c)}{c.is_primary ? ' · hoofdcontact' : ''}</h2>
            {(c.job_title || vestigingNaam(c.location_id)) && <p>{[c.job_title, vestigingNaam(c.location_id) && `Vestiging ${vestigingNaam(c.location_id)}`].filter(Boolean).join(' · ')}</p>}
            <p>{[c.mobile_phone_number || c.phone_number, c.email_address].filter(Boolean).join(' · ')}</p>
          </IonLabel>
          {(c.mobile_phone_number || c.phone_number) && <IonButton slot="end" size="small" fill="clear"
            href={`tel:${c.mobile_phone_number || c.phone_number}`} onClick={e => e.stopPropagation()}>Bel</IonButton>}
        </IonItem>
      ))}
    </IonList>}
    {bewerk ? <>
      <IonList inset>
        {veld('display_name', 'Naam *')}
        {veld('job_title', 'Functie')}
        {veld('mobile_phone_number', 'Mobiel', 'tel')}
        {veld('phone_number', 'Telefoon', 'tel')}
        {veld('email_address', 'E-mail', 'email')}
        {vestigingen.length > 0 && <IonItem>
          <IonSelect label="Werkt bij vestiging" labelPlacement="stacked" interface="popover" value={bewerk.location_id ?? ''}
            onIonChange={e => setBewerk(b => b && ({ ...b, location_id: String(e.detail.value || '') || null }))}>
            <IonSelectOption value="">Hoofdkantoor / geen vaste vestiging</IonSelectOption>
            {vestigingen.filter(v => !v.is_archived || v.id === bewerk.location_id).map(v => <IonSelectOption key={v.id} value={v.id}>{v.name}</IonSelectOption>)}
          </IonSelect>
        </IonItem>}
        <IonItem>
          <IonCheckbox checked={bewerk.is_primary} onIonChange={e => setBewerk(b => b && ({ ...b, is_primary: e.detail.checked }))}>
            Hoofdcontact
          </IonCheckbox>
        </IonItem>
      </IonList>
      {fout && <p className="r360-uitleg" style={{ color: 'var(--ion-color-danger)' }}>{fout}</p>}
      <div className="r360-form__actions">
        <IonButton expand="block" disabled={bezig || !bewerk.display_name.trim() || !emailGoed(bewerk.email_address)} onClick={bewaarContact}>
          {bezig ? 'Bezig…' : bewerk.id ? 'Contactpersoon opslaan' : 'Contactpersoon toevoegen'}
        </IonButton>
        <IonButton expand="block" fill="clear" disabled={bezig} onClick={() => { setBewerk(null); setFout(null); }}>Annuleren</IonButton>
        {bewerk.id && <IonButton expand="block" fill="clear" color="danger" disabled={bezig}
          onClick={() => { const c = lijst.find(x => x.id === bewerk.id); if (c) weg(c); }}>Verwijderen</IonButton>}
      </div>
    </> : <div className="r360-form__actions">
      <IonButton expand="block" fill="outline" onClick={() => setBewerk(leegContact())}>Contactpersoon toevoegen</IonButton>
    </div>}
  </>;
}

// ---------------- Vestigingen ----------------
// Een klant met meerdere kantoren of regio's. Elke vestiging kan een eigen adres, telefoon en factuur-e-mail hebben.
type VestigingConcept = Omit<Vestiging, 'id' | 'version' | 'party_id'> & { id?: string; version?: number };
const leegVestiging = (): VestigingConcept => ({ name: '', street: '', house_number: '', house_number_addition: '', postal_code: '', city: '',
  country_code: 'NL', phone_number: '', invoice_email_address: '', is_archived: false });

function Vestigingen({ t, partyId, lijst, setLijst, contacten }: {
  t: string; partyId: string; lijst: Vestiging[]; setLijst: (l: Vestiging[]) => void; contacten: Contactpersoon[];
}) {
  const [bewerk, setBewerk] = useState<VestigingConcept | null>(null);
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState<string | null>(null);
  const [adresZoek, setAdresZoek] = useState<string | null>(null);
  const [oudeOpen, setOudeOpen] = useState(false);
  const actief = lijst.filter(v => !v.is_archived), oud = lijst.filter(v => v.is_archived);
  const zet = (k: keyof VestigingConcept, w: string) => setBewerk(b => b && ({ ...b, [k]: w }));

  async function zoekAdres() {
    if (!bewerk) return;
    setAdresZoek('bezig');
    try {
      const { exact, varianten } = await zoekOpPostcode(bewerk.postal_code, bewerk.house_number, bewerk.house_number_addition);
      const a = exact ?? (varianten.length === 1 ? varianten[0] : null);
      if (!a) { setAdresZoek(varianten.length ? 'Kies een toevoeging: ' + varianten.slice(0, 6).map(v => [v.huisletter, v.toevoeging].filter(Boolean).join('') || '(geen)').join(', ') : 'Adres niet gevonden.'); return; }
      setBewerk(b => b && ({ ...b, street: a.straat ?? b.street, city: a.woonplaats ?? b.city,
        postal_code: a.postcode ? a.postcode.replace(/^(\d{4})\s*([A-Z]{2})$/, '$1 $2') : b.postal_code,
        house_number_addition: [a.huisletter, a.toevoeging].filter(Boolean).join('') || b.house_number_addition,
        name: b.name || a.woonplaats || b.name }));
      setAdresZoek(null);
    } catch (x) { setAdresZoek((x as Error).message); }
  }
  async function bewaarVestiging(extra?: Partial<VestigingConcept>) {
    if (!bewerk || !bewerk.name.trim() || !emailGoed(bewerk.invoice_email_address)) return;
    setBezig(true); setFout(null);
    try {
      const r = await vestigingOpslaan(t, { ...bewerk, ...extra, party_id: partyId });
      setLijst([...lijst.filter(v => v.id !== r.id), r].sort((a, b) => a.name.localeCompare(b.name)));
      setBewerk(null);
    } catch (x) { setFout((x as Error).message); }
    finally { setBezig(false); }
  }
  const veld = (k: keyof VestigingConcept, label: string, type: 'text' | 'email' | 'tel' = 'text', placeholder?: string) => (
    <IonItem key={k}>
      <IonInput label={label} labelPlacement="stacked" type={type} inputmode={type === 'text' ? undefined : type} placeholder={placeholder}
        autocapitalize={type === 'email' ? 'off' : 'sentences'}
        value={bewerk![k] as string} onIonInput={e => zet(k, String(e.detail.value ?? ''))} />
    </IonItem>
  );
  const rij = (v: Vestiging) => {
    const mensen = contacten.filter(c => c.location_id === v.id);
    return <IonItem key={v.id} button detail={false} onClick={() => { setBewerk({ ...v }); setAdresZoek(null); setFout(null); }}>
      <IonLabel className="ion-text-wrap">
        <h2 className="r360-row-title">{v.name}{v.is_archived ? ' (opgeheven)' : ''}</h2>
        {adresRegels({ ...v, post_office_box_number: '' }).length > 0 && <p>{adresRegels({ ...v, post_office_box_number: '' }).join(', ')}</p>}
        {(v.phone_number || v.invoice_email_address) && <p>{[v.phone_number, v.invoice_email_address && `Facturen: ${v.invoice_email_address}`].filter(Boolean).join(' · ')}</p>}
        {mensen.length > 0 && <p>{mensen.map(contactNaam).join(', ')}</p>}
      </IonLabel>
    </IonItem>;
  };

  return <>
    <div className="r360-section">{actief.length > 1 ? `${actief.length} vestigingen` : 'Vestigingen'}</div>
    {lijst.length === 0 && !bewerk && <p className="r360-uitleg">Heeft deze klant meerdere kantoren of regio's? Voeg ze hier toe, elk met een eigen adres en factuur-e-mail.</p>}
    {actief.length > 0 && <IonList inset>{actief.map(rij)}</IonList>}
    {oud.length > 0 && <IonList inset>
      <IonItem button detail={false} lines={oudeOpen ? 'full' : 'none'} onClick={() => setOudeOpen(!oudeOpen)}>
        <IonLabel className="r360-small">{oudeOpen ? '▾' : '▸'} {oud.length === 1 ? '1 opgeheven vestiging' : `${oud.length} opgeheven vestigingen`}</IonLabel>
      </IonItem>
      {oudeOpen && oud.map(rij)}
    </IonList>}
    {bewerk ? <>
      <IonList inset>
        {veld('name', 'Naam vestiging *', 'text', 'bijvoorbeeld Utrecht of Regio Noord')}
        <div className="r360-wb-rij">
          {veld('postal_code', 'Postcode')}
          {veld('house_number', 'Huisnummer')}
          {veld('house_number_addition', 'Toev.')}
        </div>
        <IonItem lines="none">
          <IonButton size="small" fill="outline" disabled={adresZoek === 'bezig' || !bewerk.postal_code.trim() || !bewerk.house_number.trim()} onClick={zoekAdres}>
            {adresZoek === 'bezig' ? 'Zoeken…' : 'Straat en plaats invullen'}</IonButton>
        </IonItem>
        {adresZoek && adresZoek !== 'bezig' && <IonItem lines="none"><IonText color="warning" className="r360-small ion-text-wrap">{adresZoek}</IonText></IonItem>}
        {veld('street', 'Straat')}
        {veld('city', 'Plaats')}
        {veld('phone_number', 'Telefoon', 'tel')}
        {veld('invoice_email_address', 'E-mail voor facturen', 'email', 'leeg = die van de opdrachtgever')}
      </IonList>
      {fout && <p className="r360-uitleg" style={{ color: 'var(--ion-color-danger)' }}>{fout}</p>}
      {!emailGoed(bewerk.invoice_email_address) && <p className="r360-uitleg">Het e-mailadres klopt niet.</p>}
      <div className="r360-form__actions">
        <IonButton expand="block" disabled={bezig || !bewerk.name.trim() || !emailGoed(bewerk.invoice_email_address)} onClick={() => bewaarVestiging()}>
          {bezig ? 'Bezig…' : bewerk.id ? 'Vestiging opslaan' : 'Vestiging toevoegen'}
        </IonButton>
        <IonButton expand="block" fill="clear" disabled={bezig} onClick={() => { setBewerk(null); setFout(null); }}>Annuleren</IonButton>
        {bewerk.id && <IonButton expand="block" fill="clear" color={bewerk.is_archived ? 'primary' : 'danger'} disabled={bezig}
          onClick={() => bewaarVestiging({ is_archived: !bewerk.is_archived })}>
          {bewerk.is_archived ? 'Weer actief maken' : 'Vestiging opheffen'}</IonButton>}
      </div>
    </> : <div className="r360-form__actions">
      <IonButton expand="block" fill="outline" onClick={() => { setBewerk(leegVestiging()); setAdresZoek(null); setFout(null); }}>Vestiging toevoegen</IonButton>
    </div>}
  </>;
}
