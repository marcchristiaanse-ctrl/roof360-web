// "Zoeken via BAG": een Nederlands adres opzoeken, het juiste pand aantikken en het gebouw
// op de Roof360-server zetten (of koppelen als het er al staat). Nagebouwd van de iOS-app
// (BAGLookupDebugView + BAGBuildingLinker + BuildingServerLookupSection).
import {
  IonBackButton, IonButton, IonButtons, IonContent, IonHeader, IonIcon, IonInput, IonItem, IonLabel, IonList,
  IonNote, IonPage, IonSpinner, IonText, IonTitle, IonToolbar,
} from '@ionic/react';
import { addOutline, businessOutline, chevronDown, chevronForward, cloudUploadOutline, linkOutline } from 'ionicons/icons';
import { useRef, useState, type FormEvent } from 'react';
import { useHistory, useLocation } from 'react-router-dom';
import {
  BagFout, haalBuren, haalPanden, postcodePlaats, straatRegel, toevoegingTekst, volledigAdres, zoekAdressen, zoekOpPostcode,
  type BagAdres, type BagPand, type BagResultaat,
} from '../bag';
import { BagKaart } from '../components/BagKaart';
import { koppelAanServer, MAG_GEBOUWEN_TOEVOEGEN, ServerFout, zetOpServer, zoekOpServer, type Gekoppeld, type ServerKandidaat } from '../gebouwServer';
import { bewaar, nieuweId } from '../opslaan';
import { useBedrijf } from '../useBedrijf';
import { Melding, NietIngelogd } from './Gebouwen';
import './Account.css';
import './Gebouwen.css';

type Server =
  | { stap: 'zoeken' }
  | { stap: 'gevonden'; kandidaten: ServerKandidaat[] }
  | { stap: 'niet' }
  | { stap: 'fout'; tekst: string };

// Een opdracht die nog verstuurd moet worden; bij opnieuw proberen gaat hetzelfde id mee.
type Opdracht = { soort: 'nieuw' | 'koppel'; mutatie: string; gebouwId: string; aangemaakt: string };

const fouttekst = (e: unknown) => (e instanceof BagFout || e instanceof ServerFout ? e.message : 'Netwerk/API-fout. Probeer het later opnieuw.');

