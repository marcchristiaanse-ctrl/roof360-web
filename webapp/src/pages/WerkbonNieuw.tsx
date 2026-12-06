// Nieuwe werkbon: gebouw kiezen, wat is er aan de hand (de melding), hoe dringend.
// De database maakt eerst de melding (M-2026-0001) en dan de werkbon (WB-2026-0001).
import {
  IonBackButton, IonButton, IonButtons, IonContent, IonHeader, IonInput, IonItem, IonLabel, IonList,
  IonPage, IonSearchbar, IonSegment, IonSelect, IonSelectOption, IonSegmentButton, IonSpinner, IonText, IonTextarea, IonTitle, IonToolbar,
} from '@ionic/react';
import { useEffect, useMemo, useState } from 'react';
import { useHistory, useLocation } from 'react-router-dom';
import { zetAanvraagStatus } from '../klantpagina';
import { gebouwTitel, haalGebouwen, type GebouwLink } from '../gegevens';
import { haalOpdrachtgever, standaardBetaler } from '../opdrachtgevers';
import { haalMedewerkers, magToewijzen, nieuweWerkbon, urgentieNamen, werkbonToewijzen, type Medewerker, type Melding as MeldingT } from '../werkbon';
import { useBedrijf } from '../useBedrijf';
import { Melding, NietIngelogd } from './Gebouwen';
import './Account.css';
import './Gebouwen.css';
import './Werkbon.css';

