// Eén opname-onderdeel van een dakvlak (bijvoorbeeld Hemelwaterafvoeren), zoals de iOS-app:
//   Status (kiezen, "Niet aanwezig / N.v.t.", "Gereed melden"), de lijst met details (HWA-01, ...),
//   "+ ... toevoegen" en een samenvatting. Onderdelen met maar één invulscherm (Airco, Dakluik, ...)
//   tonen dat invulscherm hier meteen.
import {
  IonBackButton, IonButton, IonButtons, IonContent, IonHeader, IonInput, IonItem, IonLabel, IonList, IonNote, IonPage,
  IonSelect, IonSelectOption, IonSpinner, IonText, IonTextarea, IonTitle, IonToolbar,
} from '@ionic/react';
import { useEffect, useRef, useState } from 'react';
import { useHistory, useParams } from 'react-router-dom';
import { bewaarOnderdeel, nieuwDetail, verwijderOnderdeel, volgendNummer, zetBezig, type Status } from '../details/opslag';
import { SOORTEN } from '../details/soorten';
import { useOpname } from '../details/useOpname';
import { EnkelFormulier } from '../details/EnkelFormulier';
import { Melding, NietIngelogd } from './Gebouwen';
import { onderdeelNaam, STATUS } from './OpnameOverzicht';
import './Account.css';
import './Gebouwen.css';
import '../details/details.css';

