// Gebouwenlijst inlezen (alleen kantoor). Stap 1 klant kiezen of aanmaken (Marc 12-12), 2 bestand of plakken,
// 3 kolommen, 4 controleren in de BAG, 5 inlezen. Eerdere imports staan onderaan en zijn terug te draaien. Zie gebouwImport.ts.
import {
  IonBackButton, IonButton, IonButtons, IonContent, IonHeader, IonInput, IonItem, IonLabel, IonList, IonNote,
  IonPage, IonProgressBar, IonRadio, IonRadioGroup, IonSearchbar, IonSegment, IonSegmentButton, IonSelect, IonSelectOption, IonSpinner, IonText, IonTextarea,
  IonTitle, IonToolbar,
} from '@ionic/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useHistory } from 'react-router-dom';
import { zoekAdressen, volledigAdres, type BagAdres } from '../bag';
import {
  BESTANDSSOORTEN, adresTekst, adresVanRegel, eerdereImports, importRegels, importStarten, importTerugdraaien, kiesAdres,
  kopjes as maakKopjes, leesBestand, leesTekst, markeerZelfdePand, metMaximaal, raadKolommen, rolNamen, serverRegel,
  velden, zoekKop, zoekRegel, type EerdereImport, type Kolommen, type Regel, type Rol, type Tabel, type Veld,
} from '../gebouwImport';
import { haalAlleOpdrachtgevers, leegOpdrachtgever, opdrachtgeverOpslaan, soortNamen, type OpdrachtgeverSoort, type OpdrachtgeverVol } from '../opdrachtgevers';
import { KANTOOR } from '../rollen';
import { useBedrijf } from '../useBedrijf';
import { Melding, NietIngelogd } from './Gebouwen';
import { datumKort } from './Projecten';
import './Account.css';
import './Gebouwen.css';
import './GebouwenImporteren.css';

type Stap = 'klant' | 'kiezen' | 'kolommen' | 'controle' | 'inlezen';
type KlantKeuze = 'bestaand' | 'nieuw' | 'lijst';
const MAX = 5000;
const kleurNaam = { groen: 'Gevonden', oranje: 'Kiezen', rood: 'Niet gevonden', overslaan: 'Overgeslagen' } as const;