export default function BagZoeken() {
  const { sessie, laden, fout: bedrijfFout, bedrijf } = useBedrijf();
  const [tekst, setTekst] = useState('');
  const [suggesties, setSuggesties] = useState<BagAdres[]>([]);
  const [uitgebreid, setUitgebreid] = useState(false);
  const [postcode, setPostcode] = useState('');
  const [huisnummer, setHuisnummer] = useState('');
  const [toevoeging, setToevoeging] = useState('');
  const [bezig, setBezig] = useState<string | null>(null);
  const [fout, setFout] = useState<string | null>(null);
  const [resultaat, setResultaat] = useState<BagResultaat | null>(null);
  const [buren, setBuren] = useState<BagPand[]>([]);
  const [opKaart, setOpKaart] = useState<string | null>(null);
  const [pand, setPand] = useState<BagPand | null>(null);
  const [server, setServer] = useState<Server | null>(null);
  const [opdracht, setOpdracht] = useState<Opdracht | null>(null);
  const [gekoppeld, setGekoppeld] = useState<Gekoppeld | null>(null);
  const [serverFout, setServerFout] = useState<string | null>(null);
  const kaartRef = useRef<HTMLDivElement>(null);
  // Vanuit een project ("Gebouw koppelen via BAG"): na koppelen het gebouw aan dat project hangen.
  const projectId = new URLSearchParams(useLocation().search).get('project');
  const history = useHistory();

  const magToevoegen = !!bedrijf && MAG_GEBOUWEN_TOEVOEGEN.includes(bedrijf.role);

  function allesWissen() {
    setFout(null); setSuggesties([]); setResultaat(null); setBuren([]); setOpKaart(null);
    setPand(null); setServer(null); setOpdracht(null); setGekoppeld(null); setServerFout(null);
  }

  async function zoekVrij(e?: FormEvent) {
    e?.preventDefault();
    allesWissen();
    setBezig('Adressen zoeken...');
    try {
      const lijst = await zoekAdressen(tekst);
      if (lijst.length === 0) setFout('Geen adressen gevonden.');
      setSuggesties(lijst);
    } catch (err) { setFout(fouttekst(err)); } finally { setBezig(null); }
  }

  async function zoekPostcode(e?: FormEvent) {
    e?.preventDefault();
    allesWissen();
    setBezig('BAG-gegevens ophalen...');
    try {
      const { exact, varianten } = await zoekOpPostcode(postcode, huisnummer, toevoeging);
      if (exact) { setBezig(null); await kiesAdres(exact); return; }
      if (varianten.length === 0) setFout('Geen adressen gevonden.');
      else { setFout('Dit precieze adres staat niet in de BAG. Bedoel je een van deze?'); setSuggesties(varianten); }
    } catch (err) { setFout(fouttekst(err)); } finally { setBezig(null); }
  }

  async function kiesAdres(adres: BagAdres) {
    setResultaat(null); setBuren([]); setOpKaart(null); setPand(null); setServer(null);
    setOpdracht(null); setGekoppeld(null); setServerFout(null); setFout(null);
    setBezig('BAG-pandgegevens ophalen...');
    try {
      const r = await haalPanden(adres);
      setResultaat(r);
      setOpKaart(r.panden.find(p => p.vlakken.length)?.id ?? r.panden[0]?.id ?? null);
      haalBuren(r.panden).then(setBuren);
      setTimeout(() => kaartRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
    } catch (err) { setFout(fouttekst(err)); } finally { setBezig(null); }
  }

  // Pand gekozen: kijken of het gebouw al op de Roof360-server staat.
  async function kiesPand() {
    if (!resultaat || !bedrijf) return;
    const p = resultaat.panden.find(x => x.id === opKaart);
    if (!p) return;
    setPand(p); setGekoppeld(null); setServerFout(null); setOpdracht(null);
    setServer({ stap: 'zoeken' });
    const a = resultaat.adres;
    try {
      const kandidaten = await zoekOpServer(bedrijf.tenant_id, {
        bagPandID: p.id, postcode: a.postcode, huisnummer: a.huisnummer != null ? String(a.huisnummer) : null, toevoeging: toevoegingTekst(a),
      });
      setServer(kandidaten.length ? { stap: 'gevonden', kandidaten } : { stap: 'niet' });
    } catch (err) { setServer({ stap: 'fout', tekst: fouttekst(err) }); }
  }

  async function verstuur(o: Opdracht) {
    if (!bedrijf || !resultaat || !pand) return;
    setOpdracht(o); setServerFout(null); setBezig(o.soort === 'nieuw' ? 'Gebouw op de server zetten...' : 'Gebouw koppelen...');
    const a = resultaat.adres;
    const adresTekst = volledigAdres(a);
    try {
      const r = o.soort === 'nieuw'
        ? await zetOpServer(bedrijf.tenant_id, o.mutatie, o.gebouwId, {
            country_code: 'NL',
            street: a.straat,
            house_number: a.huisnummer != null ? String(a.huisnummer) : null,
            house_number_addition: toevoegingTekst(a),
            postal_code: a.postcode,
            city: a.woonplaats,
            formatted_address: adresTekst,
            latitude: a.lat,
            longitude: a.lon,
          }, { pand: pand.id, nummeraanduiding: a.nummeraanduidingID, verblijfsobject: a.verblijfsobjectID }, adresTekst, o.aangemaakt)
        : await koppelAanServer(bedrijf.tenant_id, o.mutatie, o.gebouwId, adresTekst);
      setGekoppeld(r); setOpdracht(null);
      if (projectId) await koppelProject(r.id);
    } catch (err) {
      const f = err instanceof ServerFout ? err : null;
      // Geweigerd door de server: opnieuw sturen helpt niet. Anders (netwerk) bewaren we de opdracht.
      if (f?.code === 'R3001') { setOpdracht(null); setServerFout(f.message); }
      else if (f?.code && ['R3002', 'R3005', 'R3006', 'R3007', '22023', '42501'].includes(f.code)) { setOpdracht(null); setServerFout(f.message); }
      else setServerFout(`${fouttekst(err)} Tik op "Opnieuw proberen"; er komt dan geen tweede gebouw.`);
    } finally { setBezig(null); }
  }

  // Zoals BAGBuildingLinker.link(project) in de iOS-app: gebouw en adres-momentopname bij het project.
  async function koppelProject(gebouwId: string) {
    if (!bedrijf || !resultaat || !projectId) return;
    const a = resultaat.adres;
    try {
      await bewaar(bedrijf.tenant_id, 'projects', {
        id: projectId, building_id: gebouwId, building_address_snapshot: volledigAdres(a),
        address: straatRegel(a), postal_code: a.postcode ?? '', city: a.woonplaats ?? '',
      });
      history.replace(`/projecten/${projectId}`);
    } catch (err) { setServerFout(`Het gebouw staat op de server, maar koppelen aan het project lukte niet: ${(err as Error).message}`); }
  }

  const nieuw = () => verstuur({ soort: 'nieuw', mutatie: nieuweId(), gebouwId: nieuweId(), aangemaakt: new Date().toISOString() });
  const koppel = (k: ServerKandidaat) => verstuur({ soort: 'koppel', mutatie: nieuweId(), gebouwId: k.building_id, aangemaakt: new Date().toISOString() });

  const kaartPand = resultaat?.panden.find(p => p.id === opKaart) ?? null;

  return (
    <IonPage>
      <IonHeader translucent>
        <IonToolbar>
          <IonButtons slot="start"><IonBackButton defaultHref="/gebouwen" text="Gebouwen" /></IonButtons>
          <IonTitle>{projectId ? 'Gebouw koppelen' : 'BAG zoeken'}</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent fullscreen className="r360-form">
        <div className="r360-form__body">
          {laden ? <div className="r360-midden"><IonSpinner name="crescent" /></div>
            : !sessie ? <NietIngelogd />
            : bedrijfFout ? <Melding tekst={bedrijfFout} />
            : !bedrijf ? <Melding tekst="Je bent nog geen actief lid van een bedrijf. Vraag je beheerder om een uitnodiging." />
            : (
              <>
                <div className="r360-section">BAG zoeken</div>
                <form onSubmit={zoekVrij}>
                  <IonList inset>
                    <IonItem>
                      <IonInput aria-label="Zoek adres of gebouw" placeholder="Zoek adres of gebouw" value={tekst} enterkeyhint="search"
                        autocomplete="street-address" data-testid="bag-zoektekst"
                        onKeyDown={e => { if (e.key === 'Enter' && !bezig) { e.preventDefault(); zoekVrij(); } }}
                        onIonInput={e => { setTekst(String(e.detail.value ?? '')); if (!bezig) allesWissen(); }} />
                    </IonItem>
                  </IonList>
                  <div className="r360-form__actions r360-form__actions--dicht">
                    <IonButton type="submit" expand="block" disabled={!!bezig}>Zoek adres</IonButton>
                  </div>
                </form>

                {bezig && (
                  <IonList inset><IonItem><IonSpinner name="crescent" slot="start" /><IonLabel color="medium">{bezig}</IonLabel></IonItem></IonList>
                )}
                {fout && (
                  <>
                    <div className="r360-section">Melding</div>
                    <IonList inset><IonItem><IonText color="danger" className="r360-small">{fout}</IonText></IonItem></IonList>
                  </>
                )}

                {suggesties.length > 0 && (
                  <>
                    <div className="r360-section">Adresresultaten</div>
                    <IonList inset>
                      {suggesties.map(a => (
                        <IonItem key={a.id} button detail={false} disabled={!!bezig} onClick={() => kiesAdres(a)}
                          className={resultaat?.adres.id === a.id ? 'r360-gekozen' : ''}>
                          <IonLabel>
                            <h2 className="r360-row-title">{straatRegel(a) || 'Adres zonder straatregel'}</h2>
                            <p>{postcodePlaats(a) || a.weergavenaam.split(', ').slice(1).join(', ') || 'Postcode/woonplaats niet beschikbaar'}</p>
                          </IonLabel>
                        </IonItem>
                      ))}
                    </IonList>
                  </>
                )}

                <IonList inset>
                  <IonItem button detail={false} onClick={() => setUitgebreid(u => !u)}>
                    <IonLabel>Uitgebreid zoeken</IonLabel>
                    <IonIcon slot="end" icon={uitgebreid ? chevronDown : chevronForward} color="medium" />
                  </IonItem>
                  {uitgebreid && (
                    <form onSubmit={zoekPostcode} onKeyDown={e => { if (e.key === 'Enter' && !bezig) { e.preventDefault(); zoekPostcode(); } }}>
                      <IonItem><IonInput label="Postcode" labelPlacement="stacked" value={postcode} autocapitalize="characters"
                        onIonInput={e => setPostcode(String(e.detail.value ?? ''))} /></IonItem>
                      <IonItem><IonInput label="Huisnummer" labelPlacement="stacked" inputmode="numeric" value={huisnummer}
                        onIonInput={e => setHuisnummer(String(e.detail.value ?? ''))} /></IonItem>
                      <IonItem><IonInput label="Toevoeging" labelPlacement="stacked" value={toevoeging} autocapitalize="characters"
                        onIonInput={e => setToevoeging(String(e.detail.value ?? ''))} /></IonItem>
                      <div className="r360-form__actions r360-form__actions--dicht">
                        <IonButton type="submit" expand="block" fill="outline" disabled={!!bezig}>Zoek via postcode</IonButton>
                      </div>
                    </form>
                  )}
                </IonList>

                {resultaat && (
                  <>
                    <div className="r360-section">Resultaat</div>
                    <IonList inset>
                      <Rij label="Adres" waarde={volledigAdres(resultaat.adres) || 'Niet beschikbaar'} />
                      <Rij label="Nummeraanduiding-ID" waarde={resultaat.adres.nummeraanduidingID} />
                      <Rij label="Verblijfsobject-ID" waarde={resultaat.adres.verblijfsobjectID ?? ''} />
                      <Rij label="Aantal panden" waarde={String(resultaat.panden.length)} />
                    </IonList>

                    <div ref={kaartRef} className="r360-section">Kaart</div>
                    <div className="r360-tekening-kader">
                      <BagKaart panden={resultaat.panden} buren={buren} gekozen={opKaart} adresPunt={resultaat.adres.rd}
                        onKies={id => { setOpKaart(id); if (pand && pand.id !== id) { setPand(null); setServer(null); setGekoppeld(null); setOpdracht(null); setServerFout(null); } }} />
                    </div>
                    <p className="r360-uitleg">
                      {resultaat.panden.length > 1
                        ? 'Dit adres ligt in meer panden. Tik op de kaart het pand aan waar je het dak van opneemt.'
                        : 'Blauw is het BAG-pand van dit adres, grijs zijn de buren. Het puntje is het adres.'}
                    </p>

                    <div className="r360-section">Panden</div>
                    <IonList inset>
                      {resultaat.panden.map(p => (
                        <IonItem key={p.id} button detail={false} onClick={() => setOpKaart(p.id)} className={p.id === opKaart ? 'r360-gekozen' : ''}>
                          <IonLabel>
                            <h2 className="r360-row-title">{p.id}</h2>
                            <p>Bouwjaar {p.bouwjaar ?? 'niet beschikbaar'} · {p.status ?? 'status niet beschikbaar'}</p>
                          </IonLabel>
                          {p.id === opKaart && <IonNote slot="end">Gekozen</IonNote>}
                        </IonItem>
                      ))}
                    </IonList>
                    {!pand && (
                      <div className="r360-form__actions">
                        <IonButton expand="block" disabled={!kaartPand || !!bezig} onClick={kiesPand} data-testid="kies-pand">Kies dit pand</IonButton>
                      </div>
                    )}
                  </>
                )}

                {pand && resultaat && (
                  <>
                    <div className="r360-section">Geselecteerd BAG-pand</div>
                    <IonList inset>
                      <Rij label="BAG Pand-ID" waarde={pand.id} />
                      <Rij label="Bouwjaar" waarde={pand.bouwjaar != null ? String(pand.bouwjaar) : 'Niet beschikbaar'} />
                      <Rij label="Status" waarde={pand.status ?? 'Niet beschikbaar'} />
                    </IonList>

                    <div className="r360-section">Roof360-server</div>
                    <IonList inset>
                      {gekoppeld ? (
                        <>
                          <Rij label="Roof360-servernummer" waarde={gekoppeld.roof360_building_id} />
                          <IonItem><IonText className="r360-small">
                            {gekoppeld.created ? `Op de Roof360-server gezet als ${gekoppeld.roof360_building_id}.` : `Gekoppeld aan ${gekoppeld.roof360_building_id} op de Roof360-server.`}
                          </IonText></IonItem>
                        </>
                      ) : server?.stap === 'zoeken' ? (
                        <IonItem><IonSpinner name="crescent" slot="start" /><IonLabel color="medium">Zoeken op de Roof360-server...</IonLabel></IonItem>
                      ) : server?.stap === 'fout' ? (
                        <>
                          <IonItem><IonText color="danger" className="r360-small">{server.tekst}</IonText></IonItem>
                          <IonItem button detail={false} onClick={kiesPand}><IonLabel color="primary">Opnieuw zoeken</IonLabel></IonItem>
                        </>
                      ) : server?.stap === 'gevonden' ? (
                        <>
                          <IonItem><IonText className="r360-small">
                            {server.kandidaten.length === 1 ? '1 gebouw gevonden op de Roof360-server.' : `${server.kandidaten.length} gebouwen gevonden op de Roof360-server.`}
                          </IonText></IonItem>
                          {server.kandidaten.map(k => (
                            <IonItem key={k.building_id}>
                              <IonLabel className="ion-text-wrap">
                                <h2 className="r360-row-title">{k.roof360_building_id}</h2>
                                <p>{k.formatted_address ?? [k.street, k.house_number, k.house_number_addition, k.postal_code, k.city].filter(Boolean).join(' ')}</p>
                                <p>{k.match_kind === 'bag_id' ? 'Gevonden op BAG-pand' : 'Gevonden op adres'} · {k.is_linked ? 'al gekoppeld aan je bedrijf' : 'nog niet gekoppeld'}</p>
                                {k.is_linked
                                  ? <IonButton size="small" fill="outline" onClick={() => { setGekoppeld({ id: k.building_id, roof360_building_id: k.roof360_building_id, created: false }); if (projectId) koppelProject(k.building_id); }}>
                                      <IonIcon slot="start" icon={businessOutline} />Dit gebouw gebruiken</IonButton>
                                  : <IonButton size="small" fill="outline" disabled={!!bezig || !magToevoegen} onClick={() => koppel(k)}>
                                      <IonIcon slot="start" icon={linkOutline} />Koppel aan dit gebouw</IonButton>}
                              </IonLabel>
                            </IonItem>
                          ))}
                        </>
                      ) : server?.stap === 'niet' ? (
                        <>
                          <IonItem><IonText className="r360-small">Dit gebouw staat nog niet op de Roof360-server.</IonText></IonItem>
                          {!opdracht && (
                            <IonItem button detail={false} disabled={!!bezig || !magToevoegen} onClick={nieuw} data-testid="zet-op-server">
                              <IonIcon slot="start" icon={cloudUploadOutline} color="primary" />
                              <IonLabel color="primary">Zet op Roof360-server</IonLabel>
                            </IonItem>
                          )}
                        </>
                      ) : null}
                      {serverFout && <IonItem><IonText color="danger" className="r360-small">{serverFout}</IonText></IonItem>}
                      {opdracht && !gekoppeld && (
                        <IonItem button detail={false} disabled={!!bezig} onClick={() => verstuur(opdracht)}>
                          <IonLabel color="primary">Opnieuw proberen</IonLabel>
                        </IonItem>
                      )}
                    </IonList>
                    {!magToevoegen && !gekoppeld && (
                      <p className="r360-uitleg">Je rol in dit bedrijf mag geen gebouwen toevoegen. Vraag je beheerder om de rol opnemer of planner.</p>
                    )}
                    {!gekoppeld && (
                      <p className="r360-uitleg">Zoeken wijzigt niets. Alleen de knop om het gebouw op de server te zetten of te koppelen verstuurt iets.</p>
                    )}

                    {gekoppeld && (
                      <>
                        <div className="r360-section">Vervolg</div>
                        <IonList inset>
                          <IonItem button detail routerLink={`/gebouwen/${gekoppeld.id}`}>
                            <IonIcon slot="start" icon={businessOutline} color="primary" />
                            <IonLabel>
                              <h2 className="r360-row-title">Gebouw openen</h2>
                              <p>{volledigAdres(resultaat.adres)} · {gekoppeld.roof360_building_id}</p>
                            </IonLabel>
                          </IonItem>
                          <IonItem button detail routerLink={`/nieuw-project?gebouw=${gekoppeld.id}`} data-testid="nieuwe-opname">
                            <IonIcon slot="start" icon={addOutline} color="primary" />
                            <IonLabel>
                              <h2 className="r360-row-title">Nieuwe opname starten</h2>
                              <p>Start een nieuwe dakopname voor dit gebouw</p>
                            </IonLabel>
                          </IonItem>
                        </IonList>
                      </>
                    )}
                  </>
                )}

                <p className="r360-uitleg">
                  Adresgegevens komen uit de BAG (via PDOK, de open kaartdienst van de overheid).
                </p>
              </>
            )}
        </div>
      </IonContent>
    </IonPage>
  );
}

function Rij({ label, waarde }: { label: string; waarde: string }) {
  return (
    <IonItem>
      <IonLabel>{label}</IonLabel>
      <IonNote slot="end" className="r360-waarde">{waarde || '-'}</IonNote>
    </IonItem>
  );
}
