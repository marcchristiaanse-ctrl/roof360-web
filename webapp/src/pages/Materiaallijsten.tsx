// Materiaallijsten uit Excel inlezen (alleen eigenaar of beheerder). Elke lijst heeft een naam,
// bijvoorbeeld "Bauder 2026". Dezelfde naam opnieuw inlezen vervangt die lijst.
// Na het inlezen is de lijst niet meer in zijn geheel te zien: monteurs zoeken in de werkbon.
import {
  IonBackButton, IonButton, IonButtons, IonContent, IonHeader, IonInput, IonItem, IonLabel, IonList,
  IonNote, IonPage, IonSelect, IonSelectOption, IonSpinner, IonText, IonTitle, IonToggle, IonToolbar,
} from '@ionic/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { leesBestand, maakArtikelen, raadKolommen, velden, zoekKop, type Tabel, type Veld } from '../excel';
import { haalLijsten, lijstAanUit, lijstInlezen, lijstWeg, zoekArtikelen, type Artikel, type Lijst } from '../werkbon';
import { useBedrijf } from '../useBedrijf';
import { Melding, NietIngelogd } from './Gebouwen';
import { datumKort } from './Projecten';
import './Account.css';
import './Gebouwen.css';
import './Werkbon.css';

export default function Materiaallijsten() {
  const { sessie, laden, fout: bedrijfFout, bedrijf } = useBedrijf();
  const t = bedrijf?.tenant_id;
  const beheerder = bedrijf && ['owner', 'admin'].includes(bedrijf.role);
  const [lijsten, setLijsten] = useState<Lijst[] | null>(null);
  const [fout, setFout] = useState<string | null>(null);
  const [melding, setMelding] = useState<string | null>(null);

  const [bestand, setBestand] = useState<File | null>(null);
  const [tabel, setTabel] = useState<Tabel | null>(null);
  const [kop, setKop] = useState(0);
  const [kolom, setKolom] = useState<Record<Veld, number> | null>(null);
  const [naam, setNaam] = useState('');
  const [bezig, setBezig] = useState(false);
  const [weg, setWeg] = useState<string | null>(null);
  const kiezer = useRef<HTMLInputElement>(null);

  const ververs = () => { if (t && beheerder) haalLijsten(t).then(setLijsten).catch(e => setFout(e.message)); };
  useEffect(ververs, [t, beheerder]);

  async function open(b: File, blad?: string) {
    setFout(null); setMelding(null);
    try {
      const tb = await leesBestand(b, blad);
      const k = zoekKop(tb.rijen);
      setBestand(b); setTabel(tb); setKop(k); setKolom(raadKolommen(tb.rijen[k] ?? []));
      if (!blad) setNaam(b.name.replace(/\.(xlsx|csv|txt)$/i, ''));
    } catch (x) { setFout((x as Error).message); setTabel(null); }
    finally { if (kiezer.current) kiezer.current.value = ''; }
  }

  const resultaat = useMemo(() => (tabel && kolom ? maakArtikelen(tabel.rijen, kop, kolom) : null), [tabel, kop, kolom]);
  const kopjes = tabel?.rijen[kop] ?? [];

  async function inlezen() {
    if (!t || !resultaat || !bestand) return;
    setBezig(true); setFout(null);
    try {
      const r = await lijstInlezen(t, naam.trim(), bestand.name, resultaat.goed);
      setMelding(`Lijst "${naam.trim()}" ingelezen: ${r.articles} artikelen.`);
      setTabel(null); setBestand(null); ververs();
    } catch (x) { setFout((x as Error).message); }
    finally { setBezig(false); }
  }

  return (
    <IonPage>
      <IonHeader translucent>
        <IonToolbar>
          <IonButtons slot="start"><IonBackButton defaultHref="/" text="Start" /></IonButtons>
          <IonTitle>Materiaallijsten</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent fullscreen className="r360-form">
        <div className="r360-form__body">
          {laden ? <div className="r360-midden"><IonSpinner name="crescent" /></div>
            : !sessie ? <NietIngelogd />
            : bedrijfFout ? <Melding tekst={bedrijfFout} />
            : !bedrijf ? <Melding tekst="Je bent nog niet actief bij een bedrijf." />
            : !beheerder ? <Melding tekst="Alleen de eigenaar of beheerder van je bedrijf kan materiaallijsten inlezen. In de werkbon kun je wel materiaal zoeken." />
            : <>
              {melding && <IonList inset><IonItem><IonText color="success" className="r360-small">{melding}</IonText></IonItem></IonList>}
              {fout && <IonList inset><IonItem><IonText color="danger" className="r360-small ion-text-wrap">{fout}</IonText></IonItem></IonList>}

              {!tabel ? <>
                <div className="r360-section">Lijsten van je bedrijf</div>
                {lijsten === null ? <div className="r360-midden"><IonSpinner name="crescent" /></div>
                  : lijsten.length === 0 ? <Melding tekst="Nog geen materiaallijsten. Lees hieronder je eerste Excel-bestand in." />
                  : <IonList inset>
                    {lijsten.map(l => (
                      <IonItem key={l.id}>
                        <IonLabel className="ion-text-wrap">
                          <h2 className="r360-row-title">{l.name}</h2>
                          <p>{l.article_count} artikelen · {datumKort(l.imported_at)}{l.file_name ? ` · ${l.file_name}` : ''}</p>
                          {weg === l.id
                            ? <p>
                                <IonButton size="small" color="danger" onClick={async () => { try { await lijstWeg(t!, l.id); setWeg(null); ververs(); } catch (x) { setFout((x as Error).message); } }}>Echt weggooien</IonButton>
                                <IonButton size="small" fill="clear" onClick={() => setWeg(null)}>Annuleren</IonButton>
                              </p>
                            : <p><IonButton size="small" fill="clear" color="danger" onClick={() => setWeg(l.id)}>Weggooien</IonButton></p>}
                        </IonLabel>
                        <IonToggle slot="end" checked={l.is_active} aria-label="Gebruiken in werkbonnen"
                          onIonChange={async e => { try { await lijstAanUit(t!, l.id, e.detail.checked); ververs(); } catch (x) { setFout((x as Error).message); } }} />
                      </IonItem>
                    ))}
                  </IonList>}
                <div className="r360-form__actions">
                  <IonButton expand="block" onClick={() => kiezer.current?.click()}>Excel-bestand inlezen</IonButton>
                </div>
                <p className="r360-uitleg">
                  Kies een Excel-bestand (.xlsx) of CSV met per regel een artikel. Nodig zijn een artikelnummer en een
                  omschrijving; eenheid, groep, leverancier en prijzen mogen erbij. Prijzen zijn alleen voor later
                  (de prijs voor de klant) en zijn voor monteurs niet te zien. Dezelfde naam opnieuw inlezen vervangt de oude lijst.
                </p>
                {lijsten && lijsten.length > 0 && <ProefZoeken t={t!} />}
              </> : <>
                <div className="r360-section">Bestand</div>
                <IonList inset>
                  <IonItem><IonLabel className="ion-text-wrap"><h2 className="r360-row-title">{bestand?.name}</h2><p>{tabel.rijen.length} regels</p></IonLabel></IonItem>
                  {tabel.bladen.length > 1 && <IonItem>
                    <IonSelect label="Tabblad" value={tabel.blad} onIonChange={e => bestand && open(bestand, e.detail.value)}>
                      {tabel.bladen.map(b => <IonSelectOption key={b} value={b}>{b}</IonSelectOption>)}
                    </IonSelect>
                  </IonItem>}
                  <IonItem>
                    <IonSelect label="Kopregel" value={kop} onIonChange={e => { const k = Number(e.detail.value); setKop(k); setKolom(raadKolommen(tabel.rijen[k] ?? [])); }}>
                      {tabel.rijen.slice(0, 15).map((r, i) => <IonSelectOption key={i} value={i}>Regel {i + 1}: {r.filter(Boolean).slice(0, 3).join(' | ').slice(0, 40)}</IonSelectOption>)}
                    </IonSelect>
                  </IonItem>
                  <IonItem><IonInput label="Naam van de lijst" labelPlacement="stacked" value={naam} maxlength={120} onIonInput={e => setNaam(String(e.detail.value ?? ''))} /></IonItem>
                </IonList>

                <div className="r360-section">Welke kolom is wat?</div>
                <IonList inset>
                  {velden.map(v => (
                    <IonItem key={v.veld}>
                      <IonSelect label={v.naam + (v.verplicht ? ' *' : '')} value={kolom?.[v.veld] ?? -1} interface="popover"
                        onIonChange={e => setKolom({ ...kolom!, [v.veld]: Number(e.detail.value) })}>
                        <IonSelectOption value={-1}>Niet gebruiken</IonSelectOption>
                        {kopjes.map((k, i) => <IonSelectOption key={i} value={i}>{k || `Kolom ${i + 1}`}</IonSelectOption>)}
                      </IonSelect>
                    </IonItem>
                  ))}
                </IonList>

                <div className="r360-section">Voorbeeld (eerste 5)</div>
                <IonList inset>
                  {resultaat?.goed.slice(0, 5).map((a, i) => (
                    <IonItem key={i}>
                      <IonLabel className="ion-text-wrap"><h3>{a.name}</h3>
                        <p>{a.code}{a.unit ? ` · ${a.unit}` : ''}{a.category ? ` · ${a.category}` : ''}{a.sale_price ? ` · verkoop € ${a.sale_price}` : a.cost_price ? ` · inkoop € ${a.cost_price}` : ''}</p>
                      </IonLabel>
                    </IonItem>
                  ))}
                  <IonItem lines="none">
                    <IonLabel className="r360-small ion-text-wrap">
                      {resultaat?.goed.length ?? 0} artikelen gevonden.
                      {resultaat?.omgerekend ? ` ${resultaat.omgerekend} prijzen omgerekend naar per stuk.` : ''}
                      {resultaat?.verwijderd ? ` ${resultaat.verwijderd} verwijderde artikelen overgeslagen.` : ''}
                      {resultaat?.kopregels ? ` ${resultaat.kopregels} kopjes overgeslagen.` : ''}
                      {resultaat?.overgeslagen ? ` ${resultaat.overgeslagen} regels overgeslagen (geen nummer of omschrijving).` : ''}
                    </IonLabel>
                  </IonItem>
                </IonList>
                {(resultaat?.goed.length ?? 0) > 20000 && <Melding tekst="Een lijst mag hooguit 20.000 artikelen hebben. Splits het bestand." />}
                <div className="r360-form__actions">
                  <IonButton expand="block" disabled={bezig || !naam.trim() || !resultaat?.goed.length || resultaat.goed.length > 20000} onClick={inlezen}>
                    {bezig ? <IonSpinner name="crescent" /> : `${resultaat?.goed.length ?? 0} artikelen inlezen`}
                  </IonButton>
                  <IonButton expand="block" fill="clear" onClick={() => { setTabel(null); setBestand(null); }}>Annuleren</IonButton>
                </div>
              </>}
              <input ref={kiezer} type="file" hidden
                accept=".xlsx,.csv,.txt,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
                onChange={e => e.target.files?.[0] && open(e.target.files[0])} />
            </>}
        </div>
      </IonContent>
    </IonPage>
  );
}

