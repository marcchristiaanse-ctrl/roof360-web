// Tarieven van het bedrijf (alleen eigenaar of beheerder): uurtarief, reistijd, voorrijkosten,
// opslag op materiaal en standaard btw. Monteurs zien deze bedragen nergens.
import {
  IonBackButton, IonButton, IonButtons, IonContent, IonHeader, IonItem, IonLabel, IonList, IonPage,
  IonSegment, IonSegmentButton, IonSpinner, IonText, IonTitle, IonToggle, IonToolbar,
} from '@ionic/react';
import { useEffect, useState } from 'react';
import { GetalInvoer } from '../components/GetalInvoer';
import { haalTarieven, tarievenBewaren, type Tarieven as TarievenT } from '../werkbon';
import { useBedrijf } from '../useBedrijf';
import { BoekhoudingBlok } from './Boekhouding';
import { KlantTarieven } from './KlantTarieven';
import { Melding, NietIngelogd } from './Gebouwen';
import './Account.css';
import './Gebouwen.css';
import './Werkbon.css';

const leeg: TarievenT = { labour_rate: 0, travel_rate_hour: 0, travel_rate_km: 0, callout_fee: 0, material_markup_pct: 0, vat_pct: 21 };

export default function Tarieven() {
  const { sessie, laden, fout: bedrijfFout, bedrijf } = useBedrijf();
  const t = bedrijf?.tenant_id;
  const beheerder = bedrijf && ['owner', 'admin'].includes(bedrijf.role);
  const [tar, setTar] = useState<TarievenT | null>(null);
  const [fout, setFout] = useState<string | null>(null);
  const [melding, setMelding] = useState<string | null>(null);
  const [bezig, setBezig] = useState(false);

  useEffect(() => {
    if (t && beheerder) haalTarieven(t).then(r => setTar(r ? { ...leeg, ...numeriek(r) } : leeg)).catch(e => { setFout(e.message); setTar(leeg); });
  }, [t, beheerder]);

  const zet = (k: keyof TarievenT) => (n: number | null) => { setMelding(null); setTar(x => ({ ...(x ?? leeg), [k]: n ?? 0 })); };
  // Bloktarieven mogen leeg (= normaal tarief).
  const zetLeeg = (k: keyof TarievenT) => (n: number | null) => { setMelding(null); setTar(x => ({ ...(x ?? leeg), [k]: n })); };

  // Schakelaars alleen tonen als de database ze kent (migratie 0017).
  const schakelaars = tar != null && tar.travel_hours_enabled !== undefined;
  const reisUren = tar?.travel_hours_enabled !== false;
  const reisKm = tar?.travel_km_enabled !== false;
  const zetAan = (k: 'travel_hours_enabled' | 'travel_km_enabled', aan: boolean) => { setMelding(null); setTar(x => ({ ...(x ?? leeg), [k]: aan })); };

  async function bewaar() {
    if (!t || !tar) return;
    setBezig(true); setFout(null); setMelding(null);
    try {
      const { updated_at: _, ...rest } = tar;
      await tarievenBewaren(t, rest);
      setMelding('Tarieven opgeslagen. Ze gelden meteen voor alle werkbonnen.');
    } catch (x) { setFout((x as Error).message); }
    finally { setBezig(false); }
  }

  return (
    <IonPage>
      <IonHeader translucent>
        <IonToolbar>
          <IonButtons slot="start"><IonBackButton defaultHref="/" text="Start" /></IonButtons>
          <IonTitle>Tarieven</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent fullscreen className="r360-form">
        <div className="r360-form__body">
          {laden ? <div className="r360-midden"><IonSpinner name="crescent" /></div>
            : !sessie ? <NietIngelogd />
            : bedrijfFout ? <Melding tekst={bedrijfFout} />
            : !bedrijf ? <Melding tekst="Je bent nog niet actief bij een bedrijf." />
            : !beheerder ? <Melding tekst="Alleen de eigenaar of beheerder van je bedrijf kan de tarieven zien en wijzigen." />
            : tar === null ? <div className="r360-midden"><IonSpinner name="crescent" /></div>
            : <>
              {fout && <IonList inset><IonItem><IonText color="danger" className="r360-small ion-text-wrap">{fout}</IonText></IonItem></IonList>}
              {melding && <IonList inset><IonItem><IonText color="success" className="r360-small">{melding}</IonText></IonItem></IonList>}

              <div className="r360-section">Arbeid (ex btw)</div>
              <IonList inset>
                <IonItem><GetalInvoer label="Uurtarief monteur (€ per uur)" waarde={tar.labour_rate} onWijzig={zet('labour_rate')} /></IonItem>
                <IonItem><GetalInvoer label="Voorrijkosten per werkbon (€, 0 = geen)" waarde={tar.callout_fee} onWijzig={zet('callout_fee')} /></IonItem>
                {tar.labour_markup_pct !== undefined && <>
                  <IonItem><GetalInvoer label="Opslag op arbeid (%)" waarde={tar.labour_markup_pct} onWijzig={zet('labour_markup_pct')} /></IonItem>
                  <IonItem lines="none"><IonLabel className="r360-small ion-text-wrap">
                    Komt bovenop het uurtarief (ook avond, weekend en feestdag). 0 = geen opslag.
                  </IonLabel></IonItem>
                </>}
              </IonList>

              <div className="r360-section">Uurtarief monteur per blok (leeg = normaal tarief)</div>
              <IonList inset>
                <IonItem><GetalInvoer label="Avond/nacht 17:00-06:00 (€ per uur)" waarde={tar.labour_rate_evening ?? null} onWijzig={zetLeeg('labour_rate_evening')} /></IonItem>
                <IonItem><GetalInvoer label="Weekend, zaterdag en zondag (€ per uur)" waarde={tar.labour_rate_weekend ?? null} onWijzig={zetLeeg('labour_rate_weekend')} /></IonItem>
                <IonItem><GetalInvoer label="Feestdag (€ per uur)" waarde={tar.labour_rate_holiday ?? null} onWijzig={zetLeeg('labour_rate_holiday')} /></IonItem>
              </IonList>

              <div className="r360-section">Reizen</div>
              <IonList inset>
                {schakelaars && <IonItem>
                  <IonToggle checked={reisUren} onIonChange={e => zetAan('travel_hours_enabled', e.detail.checked)}>Reisuren rekenen</IonToggle>
                </IonItem>}
                {reisUren && <>
                  <IonItem><GetalInvoer label="Reistijd (€ per uur)" waarde={tar.travel_rate_hour} onWijzig={zet('travel_rate_hour')} /></IonItem>
                  <IonItem><GetalInvoer label="Reistijd avond/nacht (€ per uur, leeg = normaal)" waarde={tar.travel_rate_evening ?? null} onWijzig={zetLeeg('travel_rate_evening')} /></IonItem>
                  <IonItem><GetalInvoer label="Reistijd weekend (€ per uur, leeg = normaal)" waarde={tar.travel_rate_weekend ?? null} onWijzig={zetLeeg('travel_rate_weekend')} /></IonItem>
                  <IonItem><GetalInvoer label="Reistijd feestdag (€ per uur, leeg = normaal)" waarde={tar.travel_rate_holiday ?? null} onWijzig={zetLeeg('travel_rate_holiday')} /></IonItem>
                </>}
                {schakelaars && <IonItem>
                  <IonToggle checked={reisKm} onIonChange={e => zetAan('travel_km_enabled', e.detail.checked)}>Kilometervergoeding rekenen</IonToggle>
                </IonItem>}
                {reisKm && <IonItem><GetalInvoer label="Kilometervergoeding (€ per km)" waarde={tar.travel_rate_km} onWijzig={zet('travel_rate_km')} /></IonItem>}
                {schakelaars && <IonItem lines="none"><IonLabel className="r360-small ion-text-wrap">
                  Staat iets uit, dan kan de monteur het niet invullen in de werkbon en telt het niet mee in de prijs.
                </IonLabel></IonItem>}
              </IonList>

              <div className="r360-section">Feestdagen</div>
              <IonList inset>
                <IonItem lines="none"><IonLabel className="r360-small ion-text-wrap">
                  Nieuwjaar, Pasen, Koningsdag, Hemelvaart, Pinksteren en Kerst tellen altijd als feestdag. Bevrijdingsdag (5 mei):
                </IonLabel></IonItem>
                <IonItem>
                  <IonSegment value={tar.liberation_day ?? 'lustrum'} onIonChange={e => { setMelding(null); setTar(x => ({ ...(x ?? leeg), liberation_day: e.detail.value as TarievenT['liberation_day'] })); }}>
                    <IonSegmentButton value="never"><IonLabel>Nooit</IonLabel></IonSegmentButton>
                    <IonSegmentButton value="lustrum"><IonLabel>Om de 5 jaar</IonLabel></IonSegmentButton>
                    <IonSegmentButton value="always"><IonLabel>Elk jaar</IonLabel></IonSegmentButton>
                  </IonSegment>
                </IonItem>
              </IonList>

              <div className="r360-section">Materiaal</div>
              <IonList inset>
                <IonItem><GetalInvoer label="Opslag op inkoopprijs (%)" waarde={tar.material_markup_pct} onWijzig={zet('material_markup_pct')} /></IonItem>
                <IonItem lines="none"><IonLabel className="r360-small ion-text-wrap">
                  Staat er een verkoopprijs in de materiaallijst, dan geldt die. Anders inkoopprijs plus deze opslag.
                </IonLabel></IonItem>
              </IonList>

              <div className="r360-section">Btw</div>
              <IonList inset>
                <IonItem>
                  <IonSegment value={String(tar.vat_pct)} onIonChange={e => zet('vat_pct')(Number(e.detail.value))}>
                    {['21', '9', '0'].map(v => <IonSegmentButton key={v} value={v}><IonLabel>{v}%</IonLabel></IonSegmentButton>)}
                  </IonSegment>
                </IonItem>
              </IonList>

              <div className="r360-form__actions">
                <IonButton expand="block" disabled={bezig} onClick={bewaar}>{bezig ? <IonSpinner name="crescent" /> : 'Tarieven opslaan'}</IonButton>
              </div>
              <p className="r360-uitleg">Monteurs zien deze bedragen niet. Kantoor (eigenaar, beheerder, planner) ziet in elke werkbon wat hij kost.</p>
              {t && <KlantTarieven t={t} standaard={tar} />}
              {t && <BoekhoudingBlok t={t} />}
            </>}
        </div>
      </IonContent>
    </IonPage>
  );
}

