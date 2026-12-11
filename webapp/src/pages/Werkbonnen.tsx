// Service: alle werkbonnen van je bedrijf, nieuwste eerst.
import {
  IonBackButton, IonButton, IonButtons, IonContent, IonHeader, IonIcon, IonItem, IonLabel, IonList,
  IonNote, IonPage, IonSearchbar, IonSegment, IonSegmentButton, IonSpinner, IonTitle, IonToolbar, useIonViewWillEnter,
} from '@ionic/react';
import { add } from 'ionicons/icons';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { gebouwTitel, haalGebouwen, type GebouwLink } from '../gegevens';
import { bonPast, haalMedewerkers, haalWerkbonnen, zoekTreffer, zoekWerkbonnen, zoekWoorden, magPrijzenZien, statusNamen, toewijzingNamen, type Werkbon } from '../werkbon';
import { metCache, useVers } from '../offline';
import { OfflineBalk, planTekst } from './WerkbonDelen';
import { Planning, TeFactureren } from './WerkbonOverzichten';
import { Aanvragen } from './KlantKantoor';
import { haalAanvragen } from '../klantpagina';
import { useLocation } from 'react-router-dom';
import { useBedrijf } from '../useBedrijf';
import { Melding, NietIngelogd } from './Gebouwen';
import { Meldingen } from './Meldingen';
import { datumKort } from './Projecten';
import { t } from '../taal';
import './Account.css';
import './Gebouwen.css';
import { WerkbonInhoud } from './WerkbonScherm';
import { HEEL_BREED, useBreed } from '../useBreed';
import { useHistory } from 'react-router-dom';
import './Werkbon.css';

