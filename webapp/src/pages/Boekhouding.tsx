// Boekhouding: grootboekrekening per soort regel en betaaltermijn (alleen eigenaar/beheerder).
// Nodig om straks facturen naar SnelStart te sturen; nu worden de factuurvoorstellen ermee gemaakt.
import { IonButton, IonInput, IonItem, IonLabel, IonList, IonSpinner, IonText, IonToggle } from '@ionic/react';
import { useEffect, useState } from 'react';
import { boekhoudingBewaren, haalBoekhouding, type Boekhouding } from '../boekhouding';
import {
  factuurnummeringBewaren, haalSnelstartStatus, koppelSnelstart, ontkoppelSnelstart, SNELSTART_NIET_KLAAR, type SnelstartStatus,
} from '../snelstart';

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
          <IonLabel className="r360-small ion-text-wrap">Deze nummers gebruikt Roof360 voor het factuurvoorstel en bij het boeken in SnelStart.</IonLabel>
          <IonButton slot="end" disabled={bezig} onClick={bewaar}>{bezig ? <IonSpinner name="crescent" /> : 'Opslaan'}</IonButton>
        </IonItem>
      </>}
    </IonList>
    <SnelstartBlok t={t} />
  </>;
}

// Koppeling met SnelStart (migratie 0041): sleutels invullen en het factuurnummer.
// De sleutels gaan één keer naar de Roof360-server, die ze versleuteld bewaart. Daarna zijn ze nergens meer te zien.
function SnelstartBlok({ t }: { t: string }) {
  const [st, setSt] = useState<SnelstartStatus | null>(null);
  const [fout, setFout] = useState<string | null>(null);
  const [melding, setMelding] = useState<string | null>(null);
  const [bezig, setBezig] = useState<string | null>(null);
  const [koppel, setKoppel] = useState('');
  const [sub, setSub] = useState('');
  const [wijzig, setWijzig] = useState(false);
  const [voorvoegsel, setVoorvoegsel] = useState('');
  const [volgende, setVolgende] = useState('');
  function zet(s: SnelstartStatus) {
    setSt(s); setVoorvoegsel(s.factuur_voorvoegsel ?? ''); setVolgende(s.factuur_volgende == null ? '' : String(s.factuur_volgende));
  }
  useEffect(() => { haalSnelstartStatus(t).then(zet).catch(e => setFout(e.message)); }, [t]);

  async function stap(naam: string, f: () => Promise<SnelstartStatus>, ok: string) {
    setBezig(naam); setFout(null); setMelding(null);
    try { zet(await f()); setMelding(ok); setKoppel(''); setSub(''); setWijzig(false); }
    catch (x) { setFout((x as Error).message); }
    finally { setBezig(null); }
  }
  const nummerOk = /^\d{1,9}$/.test(volgende) && Number(volgende) >= 1;

  if (fout === SNELSTART_NIET_KLAAR) return null;
  return <>
    <div className="r360-section">Koppeling met SnelStart</div>
    <p className="r360-uitleg">Met de koppeling zet je afgeronde werkbonnen met één knop als verkoopboeking in SnelStart (bij Te factureren).
      De klant zoekt Roof360 op met het klantnummer van de opdrachtgever (de relatiecode in SnelStart).</p>
    <IonList inset>
      {fout && <IonItem lines="none"><IonText color="danger" className="r360-small ion-text-wrap">{fout}</IonText></IonItem>}
      {!st ? (!fout && <IonItem lines="none"><IonSpinner name="crescent" /></IonItem>) : <>
        <IonItem lines="full">
          <IonLabel className="ion-text-wrap">
            {st.gekoppeld
              ? <><strong>✓ Gekoppeld</strong>{st.administratie ? ` met ${st.administratie}` : ''}
                  {st.sinds ? <p className="r360-small">sinds {new Date(st.sinds).toLocaleDateString('nl-NL')}</p> : null}</>
              : <strong>Nog niet gekoppeld</strong>}
          </IonLabel>
          {st.gekoppeld && !wijzig && <IonButton slot="end" fill="outline" size="small" onClick={() => setWijzig(true)}>Andere sleutels</IonButton>}
        </IonItem>
        {(!st.gekoppeld || wijzig) && <>
          <IonItem>
            <IonInput label="Koppelingssleutel (uit SnelStart Web, Koppelingen › Maatwerk)" labelPlacement="stacked" type="password"
              autocomplete="off" value={koppel} onIonInput={e => setKoppel(String(e.detail.value ?? ''))} />
          </IonItem>
          <IonItem>
            <IonInput label="Subscription key (primary key uit het ontwikkelaarsportaal)" labelPlacement="stacked" type="password"
              autocomplete="off" value={sub} onIonInput={e => setSub(String(e.detail.value ?? ''))} />
          </IonItem>
          <IonItem lines="none">
            <IonLabel className="r360-small ion-text-wrap">Roof360 test de sleutels meteen bij SnelStart en bewaart ze daarna versleuteld. Je krijgt ze niet meer te zien.</IonLabel>
            <IonButton slot="end" disabled={!!bezig || koppel.trim().length < 16 || sub.trim().length < 16}
              onClick={() => stap('koppel', () => koppelSnelstart(t, koppel, sub), 'Gekoppeld. De sleutels werken.')}>
              {bezig === 'koppel' ? <IonSpinner name="crescent" /> : 'Koppelen'}
            </IonButton>
          </IonItem>
        </>}
        <IonItem>
          <IonInput label="Voorvoegsel factuurnummer (mag leeg)" labelPlacement="stacked" placeholder="bijv. 2026-" maxlength={10}
            value={voorvoegsel} onIonInput={e => { setMelding(null); setVoorvoegsel(String(e.detail.value ?? '').trim()); }} />
        </IonItem>
        <IonItem>
          <IonInput label="Volgende factuurnummer" labelPlacement="stacked" inputmode="numeric" placeholder="bijv. 1001"
            value={volgende} onIonInput={e => { setMelding(null); setVolgende(String(e.detail.value ?? '').replace(/\D/g, '')); }} />
        </IonItem>
        <IonItem lines="none">
          <IonLabel className="r360-small ion-text-wrap">
            Kies een nummer dat nog niet in SnelStart bestaat. {st.volgend_factuurnummer ? `De volgende factuur wordt ${st.volgend_factuurnummer}.` : 'Nog niet ingesteld.'}
          </IonLabel>
          <IonButton slot="end" disabled={!!bezig || !nummerOk}
            onClick={() => stap('nummer', () => factuurnummeringBewaren(t, voorvoegsel, Number(volgende)), 'Factuurnummer opgeslagen.')}>
            {bezig === 'nummer' ? <IonSpinner name="crescent" /> : 'Opslaan'}
          </IonButton>
        </IonItem>
        {melding && <IonItem lines="none"><IonText color="success" className="r360-small">{melding}</IonText></IonItem>}
        {st.gekoppeld && <IonItem lines="none">
          <IonButton slot="end" fill="clear" color="danger" size="small" disabled={!!bezig}
            onClick={() => stap('los', () => ontkoppelSnelstart(t), 'Ontkoppeld. De sleutels zijn verwijderd.')}>Ontkoppelen</IonButton>
        </IonItem>}
      </>}
    </IonList>
  </>;
}
