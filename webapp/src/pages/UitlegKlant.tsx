// Korte uitleg voor de klant (migratie 0030), alleen voor kantoor.
// De database maakt hem zelf uit de werkbon: oorzaak, oplossing en eventuele vervolgactie (geen uren of materiaal).
// Kantoor kan de tekst aanpassen en apart aan/uit zetten voor de mail/PDF en voor de factuur.
// Met "Uitleg naar klant" heb je hem meteen bij de hand als een klant vraagt waarom het zoveel kost.
import { IonButton, IonItem, IonLabel, IonList, IonSpinner, IonText, IonTextarea, IonToggle } from '@ionic/react';
import { useEffect, useState } from 'react';
import { haalUitleg, uitlegBericht, uitlegBewaren, type Uitleg, type UitlegWijziging } from '../boekhouding';
import { haalKlantLink, klantLinkAdres } from '../klantpagina';
import type { Werkbon } from '../werkbon';

export function UitlegKlant({ t, bon, adres, verversSleutel, contact }: {
  t: string; bon: Werkbon; adres: string; verversSleutel: string;
  contact?: { naam?: string | null; telefoon?: string | null };
}) {
  const [u, setU] = useState<Uitleg | null>(null);
  const [tekst, setTekst] = useState('');
  const [fout, setFout] = useState<string | null>(null);
  const [melding, setMelding] = useState<string | null>(null);
  const [bezig, setBezig] = useState<string | null>(null);

  // Opnieuw ophalen als regels of velden van de bon veranderen (de automatische tekst loopt mee).
  useEffect(() => {
    haalUitleg(t, bon.id).then(n => { setU(n); setTekst(n.tekst ?? ''); setFout(null); }).catch(e => setFout(e.message));
  }, [t, bon.id, verversSleutel]);

  async function bewaar(w: UitlegWijziging, wat: string) {
    setBezig(wat); setFout(null); setMelding(null);
    try { const n = await uitlegBewaren(t, bon.id, w); setU(n); setTekst(n.tekst ?? ''); }
    catch (x) { setFout((x as Error).message); }
    finally { setBezig(null); }
  }

  async function naarKlant() {
    if (!u?.tekst) return;
    setBezig('delen'); setFout(null); setMelding(null);
    try {
      const l = await haalKlantLink(t, bon.building_id, true, contact).catch(() => null);
      const bericht = uitlegBericht(bon.number, adres, u.tekst, l ? klantLinkAdres(l.token) : null);
      const n = navigator as Navigator & { share?: (d: ShareData) => Promise<void> };
      if (n.share) {
        try { await n.share({ title: `Werkbon ${bon.number}`, text: bericht }); setMelding('Gedeeld.'); return; }
        catch (x) { if ((x as Error).name === 'AbortError') return; }
      }
      await navigator.clipboard.writeText(bericht);
      setMelding('Gekopieerd. Plak het in je mail of WhatsApp.');
    } catch (x) { setFout((x as Error).message); }
    finally { setBezig(null); }
  }

  const gewijzigd = u && tekst.trim() !== (u.tekst ?? '');
  return <>
    <div className="r360-section">Uitleg voor de klant</div>
    <IonList inset>
      {fout && <IonItem lines="none"><IonText color="danger" className="r360-small ion-text-wrap">{fout}</IonText></IonItem>}
      {!u ? (!fout && <IonItem lines="none"><IonSpinner name="crescent" /></IonItem>) : <>
        <IonItem>
          <IonTextarea label={u.eigen ? 'Korte uitleg (eigen tekst)' : 'Korte uitleg (automatisch)'} labelPlacement="stacked" autoGrow rows={3}
            maxlength={600} value={tekst}
            placeholder="Vul oorzaak en oplossing in, dan verschijnt hier vanzelf een korte uitleg."
            onIonInput={e => { setMelding(null); setTekst(String(e.detail.value ?? '')); }} />
        </IonItem>
        {(gewijzigd || u.eigen) && <IonItem lines="none">
          {u.eigen && !gewijzigd && <IonButton slot="start" fill="clear" size="small" disabled={!!bezig}
            onClick={() => bewaar({ tekst: null }, 'tekst')}>Terug naar automatisch</IonButton>}
          {gewijzigd && <IonButton slot="end" size="small" disabled={!!bezig}
            onClick={() => bewaar({ tekst: tekst.trim() || null }, 'tekst')}>{bezig === 'tekst' ? <IonSpinner name="crescent" /> : 'Tekst bewaren'}</IonButton>}
        </IonItem>}
        <IonItem>
          <IonToggle checked={u.op_mail} disabled={!!bezig} onIonChange={e => bewaar({ op_mail: e.detail.checked }, 'mail')}>
            In de mail en PDF
          </IonToggle>
        </IonItem>
        <IonItem>
          <IonToggle checked={u.op_factuur} disabled={!!bezig} onIonChange={e => bewaar({ op_factuur: e.detail.checked }, 'factuur')}>
            Op de factuur
          </IonToggle>
        </IonItem>
        <IonItem lines="none">
          <IonLabel className="r360-small ion-text-wrap">
            {melding ?? 'Vraagt de klant wat er gedaan is? Stuur deze uitleg met de link naar foto\'s en details van het dak.'}
          </IonLabel>
          <IonButton slot="end" fill="outline" disabled={!!bezig || !u.tekst} onClick={naarKlant}>
            {bezig === 'delen' ? <IonSpinner name="crescent" /> : 'Uitleg naar klant'}
          </IonButton>
        </IonItem>
      </>}
    </IonList>
  </>;
}