export default function GebouwenImporteren() {
  const { sessie, laden, fout: bedrijfFout, bedrijf } = useBedrijf();
  const t = bedrijf?.tenant_id;
  const kantoor = !!bedrijf && KANTOOR.includes(bedrijf.role);
  const history = useHistory();

  const [stap, setStap] = useState<Stap>('klant');
  const [klantKeuze, setKlantKeuze] = useState<KlantKeuze>('bestaand');
  const [klantZoek, setKlantZoek] = useState('');
  const [nieuweNaam, setNieuweNaam] = useState('');
  const [nieuweSoort, setNieuweSoort] = useState<OpdrachtgeverSoort>('business');
  const [klantBezig, setKlantBezig] = useState(false);
  const [fout, setFout] = useState<string | null>(null);
  const [bestandNaam, setBestandNaam] = useState('');
  const [bestand, setBestand] = useState<File | null>(null);
  const [plak, setPlak] = useState('');
  const [tabel, setTabel] = useState<Tabel | null>(null);
  const [kop, setKop] = useState(0);
  const [kolommen, setKolommen] = useState<Kolommen>({});
  const [opdrachtgevers, setOpdrachtgevers] = useState<OpdrachtgeverVol[]>([]);
  const [opdrachtgeverId, setOpdrachtgeverId] = useState<string>('');
  const [rol, setRol] = useState<Rol>('owner');
  const [regels, setRegels] = useState<Regel[]>([]);
  const [gezocht, setGezocht] = useState(0);
  const [filter, setFilter] = useState<'alle' | 'oranje' | 'rood' | 'groen'>('alle');
  const [verzonden, setVerzonden] = useState(0);
  const [importId, setImportId] = useState<string | null>(null);
  const [klaar, setKlaar] = useState(false);
  const [eerder, setEerder] = useState<EerdereImport[] | null>(null);
  const [terug, setTerug] = useState<string | null>(null);
  const [melding, setMelding] = useState<string | null>(null);
  const kiezer = useRef<HTMLInputElement>(null);
  const gestopt = useRef(false);

  const ververs = () => { if (t && kantoor) eerdereImports(t).then(setEerder).catch(() => setEerder([])); };
  useEffect(ververs, [t, kantoor]);
  useEffect(() => { if (t && kantoor) haalAlleOpdrachtgevers(t).then(l => setOpdrachtgevers(l.filter(o => !o.is_archived))).catch(() => {}); }, [t, kantoor]);
  useEffect(() => () => { gestopt.current = true; }, []);

  // ---- stap 1: klant
  const gekozenKlant = opdrachtgevers.find(o => o.id === opdrachtgeverId) ?? null;
  const klantTreffers = useMemo(() => {
    const z = klantZoek.trim().toLowerCase();
    const l = z ? opdrachtgevers.filter(o => [o.company_name, o.customer_number, o.city].some(x => x?.toLowerCase().includes(z))) : opdrachtgevers;
    return l.slice(0, 8);
  }, [opdrachtgevers, klantZoek]);
  const dubbel = nieuweNaam.trim() && opdrachtgevers.find(o => o.company_name.trim().toLowerCase() === nieuweNaam.trim().toLowerCase());
  async function klantVerder() {
    if (!t) return;
    setFout(null);
    if (klantKeuze === 'lijst') { setOpdrachtgeverId(''); setStap('kiezen'); return; }
    if (klantKeuze === 'bestaand') { if (opdrachtgeverId) setStap('kiezen'); return; }
    if (dubbel) { setOpdrachtgeverId(dubbel.id); setKlantKeuze('bestaand'); setStap('kiezen'); return; }
    setKlantBezig(true);
    try {
      const o = await opdrachtgeverOpslaan(t, { ...leegOpdrachtgever(), company_name: nieuweNaam.trim(), party_kind: nieuweSoort });
      setOpdrachtgevers(l => [...l, o]); setOpdrachtgeverId(o.id); setKlantKeuze('bestaand'); setNieuweNaam(''); setStap('kiezen');
    } catch (x) { setFout((x as Error).message); }
    finally { setKlantBezig(false); }
  }
  const klantKlaar = klantKeuze === 'lijst' || (klantKeuze === 'bestaand' ? !!opdrachtgeverId : !!nieuweNaam.trim());
  const klantRegel = gekozenKlant ? `${gekozenKlant.company_name} (${rolNamen[rol].toLowerCase()})` : 'verschillende klanten uit de lijst';

  // ---- stap 1
  function gebruikTabel(tb: Tabel, naam: string) {
    if (tb.rijen.length === 0) throw new Error('Er staan geen regels in deze lijst.');
    const k = zoekKop(tb.rijen);
    setTabel(tb); setKop(k); setKolommen(raadKolommen(tb.rijen, k)); setBestandNaam(naam); setStap('kolommen');
  }
  async function open(b: File, blad?: string) {
    setFout(null); setMelding(null);
    try { setBestand(b); gebruikTabel(await leesBestand(b, blad), b.name); }
    catch (x) { setFout((x as Error).message); }
    finally { if (kiezer.current) kiezer.current.value = ''; }
  }
  function plakken() {
    setFout(null); setMelding(null); setBestand(null);
    try { gebruikTabel({ bladen: ['Geplakt'], blad: 'Geplakt', rijen: leesTekst(plak) }, 'Geplakte lijst'); }
    catch (x) { setFout((x as Error).message); }
  }

  // ---- stap 2
  const kopjes = useMemo(() => (tabel ? maakKopjes(tabel.rijen, kop) : []), [tabel, kop]);
  const dataRijen = useMemo(() => (tabel ? tabel.rijen.slice(kop + 1) : []), [tabel, kop]);
  const heeftAdres = kolommen.adres != null || kolommen.straat != null || (kolommen.postcode != null && kolommen.huisnummer != null);
  const voorbeeld = useMemo(() => dataRijen.slice(0, 5).map(r => adresVanRegel(r, kolommen)), [dataRijen, kolommen]);

  async function opzoeken() {
    if (!tabel) return;
    setFout(null);
    const lijst: Regel[] = dataRijen.slice(0, MAX).map((r, i) => ({
      nr: i + 1, bron: kop + 2 + i, ruw: r, adres: adresVanRegel(r, kolommen), kleur: 'wacht', melding: '',
      bag: null, keuzes: [], pand: null, zelfdePandAls: null,
    }));
    setRegels(lijst); setGezocht(0); setStap('controle'); setFilter('alle');
    const klaar: Regel[] = [...lijst];
    let n = 0;
    await metMaximaal(4, lijst.map((r, i) => async () => {
      if (gestopt.current) return;
      klaar[i] = await zoekRegel(r);
      n++;
      if (n % 5 === 0 || n === lijst.length) { setGezocht(n); setRegels(markeerZelfdePand([...klaar])); }
    }));
    setGezocht(lijst.length); setRegels(markeerZelfdePand([...klaar]));
  }

  // ---- stap 3
  const telling = useMemo(() => {
    const c = { groen: 0, oranje: 0, rood: 0, overslaan: 0, zelfde: 0 };
    regels.forEach(r => { if (r.kleur in c) c[r.kleur as keyof typeof c]++; if (r.kleur === 'groen' && r.zelfdePandAls) c.zelfde++; });
    return c;
  }, [regels]);
  const zoekenKlaar = gezocht >= regels.length && regels.length > 0;
  const zet = (nr: number, nieuw: Regel) => setRegels(l => markeerZelfdePand(l.map(r => (r.nr === nr ? nieuw : r))));
  const zichtbaar = regels.filter(r => filter === 'alle' || r.kleur === filter || (filter === 'rood' && r.kleur === 'overslaan'));

  // ---- stap 4
  async function inlezen() {
    if (!t) return;
    const goed = regels.filter(r => r.kleur === 'groen' && r.bag);
    if (!goed.length) return;
    setStap('inlezen'); setVerzonden(0); setKlaar(false); setFout(null);
    const instellingen = { kolommen, kopjes, kop, opdrachtgeverId: opdrachtgeverId || null, rol };
    try {
      // De server nummert 1..N; we geven alleen de groene regels mee, opnieuw genummerd.
      const genummerd = goed.map((r, i) => ({ ...r, nr: i + 1 }));
      const id = importId ?? await importStarten(t, bestandNaam, genummerd.length);
      setImportId(id);
      for (let i = 0; i < genummerd.length; i += 25) {
        const deel = genummerd.slice(i, i + 25);
        let uitkomst;
        for (let poging = 0; ; poging++) {
          try { uitkomst = await importRegels(t, id, deel.map(r => serverRegel(r, instellingen))); break; }
          catch (x) { if (poging >= 2) throw x; await new Promise(z => setTimeout(z, 1500 * (poging + 1))); }
        }
        const perNr = new Map(uitkomst.map(u => [u.nr, u]));
        const perBron = new Map(deel.map(d => [d.bron, perNr.get(d.nr)]));
        setRegels(l => l.map(r => {
          const u = perBron.get(r.bron);
          return u ? { ...r, uitkomst: { status: u.status, building_id: u.building_id, melding: u.melding } } : r;
        }));
        setVerzonden(Math.min(i + 25, genummerd.length));
      }
      setKlaar(true); ververs();
    } catch (x) {
      setFout(`${(x as Error).message} Je kunt het opnieuw proberen: wat al is ingelezen wordt niet dubbel gemaakt.`);
    }
  }

  async function terugdraaien(id: string) {
    if (!t) return;
    if (!window.confirm('Deze import terugdraaien?\n\nGebouwen die door deze lijst nieuw bij jullie kwamen en waar nog geen werk aan hangt, gaan uit jullie lijst. Nieuwe opdrachtgevers uit de lijst gaan ook weg als ze nergens meer aan hangen.')) return;
    setTerug(id); setFout(null); setMelding(null);
    try {
      const r = await importTerugdraaien(t, id);
      setMelding(`Teruggedraaid: ${r.weg} gebouw${r.weg === 1 ? '' : 'en'} weggehaald.`
        + (r.bleven ? ` ${r.bleven} bleven staan omdat er al werk aan hangt (werkbon, project, tekening, afspraak of opdrachtgever).` : ''));
      ververs();
      if (id === importId) { setImportId(null); }
    } catch (x) { setFout((x as Error).message); }
    finally { setTerug(null); }
  }

  function opnieuw() {
    setStap('kiezen'); setTabel(null); setRegels([]); setImportId(null); setKlaar(false); setPlak(''); setFout(null); setBestand(null);
  }

  const uitkomst = useMemo(() => {
    const c = { created: 0, linked: 0, existing: 0, error: 0 };
    regels.forEach(r => { if (r.uitkomst) c[r.uitkomst.status]++; });
    return c;
  }, [regels]);
  const aantalGroen = telling.groen;

  return (
    <IonPage>
      <IonHeader translucent>
        <IonToolbar>
          <IonButtons slot="start"><IonBackButton defaultHref="/gebouwen" text="Gebouwen" /></IonButtons>
          <IonTitle>Lijst inlezen</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent fullscreen className="r360-form">
        <div className="r360-form__body r360-imp">
          {laden ? <div className="r360-midden"><IonSpinner name="crescent" /></div>
            : !sessie ? <NietIngelogd />
            : bedrijfFout ? <Melding tekst={bedrijfFout} />
            : !kantoor ? <Melding tekst="Alleen kantoor (eigenaar, beheerder of planner) kan een gebouwenlijst inlezen." />
            : (<>
              <ol className="r360-imp__stappen">
                {(['klant', 'kiezen', 'kolommen', 'controle', 'inlezen'] as Stap[]).map((s, i) => (
                  <li key={s} className={s === stap ? 'is-nu' : ''}>{i + 1}. {['Klant', 'Lijst', 'Kolommen', 'Controleren', 'Inlezen'][i]}</li>
                ))}
              </ol>
              {fout && <Melding tekst={fout} />}
              {melding && <IonList inset><IonItem><IonText color="success" className="r360-small">{melding}</IonText></IonItem></IonList>}

              {stap === 'klant' && (<>
                <div className="r360-section">Voor welke klant is deze lijst?</div>
                <IonList inset>
                  <IonRadioGroup value={klantKeuze} onIonChange={e => setKlantKeuze(e.detail.value as KlantKeuze)}>
                    <IonItem><IonRadio value="bestaand" justify="start" labelPlacement="end" data-testid="klant-bestaand">Bestaande klant kiezen</IonRadio></IonItem>
                    <IonItem><IonRadio value="nieuw" justify="start" labelPlacement="end" data-testid="klant-nieuw">Nieuwe klant aanmaken</IonRadio></IonItem>
                    <IonItem><IonRadio value="lijst" justify="start" labelPlacement="end" data-testid="klant-lijst">Verschillende klanten (uit de lijst)</IonRadio></IonItem>
                  </IonRadioGroup>
                </IonList>

                {klantKeuze === 'bestaand' && (<>
                  <IonSearchbar placeholder="Zoek klant op naam, nummer of plaats" value={klantZoek} className="r360-imp__klantzoek"
                    onIonInput={e => setKlantZoek(String(e.detail.value ?? ''))} data-testid="klant-zoek" />
                  <IonList inset>
                    <IonRadioGroup value={opdrachtgeverId} onIonChange={e => setOpdrachtgeverId(String(e.detail.value ?? ''))}>
                      {gekozenKlant && !klantTreffers.includes(gekozenKlant) && (
                        <IonItem><IonRadio value={gekozenKlant.id} labelPlacement="start">{gekozenKlant.company_name}</IonRadio></IonItem>
                      )}
                      {klantTreffers.map(o => (
                        <IonItem key={o.id}>
                          <IonRadio value={o.id} labelPlacement="start">
                            {o.company_name}{(o.customer_number || o.city) && <span className="r360-small r360-imp__grijs"> · {[o.customer_number, o.city].filter(Boolean).join(' · ')}</span>}
                          </IonRadio>
                        </IonItem>
                      ))}
                    </IonRadioGroup>
                    {klantTreffers.length === 0 && (
                      <IonItem button detail onClick={() => { setNieuweNaam(klantZoek.trim()); setKlantKeuze('nieuw'); }}>
                        <IonLabel className="ion-text-wrap"><p>Geen klant gevonden. Tik hier om "{klantZoek.trim()}" als nieuwe klant aan te maken.</p></IonLabel>
                      </IonItem>
                    )}
                  </IonList>
                </>)}

                {klantKeuze === 'nieuw' && (<>
                  <IonList inset>
                    <IonItem>
                      <IonInput label="Naam klant" labelPlacement="stacked" placeholder="Bijvoorbeeld Woonstichting De Linge" value={nieuweNaam}
                        onIonInput={e => setNieuweNaam(String(e.detail.value ?? ''))} data-testid="klant-naam" />
                    </IonItem>
                    <IonItem>
                      <IonSelect label="Soort" value={nieuweSoort} interface="popover" onIonChange={e => setNieuweSoort(e.detail.value as OpdrachtgeverSoort)}>
                        {(Object.keys(soortNamen) as OpdrachtgeverSoort[]).map(k => <IonSelectOption key={k} value={k}>{soortNamen[k]}</IonSelectOption>)}
                      </IonSelect>
                    </IonItem>
                  </IonList>
                  {dubbel && <p className="r360-uitleg">Deze klant bestaat al. Bij Verder wordt de bestaande klant gebruikt, er komt er geen tweede bij.</p>}
                  <p className="r360-uitleg">Adres, e-mail en factuurgegevens vul je later aan bij Opdrachtgevers.</p>
                </>)}

                {klantKeuze !== 'lijst' ? (
                  <IonList inset>
                    <IonItem>
                      <IonSelect label="Rol bij de gebouwen" value={rol} interface="popover" onIonChange={e => setRol(e.detail.value as Rol)}>
                        {(Object.keys(rolNamen) as Rol[]).map(r => <IonSelectOption key={r} value={r}>{rolNamen[r]}</IonSelectOption>)}
                      </IonSelect>
                    </IonItem>
                  </IonList>
                ) : (
                  <p className="r360-uitleg">In stap 3 wijs je de kolom met de klantnaam of het klantnummer aan. Bestaat een klant nog niet, dan wordt hij aangemaakt.</p>
                )}
                <div className="r360-form__actions">
                  <IonButton expand="block" disabled={!klantKlaar || klantBezig} onClick={klantVerder} data-testid="klant-verder">
                    {klantBezig ? 'Bezig…' : klantKeuze === 'nieuw' && !dubbel ? 'Klant aanmaken en verder' : 'Verder naar de lijst'}
                  </IonButton>
                </div>
                <EerdereLijst eerder={eerder} terug={terug} onTerug={terugdraaien} />
              </>)}

              {stap === 'kiezen' && (<>
                <IonList inset>
                  <IonItem button detail onClick={() => setStap('klant')}>
                    <IonLabel className="ion-text-wrap"><p>Klant</p><h2 data-testid="klant-gekozen">{klantRegel}</h2></IonLabel>
                    <IonNote slot="end">Wijzigen</IonNote>
                  </IonItem>
                </IonList>
                <div className="r360-section">Kies een bestand</div>
                <IonList inset>
                  <IonItem button detail onClick={() => kiezer.current?.click()} data-testid="bestand-kiezen">
                    <IonLabel className="ion-text-wrap">
                      <h2>Bestand kiezen</h2>
                      <p>Excel (.xlsx, ook oude .xls), LibreOffice (.ods), Numbers, CSV of tekst. De kolommen mogen elke naam en volgorde hebben.</p>
                    </IonLabel>
                  </IonItem>
                </IonList>
                <input ref={kiezer} type="file" hidden accept={BESTANDSSOORTEN} data-testid="bestand"
                  onChange={e => { const b = e.target.files?.[0]; if (b) open(b); }} />
                <div className="r360-section">Of plak regels</div>
                <IonList inset>
                  <IonItem>
                    <IonTextarea autoGrow rows={4} value={plak} data-testid="plakveld"
                      placeholder={'Kopieer cellen uit Excel of regels uit een mail en plak ze hier.\nBijvoorbeeld: Kerkstraat 12a, 4201 AB Gorinchem'}
                      onIonInput={e => setPlak(String(e.detail.value ?? ''))} />
                  </IonItem>
                </IonList>
                <div className="r360-form__actions">
                  <IonButton expand="block" disabled={!plak.trim()} onClick={plakken}>Verder met geplakte regels</IonButton>
                  <IonButton expand="block" fill="clear" onClick={() => setStap('klant')}>Terug naar klant</IonButton>
                </div>
              </>)}

              {stap === 'kolommen' && tabel && (<>
                <div className="r360-section">{bestandNaam} · {dataRijen.length} regels</div>
                <IonList inset>
                  {tabel.bladen.length > 1 && (
                    <IonItem>
                      <IonSelect label="Tabblad" value={tabel.blad} onIonChange={e => bestand && open(bestand, String(e.detail.value))}>
                        {tabel.bladen.map(b => <IonSelectOption key={b} value={b}>{b}</IonSelectOption>)}
                      </IonSelect>
                    </IonItem>
                  )}
                  <IonItem>
                    <IonSelect label="Kopregel" value={kop} interface="popover"
                      onIonChange={e => { const k = Number(e.detail.value); setKop(k); setKolommen(raadKolommen(tabel.rijen, k)); }}>
                      <IonSelectOption value={-1}>Geen kopregel (lijst begint meteen met adressen)</IonSelectOption>
                      {tabel.rijen.slice(0, 20).map((r, i) => <IonSelectOption key={i} value={i}>Regel {i + 1}: {r.filter(Boolean).slice(0, 3).join(' | ').slice(0, 40)}</IonSelectOption>)}
                    </IonSelect>
                  </IonItem>
                </IonList>
                {dataRijen.length > MAX && <Melding tekst={`Er worden maximaal ${MAX} regels in één keer ingelezen. Splits de lijst voor de rest.`} />}

                {(['Adres', 'Gebouw', 'Opdrachtgever'] as const).map(groep => (
                  <div key={groep}>
                    <div className="r360-section">{groep === 'Opdrachtgever' && opdrachtgeverId ? `Contactpersoon bij ${gekozenKlant?.company_name ?? 'de klant'}` : groep}</div>
                    <IonList inset>
                      {velden.filter(v => v.groep === groep && (groep !== 'Opdrachtgever' || !opdrachtgeverId || v.veld.startsWith('contact'))).map(v => (
                        <IonItem key={v.veld}>
                          <IonSelect label={v.naam} value={kolommen[v.veld] ?? -1} interface="popover" data-testid={`kolom-${v.veld}`}
                            onIonChange={e => {
                              const i = Number(e.detail.value);
                              setKolommen(k => {
                                const n: Kolommen = { ...k };
                                for (const x of Object.keys(n) as Veld[]) if (n[x] === i && x !== v.veld) delete n[x];
                                if (i < 0) delete n[v.veld]; else n[v.veld] = i;
                                return n;
                              });
                            }}>
                            <IonSelectOption value={-1}>Niet gebruiken</IonSelectOption>
                            {kopjes.map((k, i) => <IonSelectOption key={i} value={i}>{k}{dataRijen[0]?.[i] ? ` (bijv. ${dataRijen[0][i].slice(0, 24)})` : ''}</IonSelectOption>)}
                          </IonSelect>
                        </IonItem>
                      ))}
                    </IonList>
                  </div>
                ))}

                {!opdrachtgeverId && (<>
                  {(kolommen.opdrachtgever != null || kolommen.klantnummer != null) && (
                    <IonList inset>
                      <IonItem>
                        <IonSelect label="Rol bij het gebouw" value={rol} interface="popover" onIonChange={e => setRol(e.detail.value as Rol)}>
                          {(Object.keys(rolNamen) as Rol[]).map(r => <IonSelectOption key={r} value={r}>{rolNamen[r]}</IonSelectOption>)}
                        </IonSelect>
                      </IonItem>
                    </IonList>
                  )}
                </>)}
                <p className="r360-uitleg">
                  {opdrachtgeverId
                    ? `Alle gebouwen komen bij ${gekozenKlant?.company_name ?? 'de gekozen klant'} als ${rolNamen[rol].toLowerCase()}.`
                    : kolommen.opdrachtgever != null || kolommen.klantnummer != null
                      ? 'Roof360 zoekt de klant per regel op naam of klantnummer. Bestaat hij nog niet, dan wordt hij aangemaakt.'
                      : 'Wijs hierboven de kolom met de klant aan, anders komen de gebouwen zonder klant binnen.'}
                  {' '}Kolommen die je op "Niet gebruiken" laat, worden als extra gegevens bij het gebouw bewaard.
                </p>

                <div className="r360-section">Zo lees ik de eerste regels</div>
                <IonList inset>
                  {voorbeeld.map((a, i) => (
                    <IonItem key={i}><IonLabel className="ion-text-wrap"><p>{adresTekst(a) || <em>geen adres herkend</em>}</p></IonLabel></IonItem>
                  ))}
                </IonList>
                <div className="r360-form__actions">
                  <IonButton expand="block" disabled={!heeftAdres || dataRijen.length === 0} onClick={opzoeken} data-testid="opzoeken">
                    {dataRijen.length > MAX ? `Eerste ${MAX}` : dataRijen.length} adressen opzoeken in de BAG
                  </IonButton>
                  {!heeftAdres && <p className="r360-small">Kies minstens een kolom met het adres (of straat), of postcode + huisnummer.</p>}
                  <IonButton expand="block" fill="clear" onClick={opnieuw}>Andere lijst kiezen</IonButton>
                </div>
              </>)}

              {stap === 'controle' && (<>
                {!zoekenKlaar && (<>
                  <div className="r360-section">Adressen opzoeken · {gezocht} van {regels.length}</div>
                  <div className="r360-imp__balk"><IonProgressBar value={regels.length ? gezocht / regels.length : 0} /></div>
                </>)}
                <div className="r360-imp__telling">
                  <span className="r360-imp__chip is-groen">{telling.groen} gevonden</span>
                  <span className="r360-imp__chip is-oranje">{telling.oranje} kiezen</span>
                  <span className="r360-imp__chip is-rood">{telling.rood} niet gevonden</span>
                  {telling.overslaan > 0 && <span className="r360-imp__chip">{telling.overslaan} overgeslagen</span>}
                </div>
                {telling.zelfde > 0 && <p className="r360-uitleg r360-imp__dicht">{telling.zelfde} regel{telling.zelfde === 1 ? ' ligt' : 's liggen'} in hetzelfde pand als een eerdere regel. Dat wordt één gebouw (één dak).</p>}
                <IonSegment value={filter} onIonChange={e => setFilter(e.detail.value as typeof filter)} className="r360-imp__filter">
                  <IonSegmentButton value="alle"><IonLabel>Alle</IonLabel></IonSegmentButton>
                  <IonSegmentButton value="oranje"><IonLabel>Kiezen</IonLabel></IonSegmentButton>
                  <IonSegmentButton value="rood"><IonLabel>Fout</IonLabel></IonSegmentButton>
                  <IonSegmentButton value="groen"><IonLabel>Goed</IonLabel></IonSegmentButton>
                </IonSegment>
                <IonList inset className="r360-imp__lijst">
                  {zichtbaar.slice(0, 300).map(r => <RegelRij key={r.bron} r={r} zet={n => zet(r.nr, n)} />)}
                  {zichtbaar.length === 0 && <IonItem><IonLabel><p>Geen regels in deze groep.</p></IonLabel></IonItem>}
                </IonList>
                {zichtbaar.length > 300 && <p className="r360-uitleg">Alleen de eerste 300 worden getoond. Gebruik de knoppen hierboven om te filteren.</p>}
                <div className="r360-form__actions">
                  <IonButton expand="block" disabled={!zoekenKlaar || aantalGroen === 0} onClick={inlezen} data-testid="inlezen">
                    {aantalGroen} gebouw{aantalGroen === 1 ? '' : 'en'} inlezen
                  </IonButton>
                  {zoekenKlaar && telling.oranje + telling.rood > 0 && (
                    <p className="r360-small r360-imp__uitleg">Oranje en rode regels worden overgeslagen tot je ze oplost. Je kunt ze ook later nog los toevoegen.</p>
                  )}
                  <IonButton expand="block" fill="clear" onClick={() => setStap('kolommen')}>Terug naar kolommen</IonButton>
                </div>
              </>)}

              {stap === 'inlezen' && (<>
                <div className="r360-section">{klaar ? 'Klaar' : `Inlezen · ${verzonden} van ${aantalGroen}`}</div>
                {!klaar && <div className="r360-imp__balk"><IonProgressBar value={aantalGroen ? verzonden / aantalGroen : 0} /></div>}
                <IonList inset>
                  <IonItem><IonLabel>Nieuw aangemaakt</IonLabel><IonNote slot="end">{uitkomst.created}</IonNote></IonItem>
                  <IonItem><IonLabel className="ion-text-wrap">Gekoppeld (stond al op de Roof360-server)</IonLabel><IonNote slot="end">{uitkomst.linked}</IonNote></IonItem>
                  <IonItem><IonLabel className="ion-text-wrap">Stond al bij jullie (niet dubbel gemaakt)</IonLabel><IonNote slot="end">{uitkomst.existing}</IonNote></IonItem>
                  {uitkomst.error > 0 && <IonItem><IonLabel color="danger">Niet gelukt</IonLabel><IonNote slot="end">{uitkomst.error}</IonNote></IonItem>}
                </IonList>
                {uitkomst.error > 0 && (<>
                  <div className="r360-section">Niet gelukt</div>
                  <IonList inset>
                    {regels.filter(r => r.uitkomst?.status === 'error').map(r => (
                      <IonItem key={r.bron}><IonLabel className="ion-text-wrap"><h3>Regel {r.bron}: {adresTekst(r.adres)}</h3><p>{r.uitkomst?.melding}</p></IonLabel></IonItem>
                    ))}
                  </IonList>
                </>)}
                <div className="r360-form__actions">
                  {fout && !klaar && <IonButton expand="block" onClick={inlezen}>Opnieuw proberen</IonButton>}
                  {klaar && <IonButton expand="block" onClick={() => history.push('/gebouwen')}>Naar de gebouwen</IonButton>}
                  {klaar && importId && <IonButton expand="block" fill="outline" color="danger" disabled={terug === importId}
                    onClick={() => terugdraaien(importId)}>{terug === importId ? 'Bezig…' : 'Deze import terugdraaien'}</IonButton>}
                  {klaar && <IonButton expand="block" fill="clear" onClick={() => { opnieuw(); setStap('klant'); }}>Nog een lijst inlezen</IonButton>}
                </div>
              </>)}
            </>)}
        </div>
      </IonContent>
    </IonPage>
  );
}