export default function OnderdeelScherm() {
  const { projectId, id, onderdeelId } = useParams<{ projectId: string; id: string; onderdeelId: string }>();
  const o = useOpname(id);
  const { dakvlak, onderdelen, details, t } = o;
  const history = useHistory();
  const [bezig, setBezig] = useState<string | null>(null);
  const onderdeel = onderdelen.find(x => x.id === onderdeelId);
  const soort = onderdeel ? SOORTEN[onderdeel.section_type] : undefined;
  const eigen = onderdeel ? details.filter(d => d.section_type === onderdeel.section_type) : [];
  const omgeving = o.omgeving;
  const [notitie, setNotitie] = useState<string | null>(null);
  const [naam, setNaam] = useState<string | null>(null);
  const [weghalen, setWeghalen] = useState(false);
  const eerstOpslaan = useRef<(() => Promise<boolean>) | null>(null);
  useEffect(() => { if (onderdeel) { setNotitie(onderdeel.note); setNaam(onderdeel.custom_name); } }, [onderdeel?.id, onderdeel?.version]);
  const basis = `/projecten/${projectId}/dakvlakken/${id}/opname`;

  const nvtKan = soort?.nvtKan ? soort.nvtKan(eigen) : true;
  const opties = (Object.keys(STATUS) as Status[]).filter(s => s !== 'not_applicable' || nvtKan);

  async function zetStatus(status: Status, terug = false) {
    if (!onderdeel || status === onderdeel.status && !terug) return;
    o.setFout(null);
    if (status === 'not_applicable' && !nvtKan) return;
    let actueel = eigen, versie = onderdeel.version, omg = omgeving;
    if (terug && eerstOpslaan.current) {
      if (!(await eerstOpslaan.current())) return;
      const r = await o.ophalen(); // opslaan kan het onderdeel op "Bezig" hebben gezet (nieuwe versie)
      if (r) {
        actueel = r.details.filter(d => d.section_type === onderdeel.section_type);
        versie = r.onderdelen.find(x => x.id === onderdeel.id)?.version ?? versie;
        if (omg) omg = { ...omg, details: r.details, fotos: r.fotos };
      }
    }
    if (status === 'not_applicable' && soort?.nvtKan && !soort.nvtKan(actueel)) return;
    if (status === 'completed' && soort?.gereed && omg) {
      const f = soort.gereed(actueel, omg);
      if (f) { o.setFout(f); return; }
    }
    setBezig('status');
    try {
      await bewaarOnderdeel(t, { id: onderdeel.id, status }, versie);
      // Zoals iOS: na "Gereed melden" of "Niet aanwezig" terug naar het opname-overzicht.
      if (terug) { history.replace(basis); return; }
      await o.ophalen();
    } catch (e) { o.setFout((e as Error).message); await o.ophalen(); } finally { setBezig(null); }
  }

  async function toevoegen() {
    if (!soort || !dakvlak || !onderdeel) return;
    setBezig('toevoegen'); o.setFout(null);
    try {
      const nr = volgendNummer(eigen);
      const d = await nieuwDetail(t, dakvlak.id, soort.soort, nr, soort.code(nr), soort.nieuw());
      await zetBezig(t, onderdeel);
      history.push(`${basis}/${onderdeel.id}/${d.id}`);
    } catch (e) { o.setFout((e as Error).message); } finally { setBezig(null); }
  }

  async function notitieOpslaan() {
    if (!onderdeel || notitie === null || notitie.trim() === onderdeel.note) return;
    try { await bewaarOnderdeel(t, { id: onderdeel.id, note: notitie.trim() }); await o.ophalen(); }
    catch (e) { o.setFout((e as Error).message); }
  }
  async function naamWijzigen() {
    if (!onderdeel || !naam?.trim()) { o.setFout('Vul een naam in voor het onderdeel.'); return; }
    try { await bewaarOnderdeel(t, { id: onderdeel.id, custom_name: naam.trim() }); await o.ophalen(); }
    catch (e) { o.setFout((e as Error).message); }
  }
  async function uitOpname() {
    if (!onderdeel) return;
    try { await verwijderOnderdeel(t, onderdeel); history.replace(basis); }
    catch (e) { o.setFout((e as Error).message); }
  }

  const titel = onderdeel ? onderdeelNaam(onderdeel) : 'Onderdeel';
  const statusKiezer = onderdeel && (
    <IonItem>
      <IonSelect label="Status" interface="action-sheet" cancelText="Annuleren" value={onderdeel.status} disabled={!!bezig}
        onIonChange={e => zetStatus(e.detail.value as Status)}>
        {opties.map(s => <IonSelectOption key={s} value={s}>{STATUS[s].naam}</IonSelectOption>)}
      </IonSelect>
    </IonItem>
  );
  const knoppen = (
    <IonItem lines="full">
      <div className="r360-statusknoppen">
        {nvtKan ? <IonButton fill="clear" size="small" disabled={!!bezig} onClick={() => zetStatus('not_applicable', true)}>Niet aanwezig / N.v.t.</IonButton> : <span />}
        <IonButton fill="clear" size="small" disabled={!!bezig} onClick={() => zetStatus('completed', true)}>Gereed melden</IonButton>
      </div>
    </IonItem>
  );

  return (
    <IonPage>
      <IonHeader translucent>
        <IonToolbar>
          <IonButtons slot="start"><IonBackButton defaultHref={basis} text="Overzicht" /></IonButtons>
          <IonTitle>{titel}</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent fullscreen className="r360-form">
        <div className="r360-form__body">
          {o.laden ? <div className="r360-midden"><IonSpinner name="crescent" /></div>
            : !o.sessie ? <NietIngelogd />
            : o.fout && !dakvlak ? <Melding tekst={o.fout} />
            : dakvlak === undefined ? <div className="r360-midden"><IonSpinner name="crescent" /></div>
            : !dakvlak || !onderdeel || !omgeving ? <Melding tekst={o.fout ?? 'Dit onderdeel is niet gevonden.'} />
            : (
              <>
                {o.fout && <IonList inset><IonItem><IonText color="danger" className="r360-small ion-text-wrap">{o.fout}</IonText></IonItem></IonList>}

                {soort && !soort.enkel && <>
                  <div className="r360-section">Status</div>
                  <IonList inset>{statusKiezer}{knoppen}</IonList>
                  {soort.Scherm ? <soort.Scherm t={t} onderdeel={onderdeel} omgeving={omgeving} opnieuw={o.ophalen} setFout={o.setFout} /> : <>
                  <div className="r360-section">{soort.lijstKop}</div>
                  <IonList inset>
                    {eigen.length === 0 && <IonItem><IonLabel className="r360-detail-label">{soort.leeg}</IonLabel></IonItem>}
                    {eigen.map(d => {
                      const r = soort.regel(d, omgeving);
                      return (
                        <IonItem key={d.id} button detail routerLink={`${basis}/${onderdeel.id}/${d.id}`}>
                          <IonLabel>
                            <h2 className="r360-row-title r360-pre">{r.kop}</h2>
                            {r.sub.map((x, i) => <p key={i} className="r360-pre r360-cijfers">{x}</p>)}
                            {r.let && <p className="r360-waarschuwing ion-text-wrap">{r.let}</p>}
                          </IonLabel>
                        </IonItem>
                      );
                    })}
                    <IonItem button detail={false} disabled={!!bezig} onClick={toevoegen}>
                      <IonLabel color="primary">{bezig === 'toevoegen' ? <IonSpinner name="crescent" /> : soort.toevoegen}</IonLabel>
                    </IonItem>
                  </IonList>
                  </>}
                  {soort.notitie && <>
                    <div className="r360-section">Advies/opmerking opnemer</div>
                    <IonList inset>
                      <IonItem><IonTextarea aria-label="Advies/opmerking opnemer" placeholder="Advies/opmerking opnemer" autoGrow rows={3} value={notitie ?? ''}
                        onIonInput={e => setNotitie(String(e.detail.value ?? ''))} onIonBlur={notitieOpslaan} /></IonItem>
                    </IonList>
                  </>}
                  {soort.samenvatting && <>
                  <div className="r360-section">Samenvatting</div>
                  <IonList inset>
                    {soort.samenvatting(eigen, omgeving).map((r, i) => (
                      <IonItem key={i}>
                        {r.label ? <><IonLabel className="r360-detail-label">{r.label}</IonLabel><IonNote slot="end" className="r360-detail-waarde">{r.tekst}</IonNote></>
                          : <IonLabel className={r.grijs ? 'r360-detail-label' : ''}>{r.tekst}</IonLabel>}
                      </IonItem>
                    ))}
                  </IonList>
                  </>}
                </>}

                {soort?.enkel && <EnkelFormulier soort={soort} onderdeel={onderdeel} omgeving={omgeving} t={t}
                  statusKiezer={<>{statusKiezer}{knoppen}</>} opnieuw={o.ophalen} setFout={o.setFout} eerstOpslaan={eerstOpslaan} />}
                {soort?.enkel && soort.notitie && <>
                  <div className="r360-section">{soort.notitieKop ?? 'Advies/opmerking opnemer'}</div>
                  <IonList inset>
                    <IonItem><IonTextarea aria-label={soort.notitieKop ?? 'Advies/opmerking opnemer'} placeholder={soort.notitieKop ?? 'Advies/opmerking opnemer'} autoGrow rows={3} value={notitie ?? ''}
                      onIonInput={e => setNotitie(String(e.detail.value ?? ''))} onIonBlur={notitieOpslaan} /></IonItem>
                  </IonList>
                </>}

                {!soort && <>
                  <div className="r360-section">{titel}</div>
                  <IonList inset>
                    {statusKiezer}
                    <IonItem button detail={false} disabled={!!bezig} onClick={() => zetStatus('not_applicable', true)}><IonLabel color="primary">Niet aanwezig / N.v.t.</IonLabel></IonItem>
                    <IonItem button detail={false} disabled={!!bezig} onClick={() => zetStatus('completed', true)}><IonLabel color="primary">Gereed melden</IonLabel></IonItem>
                  </IonList>
                  <div className="r360-section">Opmerking opnemer</div>
                  <IonList inset>
                    <IonItem><IonTextarea aria-label="Opmerking" placeholder="Opmerking" autoGrow rows={3} value={notitie ?? ''}
                      onIonInput={e => setNotitie(String(e.detail.value ?? ''))} onIonBlur={notitieOpslaan} /></IonItem>
                  </IonList>
                  {onderdeel.section_type.startsWith('custom:') && <>
                    <div className="r360-section">Eigen onderdeel</div>
                    <IonList inset>
                      <IonItem><IonInput aria-label="Naam onderdeel" placeholder="Naam onderdeel" value={naam ?? ''} onIonInput={e => setNaam(String(e.detail.value ?? ''))} /></IonItem>
                      <IonItem button detail={false} onClick={naamWijzigen}><IonLabel color="primary">Naam wijzigen</IonLabel></IonItem>
                      {!weghalen
                        ? <IonItem button detail={false} onClick={() => setWeghalen(true)}><IonLabel color="danger">Uit huidige opname verwijderen</IonLabel></IonItem>
                        : <>
                          <IonItem><IonLabel className="ion-text-wrap r360-waarschuwing">Eigen onderdeel verwijderen uit deze opname?</IonLabel></IonItem>
                          <IonItem button detail={false} onClick={uitOpname}><IonLabel color="danger">Verwijderen</IonLabel></IonItem>
                          <IonItem button detail={false} onClick={() => setWeghalen(false)}><IonLabel>Annuleren</IonLabel></IonItem>
                        </>}
                    </IonList>
                  </>}
                  {!onderdeel.section_type.startsWith('custom:') && <p className="r360-uitleg">Het invulscherm voor {titel} komt in een volgende stap. Status en opmerking kun je al wel vastleggen.</p>}
                </>}
              </>
            )}
        </div>
      </IonContent>
    </IonPage>
  );
}
