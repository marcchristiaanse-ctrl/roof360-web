// Klant-inlog: de klant (bijv. de beheerder bij MVGM) logt in en ziet al zijn gebouwen op één plek.
// Een gebouw openen toont de gewone klantpagina van dat gebouw (/klant/mijn/<code>).
// Wie hier inlogt komt nooit in het gedeelte voor medewerkers (daar is een lidmaatschap voor nodig).
import { IonContent, IonPage, IonSpinner } from '@ionic/react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useHistory } from 'react-router-dom';
import type { Session } from '@supabase/supabase-js';
import { foutInHetNederlands, supabase, wachtwoordHerstelBezig, wachtwoordHerstelKlaar } from '../supabase';
import {
  bewaarGekozenToegang, bewaarIk, haalKlantGebouwen, haalMijnToegang, leesGekozenToegang, rolVoorKlant,
  type KlantGebouw, type KlantOverzicht, type MijnToegang,
} from '../klantInlog';
import './Klantpagina.css';
import './KlantPortaal.css';

const maand = (iso: string) => new Date(iso).toLocaleDateString('nl-NL', { month: 'long', year: 'numeric' });
const emailGoed = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e.trim());

export default function KlantPortaal() {
  const [sessie, setSessie] = useState<Session | null | undefined>(undefined);
  const [herstel, setHerstel] = useState(wachtwoordHerstelBezig());
  useEffect(() => {
    document.title = 'Mijn gebouwen';
    supabase.auth.getSession().then(({ data }) => setSessie(data.session));
    const { data } = supabase.auth.onAuthStateChange((g, s) => { setSessie(s); if (g === 'PASSWORD_RECOVERY') setHerstel(true); });
    return () => data.subscription.unsubscribe();
  }, []);

  return (
    <IonPage>
      <IonContent className="r360-klant r360-kp">
        {sessie === undefined ? <div className="r360-klant__midden"><IonSpinner name="crescent" /></div>
          : sessie && herstel ? <Kader titel="Nieuw wachtwoord"><NieuwWachtwoord klaar={() => { wachtwoordHerstelKlaar(); setHerstel(false); }} /></Kader>
          : sessie ? <Overzicht sessie={sessie} />
          : <Kader titel="Inloggen"><Inloggen /></Kader>}
      </IonContent>
    </IonPage>
  );
}

function Kader({ titel, children }: { titel: string; children: React.ReactNode }) {
  return <>
    <header className="r360-klant__kop">
      <div className="r360-klant__bedrijf">Roof360</div>
      <h1>Al uw gebouwen op één plek</h1>
      <p>Bekijk wat er aan uw daken is gedaan en meld direct een lekkage of klus.</p>
    </header>
    <div className="r360-klant__body"><section className="r360-klant__kaart"><h2>{titel}</h2>{children}</section></div>
  </>;
}