// Zo zoekt de monteur straks in de werkbon.
function ProefZoeken({ t }: { t: string }) {
  const [zoek, setZoek] = useState('');
  const [treffers, setTreffers] = useState<Artikel[]>([]);
  const [fout, setFout] = useState<string | null>(null);
  useEffect(() => {
    const k = window.setTimeout(() => zoekArtikelen(t, zoek).then(r => { setTreffers(r); setFout(null); }).catch(e => setFout(e.message)), 250);
    return () => window.clearTimeout(k);
  }, [zoek]);
  return <>
    <div className="r360-section">Proberen: zoeken zoals in de werkbon</div>
    <IonList inset>
      <IonItem><IonInput placeholder="Typ artikelnummer of een deel van de naam" value={zoek} clearInput onIonInput={e => setZoek(String(e.detail.value ?? ''))} /></IonItem>
      {treffers.map(a => (
        <IonItem key={a.id}><IonLabel className="ion-text-wrap"><h3>{a.name}</h3><p>{a.code}{a.unit ? ` · ${a.unit}` : ''}</p></IonLabel><IonNote slot="end">{a.list_name}</IonNote></IonItem>
      ))}
      {fout && <IonItem lines="none"><IonText color="danger" className="r360-small">{fout}</IonText></IonItem>}
    </IonList>
  </>;
}
