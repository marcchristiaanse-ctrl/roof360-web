// Knop "Meldingen aanzetten": een monteur krijgt dan een melding op zijn telefoon zodra er een werkbon voor hem
// klaarstaat, en elke 30 minuten opnieuw tot hij hem accepteert.
import { IonButton, IonItem, IonLabel, IonList, IonSpinner, IonText } from '@ionic/react';
import { useEffect, useState } from 'react';
import { pushAanzetten, pushStatus, pushUitzetten, type PushStatus } from '../pushmeldingen';

export function Meldingen({ alleenAlsUit = false, kaart = false }: { alleenAlsUit?: boolean; kaart?: boolean }) {
  const [stand, setStand] = useState<PushStatus | null>(null);
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState<string | null>(null);
  useEffect(() => { pushStatus().then(setStand).catch(() => setStand('kan-niet')); }, []);
  if (stand === null || (alleenAlsUit && (stand === 'aan' || stand === 'kan-niet'))) return null;

  async function doe(actie: () => Promise<void>) {
    setBezig(true); setFout(null);
    try {
      await Promise.race([actie(), new Promise<never>((_, mis) => setTimeout(() => mis(new Error('Dit duurde te lang. Probeer het opnieuw.')), 90_000))]);
    } catch (x) { setFout((x as Error).message); }
    // Ook de stand opnieuw lezen mag de knop niet laten hangen.
    const nieuw = await Promise.race([pushStatus(), new Promise<PushStatus>(r => setTimeout(() => r('uit'), 5000))])
      .catch(() => 'kan-niet' as const);
    setStand(nieuw); setBezig(false);
  }

  const uitleg = stand === 'uit' ? 'Zet meldingen aan, dan zie je meteen als er een werkbon voor je klaarstaat.'
    : stand === 'geblokkeerd' ? 'Meldingen zijn geblokkeerd. Zet ze aan bij de instellingen van je telefoon en open Roof360 opnieuw.'
    : stand === 'beginscherm' ? 'Zet Roof360 op je beginscherm (deelknop, dan "Zet op beginscherm") en open het vanaf daar, dan kun je meldingen aanzetten.'
    : '';
  if (kaart) return (
    <div className="r360-meld">
      <span className="r360-meld__bel" aria-hidden>🔔</span>
      <span className="r360-meld__tekst">{fout ?? uitleg}</span>
      {stand === 'uit' && <button type="button" className="r360-meld__knop" disabled={bezig} onClick={() => doe(pushAanzetten)}>{bezig ? '…' : 'Aanzetten'}</button>}
    </div>
  );

  return (
    <>
      <div className="r360-section">Meldingen</div>
      <IonList inset>
        <IonItem lines={fout ? undefined : 'none'}>
          <IonLabel className="ion-text-wrap">
            {stand === 'aan' && <p>Meldingen staan aan op dit apparaat. Je krijgt een melding als er een werkbon voor je klaarstaat, en elke 30 minuten opnieuw tot je hem accepteert (tussen 7 en 21 uur).</p>}
            {stand === 'uit' && <p>Zet meldingen aan, dan zie je op je telefoon meteen als er een werkbon voor je klaarstaat.</p>}
            {stand === 'geblokkeerd' && <p>Meldingen zijn voor Roof360 geblokkeerd. Zet ze aan bij de instellingen van je telefoon of browser en open Roof360 opnieuw.</p>}
            {stand === 'beginscherm' && <p>Op een iPhone werken meldingen alleen als Roof360 op je beginscherm staat. Tik op de deelknop (vierkant met pijl; in Safari onderin, in Chrome naast het adres), kies <b>Zet op beginscherm</b>, open Roof360 vanaf daar en zet hier meldingen aan.</p>}
            {stand === 'kan-niet' && <p>Deze browser kan geen meldingen tonen. Gebruik een recente versie van Chrome, Safari, Edge of Firefox.</p>}
          </IonLabel>
          {(stand === 'uit' || stand === 'aan') && (
            <IonButton slot="end" fill={stand === 'aan' ? 'clear' : 'solid'} color={stand === 'aan' ? 'medium' : 'primary'} disabled={bezig}
              onClick={() => doe(stand === 'aan' ? pushUitzetten : pushAanzetten)}>
              {bezig ? <IonSpinner name="crescent" /> : stand === 'aan' ? 'Uitzetten' : 'Aanzetten'}
            </IonButton>
          )}
        </IonItem>
        {fout && <IonItem lines="none"><IonText color="danger" className="r360-small ion-text-wrap">{fout}</IonText></IonItem>}
      </IonList>
    </>
  );
}