// Supabase geeft numeric soms als tekst terug.
function numeriek(r: TarievenT): TarievenT {
  const n = (x: unknown) => (x == null ? 0 : Number(x));
  const o = (x: unknown) => (x == null ? null : Number(x));
  return { labour_rate: n(r.labour_rate), travel_rate_hour: n(r.travel_rate_hour), travel_rate_km: n(r.travel_rate_km),
    callout_fee: n(r.callout_fee), material_markup_pct: n(r.material_markup_pct), vat_pct: n(r.vat_pct), updated_at: r.updated_at,
    labour_rate_evening: o(r.labour_rate_evening), labour_rate_weekend: o(r.labour_rate_weekend), labour_rate_holiday: o(r.labour_rate_holiday),
    travel_rate_evening: o(r.travel_rate_evening), travel_rate_weekend: o(r.travel_rate_weekend), travel_rate_holiday: o(r.travel_rate_holiday),
    liberation_day: r.liberation_day ?? 'lustrum',
    ...(r.labour_markup_pct === undefined ? {} : { labour_markup_pct: n(r.labour_markup_pct) }),
    ...(r.travel_hours_enabled === undefined ? {} : { travel_hours_enabled: r.travel_hours_enabled !== false, travel_km_enabled: r.travel_km_enabled !== false }) };
}
