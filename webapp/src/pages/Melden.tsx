// Knop "Probleem of idee melden" (rechts op elk scherm, alleen ingelogd) en het overzicht voor eigenaar/beheerder.
import {
  IonBackButton, IonButton, IonButtons, IonContent, IonHeader, IonItem, IonLabel, IonList, IonModal, IonNote,
  IonPage, IonSegment, IonSegmentButton, IonSpinner, IonText, IonTextarea, IonTitle, IonToolbar, useIonViewWillEnter,
} from '@ionic/react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useBedrijf } from '../useBedrijf';
import { haalTerugmeldingen, stuurMelding, zetStatus, type Soort, type Terugmelding } from '../meldknop';
import { links } from '../details/media';
import { Melding, NietIngelogd } from './Gebouwen';
import './Account.css';
import './Gebouwen.css';
import './Melden.css';

export function MeldKnop() {
  const { pathname } = useLocation();
  const { sessie, bedrijf } = useBedrijf();
  const [open, setOpen] = useState(false);
  if (!sessie || !bedrijf || pathname.startsWith('/klant/') || pathname === '/meldingen-gebruikers') return null;
  return (
    <>
      <button type="button" className="r360-meldknop" onClick={() => setOpen(true)} aria-label="Probleem of idee melden">
        Melden
      </button>
      <IonModal isOpen={open} onDidDismiss={() => setOpen(false)}>
        {open && <MeldFormulier pagina={pathname} tenantId={bedrijf.tenant_id} userId={sessie.user.id} sluit={() => setOpen(false)} />}
      </IonModal>
    </>
  );
}

function MeldFormulier({ pagina, tenantId, userId, sluit }: { pagina: string; tenantId: string; userId: string; sluit: () => void }) {
  const [soort, setSoort] = useState<Soort>('problem');
  const [tekst, setTekst] = useState('');
  const [foto, setFoto] = useState<File | null>(null);
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState<string | null>(null);
  const [klaar, setKlaar] = useState(false);
  const kiezer = useRef<HTMLInputElement>(null);

  const stuur = async () => {
    if (!tekst.trim()) { setFout(soort === 'problem' ? 'Schrijf kort wat er misging.' : 'Schrijf kort je idee op.'); return; }
    setBezig(true); setFout(null);
    try { await stuurMelding(tenantId, userId, soort, tekst.trim().slice(0, 2000), pagina, foto); setKlaar(true); }
    catch (e) { setFout((e as Error).message); }
    finally { setBezig(false); }
  };

  return (
    <>
      <IonHeader>
        <IonToolbar>
          <IonTitle>Probleem of idee</IonTitle>
          <IonButtons slot="end"><IonButton onClick={sluit}>{klaar ? 'Klaar' : 'Annuleer'}</IonButton></IonButtons>
        </IonToolbar>
      </IonHeader>
      <IonContent className="r360-form">
        {klaar ? (
          <IonList inset>
            <IonItem lines="none"><IonLabel className="ion-text-wrap">
              <h2>Bedankt, je melding is verstuurd.</h2>
              <p>De eigenaar van het bedrijf krijgt hem te zien en kijkt ernaar.</p>
            </IonLabel></IonItem>
          </IonList>
        ) : <>
          <IonSegment value={soort} onIonChange={e => setSoort(e.detail.value as Soort)} className="r360-meld__soort">
            <IonSegmentButton value="problem"><IonLabel>Er gaat iets mis</IonLabel></IonSegmentButton>
            <IonSegmentButton value="idea"><IonLabel>Ik heb een idee</IonLabel></IonSegmentButton>
          </IonSegment>
          <IonList inset>
            <IonItem>
              <IonTextarea autoGrow rows={5} maxlength={2000} value={tekst} onIonInput={e => setTekst(e.detail.value ?? '')}
                label={soort === 'problem' ? 'Wat ging er mis?' : 'Wat is je idee?'} labelPlacement="stacked"
                placeholder={soort === 'problem' ? 'Bijvoorbeeld: ik tik op Afronden en er gebeurt niets.' : 'Bijvoorbeeld: handig als ik hier ook een foto kan maken.'} />
            </IonItem>
            <IonItem button detail={false} onClick={() => kiezer.current?.click()}>
              <IonLabel className="ion-text-wrap">
                {foto ? <>Schermfoto: {foto.name}</> : 'Schermfoto of foto toevoegen (mag ook zonder)'}
              </IonLabel>
              {foto && <IonButton slot="end" fill="clear" color="medium" onClick={e => { e.stopPropagation(); setFoto(null); }}>Weg</IonButton>}
            </IonItem>
            <IonItem lines="none">
              <IonNote className="r360-small">Scherm waar je was: {pagina}. We sturen ook mee welke telefoon en versie je gebruikt.</IonNote>
            </IonItem>
          </IonList>
          <input ref={kiezer} type="file" accept="image/*" hidden onChange={e => { setFoto(e.target.files?.[0] ?? null); e.target.value = ''; }} />
          {fout && <IonText color="danger"><p className="r360-meld__fout">{fout}</p></IonText>}
          <div className="r360-form__actions">
            <IonButton expand="block" onClick={stuur} disabled={bezig}>{bezig ? <IonSpinner name="dots" /> : 'Versturen'}</IonButton>
          </div>
        </>}
      </IonContent>
    </>
  );
}

