// "Naar de klant": één blok op de werkbon voor alles wat naar de opdrachtgever of de melder gaat.
// - Korte uitleg (oorzaak, oplossing, eventueel vervolgactie). Kantoor kan hem aanpassen.
// - Schakelaar: werkbon-PDF meesturen (kantoor kiest ook of de kosten erin staan).
// - De link naar de klantpagina (plek op het dak, foto's) gaat altijd mee.
// - Kantoor, ingeklapt: instellingen van de klantpagina (link, onderhoudscontract) en waar de uitleg staat.
// Mag de monteur van de bon zelf versturen (migratie 0032 client_share), nooit met tijd of kosten.
import { IonButton, IonItem, IonLabel, IonList, IonSpinner, IonText, IonTextarea, IonToggle } from '@ionic/react';
import { useEffect, useState } from 'react';
import { supabase } from '../supabase';
import { klantLinkAdres } from '../klantpagina';
import { haalBonTekening, maakBonTekening, pdfTekening } from '../bonTekening';
import { haalUitleg, uitlegBewaren, type Uitleg, type UitlegWijziging } from '../boekhouding';
import { links } from '../details/media';
import {
  haalMedewerkers, haalOpdrachtgevers, haalWerkbonFotos, lokaleFotos, werkbonPrijs, whatsappLink, whatsappNummer,
  type Medewerker, type Melding, type Regel, type Werkbon,
} from '../werkbon';
import { deelOfBewaar, maakWerkbonPdf } from '../werkbonPdf';
import { KlantpaginaInstellingen } from './KlantKantoor';

