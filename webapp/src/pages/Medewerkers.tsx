// Medewerkers (alleen eigenaar of beheerder): wie er bij het bedrijf hoort, monteurs uitnodigen,
// rol wijzigen en toegang stoppen of weer aanzetten.
import {
  IonBackButton, IonButton, IonButtons, IonContent, IonHeader, IonInput, IonItem, IonLabel, IonList, IonNote,
  IonPage, IonSelect, IonSelectOption, IonSpinner, IonText, IonTitle, IonToolbar,
} from '@ionic/react';
import { useEffect, useState } from 'react';
import { useBedrijf } from '../useBedrijf';
import { useBreed } from '../useBreed';
import {
  haalLeden, haalUitnodigingen, kiesbareRollen, lidWijzigen, rolNamen, uitnodigen, uitnodigingIntrekken,
  mailTekst, uitnodigingTekst, type Lid, type Rol, type Uitnodiging,
} from '../medewerkers';
import { Melding, NietIngelogd } from './Gebouwen';
import './Account.css';
import './Gebouwen.css';
import './Werkbon.css';

const datum = (iso: string) => new Date(iso).toLocaleDateString('nl-NL', { day: 'numeric', month: 'short' });

export default function Medewerkers() {
  const { sessie, laden, fout: bedrijfFout, bedrijf } = useBedrijf();
  const t = bedrijf?.tenant_id;
  const beheerder = !!bedrijf && ['owner', 'admin'].includes(bedrijf.role);
  const eigenaar = bedrijf?.role === 'owner';
  const [leden, setLeden] = useState<Lid[] | null>(null);
  const [open, setOpen] = useState<Uitnodiging[]>([]);
  const [email, setEmail] = useState('');
  const [rol, setRol] = useState<Rol>('worker');
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState<string | null>(null);
  const [melding, setMelding] = useState<string | null>(null);
  const [laatste, setLaatste] = useState<string | null>(null);

  async function laad() {
    if (!t) return;
    try { const [l, u] = await Promise.all([haalLeden(t), haalUitnodigingen(t)]); setLeden(l); setOpen(u); }
    catch (x) { setFout((x as Error).message); setLeden(l => l ?? []); }
  }
  useEffect(() => { if (t && beheerder) laad(); }, [t, beheerder]);

  async function doe(actie: () => Promise<void>, ok: string) {
    setBezig(true); setFout(null); setMelding(null);
    try { await actie(); setMelding(ok); await laad(); }
    catch (x) { setFout((x as Error).message); }
    finally { setBezig(false); }
  }

  const geldigEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
  const nodigUit = () => doe(async () => {
    await uitnodigen(t!, email, rol); setLaatste(email.trim().toLowerCase()); setEmail('');
  }, `Uitnodiging klaargezet voor ${email.trim().toLowerCase()}.`);

  const breed = useBreed();
  const initialen = (n: string) => n.split(/[\s@.]+/).filter(Boolean).slice(0, 2).map(w => w[0]!.toUpperCase()).join('');
  const tekst = uitnodigingTekst(bedrijf?.tenant_name ?? 'ons bedrijf');

  return (
    <IonPage>
      <IonHeader translucent>
        <IonToolbar>
          <IonButtons slot="start"><IonBackButton defaultHref="/" text="Start" /></IonButtons>
          <IonTitle>Medewerkers</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent fullscreen className="r360-form">
        <div className={`r360-form__body${breed ? ' r360-form__body--raster' : ''}`}>
          {laden ? <div className="r360-midden"><IonSpinner name="crescent" /></div>
            : !sessie ? <NietIngelogd />
            : bedrijfFout ? <Melding tekst={bedrijfFout} />
            : !bedrijf ? <Melding tekst="Je bent nog niet actief bij een bedrijf." />
            : !beheerder ? <Melding tekst="Alleen de eigenaar of beheerder van je bedrijf kan medewerkers toevoegen en beheren." />
            : leden === null ? <div className="r360-midden"><IonSpinner name="crescent" /></div>
            : breed ? <>
              {fout && <p className="r360-mwk__bericht is-fout">{fout}</p>}
              {melding && <p className="r360-mwk__bericht">{melding}</p>}
              <div className="r360-mwk">
                <div>
                  <div className="r360-section">Medewerkers ({leden.filter(l => l.status === 'active').length})</div>
                  <div className="r360-mwk__raster">
                    {leden.filter(l => l.status !== 'revoked').map(l => {
                      const ik = l.user_id === sessie.user.id;
                      const naam = l.naam || l.email || 'Medewerker';
                      const magRaken = !ik && (eigenaar || l.role !== 'owner');
                      const actief = l.status === 'active';
                      return <div key={l.id} className={`r360-mwk__kaart${actief ? '' : ' is-gestopt'}`}>
                        <span className="r360-mwk__avatar">{initialen(naam)}</span>
                        <span className="r360-mwk__tekst">
                          <span className="r360-mwk__naam">{naam}{ik ? ' (jij)' : ''}</span>
                          {l.naam && l.email && <span className="r360-mwk__sub">{l.email}</span>}
                          <span className="r360-mwk__onder">
                            {magRaken ? <IonSelect aria-label="Rol" interface="popover" value={l.role} disabled={bezig} className="r360-mwk__rol"
                              onIonChange={e => e.detail.value !== l.role && doe(() => lidWijzigen(l.id, { rol: e.detail.value }), `${naam} is nu ${rolNamen[e.detail.value as Rol].toLowerCase()}.`)}>
                              {[...new Set([l.role, ...kiesbareRollen(eigenaar)])].map(r => <IonSelectOption key={r} value={r}>{rolNamen[r]}</IonSelectOption>)}
                            </IonSelect> : <span className="r360-mwk__label">{rolNamen[l.role] ?? l.role}</span>}
                            {!actief && <span className="r360-mwk__label is-gestopt">Toegang gestopt</span>}
                            {magRaken && <button type="button" className={`r360-mwk__actie${actief ? ' is-stop' : ''}`} disabled={bezig}
                              onClick={() => doe(() => lidWijzigen(l.id, { status: actief ? 'suspended' : 'active' }),
                                actief ? `${naam} kan niet meer inloggen bij dit bedrijf.` : `${naam} heeft weer toegang.`)}>
                              {actief ? 'Toegang stoppen' : 'Weer aanzetten'}</button>}
                          </span>
                        </span>
                      </div>;
                    })}
                    {open.map(u => <div key={u.id} className="r360-mwk__kaart is-uitgenodigd">
                      <span className="r360-mwk__avatar">✉</span>
                      <span className="r360-mwk__tekst">
                        <span className="r360-mwk__naam">{u.email}</span>
                        <span className="r360-mwk__sub">Uitgenodigd als {(rolNamen[u.role] ?? u.role).toLowerCase()} · geldig tot {datum(u.expires_at)}</span>
                        <span className="r360-mwk__onder">
                          <a className="r360-mwk__actie" href={`mailto:${u.email}?subject=${encodeURIComponent(`Uitnodiging Roof360 van ${bedrijf?.tenant_name ?? 'ons bedrijf'}`)}&body=${encodeURIComponent(mailTekst(bedrijf?.tenant_name ?? 'ons bedrijf', u.email))}`}>Uitleg mailen</a>
                          <button type="button" className="r360-mwk__actie is-stop" disabled={bezig}
                            onClick={() => doe(() => uitnodigingIntrekken(u.id), `Uitnodiging voor ${u.email} ingetrokken.`)}>Intrekken</button>
                        </span>
                      </span>
                    </div>)}
                  </div>
                  <p className="r360-uitleg">Toegang stoppen haalt niets weg: werkbonnen en uren van deze medewerker blijven bewaard.</p>
                </div>
                <div className="r360-mwk__nieuw">
                  <h2>Medewerker uitnodigen</h2>
                  <IonList inset className="r360-mw-nieuw">
                    <IonItem>
                      <IonInput label="E-mailadres" labelPlacement="stacked" type="email" inputmode="email" autocapitalize="off"
                        placeholder="monteur@voorbeeld.nl" value={email} onIonInput={e => setEmail(String(e.detail.value ?? ''))} />
                    </IonItem>
                    <IonItem>
                      <IonSelect label="Rol" value={rol} interface="popover" onIonChange={e => setRol(e.detail.value)}>
                        {kiesbareRollen(eigenaar).map(r => <IonSelectOption key={r} value={r}>{rolNamen[r]}</IonSelectOption>)}
                      </IonSelect>
                    </IonItem>
                  </IonList>
                  <IonButton expand="block" disabled={!geldigEmail || bezig} onClick={nodigUit}>
                    {bezig ? <IonSpinner name="crescent" /> : 'Uitnodigen'}
                  </IonButton>
                  {laatste && <>
                    <IonButton expand="block" fill="outline"
                      href={`mailto:${laatste}?subject=${encodeURIComponent(`Uitnodiging Roof360 van ${bedrijf?.tenant_name ?? 'ons bedrijf'}`)}&body=${encodeURIComponent(mailTekst(bedrijf?.tenant_name ?? 'ons bedrijf', laatste))}`}>
                      Stuur uitleg per mail
                    </IonButton>
                    <IonButton expand="block" fill="outline" href={`https://wa.me/?text=${encodeURIComponent(tekst)}`} target="_blank">
                      Stuur uitleg via WhatsApp
                    </IonButton>
                  </>}
                  <p className="r360-small">Stuur daarna de uitleg met de knop die verschijnt. De medewerker maakt een account aan met precies dit e-mailadres en accepteert de uitnodiging. Die blijft 14 dagen geldig.</p>
                </div>
              </div>
            </>
            : <>
              {fout && <IonList inset><IonItem><IonText color="danger" className="r360-small ion-text-wrap">{fout}</IonText></IonItem></IonList>}
              {melding && <IonList inset><IonItem><IonText color="success" className="r360-small ion-text-wrap">{melding}</IonText></IonItem></IonList>}

              <div className="r360-section">Medewerker toevoegen</div>
              <IonList inset className="r360-mw-nieuw">
                <IonItem>
                  <IonInput label="E-mailadres" labelPlacement="stacked" type="email" inputmode="email" autocapitalize="off"
                    placeholder="monteur@voorbeeld.nl" value={email} onIonInput={e => setEmail(String(e.detail.value ?? ''))} />
                </IonItem>
                <IonItem>
                  <IonSelect label="Rol" value={rol} interface="popover" onIonChange={e => setRol(e.detail.value)}>
                    {kiesbareRollen(eigenaar).map(r => <IonSelectOption key={r} value={r}>{rolNamen[r]}</IonSelectOption>)}
                  </IonSelect>
                </IonItem>
              </IonList>
              <div className="r360-form__actions">
                <IonButton expand="block" disabled={!geldigEmail || bezig} onClick={nodigUit}>
                  {bezig ? <IonSpinner name="crescent" /> : 'Uitnodigen'}
                </IonButton>
              </div>
              {laatste && (
                <div className="r360-form__actions">
                  <IonButton expand="block" fill="outline"
                    href={`mailto:${laatste}?subject=${encodeURIComponent(`Uitnodiging Roof360 van ${bedrijf?.tenant_name ?? 'ons bedrijf'}`)}&body=${encodeURIComponent(mailTekst(bedrijf?.tenant_name ?? 'ons bedrijf', laatste))}`}>
                    Stuur uitleg per mail
                  </IonButton>
                  <IonButton expand="block" fill="outline" href={`https://wa.me/?text=${encodeURIComponent(tekst)}`} target="_blank">
                    Stuur uitleg via WhatsApp
                  </IonButton>
                </div>
              )}
              <p className="r360-uitleg">
                Roof360 verstuurt zelf nog geen mail. Stuur de medewerker de uitleg met een van de knoppen hierboven (de mail gaat
                vanuit je eigen mailprogramma). Hij maakt dan onder Account een account aan met precies dit e-mailadres, bevestigt
                de mail en accepteert de uitnodiging. Een uitnodiging blijft 14 dagen geldig.
              </p>

              {open.length > 0 && <>
                <div className="r360-section">Uitgenodigd, nog niet geaccepteerd</div>
                <IonList inset>
                  {open.map(u => (
                    <IonItem key={u.id}>
                      <IonLabel className="ion-text-wrap">
                        <h3 className="r360-row-title">{u.email}</h3>
                        <p>{rolNamen[u.role] ?? u.role} · geldig tot {datum(u.expires_at)}</p>
                      </IonLabel>
                      <IonButton slot="end" fill="clear"
                        href={`mailto:${u.email}?subject=${encodeURIComponent(`Uitnodiging Roof360 van ${bedrijf?.tenant_name ?? 'ons bedrijf'}`)}&body=${encodeURIComponent(mailTekst(bedrijf?.tenant_name ?? 'ons bedrijf', u.email))}`}>Mail</IonButton>
                      <IonButton slot="end" fill="clear" color="danger" disabled={bezig}
                        onClick={() => doe(() => uitnodigingIntrekken(u.id), `Uitnodiging voor ${u.email} ingetrokken.`)}>Intrekken</IonButton>
                    </IonItem>
                  ))}
                </IonList>
              </>}

              <div className="r360-section">Medewerkers ({leden.filter(l => l.status === 'active').length})</div>
              <IonList inset>
                {leden.filter(l => l.status !== 'revoked').map(l => {
                  const ik = l.user_id === sessie.user.id;
                  const naam = l.naam || l.email || 'Medewerker';
                  const magRaken = !ik && (eigenaar || l.role !== 'owner');
                  return (
                    <IonItem key={l.id} className="r360-mw-lid">
                      <IonLabel className="ion-text-wrap">
                        <h3 className="r360-row-title">{naam}{ik ? ' (jij)' : ''}</h3>
                        {l.naam && l.email && <p>{l.email}</p>}
                        {l.status === 'suspended' && <p><IonText color="danger">Toegang gestopt</IonText></p>}
                      </IonLabel>
                      {magRaken ? (
                        <IonSelect slot="end" aria-label="Rol" interface="popover" value={l.role} disabled={bezig}
                          onIonChange={e => e.detail.value !== l.role && doe(() => lidWijzigen(l.id, { rol: e.detail.value }), `${naam} is nu ${rolNamen[e.detail.value as Rol].toLowerCase()}.`)}>
                          {[...new Set([l.role, ...kiesbareRollen(eigenaar)])].map(r => <IonSelectOption key={r} value={r}>{rolNamen[r]}</IonSelectOption>)}
                        </IonSelect>
                      ) : <IonNote slot="end">{rolNamen[l.role] ?? l.role}</IonNote>}
                    </IonItem>
                  );
                })}
              </IonList>

              {leden.some(l => l.user_id !== sessie.user.id && l.status !== 'revoked' && (eigenaar || l.role !== 'owner')) && <>
                <div className="r360-section">Toegang stoppen of weer aanzetten</div>
                <IonList inset>
                  {leden.filter(l => l.user_id !== sessie.user.id && l.status !== 'revoked' && (eigenaar || l.role !== 'owner')).map(l => {
                    const naam = l.naam || l.email || 'Medewerker';
                    const actief = l.status === 'active';
                    return (
                      <IonItem key={l.id}>
                        <IonLabel className="ion-text-wrap">{naam}</IonLabel>
                        <IonButton slot="end" fill="clear" color={actief ? 'danger' : 'primary'} disabled={bezig}
                          onClick={() => doe(() => lidWijzigen(l.id, { status: actief ? 'suspended' : 'active' }),
                            actief ? `${naam} kan niet meer inloggen bij dit bedrijf.` : `${naam} heeft weer toegang.`)}>
                          {actief ? 'Stoppen' : 'Weer aanzetten'}
                        </IonButton>
                      </IonItem>
                    );
                  })}
                </IonList>
                <p className="r360-uitleg">Stoppen haalt niets weg: werkbonnen en uren van deze medewerker blijven bewaard.</p>
              </>}
            </>}
        </div>
      </IonContent>
    </IonPage>
  );
}