function RegelRij({ r, zet }: { r: Regel; zet: (n: Regel) => void }) {
  const [zoek, setZoek] = useState('');
  const [gevonden, setGevonden] = useState<BagAdres[] | null>(null);
  const [bezig, setBezig] = useState(false);
  const kies = async (a: BagAdres) => { setBezig(true); try { zet(await kiesAdres(r, a)); setGevonden(null); } finally { setBezig(false); } };
  const zoeken = async () => {
    if (!zoek.trim()) return;
    setBezig(true);
    try { setGevonden(await zoekAdressen(zoek)); } catch { setGevonden([]); } finally { setBezig(false); }
  };
  const kleur = r.kleur === 'wacht' || r.kleur === 'bezig' ? 'wacht' : r.kleur;
  return (
    <IonItem className="r360-imp__rij" lines="full">
      <span slot="start" className={`r360-imp__stip is-${kleur}`} aria-label={kleur in kleurNaam ? kleurNaam[kleur as keyof typeof kleurNaam] : 'Bezig'} />
      <IonLabel className="ion-text-wrap">
        <h3>{adresTekst(r.adres) || r.ruw.filter(Boolean).slice(0, 4).join(' · ')}</h3>
        <p>
          Regel {r.bron}
          {r.kleur === 'groen' && r.bag && <> · {volledigAdres(r.bag)}</>}
          {r.kleur === 'groen' && r.zelfdePandAls && <> · zelfde pand als regel {r.zelfdePandAls}</>}
          {(r.kleur === 'oranje' || r.kleur === 'rood') && <> · {r.melding}</>}
          {r.kleur === 'wacht' && <> · wordt opgezocht…</>}
        </p>
        {r.kleur === 'oranje' && (
          <div className="r360-imp__keuzes">
            {r.keuzes.map(a => <IonButton key={a.id} size="small" fill="outline" disabled={bezig} onClick={() => kies(a)}>{volledigAdres(a)}</IonButton>)}
          </div>
        )}
        {r.kleur === 'rood' && (
          <div className="r360-imp__zoek">
            <IonInput fill="outline" placeholder="Adres zelf zoeken" value={zoek} onIonInput={e => setZoek(String(e.detail.value ?? ''))}
              onKeyDown={e => e.key === 'Enter' && zoeken()} />
            <IonButton size="small" disabled={bezig || !zoek.trim()} onClick={zoeken}>Zoek</IonButton>
          </div>
        )}
        {gevonden && (
          <div className="r360-imp__keuzes">
            {gevonden.length === 0 ? <p>Niets gevonden.</p>
              : gevonden.map(a => <IonButton key={a.id} size="small" fill="outline" disabled={bezig} onClick={() => kies(a)}>{volledigAdres(a)}</IonButton>)}
          </div>
        )}
      </IonLabel>
      {(r.kleur === 'oranje' || r.kleur === 'rood') && <IonButton slot="end" size="small" fill="clear" onClick={() => zet({ ...r, kleur: 'overslaan' })}>Overslaan</IonButton>}
      {r.kleur === 'overslaan' && <IonButton slot="end" size="small" fill="clear" onClick={async () => zet(await zoekRegel(r))}>Toch zoeken</IonButton>}
    </IonItem>
  );
}

