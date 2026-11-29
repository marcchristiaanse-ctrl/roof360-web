// Eén detail (bijvoorbeeld HWA-01) invullen, zoals de iOS-app: alle velden, onderaan "Opslaan",
// rechtsboven "Kopieer" en "Verwijder".
import {
  IonBackButton, IonButton, IonButtons, IonContent, IonFooter, IonHeader, IonItem, IonLabel, IonList, IonPage,
  IonSpinner, IonText, IonTitle, IonToolbar,
} from '@ionic/react';
import { useEffect, useState } from 'react';
import { useHistory, useParams } from 'react-router-dom';
import { bewaarDetail, nieuwDetail, verwijderDetail, volgendNummer, zetBezig, type Data } from '../details/opslag';
import { SOORTEN } from '../details/soorten';
import { useOpname } from '../details/useOpname';
import { FotoSectie } from '../details/FotoSectie';
import { heeftOngeldig } from '../details/velden';
import { Melding, NietIngelogd } from './Gebouwen';
import './Account.css';
import './Gebouwen.css';
import '../details/details.css';

export default function DetailScherm() {
  const { projectId, id, onderdeelId, detailId } = useParams<{ projectId: string; id: string; onderdeelId: string; detailId: string }>();
  const o = useOpname(id);
  const { dakvlak, onderdelen, details, t } = o;
  const history = useHistory();
  const detail = details.find(d => d.id === detailId);
  const onderdeel = onderdelen.find(x => x.id === onderdeelId);
  const soort = detail ? SOORTEN[detail.section_type] : undefined;
  const [data, setData] = useState<Data | null>(null);
  const [aantal, setAantal] = useState(1);
  const [bezig, setBezig] = useState<string | null>(null);
  const [fout, setFout] = useState<string | null>(null);
  const [weghalen, setWeghalen] = useState(false);
  useEffect(() => { if (detail && data === null) { setData({ ...detail.data }); setAantal(detail.quantity); } }, [detail?.id]);
  const terug = `/projecten/${projectId}/dakvlakken/${id}/opname/${onderdeelId}`;

  // Velden opslaan; geeft false als iets niet klopt (melding bovenaan, zoals de iOS-foutmelding).
  async function waardenOpslaan(): Promise<boolean> {
    if (!detail || !data || !soort) return false;
    const f = (heeftOngeldig(data) ? 'Controleer de rood gemarkeerde getallen.' : null) ?? soort.controleer?.(data, aantal) ?? null;
    if (f) { setFout(f); return false; }
    // Tekst netjes maken (iOS trimmingCharacters)
    const schoon = Object.fromEntries(Object.entries(data).map(([k, v]) => [k, typeof v === 'string' ? v.trim() : v]));
    await bewaarDetail(t, { id: detail.id, data: schoon, quantity: aantal }, detail.version);
    await zetBezig(t, onderdeel);
    return true;
  }
  async function doe(wat: string, actie: () => Promise<void>) {
    setBezig(wat); setFout(null);
    try { await actie(); } catch (e) { setFout((e as Error).message); await o.ophalen(); } finally { setBezig(null); }
  }
  const opslaan = () => doe('opslaan', async () => { if (await waardenOpslaan()) history.replace(terug); });
  const kopieer = () => doe('kopieer', async () => {
    if (!detail || !data || !soort || !dakvlak) return;
    if (!(await waardenOpslaan())) return;
    const nr = volgendNummer(details.filter(d => d.section_type === detail.section_type));
    await nieuwDetail(t, dakvlak.id, detail.section_type, nr, soort.code(nr), soort.kopie ? soort.kopie(data) : data, aantal);
    history.replace(terug);
  });
  const verwijderen = () => doe('verwijderen', async () => {
    if (!detail) return;
    await verwijderDetail(t, detail);
    await zetBezig(t, onderdeel);
    history.replace(terug);
  });

  const zet = (w: Data) => { setData(d => ({ ...(d ?? {}), ...w })); setFout(null); };

  return (
    <IonPage>
      <IonHeader translucent>
        <IonToolbar>
          <IonButtons slot="start"><IonBackButton defaultHref={terug} text="" /></IonButtons>
          <IonTitle>{detail?.code ?? 'Detail'}</IonTitle>
          {detail && soort && (
            <IonButtons slot="end">
              <IonButton onClick={kopieer} disabled={!!bezig}>{soort.kopieer ?? 'Kopieer'}</IonButton>
              <IonButton color="danger" onClick={() => setWeghalen(true)} disabled={!!bezig}>Verwijder</IonButton>
            </IonButtons>
          )}
        </IonToolbar>
      </IonHeader>
      <IonContent fullscreen className="r360-form">
        <div className="r360-form__body">
          {o.laden ? <div className="r360-midden"><IonSpinner name="crescent" /></div>
            : !o.sessie ? <NietIngelogd />
            : o.fout && !dakvlak ? <Melding tekst={o.fout} />
            : dakvlak === undefined || (details.length === 0 && !o.fout && data === null) ? <div className="r360-midden"><IonSpinner name="crescent" /></div>
            : !dakvlak || !detail || !soort || !data ? <Melding tekst={o.fout ?? 'Dit detail is niet gevonden.'} />
            : (
              <>
                {weghalen && (
                  <IonList inset>
                    <IonItem><IonLabel className="ion-text-wrap"><b>{soort.enkelvoud} verwijderen?</b>
                      <p>{soort.verwijderTekst ? soort.verwijderTekst(detail.code) : `Alleen ${detail.code} wordt verwijderd. Bibliotheekwaarden blijven behouden.`}</p></IonLabel></IonItem>
                    <IonItem button detail={false} disabled={!!bezig} onClick={verwijderen}><IonLabel color="danger">{soort.enkelvoud} verwijderen</IonLabel></IonItem>
                    <IonItem button detail={false} onClick={() => setWeghalen(false)}><IonLabel>Annuleren</IonLabel></IonItem>
                  </IonList>
                )}
                {(fout || o.fout) && <IonList inset><IonItem><IonText color="danger" className="r360-small ion-text-wrap">
                  <b>{soort.enkelvoud} kon niet worden opgeslagen</b><br />{fout ?? o.fout}</IonText></IonItem></IonList>}
                <soort.Formulier data={data} zet={zet} aantal={aantal} zetAantal={n => { setAantal(n); setFout(null); }}
                  code={detail.code} omgeving={o.omgeving!} detail={detail} />
                <FotoSectie t={t} eigenaar={{ soort: 'roof_survey_detail', id: detail.id, projectId: dakvlak.project_id, dakvlakId: dakvlak.id }}
                  naWijziging={async () => { await zetBezig(t, onderdeel); await o.ophalen(); }} />
                <p className="r360-uitleg">De plek op het dak komt in een volgende stap.</p>
              </>
            )}
        </div>
      </IonContent>
      {detail && soort && data && (
        <IonFooter className="r360-opslaanbalk">
          <IonButton expand="block" onClick={opslaan} disabled={!!bezig}>{bezig === 'opslaan' ? <IonSpinner name="crescent" /> : 'Opslaan'}</IonButton>
        </IonFooter>
      )}
    </IonPage>
  );
}
