// Klantpagina naar de opdrachtgever sturen (migratie 0032). Mag de monteur van de bon zelf doen
// (snel en korte lijnen), en kantoor ook. Er gaat alleen mee: wat de oorzaak was, wat er gedaan is,
// eventueel de vervolgactie, en de link naar de klantpagina met de plek op het dak en de foto's.
// Nooit tijd of kosten.
import { IonButton, IonItem, IonLabel, IonList, IonSpinner, IonText } from '@ionic/react';
import { useState } from 'react';
import { supabase } from '../supabase';
import { klantLinkAdres } from '../klantpagina';
import { whatsappLink, whatsappNummer, type Werkbon } from '../werkbon';

type Delen = {
  token: string; nummer: string; titel: string; afgerond: boolean; adres: string | null; plaats: string | null;
  uitleg: string | null; referentie: string | null;
  opdrachtgever: { naam: string; email: string | null } | null;
  melder: { naam: string | null; email: string | null; telefoon: string | null } | null;
  afzender: string | null; bedrijf: string;
};

async function haalDelen(t: string, werkbonId: string): Promise<Delen> {
  const { data, error } = await supabase.rpc('client_share', { p_tenant_id: t, p_work_order_id: werkbonId });
  if (error) {
    if (/client_share/.test(error.message) && /does not exist|not find|schema cache/i.test(error.message))
      throw new Error('Dit staat nog niet klaar in Supabase. Plak eerst de SQL van stap 0032.');
    if (/insufficient privileges|only the assigned/.test(error.message)) throw new Error('Alleen de monteur van deze bon of kantoor kan dit versturen.');
    throw new Error(error.message);
  }
  return data as Delen;
}

export function bericht(d: Delen, link: string, naam: string | null) {
  const plek = [d.adres, d.plaats].filter(Boolean).join(', ');
  return [
    naam ? `Beste ${naam},` : 'Goedendag,',
    '',
    `Wij zijn ${plek ? `bij ${plek} ` : ''}aan het werk geweest (werkbon ${d.nummer}${d.referentie ? `, uw referentie ${d.referentie}` : ''}).`,
    ...(d.uitleg ? ['', d.uitleg] : []),
    '',
    `Op deze pagina ziet u de plek op het dak${d.afgerond ? ' en foto\'s van het werk' : ''}. U hoeft niet in te loggen:`,
    link,
    '',
    'Met vriendelijke groet,',
    ...(d.afzender ? [d.afzender] : []),
    d.bedrijf,
  ].join('\n');
}

export function DelenOpdrachtgever({ t, bon }: { t: string; bon: Werkbon }) {
  const [d, setD] = useState<Delen | null>(null);
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState<string | null>(null);
  const [melding, setMelding] = useState<string | null>(null);

  async function maak() {
    setBezig(true); setFout(null); setMelding(null);
    try { setD(await haalDelen(t, bon.id)); }
    catch (x) { setFout((x as Error).message); }
    finally { setBezig(false); }
  }

  const link = d ? klantLinkAdres(d.token) : '';
  // Aanhef past bij wie het krijgt: mail naar de opdrachtgever zonder naam, aan de melder met naam.
  const tekst = d ? bericht(d, link, d.opdrachtgever?.email ? null : d.melder?.naam ?? null) : '';
  const tekstMelder = d ? bericht(d, link, d.melder?.naam ?? null) : '';
  const onderwerp = d ? `Werkbon ${d.nummer}${d.adres ? ` - ${d.adres}` : ''}` : '';
  // Mail naar de opdrachtgever; anders naar de melder.
  const mail = d?.opdrachtgever?.email ?? d?.melder?.email ?? null;
  const mailNaam = d?.opdrachtgever?.email ? d.opdrachtgever.naam : d?.melder?.naam;
  const wa = whatsappNummer(d?.melder?.telefoon);

  async function delen() {
    const n = navigator as Navigator & { share?: (x: ShareData) => Promise<void> };
    try {
      if (n.share) { await n.share({ title: onderwerp, text: tekst }); setMelding('Gedeeld.'); return; }
    } catch (x) { if ((x as Error).name === 'AbortError') return; }
    try { await navigator.clipboard.writeText(tekst); setMelding('Gekopieerd. Plak het in je mail of WhatsApp.'); }
    catch { setMelding('Kopiëren lukte niet; selecteer de tekst hierboven.'); }
  }

  return <>
    <div className="r360-section">Naar opdrachtgever sturen</div>
    <IonList inset>
      {!d ? <IonItem lines="none">
        <IonLabel className="ion-text-wrap r360-small">
          Stuur de opdrachtgever de oorzaak, wat er gedaan is en een link naar de plek op het dak met foto's. Zonder tijd en kosten.
          {!['completed', 'invoiced'].includes(bon.status) && ' De foto\'s verschijnen op die pagina zodra de werkbon is afgerond.'}
        </IonLabel>
        <IonButton slot="end" disabled={bezig} onClick={maak}>{bezig ? <IonSpinner name="crescent" /> : 'Bericht maken'}</IonButton>
      </IonItem> : <>
        <IonItem lines="full">
          <IonLabel className="ion-text-wrap"><pre className="r360-wb-bericht">{tekst}</pre></IonLabel>
        </IonItem>
        <IonItem lines="none">
          <div className="r360-wb-deelknoppen">
            {mail && <IonButton size="small" href={`mailto:${mail}?subject=${encodeURIComponent(onderwerp)}&body=${encodeURIComponent(tekst)}`}>
              Mail{mailNaam ? ` naar ${mailNaam}` : ''}</IonButton>}
            {wa && <IonButton size="small" fill="outline" href={whatsappLink(wa, tekstMelder)} target="_blank">WhatsApp{d.melder?.naam ? ` naar ${d.melder.naam}` : ''}</IonButton>}
            <IonButton size="small" fill="outline" onClick={delen}>Delen of kopiëren</IonButton>
          </div>
        </IonItem>
        {melding && <IonItem lines="none"><IonText color="success" className="r360-small">{melding}</IonText></IonItem>}
      </>}
      {fout && <IonItem lines="none"><IonText color="danger" className="r360-small ion-text-wrap">{fout}</IonText></IonItem>}
    </IonList>
  </>;
}