function EerdereLijst({ eerder, terug, onTerug }: { eerder: EerdereImport[] | null; terug: string | null; onTerug: (id: string) => void }) {
  if (!eerder || eerder.length === 0) return null;
  return (<>
    <div className="r360-section">Eerder ingelezen</div>
    <IonList inset>
      {eerder.map(i => (
        <IonItem key={i.id}>
          <IonLabel className="ion-text-wrap">
            <h3>{i.bestand || 'Lijst'}</h3>
            <p>{datumKort(i.op)}{i.door ? ` · ${i.door}` : ''} · {i.nieuw} nieuw, {i.gekoppeld} gekoppeld, {i.bestond} bestond al{i.fout ? `, ${i.fout} fout` : ''}</p>
            {i.teruggedraaid && <p>Teruggedraaid op {datumKort(i.teruggedraaid)}</p>}
          </IonLabel>
          {!i.teruggedraaid && (
            <IonButton slot="end" size="small" fill="clear" color="danger" disabled={terug === i.id} onClick={() => onTerug(i.id)}>
              {terug === i.id ? 'Bezig…' : 'Terugdraaien'}
            </IonButton>
          )}
        </IonItem>
      ))}
    </IonList>
    <p className="r360-uitleg">Terugdraaien haalt alleen gebouwen weg die door die lijst nieuw bij jullie kwamen en waar nog geen werk aan hangt.</p>
  </>);
}