export default function WerkbonNieuw() {
  const { sessie, laden, fout: bedrijfFout, bedrijf } = useBedrijf();
  const history = useHistory();
  const zoekParams = new URLSearchParams(useLocation().search);
  const vooraf = zoekParams.get('gebouw');
  // Vanuit een aanvraag via de klantpagina: alles alvast ingevuld.
  const aanvraag = zoekParams.get('aanvraag');
  // Vanaf het scherm van een opdrachtgever: die staat er meteen op.
  const opdrachtgeverId = zoekParams.get('opdrachtgever');
  // Vanuit een aanvraag waarbij de klant de lekplek aanwees.
  const lekX = Number(zoekParams.get('lek_x')), lekY = Number(zoekParams.get('lek_y'));
  const lekplek = zoekParams.get('lek_x') && Number.isFinite(lekX) && Number.isFinite(lekY)
    ? { x: lekX, y: lekY, dak: zoekParams.get('dak') || null } : null;
  const [opdrachtgever, setOpdrachtgever] = useState<string | null>(null);
  // Geen opdrachtgever meegegeven: de vaste betaler van het gekozen gebouw (migratie 0035).
  const [betaler, setBetaler] = useState<{ id: string; naam: string } | null>(null);
  const [gebouwen, setGebouwen] = useState<GebouwLink[] | null>(null);
  const [gebouw, setGebouw] = useState<string | null>(vooraf);
  const [zoek, setZoek] = useState('');
  const [titel, setTitel] = useState(zoekParams.get('titel') ?? '');
  const [omschrijving, setOmschrijving] = useState(zoekParams.get('omschrijving') ?? '');
  const [urgentie, setUrgentie] = useState<MeldingT['urgency']>('normal');
  const [contact, setContact] = useState(zoekParams.get('contact') ?? '');
  const [telefoon, setTelefoon] = useState(zoekParams.get('telefoon') ?? '');
  const [mensen, setMensen] = useState<Medewerker[]>([]);
  const [monteur, setMonteur] = useState('');
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState<string | null>(null);

  useEffect(() => {
    if (bedrijf) haalGebouwen(bedrijf.tenant_id).then(setGebouwen).catch(e => setFout(e.message));
    if (bedrijf && opdrachtgeverId) haalOpdrachtgever(bedrijf.tenant_id, opdrachtgeverId).then(o => setOpdrachtgever(o?.company_name ?? null)).catch(() => {});
    if (bedrijf && magToewijzen(bedrijf.role)) haalMedewerkers(bedrijf.tenant_id).then(setMensen).catch(() => setMensen([]));
  }, [bedrijf?.tenant_id]);

  useEffect(() => {
    setBetaler(null);
    if (!bedrijf || !gebouw || opdrachtgeverId) return;
    let actief = true;
    standaardBetaler(bedrijf.tenant_id, gebouw)
      .then(id => id ? haalOpdrachtgever(bedrijf.tenant_id, id).then(o => { if (actief && o) setBetaler({ id, naam: o.company_name }); }) : undefined)
      .catch(() => {});
    return () => { actief = false; };
  }, [bedrijf?.tenant_id, gebouw, opdrachtgeverId]);

  const gekozen = gebouwen?.find(g => g.building?.id === gebouw);
  const lijst = useMemo(() => {
    const z = zoek.trim().toLowerCase();
    return (gebouwen ?? []).filter(g => g.building && (!z || gebouwTitel(g).toLowerCase().includes(z))).slice(0, 30);
  }, [gebouwen, zoek]);

  async function maak() {
    if (!bedrijf || !gebouw || !titel.trim()) return;
    setBezig(true); setFout(null);
    try {
      const w = await nieuweWerkbon(bedrijf.tenant_id, {
        gebouwId: gebouw, titel, omschrijving, urgentie, contactNaam: contact, contactTelefoon: telefoon, opdrachtgeverId: opdrachtgeverId ?? betaler?.id ?? null, lekplek, aanvraagId: aanvraag,
      });
      // Monteur kiezen mag mislukken: de werkbon staat er dan al, toewijzen kan ook in de bon zelf.
      if (monteur) await werkbonToewijzen(bedrijf.tenant_id, w.id, monteur).catch(() => {});
      if (aanvraag) await zetAanvraagStatus(bedrijf.tenant_id, aanvraag, 'processed').catch(() => {});
      history.replace(`/werkbonnen/${w.id}`);
    } catch (x) { setFout((x as Error).message); }
    finally { setBezig(false); }
  }

  return (
    <IonPage>
      <IonHeader translucent>
        <IonToolbar>
          <IonButtons slot="start"><IonBackButton defaultHref="/werkbonnen" text="Werkbonnen" /></IonButtons>
          <IonTitle>Nieuwe werkbon</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent fullscreen className="r360-form">
        <div className="r360-form__body">
          {laden ? <div className="r360-midden"><IonSpinner name="crescent" /></div>
            : !sessie ? <NietIngelogd />
            : bedrijfFout ? <Melding tekst={bedrijfFout} />
            : !bedrijf ? <Melding tekst="Je bent nog niet actief bij een bedrijf." />
            : <>
              {opdrachtgeverId && <p className="r360-uitleg">Opdrachtgever: <strong>{opdrachtgever ?? '…'}</strong></p>}
              <div className="r360-section">Gebouw</div>
              {gekozen ? (
                <IonList inset>
                  <IonItem>
                    <IonLabel><h2 className="r360-row-title">{gebouwTitel(gekozen)}</h2></IonLabel>
                    <IonButton slot="end" fill="clear" onClick={() => setGebouw(null)}>Wijzig</IonButton>
                  </IonItem>
                  {betaler && <IonItem lines="none"><IonLabel className="ion-text-wrap r360-small">
                    Opdrachtgever: <strong>{betaler.naam}</strong> (betaalt standaard voor dit gebouw; aan te passen op de werkbon)</IonLabel></IonItem>}
                </IonList>
              ) : gebouwen === null ? <div className="r360-midden"><IonSpinner name="crescent" /></div>
                : gebouwen.length === 0 ? <Melding tekst="Je bedrijf heeft nog geen gebouwen. Voeg eerst een gebouw toe bij Opname > Gebouwen." />
                : <>
                  <IonSearchbar placeholder="Zoek op adres of naam" value={zoek} onIonInput={e => setZoek(String(e.detail.value ?? ''))} />
                  <IonList inset>
                    {lijst.map(g => (
                      <IonItem key={g.id} button detail={false} onClick={() => setGebouw(g.building!.id)}>
                        <IonLabel>{gebouwTitel(g)}</IonLabel>
                      </IonItem>
                    ))}
                    {lijst.length === 0 && <IonItem><IonLabel className="r360-small">Geen gebouw gevonden.</IonLabel></IonItem>}
                  </IonList>
                </>}

              <div className="r360-section">Melding</div>
              <IonList inset>
                <IonItem>
                  <IonInput label="Titel" labelPlacement="stacked" placeholder="Bijvoorbeeld: Lekkage boven keuken"
                    value={titel} onIonInput={e => setTitel(String(e.detail.value ?? ''))} maxlength={200} />
                </IonItem>
                <IonItem>
                  <IonTextarea label="Wat is er aan de hand?" labelPlacement="stacked" autoGrow rows={3}
                    value={omschrijving} onIonInput={e => setOmschrijving(String(e.detail.value ?? ''))} />
                </IonItem>
                <IonItem lines="none"><IonLabel className="r360-small">Hoe dringend?</IonLabel></IonItem>
                <IonItem>
                  <IonSegment value={urgentie} onIonChange={e => setUrgentie(e.detail.value as MeldingT['urgency'])}>
                    {(['normal', 'within_24h', 'emergency'] as const).map(u => (
                      <IonSegmentButton key={u} value={u}><IonLabel>{urgentieNamen[u]}</IonLabel></IonSegmentButton>
                    ))}
                  </IonSegment>
                </IonItem>
              </IonList>

              <div className="r360-section">Contact op locatie (niet verplicht)</div>
              <IonList inset>
                <IonItem><IonInput label="Naam" labelPlacement="stacked" value={contact} onIonInput={e => setContact(String(e.detail.value ?? ''))} /></IonItem>
                <IonItem><IonInput label="Telefoon" labelPlacement="stacked" type="tel" value={telefoon} onIonInput={e => setTelefoon(String(e.detail.value ?? ''))} /></IonItem>
              </IonList>

              {mensen.length > 0 && <>
                <div className="r360-section">Monteur (niet verplicht)</div>
                <IonList inset>
                  <IonItem>
                    <IonSelect label="Toewijzen aan" interface="action-sheet" value={monteur} placeholder="Later kiezen"
                      onIonChange={e => setMonteur(String(e.detail.value ?? ''))}>
                      <IonSelectOption value="">Later kiezen</IonSelectOption>
                      {mensen.map(m => <IonSelectOption key={m.user_id} value={m.user_id}>{m.name}{m.user_id === sessie.user.id ? ' (jij)' : ''}</IonSelectOption>)}
                    </IonSelect>
                  </IonItem>
                </IonList>
                <p className="r360-uitleg">De monteur ziet de werkbon onder "Voor mij" en kan accepteren of weigeren.</p>
              </>}

              {fout && <IonList inset><IonItem><IonText color="danger" className="r360-small ion-text-wrap">{fout}</IonText></IonItem></IonList>}
              <div className="r360-form__actions">
                <IonButton expand="block" disabled={bezig || !gebouw || !titel.trim()} onClick={maak}>
                  {bezig ? <IonSpinner name="crescent" /> : 'Werkbon maken'}
                </IonButton>
              </div>
            </>}
        </div>
      </IonContent>
    </IonPage>
  );
}
