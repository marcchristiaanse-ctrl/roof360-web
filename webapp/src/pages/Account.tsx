// Accountscherm, nagebouwd van AccountView.swift in de iOS-app:
// inloggen met e-mail en wachtwoord, lidmaatschappen tonen, uitloggen.
import {
  IonBackButton, IonButton, IonButtons, IonContent, IonHeader, IonInput, IonItem,
  IonLabel, IonList, IonNote, IonPage, IonSelect, IonSelectOption, IonSpinner, IonText, IonTitle, IonToolbar,
} from '@ionic/react';
import { useEffect, useState, type FormEvent } from 'react';
import type { Session } from '@supabase/supabase-js';
import { foutInHetNederlands, supabase, type Lidmaatschap } from '../supabase';
import { mijnUitnodigingen, rolNamen, uitnodigingAccepteren, type MijnUitnodiging } from '../medewerkers';
import { huidigeTaal, kiesRapportTaal, kiesTaal, rapportTaal, t, talen, type Taal } from '../taal';
import './Account.css';
import './Gebouwen.css';

export default function Account() {
  const [sessie, setSessie] = useState<Session | null>(null);
  const [lidmaatschappen, setLidmaatschappen] = useState<Lidmaatschap[]>([]);
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState<string | null>(null);

  // Luisteren of je in- of uitlogt (ook bij opnieuw openen van de app).
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSessie(data.session));
    const { data } = supabase.auth.onAuthStateChange((_gebeurtenis, nieuweSessie) => setSessie(nieuweSessie));
    return () => data.subscription.unsubscribe();
  }, []);

  // Na inloggen: lidmaatschappen ophalen (alleen lezen).
  useEffect(() => {
    if (!sessie) { setLidmaatschappen([]); return; }
    let actief = true;
    (async () => {
      setFout(null); setBezig(true);
      const { data, error } = await supabase.rpc('my_memberships');
      if (!actief) return;
      setBezig(false);
      if (error) setFout(foutInHetNederlands(error));
      else setLidmaatschappen((data ?? []) as Lidmaatschap[]);
    })();
    return () => { actief = false; };
  }, [sessie?.user.id]);

  async function uitloggen() {
    setFout(null);
    const { error } = await supabase.auth.signOut();
    if (error) setFout(foutInHetNederlands(error));
  }

  return (
    <IonPage>
      <IonHeader translucent>
        <IonToolbar>
          <IonButtons slot="start"><IonBackButton defaultHref="/" text={t('common.start')} /></IonButtons>
          <IonTitle>{t('account.title')}</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent fullscreen className="r360-form">
        <div className="r360-form__body">
          {sessie ? (
            <>
              <div className="r360-section">{t('account.loggedInAs')}</div>
              <IonList inset>
                <IonItem><IonLabel>{sessie.user.email}</IonLabel></IonItem>
                <MijnNaam userId={sessie.user.id} />
              </IonList>

              <Uitnodigingen />

              <div className="r360-section">{t('account.memberships')}</div>
              <IonList inset>
                {bezig ? (
                  <IonItem><IonSpinner name="crescent" /></IonItem>
                ) : fout ? (
                  <IonItem><IonText color="danger" className="r360-small">{fout}</IonText></IonItem>
                ) : lidmaatschappen.length === 0 ? (
                  <IonItem><IonNote>{t('account.memberships.none')}</IonNote></IonItem>
                ) : (
                  lidmaatschappen.map(l => (
                    <IonItem key={l.membership_id}>
                      <IonLabel>
                        <h2 className="r360-row-title">{l.tenant_name}</h2>
                        <p>{l.role}</p>
                        <p className={l.is_effective ? 'r360-actief' : ''}>{l.is_effective ? t('account.membership.active') : t('account.membership.inactive')}</p>
                      </IonLabel>
                    </IonItem>
                  ))
                )}
              </IonList>

              <IonList inset>
                <IonItem button detail={false} onClick={uitloggen}>
                  <IonLabel color="danger">{t('account.logout')}</IonLabel>
                </IonItem>
              </IonList>
            </>
          ) : (
            <Inloggen />
          )}
          <TaalKeuze />
        </div>
      </IonContent>
    </IonPage>
  );
}