type Delen = {
  token: string; nummer: string; titel: string; afgerond: boolean; adres: string | null; plaats: string | null;
  uitleg: string | null; referentie: string | null;
  opdrachtgever: { naam: string; email: string | null; besteller?: string | null } | null;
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

export function bericht(d: Delen, link: string, naam: string | null, metPdf = false) {
  const plek = [d.adres, d.plaats].filter(Boolean).join(', ');
  return [
    naam ? `Beste ${naam},` : 'Goedendag,',
    '',
    `Wij zijn ${plek ? `bij ${plek} ` : ''}aan het werk geweest (werkbon ${d.nummer}${d.referentie ? `, uw referentie ${d.referentie}` : ''}).`,
    ...(d.uitleg ? ['', d.uitleg] : []),
    ...(metPdf ? ['', 'In de bijlage vindt u de werkbon.'] : []),
    '',
    `Op deze pagina ziet u de plek op het dak${d.afgerond ? ' en foto\'s van het werk' : ''}. U hoeft niet in te loggen:`,
    link,
    '',
    'Met vriendelijke groet,',
    ...(d.afzender ? [d.afzender] : []),
    d.bedrijf,
  ].join('\n');
}

export function NaarDeKlant({ t, bon, melding, adres, bedrijf, regels, kantoor, verversSleutel, ligging }: {
  t: string; bon: Werkbon; melding: Melding | null; adres: string; bedrijf: string; regels: Regel[]; kantoor: boolean;
  /** Verandert als oorzaak/oplossing/vervolg verandert: dan loopt de automatische uitleg mee. */
  verversSleutel: string;
  ligging?: { latitude?: number | null; longitude?: number | null } | null;
}) {
  const [u, setU] = useState<Uitleg | null>(null);          // kantoor: de uitleg met schakelaars
  const [tekst, setTekst] = useState('');
  const [metPdf, setMetPdf] = useState(false);
  const [metKosten, setMetKosten] = useState(false);
  const [d, setD] = useState<Delen | null>(null);
  const [bezig, setBezig] = useState<string | null>(null);
  const [fout, setFout] = useState<string | null>(null);
  const [melding2, setMelding2] = useState<string | null>(null);
  const [instellingen, setInstellingen] = useState(false);

  useEffect(() => {
    if (!kantoor) return;
    haalUitleg(t, bon.id).then(n => { setU(n); setTekst(n.tekst ?? ''); }).catch(e => setFout(e.message));
  }, [t, bon.id, verversSleutel, kantoor]);
  // Het bericht opnieuw laten maken als het werk op de bon verandert.
  useEffect(() => { setD(null); setMelding2(null); }, [verversSleutel]);

  async function bewaarUitleg(w: UitlegWijziging, wat: string) {
    setBezig(wat); setFout(null);
    try {
      const n = await uitlegBewaren(t, bon.id, w);
      setU(n); setTekst(n.tekst ?? '');
    } catch (x) { setFout((x as Error).message); }
    finally { setBezig(null); }
  }

  async function maak() {
    setBezig('maak'); setFout(null); setMelding2(null);
    try {
      // Kantoor: zorg eerst dat het dak een tekening heeft, anders is de klantpagina leeg.
      if (kantoor && !(await haalBonTekening(t, bon.building_id).catch(() => null)))
        await maakBonTekening(t, { id: bon.building_id, ...ligging }, true).catch(() => null);
      setD(await haalDelen(t, bon.id));
    } catch (x) { setFout((x as Error).message); }
    finally { setBezig(null); }
  }

  const link = d ? klantLinkAdres(d.token) : '';
  // Kantoor kan de uitleg uitzetten (bericht en PDF); de monteur stuurt hem altijd mee.
  // Kantoor: precies de tekst uit het vak hierboven.
  const dd = d && kantoor && u ? { ...d, uitleg: u.op_mail ? u.tekst : null } : d;
  // Aanhef past bij wie het krijgt: de besteller of de melder met naam, anders zonder naam (0036).
  const naamMail = d?.opdrachtgever?.email ? d.opdrachtgever.besteller ?? null : d?.melder?.naam ?? null;
  const tekstMail = dd ? bericht(dd, link, naamMail, metPdf) : '';
  const tekstMelder = dd ? bericht(dd, link, dd.melder?.naam ?? null, metPdf) : '';
  const onderwerp = d ? `Werkbon ${d.nummer}${d.adres ? ` - ${d.adres}` : ''}` : '';
  const mail = d?.opdrachtgever?.email ?? d?.melder?.email ?? null;
  const mailNaam = d?.opdrachtgever?.email ? (d.opdrachtgever.besteller ? `${d.opdrachtgever.besteller} (${d.opdrachtgever.naam})` : d.opdrachtgever.naam) : d?.melder?.naam;
  const wa = whatsappNummer(d?.melder?.telefoon);

  async function zonderPdfDelen() {
    const n = navigator as Navigator & { share?: (x: ShareData) => Promise<void> };
    try {
      if (n.share) { await n.share({ title: onderwerp, text: tekstMail }); setMelding2('Gedeeld.'); return; }
    } catch (x) { if ((x as Error).name === 'AbortError') return; }
    try { await navigator.clipboard.writeText(tekstMail); setMelding2('Gekopieerd. Plak het in je mail of WhatsApp.'); }
    catch { setMelding2('Kopiëren lukte niet; selecteer de tekst hierboven.'); }
  }

  async function metPdfDelen() {
    if (!d) return;
    setBezig('pdf'); setFout(null); setMelding2(null);
    try {
      const kosten = kantoor && metKosten;
      const [fotos, prijs, mensen, opdrachtgevers] = await Promise.all([
        haalWerkbonFotos(bon.id),
        kosten ? werkbonPrijs(t, bon.id) : Promise.resolve(null),
        bon.assigned_user_id ? haalMedewerkers(t).catch(() => [] as Medewerker[]) : Promise.resolve([] as Medewerker[]),
        kantoor && bon.client_party_id ? haalOpdrachtgevers(t).catch(() => []) : Promise.resolve([]),
      ]);
      const kort = dd?.uitleg ?? null;   // "In het kort" bovenaan de PDF
      const url = { ...(await links(fotos.map(f => f.storage_path)).catch(() => ({}))), ...(await lokaleFotos(bon.id)) } as Record<string, string>;
      const pdf = await maakWerkbonPdf({
        bon, melding, adres, bedrijf, regels, prijs, uitleg: kort,
        monteur: mensen.find(m => m.user_id === bon.assigned_user_id)?.name ?? null,
        opdrachtgever: opdrachtgevers.find(o => o.id === bon.client_party_id) ?? null,
        besteller: d.opdrachtgever?.besteller ?? null,
        tekening: await pdfTekening(t, bon),
        klantLink: link,
        fotos: fotos.filter(f => url[f.storage_path]).map(f => ({ url: url[f.storage_path], toelichting: f.caption, fase: f.phase ?? null })),
        handtekening: bon.signature_path ? (await links([bon.signature_path]).catch(() => ({} as Record<string, string>)))[bon.signature_path] ?? null : null,
      });
      const r = await deelOfBewaar(pdf, tekstMail);
      if (r === 'gedeeld') setMelding2('Gedeeld.');
      else if (r === 'bewaard') {
        // Computer: de PDF gaat naar downloads; de tekst zetten we klaar om te plakken.
        const gekopieerd = await navigator.clipboard.writeText(tekstMail).then(() => true, () => false);
        setMelding2(`De PDF staat in je downloads.${gekopieerd ? ' De tekst is gekopieerd: plak hem in je mail en voeg de PDF toe.' : ''}`);
      }
    } catch (x) { setFout((x as Error).message); }
    finally { setBezig(null); }
  }

  const gewijzigd = u && tekst.trim() !== (u.tekst ?? '');
  return <>
    <div className="r360-section">Naar de klant</div>
    <IonList inset>
      {kantoor && (u ? <>
        <IonItem>
          <IonTextarea label={u.eigen ? 'Korte uitleg (eigen tekst)' : 'Korte uitleg (automatisch)'} labelPlacement="stacked" autoGrow rows={2}
            maxlength={600} value={tekst}
            placeholder="Vul oorzaak en oplossing in, dan verschijnt hier vanzelf een korte uitleg."
            onIonInput={e => setTekst(String(e.detail.value ?? ''))} />
        </IonItem>
        {(gewijzigd || u.eigen) && <IonItem lines="none">
          {u.eigen && !gewijzigd && <IonButton slot="start" fill="clear" size="small" disabled={!!bezig}
            onClick={() => bewaarUitleg({ tekst: null }, 'tekst')}>Terug naar automatisch</IonButton>}
          {gewijzigd && <IonButton slot="end" size="small" disabled={!!bezig}
            onClick={() => bewaarUitleg({ tekst: tekst.trim() || null }, 'tekst')}>{bezig === 'tekst' ? <IonSpinner name="crescent" /> : 'Tekst bewaren'}</IonButton>}
        </IonItem>}
      </> : !fout && <IonItem lines="none"><IonSpinner name="crescent" /></IonItem>)}

      <IonItem>
        <IonToggle checked={metPdf} onIonChange={e => setMetPdf(e.detail.checked)}>Werkbon als PDF meesturen</IonToggle>
      </IonItem>
      {kantoor && metPdf && <IonItem>
        <IonToggle checked={metKosten} onIonChange={e => setMetKosten(e.detail.checked)}>Kosten in de PDF</IonToggle>
      </IonItem>}

      {!d ? (
        <IonItem lines="none">
          <IonLabel className="ion-text-wrap r360-small">Uitleg en de link naar de plek op het dak{['completed', 'invoiced'].includes(bon.status) ? ' met foto\'s' : ''} gaan altijd mee.</IonLabel>
          <IonButton slot="end" disabled={!!bezig} onClick={maak}>{bezig === 'maak' ? <IonSpinner name="crescent" /> : 'Bericht maken'}</IonButton>
        </IonItem>
      ) : <>
        <IonItem lines="none">
          <details className="r360-wb-voorbeeld">
            <summary>Bekijk het bericht</summary>
            <pre className="r360-wb-bericht">{tekstMail}</pre>
          </details>
        </IonItem>
        <IonItem lines="none">
          <div className="r360-wb-deelknoppen">
            {metPdf ? <IonButton size="small" disabled={!!bezig} onClick={metPdfDelen}>
              {bezig === 'pdf' ? <IonSpinner name="crescent" /> : 'Delen met PDF'}</IonButton>
              : <>
                {mail && <IonButton size="small" href={`mailto:${mail}?subject=${encodeURIComponent(onderwerp)}&body=${encodeURIComponent(tekstMail)}`}>
                  Mail{mailNaam ? ` naar ${mailNaam}` : ''}</IonButton>}
                {wa && <IonButton size="small" fill="outline" href={whatsappLink(wa, tekstMelder)} target="_blank">WhatsApp{d.melder?.naam ? ` naar ${d.melder.naam}` : ''}</IonButton>}
                <IonButton size="small" fill="outline" onClick={zonderPdfDelen}>Delen of kopiëren</IonButton>
              </>}
          </div>
        </IonItem>
        {metPdf && <IonItem lines="none"><IonLabel className="ion-text-wrap r360-small">Kies daarna zelf mail of WhatsApp; de PDF gaat als bijlage mee.</IonLabel></IonItem>}
      </>}
      {melding2 && <IonItem lines="none"><IonText color="success" className="r360-small ion-text-wrap">{melding2}</IonText></IonItem>}
      {fout && <IonItem lines="none"><IonText color="danger" className="r360-small ion-text-wrap">{fout}</IonText></IonItem>}

      {kantoor && <>
        <IonItem button detail={false} lines={instellingen ? 'full' : 'none'} onClick={() => setInstellingen(!instellingen)}>
          <IonLabel className="r360-small r360-inklap__label">Instellingen klantpagina en uitleg</IonLabel>
          <span slot="end" className={`r360-inklap__pijl${instellingen ? ' is-open' : ''}`} aria-hidden>›</span>
        </IonItem>
        {instellingen && <>
          <KlantpaginaInstellingen t={t} gebouwId={bon.building_id} ligging={ligging} sleutel={d?.token} />
          {u && <>
            <IonItem>
              <IonToggle checked={u.op_mail} disabled={!!bezig} onIonChange={e => bewaarUitleg({ op_mail: e.detail.checked }, 'mail')}>Uitleg meesturen (bericht en PDF)</IonToggle>
            </IonItem>
            <IonItem lines="none">
              <IonToggle checked={u.op_factuur} disabled={!!bezig} onIonChange={e => bewaarUitleg({ op_factuur: e.detail.checked }, 'factuur')}>Uitleg op de factuur</IonToggle>
            </IonItem>
          </>}
        </>}
      </>}
    </IonList>
  </>;
}
