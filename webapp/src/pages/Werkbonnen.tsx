// Service: alle werkbonnen van je bedrijf, nieuwste eerst.
import {
  IonBackButton, IonButton, IonButtons, IonContent, IonHeader, IonIcon, IonItem, IonLabel, IonList,
  IonNote, IonPage, IonSearchbar, IonSpinner, IonTitle, IonToolbar, useIonViewWillEnter,
} from '@ionic/react';
import { add } from 'ionicons/icons';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { gebouwTitel, haalGebouwen, type GebouwLink } from '../gegevens';
import { haalWerkbonnen, statusNamen, type Werkbon } from '../werkbon';
import { useBedrijf } from '../useBedrijf';
import { Melding, NietIngelogd } from './Gebouwen';
import { datumKort } from './Projecten';
import { t } from '../taal';
import './Account.css';
import './Gebouwen.css';
import './Werkbon.css';

export default function Werkbonnen() {
  const { sessie, laden, fout: bedrijfFout, bedrijf } = useBedrijf();
  const [bonnen, setBonnen] = useState<Werkbon[] | null>(null);
  const [gebouwen, setGebouwen] = useState<Record<string, GebouwLink>>({});
  const [fout, setFout] = useState<string | null>(null);
  const [zoek, setZoek] = useState('');

  const ophalen = useCallback(() => {
    if (!bedrijf) return;
    setFout(null);
    haalWerkbonnen(bedrijf.tenant_id).then(setBonnen).catch(e => setFout(e.message));
    haalGebouwen(bedrijf.tenant_id).then(l => setGebouwen(Object.fromEntries(l.filter(g => g.building).map(g => [g.building!.id, g])))).catch(() => {});
  }, [bedrijf?.tenant_id]);
  useEffect(ophalen, [ophalen]);
  useIonViewWillEnter(ophalen, [ophalen]);

  const adres = (id: string) => (gebouwen[id] ? gebouwTitel(gebouwen[id]) : '');
  const zichtbaar = useMemo(() => {
    const z = zoek.trim().toLowerCase();
    return (bonnen ?? []).filter(b => !z || [b.number, b.title, adres(b.building_id)].some(x => x?.toLowerCase().includes(z)));
  }, [bonnen, zoek, gebouwen]);

  return (
    <IonPage>
      <IonHeader translucent>
        <IonToolbar>
          <IonButtons slot="start"><IonBackButton defaultHref="/" text={t('common.start')} /></IonButtons>
          <IonTitle>Werkbonnen</IonTitle>
          {bedrijf && <IonButtons slot="end">
            <IonButton routerLink="/werkbonnen/nieuw" aria-label="Nieuwe werkbon"><IonIcon icon={add} /></IonButton>
          </IonButtons>}
        </IonToolbar>
        {bonnen && bonnen.length > 0 && <IonToolbar>
          <IonSearchbar placeholder="Zoek op nummer, titel of adres" value={zoek} onIonInput={e => setZoek(String(e.detail.value ?? ''))} />
        </IonToolbar>}
      </IonHeader>
      <IonContent fullscreen className="r360-form">
        <div className="r360-form__body">
          {laden ? <div className="r360-midden"><IonSpinner name="crescent" /></div>
            : !sessie ? <NietIngelogd />
            : bedrijfFout ? <Melding tekst={bedrijfFout} />
            : !bedrijf ? <Melding tekst={t('company.noActiveMembership')} />
            : fout ? <Melding tekst={fout} />
            : bonnen === null ? <div className="r360-midden"><IonSpinner name="crescent" /></div>
            : <>
              <div className="r360-section">{bonnen.length === 1 ? '1 werkbon' : `${bonnen.length} werkbonnen`}</div>
              {bonnen.length === 0 ? <Melding tekst="Nog geen werkbonnen. Maak de eerste met de knop hieronder." />
                : zichtbaar.length === 0 ? <Melding tekst="Geen werkbon gevonden." />
                : <IonList inset>
                  {zichtbaar.map(b => (
                    <IonItem key={b.id} button detail routerLink={`/werkbonnen/${b.id}`}>
                      <IonLabel>
                        <h2 className="r360-row-title">{b.title}</h2>
                        <p>{b.number} · {adres(b.building_id)}</p>
                        <p><span className={`r360-wb-status is-${b.status}`}>{statusNamen[b.status]}</span></p>
                      </IonLabel>
                      <IonNote slot="end">{datumKort(b.created_at)}</IonNote>
                    </IonItem>
                  ))}
                </IonList>}
              <div className="r360-form__actions">
                <IonButton expand="block" routerLink="/werkbonnen/nieuw">Nieuwe werkbon</IonButton>
              </div>
            </>}
        </div>
      </IonContent>
    </IonPage>
  );
}