// ---------------- Inloggen / account aanmaken / wachtwoord vergeten ----------------
function Inloggen() {
  const [stand, setStand] = useState<'in' | 'nieuw' | 'vergeten' | 'mail-nieuw' | 'mail-vergeten'>('in');
  const [naam, setNaam] = useState('');
  const [email, setEmail] = useState('');
  const [wachtwoord, setWachtwoord] = useState('');
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState<string | null>(null);
  const terug = `${window.location.origin}${import.meta.env.BASE_URL}klant`;
  const adres = email.trim().toLowerCase();

  async function verstuur(e: FormEvent) {
    e.preventDefault();
    setFout(null);
    if (!emailGoed(adres)) { setFout('Vul uw e-mailadres in.'); return; }
    setBezig(true);
    try {
      if (stand === 'vergeten') {
        const { error } = await supabase.auth.resetPasswordForEmail(adres, { redirectTo: terug });
        if (error) throw error;
        setStand('mail-vergeten');
      } else if (stand === 'nieuw') {
        if (!naam.trim()) { setFout('Vul uw naam in.'); return; }
        if (wachtwoord.length < 8) { setFout('Kies een wachtwoord van minstens 8 tekens.'); return; }
        const { data, error } = await supabase.auth.signUp({ email: adres, password: wachtwoord,
          options: { data: { display_name: naam.trim() }, emailRedirectTo: terug } });
        if (error) throw error;
        if (!data.session) setStand('mail-nieuw');
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email: adres, password: wachtwoord });
        if (error) throw error;
      }
    } catch (x) {
      const m = (x as Error).message ?? '';
      setFout(/already registered|already exists/i.test(m) ? 'Dit e-mailadres heeft al een account. Log in met uw wachtwoord.'
        : /invalid login credentials/i.test(m) ? 'E-mailadres of wachtwoord klopt niet. Nog geen account? Kies "Account aanmaken".'
        : /email not confirmed/i.test(m) ? 'Uw e-mailadres is nog niet bevestigd. Klik eerst op de link in de mail die u kreeg.'
        : /signups? not allowed/i.test(m) ? 'Nieuwe accounts zijn op dit moment niet mogelijk. Neem contact op met uw dakdekker.'
        : foutInHetNederlands(x).replace(/\bje\b/g, 'u'));
    } finally { setBezig(false); }
  }

  if (stand === 'mail-nieuw' || stand === 'mail-vergeten') return <>
    <p>We hebben een mail gestuurd naar <strong>{adres}</strong>.</p>
    <p>{stand === 'mail-nieuw' ? 'Klik op de link in die mail om uw e-mailadres te bevestigen. Daarna kunt u hier inloggen.'
      : 'Klik op de link in die mail en kies een nieuw wachtwoord.'}</p>
    <p className="r360-klant__klein">Geen mail gezien? Kijk ook bij ongewenste mail (spam).</p>
    <button type="button" className="r360-klant__verstuur" onClick={() => { setStand('in'); setWachtwoord(''); }}>Naar inloggen</button>
  </>;

  return (
    <form onSubmit={verstuur} noValidate>
      {stand === 'nieuw' && <p className="r360-klant__klein">Gebruik het e-mailadres waarop u de uitnodiging van uw dakdekker kreeg.</p>}
      {stand === 'vergeten' && <p className="r360-klant__klein">U krijgt een mail met een link om een nieuw wachtwoord te kiezen.</p>}
      {stand === 'nieuw' && <>
        <label className="r360-klant__label" htmlFor="kp-naam">Uw naam</label>
        <input id="kp-naam" className="r360-klant__invoer" autoComplete="name" value={naam} onChange={e => setNaam(e.target.value)} />
      </>}
      <label className="r360-klant__label" htmlFor="kp-mail">E-mailadres</label>
      <input id="kp-mail" className="r360-klant__invoer" type="email" inputMode="email" autoComplete="username" autoCapitalize="off"
        value={email} onChange={e => setEmail(e.target.value)} />
      {stand !== 'vergeten' && <>
        <label className="r360-klant__label" htmlFor="kp-ww">{stand === 'nieuw' ? 'Kies een wachtwoord (minstens 8 tekens)' : 'Wachtwoord'}</label>
        <input id="kp-ww" className="r360-klant__invoer" type="password" autoComplete={stand === 'nieuw' ? 'new-password' : 'current-password'}
          value={wachtwoord} onChange={e => setWachtwoord(e.target.value)} />
      </>}
      {fout && <p className="r360-klant__fout" role="alert">{fout}</p>}
      <button type="submit" className="r360-klant__verstuur" disabled={bezig}>
        {bezig ? 'Even geduld…' : stand === 'nieuw' ? 'Account aanmaken' : stand === 'vergeten' ? 'Stuur mij een link' : 'Inloggen'}</button>
      <div className="r360-kp__wissel">
        {stand === 'in' && <button type="button" className="r360-klant__link" onClick={() => { setStand('vergeten'); setFout(null); }}>Wachtwoord vergeten?</button>}
        <button type="button" className="r360-klant__link" onClick={() => { setStand(stand === 'in' ? 'nieuw' : 'in'); setFout(null); }}>
          {stand === 'in' ? 'Nog geen account? Account aanmaken' : 'Ik heb al een account'}</button>
      </div>
    </form>
  );
}

function NieuwWachtwoord({ klaar }: { klaar: () => void }) {
  const [w1, setW1] = useState('');
  const [w2, setW2] = useState('');
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState<string | null>(null);
  async function bewaar(e: FormEvent) {
    e.preventDefault();
    if (w1.length < 8) { setFout('Kies een wachtwoord van minstens 8 tekens.'); return; }
    if (w1 !== w2) { setFout('De twee wachtwoorden zijn niet hetzelfde.'); return; }
    setBezig(true); setFout(null);
    const { error } = await supabase.auth.updateUser({ password: w1 });
    setBezig(false);
    if (error) setFout(/different from the old|same password/i.test(error.message) ? 'Kies een ander wachtwoord dan uw oude.' : foutInHetNederlands(error));
    else klaar();
  }
  return (
    <form onSubmit={bewaar}>
      <label className="r360-klant__label" htmlFor="kp-w1">Nieuw wachtwoord (minstens 8 tekens)</label>
      <input id="kp-w1" className="r360-klant__invoer" type="password" autoComplete="new-password" value={w1} onChange={e => setW1(e.target.value)} />
      <label className="r360-klant__label" htmlFor="kp-w2">Nog een keer hetzelfde wachtwoord</label>
      <input id="kp-w2" className="r360-klant__invoer" type="password" autoComplete="new-password" value={w2} onChange={e => setW2(e.target.value)} />
      {fout && <p className="r360-klant__fout" role="alert">{fout}</p>}
      <button type="submit" className="r360-klant__verstuur" disabled={bezig || !w1 || !w2}>{bezig ? 'Even geduld…' : 'Wachtwoord bewaren'}</button>
    </form>
  );
}

