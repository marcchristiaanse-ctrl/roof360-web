// Opname-overzicht van één dakvlak, zoals de iOS-app (RoofSurveyOverviewView):
//   vaste basis (1. Dakoppervlak, 2. Dakrand) en daarna de opnameonderdelen (3. Grind, 4. Hemelwaterafvoeren, ...)
//   met per onderdeel de status. De volgorde van de onderdelen kun je aanpassen.
import {
  IonBackButton, IonButton, IonButtons, IonContent, IonHeader, IonInput, IonItem, IonLabel, IonList, IonPage,
  IonProgressBar, IonSpinner, IonText, IonTitle, IonToolbar,
} from '@ionic/react';
import { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { haalDakranden, haalMeetpunten, nieuweId, type Dakrand, type Dakvlak } from '../opslaan';
import { bewaarOnderdeel, type Onderdeel, type Status } from '../details/opslag';
import { NAMEN, SOORTEN, STANDAARD_VOLGORDE } from '../details/soorten';
import { useOpname } from '../details/useOpname';
import { fmt } from '../details/velden';
import { brutoOppervlak } from '../details/soorten/gedeeld';
import { Melding, NietIngelogd } from './Gebouwen';
import './Account.css';
import './Gebouwen.css';
import '../details/details.css';

export const STATUS: Record<Status, { naam: string; teken: string }> = {
  not_reviewed: { naam: 'Nog niet beoordeeld', teken: '○' },
  in_progress: { naam: 'Bezig', teken: '◐' },
  completed: { naam: 'Gereed', teken: '✓' },
  not_applicable: { naam: 'Niet aanwezig / N.v.t.', teken: '—' },
};
export const onderdeelNaam = (o: Onderdeel) => o.section_type.startsWith('custom:') ? o.custom_name : NAMEN[o.section_type] ?? 'Onbekend onderdeel';
const afgerond = (s: Status) => s === 'completed' || s === 'not_applicable';

type Basis = { status: Status; tekst: string; waarschuwing?: boolean };
function dakoppervlak(d: Dakvlak, punten: number): Basis {
  const opp = brutoOppervlak(d);
  const eigen = (d as unknown as { roof_surface_survey_status: Status | null }).roof_surface_survey_status;
  const status: Status = eigen === 'in_progress' ? 'in_progress' : punten === 0 && opp == null ? 'not_reviewed' : opp != null ? 'completed' : 'in_progress';
  return { status, tekst: opp != null ? fmt.m2(Math.round(opp * 100) / 100) : punten === 0 ? 'Geen meetpunten' : `${punten} meetpunten` };
}
function dakrand(d: Dakvlak, randen: Dakrand[]): Basis {
  const eigen = (d as unknown as { roof_edge_survey_status: Status }).roof_edge_survey_status;
  const status: Status = randen.length === 0 ? 'not_reviewed' : eigen === 'completed' ? 'completed' : 'in_progress';
  const s = d.scale_factor ?? 1;
  // zelfde rekenwijze als het dakvlakscherm (opSchaal)
  const schaalbaar = (r: Dakrand) => r.source === 'measured' || r.measurement_source === 'bag_reference' || r.measurement_source === 'drawn';
  const omtrek = randen.reduce((t, r) => t + (!schaalbaar(r) ? r.length_m : r.checked_length_m ?? r.length_m * s), 0);
  return { status, tekst: randen.length ? `${fmt.m1(omtrek)} · ${randen.length} dakranden` : 'Geen dakranden' };
}

export default function OpnameOverzicht() {
  const { projectId, id } = useParams<{ projectId: string; id: string }>();
  const o = useOpname(id);
  const { dakvlak, onderdelen, details, t } = o;
  const [punten, setPunten] = useState(0);
  const [randen, setRanden] = useState<Dakrand[]>([]);
  const [bezig, setBezig] = useState<string | null>(null);
  const [volgordeWijzigen, setVolgordeWijzigen] = useState(false);
  const [nieuwNaam, setNieuwNaam] = useState<string | null>(null);
  const aangemaakt = useRef(false);

  useEffect(() => {
    if (!o.bedrijf) return;
    haalMeetpunten(id).then(p => setPunten(p.length)).catch(() => undefined);
    haalDakranden(id).then(setRanden).catch(() => undefined);
  }, [o.bedrijf?.tenant_id, id]);

  // Eerste keer: alle standaardonderdelen aanmaken (zoals iOS ensureSurveySectionStates).
  // Ontbreekt er later een standaardonderdeel, dan komt dat achteraan erbij.
  useEffect(() => {
    if (!dakvlak || !t || aangemaakt.current || o.fout) return;
    const ontbrekend = STANDAARD_VOLGORDE.filter(s => !onderdelen.some(x => x.section_type === s));
    if (!ontbrekend.length) return;
    aangemaakt.current = true;
    const start = onderdelen.reduce((m, x) => Math.max(m, x.sort_order + 1), 0);
    (async () => {
      setBezig('aanmaken');
      try {
        await Promise.all(ontbrekend.map((s, i) => bewaarOnderdeel(t, { id: nieuweId(), roof_plane_id: dakvlak.id, section_type: s, sort_order: start + i })
          .catch(e => { if (!/bestaat al/.test((e as Error).message)) throw e; })));
      } catch (e) { o.setFout((e as Error).message); }
      await o.ophalen(); setBezig(null);
    })();
  }, [dakvlak?.id, t, onderdelen.length, o.fout]);

  const gesorteerd = [...onderdelen].sort((a, b) => a.sort_order - b.sort_order);
  const basis = dakvlak ? [dakoppervlak(dakvlak, punten), dakrand(dakvlak, randen)] : [];
  const basisKlaar = basis.filter(b => b.status === 'completed').length;
  const klaar = gesorteerd.filter(x => afgerond(x.status)).length;
  const totaal = basis.length + gesorteerd.length;

  async function nieuweVolgorde(lijst: Onderdeel[]) {
    setBezig('volgorde'); o.setFout(null);
    o.setOnderdelen(lijst.map((x, i) => ({ ...x, sort_order: i })));
    try {
      await Promise.all(lijst.map((x, i) => x.sort_order !== i ? bewaarOnderdeel(t, { id: x.id, sort_order: i }) : null));
    } catch (e) { o.setFout((e as Error).message); }
    await o.ophalen(); setBezig(null);
  }
  const verschuif = (i: number, r: -1 | 1) => {
    const l = [...gesorteerd]; const [x] = l.splice(i, 1); l.splice(i + r, 0, x); nieuweVolgorde(l);
  };
  const standaardHerstellen = () => {
    const vast = STANDAARD_VOLGORDE.map(s => gesorteerd.find(x => x.section_type === s)).filter(Boolean) as Onderdeel[];
    nieuweVolgorde([...vast, ...gesorteerd.filter(x => !vast.includes(x))]);
  };
  async function eigenToevoegen() {
    const naam = (nieuwNaam ?? '').trim();
    if (!naam || !dakvlak) { o.setFout('Vul een naam in voor het onderdeel.'); return; }
    setBezig('toevoegen'); o.setFout(null);
    try {
      await bewaarOnderdeel(t, { id: nieuweId(), roof_plane_id: dakvlak.id, section_type: `custom:${nieuweId()}`, custom_name: naam,
        sort_order: gesorteerd.length });
      setNieuwNaam(null);
    } catch (e) { o.setFout((e as Error).message); }
    await o.ophalen(); setBezig(null);
  }

  const basisRij = (nr: number, naam: string, b: Basis) => (
    <IonItem button detail routerLink={`/projecten/${projectId}/dakvlakken/${id}`} key={naam}>
      <IonLabel>
        <h2 className="r360-row-title">{nr}. {naam}</h2>
        <p className={b.waarschuwing ? 'r360-waarschuwing' : ''}>{STATUS[b.status].teken} {STATUS[b.status].naam} · {b.tekst}</p>
      </IonLabel>
    </IonItem>
  );

  return (
    <IonPage>
      <IonHeader translucent>
        <IonToolbar>
          <IonButtons slot="start"><IonBackButton defaultHref={`/projecten/${projectId}/dakvlakken/${id}`} text={dakvlak?.code ?? 'Dakvlak'} /></IonButtons>
          <IonTitle>Opname-overzicht</IonTitle>
          <IonButtons slot="end">
            <IonButton onClick={() => setVolgordeWijzigen(!volgordeWijzigen)} strong={volgordeWijzigen}>{volgordeWijzigen ? 'Gereed' : 'Wijzig'}</IonButton>
          </IonButtons>
        </IonToolbar>
      </IonHeader>
      <IonContent fullscreen className="r360-form">
        <div className="r360-form__body">
          {o.laden ? <div className="r360-midden"><IonSpinner name="crescent" /></div>
            : !o.sessie ? <NietIngelogd />
            : o.fout && !dakvlak ? <Melding tekst={o.fout} />
            : dakvlak === undefined ? <div className="r360-midden"><IonSpinner name="crescent" /></div>
            : !dakvlak ? <Melding tekst="Dit dakvlak is niet gevonden." />
            : (
              <>
                {o.fout && <IonList inset><IonItem><IonText color="danger" className="r360-small">{o.fout}</IonText></IonItem></IonList>}
                <IonList inset>
                  <IonItem>
                    <IonLabel className="ion-text-wrap">
                      <div className="r360-opname-kop">{dakvlak.code}</div>
                      <div className="r360-opname-voortgang">Basis: {basisKlaar}/{basis.length} gereed · Onderdelen: {klaar}/{gesorteerd.length} afgerond</div>
                      <IonProgressBar className="r360-opname-balk" value={totaal ? (basisKlaar + klaar) / totaal : 0} />
                    </IonLabel>
                  </IonItem>
                </IonList>

                <div className="r360-section">Vaste basis</div>
                <IonList inset>
                  {basisRij(1, 'Dakoppervlak', basis[0])}
                  {basisRij(2, 'Dakrand', basis[1])}
                </IonList>

                <div className="r360-section">Opnameonderdelen</div>
                <IonList inset>
                  {bezig === 'aanmaken' && !gesorteerd.length && <IonItem><IonSpinner name="crescent" /><IonLabel className="r360-small">&nbsp; Onderdelen klaarzetten…</IonLabel></IonItem>}
                  {gesorteerd.map((x, i) => {
                    const s = SOORTEN[x.section_type];
                    const eigen = details.filter(d => d.section_type === x.section_type);
                    const suffix = s ? s.suffix(eigen, o.omgeving!) : '';
                    return (
                      <IonItem key={x.id} button={!volgordeWijzigen} detail={!volgordeWijzigen}
                        routerLink={volgordeWijzigen ? undefined : `/projecten/${projectId}/dakvlakken/${id}/opname/${x.id}`}>
                        <IonLabel>
                          <h2 className="r360-row-title">{i + 3}. {onderdeelNaam(x)}</h2>
                          <p>{STATUS[x.status].teken} {STATUS[x.status].naam}{suffix}</p>
                        </IonLabel>
                        {volgordeWijzigen && <>
                          <IonButton slot="end" fill="clear" size="small" disabled={i === 0 || !!bezig} onClick={() => verschuif(i, -1)} aria-label="Omhoog">▲</IonButton>
                          <IonButton slot="end" fill="clear" size="small" disabled={i === gesorteerd.length - 1 || !!bezig} onClick={() => verschuif(i, 1)} aria-label="Omlaag">▼</IonButton>
                        </>}
                      </IonItem>
                    );
                  })}
                </IonList>

                <IonList inset>
                  {nieuwNaam === null ? (
                    <IonItem button detail={false} onClick={() => setNieuwNaam('')}><IonLabel color="primary">+ Onderdeel toevoegen</IonLabel></IonItem>
                  ) : <>
                    <IonItem><IonInput label="Naam onderdeel" labelPlacement="stacked" placeholder="Naam onderdeel" value={nieuwNaam}
                      onIonInput={e => setNieuwNaam(String(e.detail.value ?? ''))} /></IonItem>
                    <IonItem button detail={false} disabled={!!bezig} onClick={eigenToevoegen}><IonLabel color="primary">Alleen aan deze opname toevoegen</IonLabel></IonItem>
                    <IonItem button detail={false} disabled><IonLabel color="primary">Ook toevoegen aan mijn standaardlijst</IonLabel></IonItem>
                    <IonItem><IonLabel className="ion-text-wrap r360-small r360-detail-label">Selecteer eerst een opnemer om een persoonlijke standaardvolgorde te bewaren.</IonLabel></IonItem>
                    <IonItem button detail={false} onClick={() => setNieuwNaam(null)}><IonLabel>Annuleren</IonLabel></IonItem>
                  </>}
                </IonList>

                <div className="r360-section">Volgorde</div>
                <IonList inset>
                  <IonItem><IonLabel className="ion-text-wrap r360-small r360-detail-label">Dakoppervlak en Dakrand blijven vaste basisstappen. Alleen de opnameonderdelen hieronder zijn verplaatsbaar.</IonLabel></IonItem>
                  <IonItem button detail={false} disabled><IonLabel color="primary">Mijn standaardvolgorde bewaren</IonLabel></IonItem>
                  <IonItem button detail={false} disabled={!!bezig} onClick={standaardHerstellen}><IonLabel color="primary">Roof360-standaardvolgorde herstellen</IonLabel></IonItem>
                </IonList>
                <p className="r360-uitleg">Tik rechtsboven op Wijzig om de volgorde van de onderdelen te veranderen. Een eigen standaardvolgorde bewaren kan straks, als er opnemers in de web-app zijn.</p>
              </>
            )}
        </div>
      </IonContent>
    </IonPage>
  );
}
