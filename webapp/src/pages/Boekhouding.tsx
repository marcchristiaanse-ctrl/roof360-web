// Boekhouding: grootboekrekening per soort regel en betaaltermijn (alleen eigenaar/beheerder).
// Nodig om straks facturen naar SnelStart te sturen; nu worden de factuurvoorstellen ermee gemaakt.
import { IonButton, IonInput, IonItem, IonLabel, IonList, IonSpinner, IonText, IonToggle } from '@ionic/react';
import { useEffect, useState } from 'react';
import { boekhoudingBewaren, haalBoekhouding, type Boekhouding } from '../boekhouding';

const velden: { k: keyof Boekhouding; label: string; voorbeeld: string }[] = [
  { k: 'ledger_labour', label: 'Arbeid (uren)', voorbeeld: 'bijv. 8000' },
  { k: 'ledger_travel', label: 'Reizen (reistijd en km)', voorbeeld: 'bijv. 8000' },
  { k: 'ledger_material', label: 'Materiaal', voorbeeld: 'bijv. 8010' },
  { k: 'ledger_other', label: 'Overig (bijv. hoogwerker)', voorbeeld: 'bijv. 8020' },
  { k: 'ledger_callout', label: 'Voorrijkosten', voorbeeld: 'bijv. 8000' },
];

export function BoekhoudingBlok({ t }: { t: string }) {
  const [b, setB] = useState<Boekhouding | null>(null);
  const [fout, setFout] = useState<string | null>(null);
  const [melding, setMelding] = useState<string | null>(null);
  const [bezig, setBezig] = useState(false);
  useEffect(() => { haalBoekhouding(t).then(setB).catch(e => setFout(e.message)); }, [t]);

  async function bewaar() {
    if (!b) return;
    setBezig(true); setFout(null); setMelding(null);
    try {
      await boekhoudingBewaren(t, { ...b, payment_days: Math.max(0, Math.min(365, Math.round(Number(b.payment_days) || 0))) });
      setMelding('Opgeslagen. De factuurvoorstellen gebruiken dit meteen.');
    } catch (x) { setFout((x as Error).message); }
    finally { setBezig(false); }
  }

  return <>
    <div className="r360-section">Boekhouding (SnelStart)</div>
    <p className="r360-uitleg">Op welke grootboekrekening in SnelStart komt de omzet? Vul het nummer in zoals het in SnelStart staat.
      Het klantnummer van een opdrachtgever (bij Opdrachtgevers) is de relatiecode in SnelStart.</p>
    <IonList inset>
      {fout && <IonItem lines="none"><IonText color="danger" className="r360-small ion-text-wrap">{fout}</IonText></IonItem>}
      {!b ? (!fout && <IonItem lines="none"><IonSpinner name="crescent" /></IonItem>) : <>
        {velden.map(v => (
          <IonItem key={v.k}>
            <IonInput label={v.label} labelPlacement="stacked" placeholder={v.voorbeeld} inputmode="numeric" maxlength={20}
              value={String(b[v.k] ?? '')} onIonInput={e => { setMelding(null); setB({ ...b, [v.k]: String(e.detail.value ?? '').trim() }); }} />
          </IonItem>
        ))}
        <IonItem>
          <IonInput label="Betaaltermijn (dagen)" labelPlacement="stacked" inputmode="numeric" value={String(b.payment_days)}
            onIonInput={e => { setMelding(null); setB({ ...b, payment_days: Number(String(e.detail.value ?? '').replace(/\D/g, '')) || 0 }); }} />
        </IonItem>
        <IonItem lines="none">
          <IonLabel className="r360-small ion-text-wrap">Korte uitleg voor de klant (oorzaak, oplossing en eventuele vervolgactie). Dit is de standaard; per werkbon kun je het anders zetten.</IonLabel>
        </IonItem>
        <IonItem>
          <IonToggle checked={b.note_on_mail ?? true} onIonChange={e => { setMelding(null); setB({ ...b, note_on_mail: e.detail.checked }); }}>Uitleg in de mail en PDF</IonToggle>
        </IonItem>
        <IonItem>
          <IonToggle checked={b.note_on_invoice ?? true} onIonChange={e => { setMelding(null); setB({ ...b, note_on_invoice: e.detail.checked }); }}>Uitleg op de factuur</IonToggle>
        </IonItem>
        {melding && <IonItem lines="none"><IonText color="success" className="r360-small">{melding}</IonText></IonItem>}
        <IonItem lines="none">
          <IonLabel className="r360-small ion-text-wrap">Nog niet gekoppeld: Roof360 zet de factuur klaar, jij boekt hem nog zelf in SnelStart.</IonLabel>
          <IonButton slot="end" disabled={bezig} onClick={bewaar}>{bezig ? <IonSpinner name="crescent" /> : 'Opslaan'}</IonButton>
        </IonItem>
      </>}
    </IonList>
  </>;
}