// ---------------- Ingelogd: mijn gebouwen ----------------
function Overzicht({ sessie }: { sessie: Session }) {
  const history = useHistory();
  const [toegang, setToegang] = useState<MijnToegang[] | null>(null);
  const [gekozen, setGekozen] = useState<string | null>(leesGekozenToegang());
  const [o, setO] = useState<KlantOverzicht | null>(null);
  const [fout, setFout] = useState<string | null>(null);
  const [zoek, setZoek] = useState('');
  const [alleenOpen, setAlleenOpen] = useState(false);

  useEffect(() => {
    haalMijnToegang().then(l => {
      setToegang(l);
      if (!l.some(a => a.id === gekozen)) setGekozen(l.length === 1 ? l[0].id : null);
    }).catch(x => { setFout((x as Error).message); setToegang([]); });
  }, [sessie.user.id]);

  useEffect(() => {
    if (!gekozen || !toegang?.some(a => a.id === gekozen)) { setO(null); return; }
    bewaarGekozenToegang(gekozen);
    haalKlantGebouwen(gekozen).then(r => {
      setO(r);
      bewaarIk({ naam: r.ik.naam ?? (sessie.user.user_metadata?.display_name as string | undefined) ?? null, email: r.ik.email, telefoon: r.ik.telefoon });
      document.title = `Mijn gebouwen · ${r.bedrijf}`;
    }).catch(x => setFout((x as Error).message));
  }, [gekozen, toegang]);

  const zichtbaar = useMemo(() => {
    const z = zoek.trim().toLowerCase();
    return (o?.gebouwen ?? []).filter(g => (!alleenOpen || g.open_werkbonnen + g.open_meldingen > 0)
      && (!z || [g.straat, g.postcode, g.plaats, g.naam, g.volledig].some(x => x?.toLowerCase().includes(z))));
  }, [o, zoek, alleenOpen]);

  const uitloggen = () => supabase.auth.signOut();
  const naam = o?.ik.naam ?? (sessie.user.user_metadata?.display_name as string | undefined) ?? null;
  const voet = <div className="r360-klant__voet">
    Ingelogd als {sessie.user.email}<br />
    {toegang && toegang.length > 1 && gekozen && <><button type="button" className="r360-klant__link" onClick={() => { setGekozen(null); setO(null); }}>Andere opdrachtgever kiezen</button> · </>}
    <button type="button" className="r360-klant__link" onClick={uitloggen}>Uitloggen</button>
  </div>;

  if (toegang === null || (gekozen && !o && !fout)) return <div className="r360-klant__midden"><IonSpinner name="crescent" /></div>;

  if (!toegang.length) return <>
    <header className="r360-klant__kop">
      <div className="r360-klant__bedrijf">Roof360</div>
      <h1>Welkom{naam ? `, ${naam.split(' ')[0]}` : ''}</h1>
    </header>
    <div className="r360-klant__body">
      <section className="r360-klant__kaart">
        <h2>Nog geen gebouwen</h2>
        {fout ? <p>{fout}</p> : <>
          <p>Er zijn nog geen gebouwen gekoppeld aan <strong>{sessie.user.email}</strong>.</p>
          <p className="r360-klant__klein">Heeft u een uitnodiging van uw dakdekker gekregen? Controleer dan of u met hetzelfde e-mailadres bent ingelogd. Anders kan uw dakdekker u toegang geven.</p>
        </>}
        <button type="button" className="r360-klant__verstuur" onClick={() => history.replace('/')}>Naar de startpagina van Roof360</button>
      </section>
      {voet}
    </div>
  </>;

  if (!gekozen || !o) return <>
    <header className="r360-klant__kop">
      <div className="r360-klant__bedrijf">Roof360</div>
      <h1>Welkom{naam ? `, ${naam.split(' ')[0]}` : ''}</h1>
      <p>U heeft toegang bij meer dan één opdrachtgever. Welke wilt u bekijken?</p>
    </header>
    <div className="r360-klant__body">
      {fout && <section className="r360-klant__kaart"><p className="r360-klant__fout">{fout}</p></section>}
      <section className="r360-klant__kaart">
        <div className="r360-klant__knoppen">
          {toegang.map(a => <button key={a.id} type="button" onClick={() => { setFout(null); setGekozen(a.id); }}>
            <strong>{a.opdrachtgever}</strong>
            <span>{a.aantal_gebouwen === 1 ? '1 gebouw' : `${a.aantal_gebouwen} gebouwen`} · via {a.bedrijf}</span>
          </button>)}
        </div>
      </section>
      {voet}
    </div>
  </>;

  const metOpen = o.gebouwen.filter(g => g.open_werkbonnen + g.open_meldingen > 0).length;
  const contracten = o.gebouwen.filter(g => g.contract).length;
  return <>
    <header className="r360-klant__kop r360-kp__kop">
      <div className="r360-klant__bedrijf">{o.bedrijf}</div>
      <h1>Welkom{naam ? `, ${naam.split(' ')[0]}` : ''}</h1>
      <p>De gebouwen van {o.opdrachtgever}</p>
    </header>
    <div className="r360-klant__body r360-kp__body">
      <div className="r360-kp__tellers">
        <div><strong>{o.gebouwen.length}</strong><span>{o.gebouwen.length === 1 ? 'gebouw' : 'gebouwen'}</span></div>
        <div className={metOpen ? 'is-open' : ''}><strong>{metOpen}</strong><span>met werk dat loopt</span></div>
        <div><strong>{contracten}</strong><span>met onderhoudscontract</span></div>
      </div>

      {o.gebouwen.length > 4 && <div className="r360-kp__filter">
        <input className="r360-klant__invoer" type="search" placeholder="Zoek op adres, postcode of plaats" value={zoek} onChange={e => setZoek(e.target.value)} aria-label="Zoek een gebouw" />
        <label className="r360-kp__vink"><input type="checkbox" checked={alleenOpen} onChange={e => setAlleenOpen(e.target.checked)} /> Alleen met werk dat loopt</label>
      </div>}

      {o.gebouwen.length === 0 ? <section className="r360-klant__kaart"><p>Er zijn op dit moment geen gebouwen aan u gekoppeld. Neem contact op met {o.bedrijf} als dit niet klopt.</p></section>
        : zichtbaar.length === 0 ? <section className="r360-klant__kaart"><p>Geen gebouwen gevonden.</p></section>
        : <ul className="r360-kp__lijst">
          {zichtbaar.map(g => <li key={g.id}><GebouwKaart g={g} open={() => history.push(`/klant/mijn/${g.code}`)} /></li>)}
        </ul>}

      <p className="r360-klant__klein r360-kp__tip">Open een gebouw om de daktekening, de historie en foto's te zien, of om een lekkage of klus te melden.</p>
      {voet}
    </div>
  </>;
}