export default function Werkbonnen() {
  const { sessie, laden, fout: bedrijfFout, bedrijf } = useBedrijf();
  const [bonnen, setBonnen] = useState<Werkbon[] | null>(null);
  const [gebouwen, setGebouwen] = useState<Record<string, GebouwLink>>({});
  const [fout, setFout] = useState<string | null>(null);
  const [zoek, setZoek] = useState('');
  const [namen, setNamen] = useState<Record<string, string>>({});
  type Filter = 'alle' | 'mij' | 'planning' | 'factureren' | 'aanvragen';
  // Vanuit de pushmelding "Nieuwe aanvraag": meteen de aanvragen.
  // Vanuit de zijbalk op de computer: ?filter=planning, ?filter=factureren, enz.
  const zoekRegel = useLocation().search;
  const filterUitAdres = (): Filter | null => {
    const p = new URLSearchParams(zoekRegel);
    if (p.has('aanvragen')) return 'aanvragen';
    const f = p.get('filter');
    return f && ['alle', 'mij', 'planning', 'factureren', 'aanvragen'].includes(f) ? f as Filter : null;
  };
  const [filter, setFilter] = useState<Filter>(() => filterUitAdres() ?? 'alle');
  useEffect(() => { const f = filterUitAdres(); if (f) setFilter(f); }, [zoekRegel]);
  const [openAanvragen, setOpenAanvragen] = useState(0);
  // Computer: lijst links, gekozen werkbon rechts ernaast.
  const breed = useBreed(HEEL_BREED);
  // Kaarten vanaf computerbreedte; lijst + werkbon naast elkaar pas vanaf HEEL_BREED.
  const kaarten = useBreed();
  const history = useHistory();
  const [gekozen, setGekozen] = useState<string | null>(null);
  const mij = sessie ? sessie.user.id : null;
  // Monteurs krijgen van de database alleen hun eigen bonnen (migratie 0018).
  const monteur = !!bedrijf && ['worker', 'service'].includes(bedrijf.role);
  const kantoor = magPrijzenZien(bedrijf?.role);

  const ophalen = useCallback(() => {
    if (!bedrijf) return;
    setFout(null);
    haalWerkbonnen(bedrijf.tenant_id).then(setBonnen).catch(e => setFout(e.message));
    haalMedewerkers(bedrijf.tenant_id).then(l => setNamen(Object.fromEntries(l.map(m => [m.user_id, m.name])))).catch(() => {});
    if (magPrijzenZien(bedrijf.role)) haalAanvragen(bedrijf.tenant_id).then(l => setOpenAanvragen(l.filter(a => a.status === 'new').length)).catch(() => {});
    metCache(`gebouwen:${bedrijf.tenant_id}`, () => haalGebouwen(bedrijf.tenant_id)).then(l => setGebouwen(Object.fromEntries(l.filter(g => g.building).map(g => [g.building!.id, g])))).catch(() => {});
  }, [bedrijf?.tenant_id]);
  useEffect(ophalen, [ophalen]);
  useIonViewWillEnter(ophalen, [ophalen]);
  useVers(ophalen);

  const adres = (id: string) => (gebouwen[id] ? gebouwTitel(gebouwen[id]) : '');
  // Zoeken ook in oudere bonnen op de server (de lijst hierboven heeft alleen de nieuwste 300).
  const [ouder, setOuder] = useState<Werkbon[]>([]);
  useEffect(() => {
    const z = zoek.trim().toLowerCase();
    if (!bedrijf || z.length < 2) { setOuder([]); return; }
    const klok = window.setTimeout(() => {
      // Gebouwen waarvan het adres een van de woorden bevat; de rest filtert bonPast.
      const w = zoekWoorden(z);
      const ids = Object.values(gebouwen).filter(g => w.some(x => gebouwTitel(g).toLowerCase().includes(x))).map(g => g.building!.id);
      zoekWerkbonnen(bedrijf.tenant_id, z, ids).then(setOuder).catch(() => setOuder([]));
    }, 350);
    return () => window.clearTimeout(klok);
  }, [zoek, bedrijf?.tenant_id, gebouwen]);
  const zichtbaar = useMemo(() => {
    const z = zoek.trim().toLowerCase();
    const bekend = new Set((bonnen ?? []).map(b => b.id));
    const alle = [...(bonnen ?? []), ...(z ? ouder.filter(b => !bekend.has(b.id)) : [])];
    const woorden = zoekWoorden(z);
    return alle.filter(b => filter !== 'mij' || b.assigned_user_id === mij).filter(b => bonPast(b, woorden, adres(b.building_id)));
  }, [bonnen, ouder, zoek, gebouwen, filter, mij]);
  const voorMij = (bonnen ?? []).filter(b => b.assigned_user_id === mij && b.assignment_status === 'pending').length;
  const teFactureren = (bonnen ?? []).filter(b => b.status === 'completed').length;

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
          <IonSearchbar placeholder="Zoek op nummer, adres, oorzaak, oplossing…" value={zoek} onIonInput={e => setZoek(String(e.detail.value ?? ''))} />
        </IonToolbar>}
      </IonHeader>
      <IonContent fullscreen className="r360-form">
        <div className={`r360-form__body${kaarten && ['alle', 'mij'].includes(filter) ? ' r360-form__body--breed' : filter === 'aanvragen' ? ' r360-form__body--raster' : ''}`}>
          <OfflineBalk />
          {laden ? <div className="r360-midden"><IonSpinner name="crescent" /></div>
            : !sessie ? <NietIngelogd />
            : bedrijfFout ? <Melding tekst={bedrijfFout} />
            : !bedrijf ? <Melding tekst={t('company.noActiveMembership')} />
            : fout ? <Melding tekst={fout} />
            : bonnen === null ? <div className="r360-midden"><IonSpinner name="crescent" /></div>
            : <>
              {monteur && <p className="r360-uitleg">Je ziet alleen de werkbonnen die op jouw naam staan.</p>}
              {monteur && <Meldingen alleenAlsUit />}
              <IonSegment value={filter} onIonChange={e => setFilter(e.detail.value as Filter)} className="r360-wb-filter" scrollable>
                <IonSegmentButton value="alle">Alle</IonSegmentButton>
                {!monteur && (bonnen ?? []).some(b => b.assigned_user_id === mij) &&
                  <IonSegmentButton value="mij">Voor mij{voorMij ? ` (${voorMij})` : ''}</IonSegmentButton>}
                <IonSegmentButton value="planning">Planning</IonSegmentButton>
                {kantoor && <IonSegmentButton value="factureren">Te factureren{teFactureren ? ` (${teFactureren})` : ''}</IonSegmentButton>}
                {kantoor && <IonSegmentButton value="aanvragen">Aanvragen{openAanvragen ? ` (${openAanvragen})` : ''}</IonSegmentButton>}
              </IonSegment>
              {filter === 'planning' ? <Planning t={bedrijf.tenant_id} adres={adres} namen={namen} mij={mij} open={kantoor ? bonnen : undefined} />
              : filter === 'aanvragen' ? <Aanvragen t={bedrijf.tenant_id} adres={adres} opAantal={setOpenAanvragen} />
              : filter === 'factureren' ? <TeFactureren t={bedrijf.tenant_id} gebouwen={gebouwen} bedrijf={bedrijf.tenant_name} />
              : <div className={breed ? 'r360-wbs' : undefined}><div className={breed ? 'r360-wbs__lijst' : undefined}>
              <div className="r360-section">{bonnen.length === 1 ? '1 werkbon' : `${bonnen.length} werkbonnen`}</div>
              {bonnen.length === 0 ? <Melding tekst={monteur ? 'Er staan nog geen werkbonnen op jouw naam.' : 'Nog geen werkbonnen. Maak de eerste met de knop hieronder.'} />
                : zichtbaar.length === 0 ? <Melding tekst="Geen werkbon gevonden." />
                : kaarten ? <div className="r360-wbk">
                  {zichtbaar.map(b => {
                    const treffer = zoekTreffer(b, zoekWoorden(zoek), adres(b.building_id));
                    const wie = b.assigned_user_id ? (b.assigned_user_id === mij ? 'Jij' : (namen[b.assigned_user_id] ?? 'Medewerker')) : null;
                    return <button key={b.id} type="button" onClick={() => breed ? setGekozen(b.id) : history.push(`/werkbonnen/${b.id}`)}
                      className={`r360-wbk__kaart${breed && b.id === (gekozen ?? zichtbaar[0]?.id) ? ' is-gekozen' : ''}`}>
                      <span className="r360-wbk__boven">
                        <span className="r360-wbk__nr">{b.number}</span>
                        <span className={`r360-wbk__status is-${b.status}`}>{statusNamen[b.status]}</span>
                      </span>
                      <span className="r360-wbk__titel">{b.title}</span>
                      <span className="r360-wbk__sub">{adres(b.building_id)}</span>
                      {treffer && <span className="r360-wbk__sub r360-wb-treffer">{treffer}</span>}
                      {(b.planned_start || wie) && <span className="r360-wbk__onder">
                        {b.planned_start && <span>{planTekst(b)}</span>}
                        {wie && <span className="r360-wbk__wie">{wie}{b.assignment_status && b.assignment_status !== 'accepted' &&
                          <span className={`r360-wbk__vraag is-${b.assignment_status}`}>{toewijzingNamen[b.assignment_status]}</span>}</span>}
                      </span>}
                    </button>;
                  })}
                </div>
                : <IonList inset>
                  {zichtbaar.map(b => (
                    <IonItem key={b.id} button detail={!breed} routerLink={breed ? undefined : `/werkbonnen/${b.id}`}
                      onClick={breed ? () => setGekozen(b.id) : undefined}
                      className={breed && b.id === (gekozen ?? zichtbaar[0]?.id) ? 'r360-wbs__gekozen' : undefined}>
                      <IonLabel>
                        <h2 className="r360-row-title">{b.title}</h2>
                        <p>{b.number} · {adres(b.building_id)}</p>
                        {(() => { const t = zoekTreffer(b, zoekWoorden(zoek), adres(b.building_id)); return t ? <p className="r360-wb-treffer">{t}</p> : null; })()}
                        {b.planned_start && <p>Gepland: {planTekst(b)}</p>}
                        <p><span className={`r360-wb-status is-${b.status}`}>{statusNamen[b.status]}</span>
                          {b.assigned_user_id && <> · {b.assigned_user_id === mij ? 'Jij' : (namen[b.assigned_user_id] ?? 'Medewerker')}{' '}
                            <span className={`r360-wb-toewijzing r360-wb-toewijzing--${b.assignment_status}`}>{toewijzingNamen[b.assignment_status ?? 'pending']}</span></>}
                        </p>
                      </IonLabel>
                      <IonNote slot="end">{datumKort(b.created_at)}</IonNote>
                    </IonItem>
                  ))}
                </IonList>}
              </div>
              {breed && (() => {
                const id = gekozen && zichtbaar.some(b => b.id === gekozen) ? gekozen : zichtbaar[0]?.id;
                return <div className="r360-wbs__detail">
                  {id ? <WerkbonInhoud key={id} id={id}
                    gewijzigd={n => setBonnen(l => l?.map(b => b.id === n.id ? n : b) ?? l)} />
                    : <p className="r360-uitleg">Kies links een werkbon.</p>}
                </div>;
              })()}
              </div>}
              {/* Op de computer staat de knop al rechtsboven (+). */}
              {!kaarten && <div className="r360-form__actions">
                <IonButton expand="block" routerLink="/werkbonnen/nieuw">Nieuwe werkbon</IonButton>
              </div>}
            </>}
        </div>
      </IonContent>
    </IonPage>
  );
}
