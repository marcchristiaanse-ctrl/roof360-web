// Service: alle werkbonnen van je bedrijf, nieuwste eerst.
import {
  IonBackButton, IonButton, IonButtons, IonContent, IonHeader, IonIcon, IonItem, IonLabel, IonList,
  IonNote, IonPage, IonSearchbar, IonSegment, IonSegmentButton, IonSpinner, IonTitle, IonToolbar, useIonViewWillEnter,
} from '@ionic/react';
import { add } from 'ionicons/icons';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { gebouwTitel, haalGebouwen, type GebouwLink } from '../gegevens';
import { haalMedewerkers, haalWerkbonnen, statusNamen, toewijzingNamen, type Werkbon } from '../werkbon';
import { useBedrijf } from '../useBedrijf';
import { Melding, NietIngelogd } from './Gebouwen';
import { Meldingen } from './Meldingen';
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
  const [namen, setNamen] = useState<Record<string, string>>({});
  const [filter, setFilter] = useState<'alle' | 'mij'>('alle');
  const mij = sessie ? sessie.user.id : null;
  // Monteurs krijgen van de database alleen hun eigen bonnen (migratie 0018).
  const monteur = !!bedrijf && ['worker', 'service'].includes(bedrijf.role);

  const ophalen = useCallback(() => {
    if (!bedrijf) return;
    setFout(null);
    haalWerkbonnen(bedrijf.tenant_id).then(setBonnen).catch(e => setFout(e.message));
    haalMedewerkers(bedrijf.tenant_id).then(l => setNamen(Object.fromEntries(l.map(m => [m.user_id, m.name])))).catch(() => {});
    haalGebouwen(bedrijf.tenant_id).then(l => setGebouwen(Object.fromEntries(l.filter(g => g.building).map(g => [g.building!.id, g])))).catch(() => {});
  }, [bedrijf?.tenant_id]);
  useEffect(ophalen, [ophalen]);
  useIonViewWillEnter(ophalen, [ophalen]);

  const adres = (id: string) => (gebouwen[id] ? gebouwTitel(gebouwen[id]) : '');
  const zichtbaar = useMemo(() => {
    const z = zoek.trim().toLowerCase();
    return (bonnen ?? []).filter(b => filter === 'alle' || b.assigned_user_id === mij).filter(b => !z || [b.number, b.title, adres(b.building_id)].some(x => x?.toLowerCase().includes(z)));
  }, [bonnen, zoek, gebouwen, filter, mij]);
  const voorMij = (bonnen ?? []).filter(b => b.assigned_user_id === mij && b.assignment_status === 'pending').length;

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
              {monteur && <p className="r360-uitleg">Je ziet alleen de werkbonnen die op jouw naam staan.</p>}
              {monteur && <Meldingen alleenAlsUit />}
              {!monteur && (bonnen ?? []).some(b => b.assigned_user_id === mij) && (
                <IonSegment value={filter} onIonChange={e => setFilter(e.detail.value as 'alle' | 'mij')} className="r360-wb-filter">
                  <IonSegmentButton value="alle">Alle</IonSegmentButton>
                  <IonSegmentButton value="mij">Voor mij{voorMij ? ` (${voorMij} nieuw)` : ''}</IonSegmentButton>
                </IonSegment>
              )}
              <div className="r360-section">{bonnen.length === 1 ? '1 werkbon' : `${bonnen.length} werkbonnen`}</div>
              {bonnen.length === 0 ? <Melding tekst={monteur ? 'Er staan nog geen werkbonnen op jouw naam.' : 'Nog geen werkbonnen. Maak de eerste met de knop hieronder.'} />
                : zichtbaar.length === 0 ? <Melding tekst="Geen werkbon gevonden." />
                : <IonList inset>
                  {zichtbaar.map(b => (
                    <IonItem key={b.id} button detail routerLink={`/werkbonnen/${b.id}`}>
                      <IonLabel>
                        <h2 className="r360-row-title">{b.title}</h2>
                        <p>{b.number} · {adres(b.building_id)}</p>
                        <p><span className={`r360-wb-status is-${b.status}`}>{statusNamen[b.status]}</span>
                          {b.assigned_user_id && <> · {b.assigned_user_id === mij ? 'Jij' : (namen[b.assigned_user_id] ?? 'Medewerker')}{' '}
                            <span className={`r360-wb-toewijzing r360-wb-toewijzing--${b.assignment_status}`}>{toewijzingNamen[b.assignment_status ?? 'pending']}</span></>}
                        </p>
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