function Inloggen() {
  const [nieuw, setNieuw] = useState(false);
  const [klaar, setKlaar] = useState(false);
  const [email, setEmail] = useState('');
  const [naam, setNaam] = useState('');
  const [wachtwoord, setWachtwoord] = useState('');
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState<string | null>(null);

  async function inloggen(e: FormEvent) {
    e.preventDefault();
    setFout(null); setBezig(true);
    if (nieuw) {
      if (!naam.trim()) { setBezig(false); setFout('Vul je naam in.'); return; }
      if (wachtwoord.length < 8) { setBezig(false); setFout('Kies een wachtwoord van minstens 8 tekens.'); return; }
      const { data, error } = await supabase.auth.signUp({ email: email.trim().toLowerCase(), password: wachtwoord,
        options: { data: { display_name: naam.trim() }, emailRedirectTo: `${window.location.origin}${import.meta.env.BASE_URL}account` } });
      setBezig(false);
      if (error) setFout(/already registered|already exists/i.test(error.message) ? 'Dit e-mailadres heeft al een account. Log in met je wachtwoord.'
        : /signups? not allowed/i.test(error.message) ? 'Nieuwe accounts zijn nog niet toegestaan. Vraag de eigenaar van je bedrijf om dit aan te zetten.'
        : foutInHetNederlands(error));
      else if (!data.session) setKlaar(true);
      return;
    }
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password: wachtwoord });
    setBezig(false);
    if (error) setFout(foutInHetNederlands(error));
  }

  if (klaar) return (
    <>
      <div className="r360-section">Account aangemaakt</div>
      <IonList inset><IonItem lines="none"><IonLabel className="ion-text-wrap">
        We hebben een mail gestuurd naar {email.trim().toLowerCase()}. Klik op de link in die mail en log daarna hier in.
        Daarna zie je de uitnodiging van je bedrijf.
      </IonLabel></IonItem></IonList>
      <div className="r360-form__actions">
        <IonButton expand="block" fill="outline" onClick={() => { setKlaar(false); setNieuw(false); setWachtwoord(''); }}>Naar inloggen</IonButton>
      </div>
    </>
  );

  return (
    <form onSubmit={inloggen}>
      <div className="r360-section">{nieuw ? 'Account aanmaken' : t('account.login')}</div>
      <IonList inset>
        {nieuw && <IonItem>
          <IonInput autocomplete="name" placeholder="Je naam (voor- en achternaam)" value={naam} onIonInput={e => setNaam(String(e.detail.value ?? ''))} />
        </IonItem>}
        <IonItem>
          <IonInput type="email" inputmode="email" autocomplete="username" autocapitalize="off"
            placeholder={t('account.email')} value={email} onIonInput={e => setEmail(String(e.detail.value ?? ''))} />
        </IonItem>
        <IonItem>
          <IonInput type="password" autocomplete={nieuw ? 'new-password' : 'current-password'}
            placeholder={t('account.password')} value={wachtwoord} onIonInput={e => setWachtwoord(String(e.detail.value ?? ''))} />
        </IonItem>
        {fout && <IonItem><IonText color="danger" className="r360-small">{fout}</IonText></IonItem>}
      </IonList>
      <div className="r360-form__actions">
        <IonButton type="submit" expand="block" disabled={!email || !wachtwoord || bezig}>
          {bezig ? <IonSpinner name="crescent" /> : nieuw ? 'Account aanmaken' : t('account.login')}
        </IonButton>
        <IonButton expand="block" fill="clear" onClick={() => { setNieuw(!nieuw); setFout(null); }}>
          {nieuw ? 'Ik heb al een account' : 'Nog geen account? Account aanmaken'}
        </IonButton>
      </div>
      {nieuw && <p className="r360-uitleg">Gebruik het e-mailadres waarop je bent uitgenodigd. Het wachtwoord moet minstens 8 tekens hebben.</p>}
    </form>
  );
}

