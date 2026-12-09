// Afwijkende tarieven per opdrachtgever (alleen eigenaar of beheerder, op de pagina Tarieven).
// Leeg veld = het standaardtarief van het bedrijf. De prijs zelf rekent de database uit (work_order_price);
// monteurs zien hier niets van.
import { IonButton, IonItem, IonLabel, IonList, IonNote, IonSelect, IonSelectOption, IonSpinner, IonText } from '@ionic/react';
import { useEffect, useState } from 'react';
import { GetalInvoer } from '../components/GetalInvoer';
import {
  euro, haalKlantTarieven, haalOpdrachtgevers, KLANTTARIEF_VELDEN, klantTariefBewaren,
  type KlantTarief, type Opdrachtgever, type Tarieven,
} from '../werkbon';

type Veld = typeof KLANTTARIEF_VELDEN[number];
const namen: Record<Veld, string> = {
  labour_rate: 'Uurtarief monteur (€ per uur)', travel_rate_hour: 'Reistijd (€ per uur)', travel_rate_km: 'Kilometervergoeding (€ per km)',
  callout_fee: 'Voorrijkosten (€)', material_markup_pct: 'Opslag materiaal (%)', labour_markup_pct: 'Opslag arbeid (%)',
};
const isProcent = (k: Veld) => k.endsWith('_pct');
const leegTarief = (party_id: string, party_name?: string): KlantTarief =>
  ({ party_id, party_name, labour_rate: null, travel_rate_hour: null, travel_rate_km: null, callout_fee: null, material_markup_pct: null, labour_markup_pct: null });

export function KlantTarieven({ t, standaard }: { t: string; standaard: Tarieven }) {
  const [lijst, setLijst] = useState<KlantTarief[] | null>(null);
  const [klanten, setKlanten] = useState<Opdrachtgever[]>([]);
  const [fout, setFout] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);

  const laad = () => haalKlantTarieven(t).then(setLijst).catch(e => { setFout((e as Error).message); setLijst([]); });
  useEffect(() => { laad(); haalOpdrachtgevers(t).then(setKlanten).catch(() => setKlanten([])); }, [t]);

  const zonder = klanten.filter(k => !lijst?.some(r => r.party_id === k.id));
  const standaardTekst = (k: Veld) => {
    const v = (standaard as unknown as Record<string, number | undefined>)[k] ?? 0;
    return isProcent(k) ? `${String(v).replace('.', ',')}%` : euro(v);
  };

  return <>
    <div className="r360-section">Afwijkende tarieven per opdrachtgever</div>
    <IonList inset>
      <IonItem lines="none"><IonLabel className="r360-small ion-text-wrap">
        Spreek je met een opdrachtgever andere tarieven af, zet die hier. Wat je leeg laat, blijft het standaardtarief hierboven.
        Avond, weekend en feestdag schuiven naar verhouding mee met een ander uurtarief.
      </IonLabel></IonItem>
      {fout && <IonItem lines="none"><IonText color="danger" className="r360-small ion-text-wrap">{fout}</IonText></IonItem>}
      {lijst === null ? <IonItem lines="none"><IonSpinner name="crescent" /></IonItem> : <>
        {lijst.map(r => (
          <KlantRij key={r.party_id} t={t} r={r} open={open === r.party_id} openen={v => setOpen(v ? r.party_id : null)}
            standaardTekst={standaardTekst} klaar={() => { setOpen(null); laad(); }} />
        ))}
        {!fout && zonder.length > 0 && (
          <IonItem lines="none">
            <IonSelect label="Opdrachtgever toevoegen" labelPlacement="stacked" interface="action-sheet" placeholder="Kies een opdrachtgever"
              value={null} onIonChange={e => {
                const k = klanten.find(x => x.id === e.detail.value);
                if (!k) return;
                setLijst(l => [...(l ?? []), leegTarief(k.id, k.company_name)]); setOpen(k.id);
              }}>
              {zonder.map(k => <IonSelectOption key={k.id} value={k.id}>{k.company_name}</IonSelectOption>)}
            </IonSelect>
          </IonItem>
        )}
      </>}
    </IonList>
  </>;
}

function KlantRij({ t, r, open, openen, standaardTekst, klaar }: {
  t: string; r: KlantTarief; open: boolean; openen: (v: boolean) => void; standaardTekst: (k: Veld) => string; klaar: () => void;
}) {
  const [w, setW] = useState<KlantTarief>(r);
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState<string | null>(null);
  useEffect(() => { if (open) { setW(r); setFout(null); } }, [open]);

  const afwijkend = KLANTTARIEF_VELDEN.filter(k => r[k] != null)
    .map(k => `${namen[k].replace(/ \(.*\)$/, '').toLowerCase()} ${isProcent(k) ? `${String(r[k]).replace('.', ',')}%` : euro(r[k])}`);

  async function bewaar(leeg = false) {
    setBezig(true); setFout(null);
    try {
      await klantTariefBewaren(t, r.party_id, Object.fromEntries(KLANTTARIEF_VELDEN.map(k => [k, leeg ? null : w[k]])));
      klaar();
    } catch (x) { setFout((x as Error).message); }
    finally { setBezig(false); }
  }

  return <>
    <IonItem button={!open} detail={!open} onClick={() => !open && openen(true)} lines={open ? 'none' : undefined}>
      <IonLabel className="ion-text-wrap">
        <h3 className="r360-row-title">{r.party_name ?? 'Opdrachtgever'}</h3>
        <p>{afwijkend.length ? afwijkend.join(' · ') : 'Nog niets ingevuld'}</p>
      </IonLabel>
    </IonItem>
    {open && <>
      {KLANTTARIEF_VELDEN.map(k => (
        <IonItem key={k}>
          <GetalInvoer label={namen[k]} waarde={w[k]} onWijzig={n => setW(x => ({ ...x, [k]: n }))} />
          <IonNote slot="end" className="r360-small">standaard {standaardTekst(k)}</IonNote>
        </IonItem>
      ))}
      {fout && <IonItem lines="none"><IonText color="danger" className="r360-small ion-text-wrap">{fout}</IonText></IonItem>}
      <IonItem lines="full">
        <IonButton slot="start" disabled={bezig} onClick={() => bewaar()}>{bezig ? <IonSpinner name="crescent" /> : 'Bewaren'}</IonButton>
        <IonButton slot="start" fill="clear" onClick={klaar}>Annuleren</IonButton>
        <IonButton slot="end" fill="clear" color="danger" disabled={bezig} onClick={() => bewaar(true)}>Afspraak weg</IonButton>
      </IonItem>
    </>}
  </>;
}