function GebouwKaart({ g, open }: { g: KlantGebouw; open: () => void }) {
  const titel = g.naam || g.straat || g.volledig || 'Gebouw';
  const onder = [g.naam ? g.straat : null, [g.postcode, g.plaats].filter(Boolean).join(' ')].filter(Boolean).join(', ');
  return (
    <button type="button" className="r360-kp__gebouw" onClick={open}>
      <span className="r360-kp__titel">{titel}</span>
      {onder && <span className="r360-kp__adres">{onder}</span>}
      <span className="r360-kp__labels">
        {g.open_werkbonnen > 0 && <span className="r360-kp__label is-bezig">{g.open_werkbonnen === 1 ? '1 klus loopt' : `${g.open_werkbonnen} klussen lopen`}</span>}
        {g.open_meldingen > 0 && <span className="r360-kp__label is-melding">{g.open_meldingen === 1 ? 'Melding ontvangen' : `${g.open_meldingen} meldingen ontvangen`}</span>}
        {g.contract && <span className="r360-kp__label is-contract">Onderhoudscontract</span>}
        {(g.rollen ?? []).map(r => <span key={r} className="r360-kp__label">{rolVoorKlant[r] ?? r}</span>)}
      </span>
      <span className="r360-kp__laatst">{g.laatste_werk ? `Laatste werk: ${maand(g.laatste_werk)}` : 'Nog geen werk uitgevoerd'}</span>
      <span className="r360-kp__pijl" aria-hidden>›</span>
    </button>
  );
}