// Eigen naam: staat op het startscherm achter "Roof360" en bij werkbonnen.
function MijnNaam({ userId }: { userId: string }) {
  const [naam, setNaam] = useState('');
  const [bewaard, setBewaard] = useState('');
  const [melding, setMelding] = useState<string | null>(null);
  useEffect(() => {
    supabase.from('profiles').select('display_name').eq('id', userId).maybeSingle()
      .then(({ data }) => { const n = (data as { display_name: string | null } | null)?.display_name ?? ''; setNaam(n); setBewaard(n); });
  }, [userId]);
  async function bewaar() {
    const { error } = await supabase.from('profiles').update({ display_name: naam.trim() }).eq('id', userId);
    if (error) setMelding(foutInHetNederlands(error)); else { setBewaard(naam.trim()); setMelding('Naam opgeslagen.'); }
  }
  return (
    <>
      <IonItem>
        <IonInput label="Je naam" labelPlacement="stacked" value={naam} onIonInput={e => { setNaam(String(e.detail.value ?? '')); setMelding(null); }} />
        {naam.trim() && naam.trim() !== bewaard && <IonButton slot="end" fill="clear" onClick={bewaar}>Opslaan</IonButton>}
      </IonItem>
      {melding && <IonItem lines="none"><IonText className="r360-small">{melding}</IonText></IonItem>}
    </>
  );
}

// Openstaande uitnodigingen voor dit e-mailadres: accepteren maakt je lid van dat bedrijf.
function Uitnodigingen() {
  const [lijst, setLijst] = useState<MijnUitnodiging[]>([]);
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState<string | null>(null);
  useEffect(() => { mijnUitnodigingen().then(setLijst).catch(() => setLijst([])); }, []);
  if (lijst.length === 0 && !fout) return null;
  async function accepteer(id: string) {
    setBezig(true); setFout(null);
    try { await uitnodigingAccepteren(id); window.location.reload(); }
    catch (x) { setFout((x as Error).message); setBezig(false); }
  }
  return (
    <>
      <div className="r360-section">Uitnodigingen</div>
      <IonList inset>
        {lijst.map(u => (
          <IonItem key={u.invitation_id}>
            <IonLabel className="ion-text-wrap">
              <h2 className="r360-row-title">{u.tenant_name}</h2>
              <p>als {(rolNamen[u.role] ?? u.role).toLowerCase()}</p>
            </IonLabel>
            <IonButton slot="end" disabled={bezig} onClick={() => accepteer(u.invitation_id)}>Accepteren</IonButton>
          </IonItem>
        ))}
        {fout && <IonItem><IonText color="danger" className="r360-small">{fout}</IonText></IonItem>}
      </IonList>
    </>
  );
}

// Taal van de app en van rapporten (PDF), los van elkaar, zoals in de iOS-app.
// Werkt ook zonder in te loggen; de keuze blijft in deze browser bewaard.
function TaalKeuze() {
  const [rapport, setRapport] = useState<Taal>(rapportTaal());
  return (
    <>
      <div className="r360-section">{t('account.language')}</div>
      <IonList inset>
        <IonItem>
          <IonSelect label={t('account.language.app')} interface="action-sheet" value={huidigeTaal()}
            cancelText={t('common.cancel')}
            onIonChange={e => { const w = e.detail.value as Taal; if (w !== huidigeTaal()) kiesTaal(w); }}>
            {talen.map(x => <IonSelectOption key={x.code} value={x.code}>{x.naam}</IonSelectOption>)}
          </IonSelect>
        </IonItem>
        <IonItem>
          <IonSelect label={t('account.language.report')} interface="action-sheet" value={rapport}
            cancelText={t('common.cancel')}
            onIonChange={e => { const w = e.detail.value as Taal; kiesRapportTaal(w); setRapport(w); }}>
            {talen.map(x => <IonSelectOption key={x.code} value={x.code}>{x.naam}</IonSelectOption>)}
          </IonSelect>
        </IonItem>
      </IonList>
      {huidigeTaal() !== 'nl' && <p className="r360-uitleg">{t('account.language.note')}</p>}
    </>
  );
}