const wanneer = (iso: string) => new Date(iso).toLocaleString('nl-NL', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

// Overzicht voor eigenaar/beheerder: alle meldingen van gebruikers, open eerst.
export default function MeldingenGebruikers() {
  const { sessie, laden, bedrijf } = useBedrijf();
  const [lijst, setLijst] = useState<Terugmelding[] | null>(null);
  const [fotos, setFotos] = useState<Record<string, string>>({});
  const [fout, setFout] = useState<string | null>(null);
  const [toonAf, setToonAf] = useState(false);
  const t = bedrijf?.tenant_id;
  const mag = bedrijf && ['owner', 'admin'].includes(bedrijf.role);

  const laad = useCallback(() => {
    if (!t || !mag) return;
    haalTerugmeldingen(t).then(l => {
      setLijst(l); setFout(null);
      links(l.map(x => x.foto ?? '').filter(Boolean)).then(setFotos).catch(() => {});
    }).catch(e => setFout(e.message));
  }, [t, mag]);
  useEffect(laad, [laad]);
  useIonViewWillEnter(laad, [laad]);

  const wissel = async (m: Terugmelding) => {
    if (!t) return;
    try { await zetStatus(t, m.id, m.status === 'done' ? 'new' : 'done'); laad(); }
    catch (e) { setFout((e as Error).message); }
  };

  const open = (lijst ?? []).filter(m => m.status === 'new');
  const af = (lijst ?? []).filter(m => m.status === 'done');

  return (
    <IonPage>
      <IonHeader>
        <IonToolbar>
          <IonButtons slot="start"><IonBackButton defaultHref="/" text="Terug" /></IonButtons>
          <IonTitle>Meldingen van gebruikers</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent className="r360-form">
        {laden ? <div className="ion-padding"><IonSpinner /></div>
          : !sessie ? <NietIngelogd />
          : !mag ? <Melding tekst="Alleen de eigenaar of beheerder ziet de meldingen van gebruikers." />
          : <>
            {fout && <Melding tekst={fout} />}
            {lijst === null && !fout && <div className="ion-padding"><IonSpinner /></div>}
            {lijst && lijst.length === 0 && <Melding tekst="Nog geen meldingen. Iedereen kan rechts op het scherm op Melden tikken om een probleem of idee te sturen." />}
            {open.length > 0 && <>
              <div className="r360-meld__kop">Nog bekijken ({open.length})</div>
              {open.map(m => <MeldKaart key={m.id} m={m} foto={m.foto ? fotos[m.foto] : undefined} wissel={() => wissel(m)} />)}
            </>}
            {af.length > 0 && <>
              <IonButton fill="clear" size="small" onClick={() => setToonAf(!toonAf)}>
                {toonAf ? 'Afgehandelde verbergen' : `Afgehandeld (${af.length}) tonen`}
              </IonButton>
              {toonAf && af.map(m => <MeldKaart key={m.id} m={m} foto={m.foto ? fotos[m.foto] : undefined} wissel={() => wissel(m)} />)}
            </>}
          </>}
      </IonContent>
    </IonPage>
  );
}

function MeldKaart({ m, foto, wissel }: { m: Terugmelding; foto?: string; wissel: () => void }) {
  const [details, setDetails] = useState(false);
  const info = m.info ?? {};
  return (
    <div className={`r360-meld__kaart${m.status === 'done' ? ' is-af' : ''}`}>
      <div className="r360-meld__regel1">
        <span className={`r360-meld__label r360-meld__label--${m.soort}`}>{m.soort === 'problem' ? 'Probleem' : 'Idee'}</span>
        <span className="r360-meld__wie">{m.van} · {wanneer(m.op)}</span>
      </div>
      <p className="r360-meld__tekst">{m.tekst}</p>
      {foto && <a href={foto} target="_blank" rel="noreferrer"><img src={foto} alt="Schermfoto" className="r360-meld__foto" /></a>}
      {m.pagina && <p className="r360-meld__pagina">Scherm: {m.pagina}</p>}
      {details && <p className="r360-meld__info">
        {Object.entries(info).map(([k, v]) => <span key={k}>{k}: {String(v)}<br /></span>)}
      </p>}
      <div className="r360-meld__knoppen">
        <IonButton size="small" fill={m.status === 'done' ? 'outline' : 'solid'} onClick={wissel}>
          {m.status === 'done' ? 'Weer openzetten' : 'Afgehandeld'}
        </IonButton>
        <IonButton size="small" fill="clear" color="medium" onClick={() => setDetails(!details)}>
          {details ? 'Minder' : 'Telefoon en versie'}
        </IonButton>
      </div>
    </div>
  );
}
