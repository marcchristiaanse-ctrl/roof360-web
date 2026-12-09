// Onderdelen van het werkbonscherm: lekplek op de daktekening, opdrachtgever en planning (kantoor),
// vervolgbon en de balk "geen bereik".
import {
  IonButton, IonInput, IonItem, IonLabel, IonList, IonNote, IonSearchbar, IonSelect, IonSelectOption, IonSpinner, IonText,
} from '@ionic/react';
import { useEffect, useMemo, useState } from 'react';
import { useHistory } from 'react-router-dom';
import { DakTekening, korteNaam, welkDak, type Stip } from '../components/DakTekening';
import type { DakDeel, RDPunt } from '../gegevens';
import { haalBonTekening, maakBonTekening, magTekeningBewaren, type BonTekening } from '../bonTekening';
import { metCache, useOffline } from '../offline';
import {
  haalBonKort, haalLekplekken, haalOpdrachtgevers, haalVervolgbonnen, opdrachtgeverAdres, opdrachtgeverBewaren,
  statusNamen, vervolgbonMaken, werkbonBewaren, lekPlekken, MAX_LEKKEN, type LekPunt, type Lekplek, type Melding, type Opdrachtgever, type Werkbon,
} from '../werkbon';
import { datum } from '../taal';
import { contactNaam, contactOpslaan, haalContactpersonen, haalVestigingen, partijOverzetten, standaardBetaler, type Contactpersoon, type Vestiging } from '../opdrachtgevers';

const fout = (x: unknown) => (x as Error).message;
const Fout = ({ tekst }: { tekst: string | null }) => tekst
  ? <IonItem lines="none"><IonText color="danger" className="r360-small ion-text-wrap">{tekst}</IonText></IonItem> : null;

// ---------------------------------------------------------------------
// Geen bereik
// ---------------------------------------------------------------------
export function OfflineBalk() {
  const s = useOffline();
  if (s.mislukt) return (
    <div className="r360-offline r360-offline--fout" role="alert">
      <span>{s.mislukt}</span>
      <button type="button" onClick={s.weg}>OK</button>
    </div>
  );
  if (!s.offline && s.aantal === 0) return s.traag ? (
    <div className="r360-offline" role="status">
      <span>Trage verbinding. Je ziet even wat je het laatst hebt geopend; het scherm wordt vanzelf bijgewerkt.</span>
    </div>
  ) : null;
  return (
    <div className="r360-offline" role="status">
      <span>{s.offline ? 'Geen bereik. ' : 'Bezig met versturen. '}
        {s.aantal === 0 ? 'Je ziet wat je het laatst hebt geopend.'
          : `${s.aantal === 1 ? '1 wijziging wacht' : `${s.aantal} wijzigingen wachten`} op de telefoon en ${s.aantal === 1 ? 'gaat' : 'gaan'} vanzelf mee zodra er bereik is.`}</span>
      {s.aantal > 0 && <button type="button" onClick={s.opnieuw}>Nu proberen</button>}
    </div>
  );
}

// ---------------------------------------------------------------------
// Lekplek op de daktekening
// ---------------------------------------------------------------------
export function Lekplekken({ t, bon, bewaar, rol, gebouw }: {
  t: string; bon: Werkbon; bewaar: (v: Partial<Werkbon>) => Promise<void>; rol?: string;
  gebouw: { latitude?: number | null; longitude?: number | null } | null | undefined;
}) {
  const [tekening, setTekening] = useState<BonTekening | null | undefined>(undefined);
  const [maken, setMaken] = useState(false);
  const [eerder, setEerder] = useState<Lekplek[]>([]);
  const [aanwijzen, setAanwijzen] = useState(false);
  const [f, setF] = useState<string | null>(null);

  useEffect(() => {
    let actief = true;
    haalBonTekening(t, bon.building_id).then(async x => {
      if (!actief) return;
      if (x) { setTekening(x); return; }
      // Nog geen tekening van dit dak: zelf maken (dakherkenning, anders BAG-contour).
      setMaken(true);
      try { const n = await maakBonTekening(t, { id: bon.building_id, ...gebouw }, magTekeningBewaren(rol)); if (actief) setTekening(n); }
      catch (y) { if (actief) { setTekening(null); setF(fout(y)); } }
      finally { if (actief) setMaken(false); }
    }).catch(x => { if (actief) { setTekening(null); setF(fout(x)); } });
    metCache(`lekplekken:${bon.building_id}`, () => haalLekplekken(t, bon.building_id))
      .then(l => actief && setEerder(l)).catch(() => undefined);
    return () => { actief = false; };
  }, [t, bon.building_id]);

  const delen = tekening?.detectie?.parts ?? [];
  const plekken = lekPlekken(bon);
  const heeft = plekken.length > 0;
  const anderen = eerder.filter(l => l.work_order_id !== bon.id);
  // Eerdere bonnen: één regel per bon, maar een stip per plek.
  const anderBonnen = anderen.filter((l, i) => anderen.findIndex(x => x.work_order_id === l.work_order_id) === i);
  const stippen: Stip[] = [
    ...anderen.map(l => ({ p: { x: l.leak_x, y: l.leak_y },
      label: (l.spot_nr ?? 1) === 1 ? `${l.number.replace(/^WB-\d{4}-0*/, '#')} ${datum(l.created_at, { month: 'short', year: '2-digit' })}` : '' })),
    ...plekken.map((p, i) => ({ p, label: plekken.length > 1 ? String(i + 1) : '', nu: true })),
  ];

  async function zet(nieuw: LekPunt[]) {
    setF(null);
    try { await bewaar({ leak_spots: nieuw }); }
    catch (x) { setF(fout(x)); }
  }
  async function tik(p: RDPunt) {
    if (plekken.length >= MAX_LEKKEN) { setF(`Hooguit ${MAX_LEKKEN} lekplekken per werkbon.`); setAanwijzen(false); return; }
    // Blijft aan: meerdere lekken achter elkaar aanwijzen, daarna op Klaar.
    await zet([...plekken, { x: Math.round(p.x * 100) / 100, y: Math.round(p.y * 100) / 100, dak: welkDak(p, delen) }]);
  }

  return <>
    <div className="r360-section">{plekken.length > 1 ? `Plekken van de lekken (${plekken.length})` : 'Plek van het lek'}</div>
    <IonList inset>
      {tekening === undefined ? <IonItem lines="none"><IonSpinner name="crescent" slot="start" />
          {maken && <IonLabel className="r360-small ion-text-wrap">Dit dak heeft nog geen tekening. Roof360 maakt er nu een via BAG en de dakherkenning…</IonLabel>}</IonItem>
        : !tekening?.detectie || delen.length === 0 ? (
          <IonItem lines="none"><IonLabel className="r360-small ion-text-wrap">
            Er is nog geen daktekening van dit gebouw en de app kon er zelf geen maken. Maak er een bij Gebouwen, dan kun je hier de plek aanwijzen.
          </IonLabel></IonItem>
        ) : <>
          <IonItem lines="none">
            <IonLabel className="ion-text-wrap r360-small">
              {aanwijzen ? <strong>Tik op de tekening waar {heeft ? 'het volgende' : 'het'} lek zit. Meer lekken? Tik ze allemaal aan en druk dan op Klaar.</strong>
                : plekken.length > 1 ? <>{plekken.length} lekken aangewezen (oranje, genummerd).</>
                : heeft ? <>Lek aangewezen{plekken[0].dak ? ` op ${plekken[0].dak}` : ''} (oranje stip).</>
                : 'Nog niet aangewezen. Zijn er meer lekken, wijs ze dan een voor een aan.'}
              {tekening.automatisch && <> De tekening is automatisch gemaakt en kan iets afwijken van het echte dak.</>}
              {anderBonnen.length > 0 && <> Blauwe stippen: {anderBonnen.length === 1 ? '1 eerdere werkbon' : `${anderBonnen.length} eerdere werkbonnen`} op dit dak.</>}
            </IonLabel>
          </IonItem>
          <div className={`r360-wb-lek ${aanwijzen ? 'is-aanwijzen' : ''}`}>
            <DakTekening detectie={tekening.detectie} schaal={tekening.schaal} dakvlakken={tekening.dakvlakken} stippen={stippen}
              onTik={aanwijzen ? tik : undefined} vrijTikken />
          </div>
          {plekken.length > 1 && plekken.map((p, i) => (
            <IonItem key={`${i}-${p.x}-${p.y}`} lines="none" className="r360-wb-lekregel">
              <IonLabel className="r360-small"><span className="r360-wb-leknr">{i + 1}</span> Lek {i + 1}{p.dak ? ` · ${p.dak}` : ''}</IonLabel>
              <IonButton slot="end" size="small" fill="clear" color="danger" onClick={() => zet(plekken.filter((_, j) => j !== i))}>Weghalen</IonButton>
            </IonItem>
          ))}
          <IonItem lines="none">
            <IonButton slot="start" size="small" fill={aanwijzen ? 'solid' : 'outline'} disabled={!aanwijzen && plekken.length >= MAX_LEKKEN}
              onClick={() => setAanwijzen(!aanwijzen)}>
              {aanwijzen ? 'Klaar' : heeft ? 'Nog een lek aanwijzen' : 'Lek aanwijzen'}
            </IonButton>
            {plekken.length === 1 && !aanwijzen && <IonButton slot="end" size="small" fill="clear" color="danger"
              onClick={() => zet([])}>Weghalen</IonButton>}
          </IonItem>
          {anderBonnen.slice(0, 6).map(l => (
            <IonItem key={l.work_order_id} lines="none" routerLink={`/werkbonnen/${l.work_order_id}`} detail className="r360-wb-eerder">
              <IonLabel className="ion-text-wrap"><p><strong>{l.number}</strong> {l.title}{l.leak_roof_code ? ` · ${l.leak_roof_code}` : ''}</p></IonLabel>
              <IonNote slot="end">{datum(l.created_at, { day: 'numeric', month: 'short', year: '2-digit' })} · {statusNamen[l.status]}</IonNote>
            </IonItem>
          ))}
        </>}
      <Fout tekst={f} />
    </IonList>
  </>;
}

// ---------------------------------------------------------------------
// Opdrachtgever, referentie, planning en factureren (kantoor)
// ---------------------------------------------------------------------
const lokaal = (iso: string | null | undefined) => {
  if (!iso) return { dag: '', tijd: '' };
  const d = new Date(iso), z = (n: number) => String(n).padStart(2, '0');
  return { dag: `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`, tijd: `${z(d.getHours())}:${z(d.getMinutes())}` };
};
const naarIso = (dag: string, tijd: string) => dag ? new Date(`${dag}T${tijd || '08:00'}`).toISOString() : null;
export const planTekst = (b: Pick<Werkbon, 'planned_start' | 'planned_end'>) => {
  if (!b.planned_start) return '';
  const s = new Date(b.planned_start);
  const dag = s.toLocaleDateString('nl-NL', { weekday: 'short', day: 'numeric', month: 'short' });
  const tijd = (d: Date) => d.toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit' });
  return `${dag} ${tijd(s)}${b.planned_end ? `-${tijd(new Date(b.planned_end))}` : ''}`;
};

export function KantoorGegevens({ t, bon, kantoor, bewaar, kort }: {
  t: string; bon: Werkbon; kantoor: boolean; bewaar: (v: Partial<Werkbon>) => Promise<void>;
  /** Geeft de naam van de opdrachtgever door, voor de samenvatting van het ingeklapte kantoorblok. */
  kort?: (naam: string | null) => void;
}) {
  const [lijst, setLijst] = useState<Opdrachtgever[] | null>(null);
  const [kiezen, setKiezen] = useState(false);
  const [zoek, setZoek] = useState('');
  const [nieuw, setNieuw] = useState<Partial<Opdrachtgever> | null>(null);
  const [ref, setRef] = useState(bon.client_reference ?? '');
  const p = lokaal(bon.planned_start), e = lokaal(bon.planned_end);
  const [dag, setDag] = useState(p.dag), [van, setVan] = useState(p.tijd), [tot, setTot] = useState(e.tijd);
  const [bezig, setBezig] = useState(false);
  const [f, setF] = useState<string | null>(null);
  useEffect(() => { setRef(bon.client_reference ?? ''); }, [bon.client_reference]);
  useEffect(() => { const a = lokaal(bon.planned_start), b = lokaal(bon.planned_end); setDag(a.dag); setVan(a.tijd); setTot(b.tijd); }, [bon.planned_start, bon.planned_end]);
  useEffect(() => { metCache(`opdrachtgevers:${t}`, () => haalOpdrachtgevers(t)).then(setLijst).catch(() => setLijst([])); }, [t]);

  const gekozen = lijst?.find(o => o.id === bon.client_party_id) ?? null;
  // 0036: vestigingen en contactpersonen (bestellers) van de gekozen opdrachtgever.
  const [vestigingen, setVestigingen] = useState<Vestiging[]>([]);
  const [mensen, setMensen] = useState<Contactpersoon[]>([]);
  const [nieuweBesteller, setNieuweBesteller] = useState<{ naam: string; tel: string; mail: string } | null>(null);
  useEffect(() => {
    setVestigingen([]); setMensen([]); setNieuweBesteller(null);
    if (!kantoor || !bon.client_party_id) return;
    const id = bon.client_party_id;
    metCache(`vestigingen:${t}:${id}`, () => haalVestigingen(t, id)).then(setVestigingen).catch(() => {});
    metCache(`contacten:${t}:${id}`, () => haalContactpersonen(t, id)).then(setMensen).catch(() => {});
  }, [t, kantoor, bon.client_party_id]);
  const vestiging = vestigingen.find(v => v.id === bon.client_location_id) ?? null;
  const besteller = mensen.find(c => c.id === bon.client_contact_id) ?? null;
  // Mensen van de gekozen vestiging eerst.
  const mensenLijst = [...mensen].sort((a, b) => Number(b.location_id === bon.client_location_id && !!b.location_id) - Number(a.location_id === bon.client_location_id && !!a.location_id)
    || Number(b.is_primary) - Number(a.is_primary) || contactNaam(a).localeCompare(contactNaam(b)));
  function kiesBesteller(id: string) {
    const c = mensen.find(x => x.id === id);
    // Werkt de besteller bij een vestiging en is er nog geen vestiging gekozen? Dan die meteen ook.
    doe({ client_contact_id: id || null, ...(c?.location_id && !bon.client_location_id ? { client_location_id: c.location_id } : {}) });
  }
  async function bewaarBesteller() {
    if (!nieuweBesteller?.naam.trim() || !bon.client_party_id) return;
    setBezig(true); setF(null);
    try {
      const c = await contactOpslaan(t, { party_id: bon.client_party_id, display_name: nieuweBesteller.naam, mobile_phone_number: nieuweBesteller.tel,
        email_address: nieuweBesteller.mail, location_id: bon.client_location_id ?? null });
      setMensen(m => [...m, c]); setNieuweBesteller(null);
      await bewaar({ client_contact_id: c.id });
    } catch (x) { setF(fout(x)); }
    finally { setBezig(false); }
  }
  useEffect(() => { kort?.(gekozen?.company_name ?? null); }, [gekozen?.company_name]);
  const treffers = useMemo(() => {
    const z = zoek.trim().toLowerCase();
    return (lijst ?? []).filter(o => !z || [o.company_name, o.city, o.customer_number].some(x => x?.toLowerCase().includes(z))).slice(0, 25);
  }, [lijst, zoek]);
  const doe = async (v: Partial<Werkbon>) => { setF(null); try { await bewaar(v); } catch (x) { setF(fout(x)); } };

  // Andere opdrachtgever dan de vaste betaler van het gebouw? Vraag of het pand van eigenaar wisselde (0035).
  async function kiesOpdrachtgever(o: Opdrachtgever) {
    await doe({ client_party_id: o.id });
    const vast = await standaardBetaler(t, bon.building_id);
    if (!vast || vast === o.id) return;
    const vorige = lijst?.find(x => x.id === vast)?.company_name ?? 'de vaste opdrachtgever';
    if (!window.confirm(`Is dit pand van eigenaar gewisseld?\n\nOK: ${o.company_name} wordt de nieuwe eigenaar en betaalt voortaan standaard. ${vorige} blijft als historie staan en de klantpagina-link wordt vernieuwd.\n\nAnnuleren: alleen deze werkbon gaat naar ${o.company_name}.`)) return;
    try { await partijOverzetten(t, bon.building_id, 'owner', o.id, true); }
    catch (x) { setF(fout(x)); }
  }
  async function bewaarNieuw() {
    if (!nieuw?.company_name?.trim()) return;
    setBezig(true); setF(null);
    try {
      const o = await opdrachtgeverBewaren(t, { ...nieuw, company_name: nieuw.company_name.trim() } as Opdrachtgever);
      setLijst(l => [...(l ?? []), o].sort((a, b) => a.company_name.localeCompare(b.company_name)));
      await bewaar({ client_party_id: o.id });
      setNieuw(null); setKiezen(false); setZoek('');
    } catch (x) { setF(fout(x)); }
    finally { setBezig(false); }
  }
  function bewaarPlanning(d = dag, a = van, b = tot) {
    const start = naarIso(d, a);
    let eind = d && b ? naarIso(d, b) : null;
    if (start && eind && eind < start) eind = null;
    if (start !== (bon.planned_start ? new Date(bon.planned_start).toISOString() : null) || eind !== (bon.planned_end ? new Date(bon.planned_end).toISOString() : null))
      doe({ planned_start: start, planned_end: eind, ...(start && bon.status === 'draft' ? { status: 'planned' as const } : {}) });
  }

  // Monteur: alleen lezen (planning en referentie), geen bedrijfsgegevens van de opdrachtgever nodig.
  if (!kantoor) {
    if (!bon.planned_start && !bon.client_reference) return null;
    return <>
      <div className="r360-section">Planning</div>
      <IonList inset>
        {bon.planned_start && <IonItem lines="none"><IonLabel>Gepland</IonLabel><IonNote slot="end">{planTekst(bon)}</IonNote></IonItem>}
        {bon.client_reference && <IonItem lines="none"><IonLabel>Referentie klant</IonLabel><IonNote slot="end">{bon.client_reference}</IonNote></IonItem>}
      </IonList>
    </>;
  }

  return <>
    <div className="r360-section">Opdrachtgever en planning</div>
    <IonList inset>
      {!kiezen ? (
        <IonItem button detail onClick={() => setKiezen(true)}>
          <IonLabel className="ion-text-wrap">
            <p>Opdrachtgever (wie betaalt)</p>
            {gekozen ? <><h3 className="r360-row-title">{gekozen.company_name}</h3>
              <p>{[...opdrachtgeverAdres(gekozen), vestiging?.invoice_email_address || gekozen.invoice_email_address || gekozen.email_address].filter(Boolean).join(' · ')}</p>
              {(vestiging || besteller) && <p>{[vestiging && `Vestiging ${vestiging.name}`, besteller && `besteld door ${contactNaam(besteller)}`].filter(Boolean).join(' · ')}</p>}
              {gekozen.vat_reverse_charge && <p>Btw verlegd</p>}
              {gekozen.notes?.trim() && <p className="r360-wb-afspraak">📌 {gekozen.notes.trim()}</p>}</>
              : <h3>{bon.client_party_id ? 'Laden…' : 'Kies een opdrachtgever'}</h3>}
          </IonLabel>
        </IonItem>
      ) : nieuw ? <>
        <IonItem><IonInput label="Naam (bedrijf of persoon)" labelPlacement="stacked" value={nieuw.company_name ?? ''} onIonInput={x => setNieuw({ ...nieuw, company_name: String(x.detail.value ?? '') })} /></IonItem>
        <div className="r360-wb-rij">
          <IonItem><IonInput label="Straat" labelPlacement="stacked" value={nieuw.street ?? ''} onIonInput={x => setNieuw({ ...nieuw, street: String(x.detail.value ?? '') })} /></IonItem>
          <IonItem><IonInput label="Nummer" labelPlacement="stacked" value={nieuw.house_number ?? ''} onIonInput={x => setNieuw({ ...nieuw, house_number: String(x.detail.value ?? '') })} /></IonItem>
        </div>
        <div className="r360-wb-rij">
          <IonItem><IonInput label="Postcode" labelPlacement="stacked" value={nieuw.postal_code ?? ''} onIonInput={x => setNieuw({ ...nieuw, postal_code: String(x.detail.value ?? '') })} /></IonItem>
          <IonItem><IonInput label="Plaats" labelPlacement="stacked" value={nieuw.city ?? ''} onIonInput={x => setNieuw({ ...nieuw, city: String(x.detail.value ?? '') })} /></IonItem>
        </div>
        <IonItem><IonInput label="E-mail voor facturen" labelPlacement="stacked" type="email" value={nieuw.invoice_email_address ?? ''} onIonInput={x => setNieuw({ ...nieuw, invoice_email_address: String(x.detail.value ?? '') })} /></IonItem>
        <IonItem><IonInput label="Klantnummer (zoals in SnelStart, niet verplicht)" labelPlacement="stacked" value={nieuw.customer_number ?? ''} onIonInput={x => setNieuw({ ...nieuw, customer_number: String(x.detail.value ?? '') })} /></IonItem>
        <IonItem lines="none">
          <IonButton slot="start" disabled={bezig || !nieuw.company_name?.trim()} onClick={bewaarNieuw}>{bezig ? <IonSpinner name="crescent" /> : 'Opslaan en kiezen'}</IonButton>
          <IonButton slot="end" fill="clear" onClick={() => setNieuw(null)}>Annuleren</IonButton>
        </IonItem>
      </> : <>
        <IonSearchbar placeholder="Zoek opdrachtgever" value={zoek} onIonInput={x => setZoek(String(x.detail.value ?? ''))} />
        {lijst === null ? <IonItem lines="none"><IonSpinner name="crescent" /></IonItem> : treffers.map(o => (
          <IonItem key={o.id} button detail={false} onClick={() => { kiesOpdrachtgever(o); setKiezen(false); setZoek(''); }}>
            <IonLabel className="ion-text-wrap"><h3>{o.company_name}</h3><p>{[o.city, o.customer_number && `klant ${o.customer_number}`].filter(Boolean).join(' · ')}</p></IonLabel>
          </IonItem>
        ))}
        {lijst && treffers.length === 0 && <IonItem lines="none"><IonLabel className="r360-small">Niet gevonden.</IonLabel></IonItem>}
        <IonItem lines="none">
          <IonButton slot="start" size="small" onClick={() => setNieuw({ company_name: zoek.trim() })}>Nieuwe opdrachtgever</IonButton>
          {bon.client_party_id && <IonButton size="small" fill="clear" color="danger" onClick={() => { doe({ client_party_id: null }); setKiezen(false); }}>Geen</IonButton>}
          <IonButton slot="end" size="small" fill="clear" onClick={() => setKiezen(false)}>Sluiten</IonButton>
        </IonItem>
      </>}
      {gekozen && !kiezen && vestigingen.some(v => !v.is_archived || v.id === bon.client_location_id) && <IonItem>
        <IonSelect label="Vestiging" labelPlacement="stacked" interface="popover" value={bon.client_location_id ?? ''}
          onIonChange={x => { const v = String(x.detail.value || '') || null; if (v !== (bon.client_location_id ?? null)) doe({ client_location_id: v }); }}>
          <IonSelectOption value="">Hoofdkantoor / geen vestiging</IonSelectOption>
          {vestigingen.filter(v => !v.is_archived || v.id === bon.client_location_id).map(v => <IonSelectOption key={v.id} value={v.id}>{v.name}{v.city && v.city !== v.name ? ` (${v.city})` : ''}</IonSelectOption>)}
        </IonSelect>
      </IonItem>}
      {gekozen && !kiezen && !nieuweBesteller && <IonItem>
        <IonSelect label="Besteld door" labelPlacement="stacked" interface="popover" value={bon.client_contact_id ?? ''} placeholder="Kies wie de klus gaf"
          onIonChange={x => { const v = String(x.detail.value || ''); if (v === '+') { setNieuweBesteller({ naam: '', tel: '', mail: '' }); return; } if ((v || null) !== (bon.client_contact_id ?? null)) kiesBesteller(v); }}>
          <IonSelectOption value="">Niet bekend</IonSelectOption>
          {mensenLijst.map(c => <IonSelectOption key={c.id} value={c.id}>{contactNaam(c)}{c.location_id && vestigingen.find(v => v.id === c.location_id) ? ` · ${vestigingen.find(v => v.id === c.location_id)!.name}` : ''}</IonSelectOption>)}
          <IonSelectOption value="+">+ Nieuwe contactpersoon</IonSelectOption>
        </IonSelect>
      </IonItem>}
      {nieuweBesteller && <>
        <IonItem><IonInput label="Naam besteller" labelPlacement="stacked" value={nieuweBesteller.naam} onIonInput={x => setNieuweBesteller({ ...nieuweBesteller, naam: String(x.detail.value ?? '') })} /></IonItem>
        <div className="r360-wb-rij">
          <IonItem><IonInput label="Mobiel" labelPlacement="stacked" type="tel" value={nieuweBesteller.tel} onIonInput={x => setNieuweBesteller({ ...nieuweBesteller, tel: String(x.detail.value ?? '') })} /></IonItem>
          <IonItem><IonInput label="E-mail" labelPlacement="stacked" type="email" value={nieuweBesteller.mail} onIonInput={x => setNieuweBesteller({ ...nieuweBesteller, mail: String(x.detail.value ?? '') })} /></IonItem>
        </div>
        <IonItem lines="none">
          <IonButton slot="start" size="small" disabled={bezig || !nieuweBesteller.naam.trim()} onClick={bewaarBesteller}>{bezig ? <IonSpinner name="crescent" /> : 'Opslaan en kiezen'}</IonButton>
          <IonButton slot="end" size="small" fill="clear" onClick={() => setNieuweBesteller(null)}>Annuleren</IonButton>
        </IonItem>
      </>}
      {besteller && (besteller.mobile_phone_number || besteller.phone_number || besteller.email_address) && !kiezen && <IonItem lines="none">
        <IonLabel className="r360-small ion-text-wrap">{[besteller.mobile_phone_number || besteller.phone_number, besteller.email_address].filter(Boolean).join(' · ')}</IonLabel>
        {(besteller.mobile_phone_number || besteller.phone_number) && <IonButton slot="end" size="small" fill="clear" href={`tel:${besteller.mobile_phone_number || besteller.phone_number}`}>Bel</IonButton>}
      </IonItem>}
      <IonItem>
        <IonInput label="Referentie of ordernummer van de klant" labelPlacement="stacked" maxlength={100} value={ref}
          onIonInput={x => setRef(String(x.detail.value ?? ''))}
          onIonBlur={() => { const v = ref.trim() || null; if (v !== (bon.client_reference ?? null)) doe({ client_reference: v }); }} />
      </IonItem>
      {gekozen?.reference_required && !ref.trim() && <IonItem lines="none"><IonText color="warning" className="r360-small ion-text-wrap">
        {gekozen.company_name} wil altijd een referentie (inkoopnummer) op de factuur. Zonder referentie staat de bon bij "Te factureren" als niet klaar.
      </IonText></IonItem>}
      {gekozen && <IonItem lines="none" detail routerLink={`/opdrachtgevers/${gekozen.id}`}><IonLabel className="r360-small">Gegevens van {gekozen.company_name} bekijken</IonLabel></IonItem>}
      <div className="r360-wb-rij">
        <IonItem><IonInput label="Gepland op" labelPlacement="stacked" type="date" value={dag}
          onIonChange={x => { const d = String(x.detail.value ?? ''); setDag(d); bewaarPlanning(d); }} /></IonItem>
        <IonItem><IonInput label="Van" labelPlacement="stacked" type="time" value={van} disabled={!dag}
          onIonChange={x => { const v = String(x.detail.value ?? ''); setVan(v); bewaarPlanning(dag, v); }} /></IonItem>
        <IonItem><IonInput label="Tot" labelPlacement="stacked" type="time" value={tot} disabled={!dag}
          onIonChange={x => { const v = String(x.detail.value ?? ''); setTot(v); bewaarPlanning(dag, van, v); }} /></IonItem>
      </div>
      {dag && <IonItem lines="none"><IonButton size="small" fill="clear" color="medium" onClick={() => { setDag(''); setVan(''); setTot(''); doe({ planned_start: null, planned_end: null }); }}>Planning weghalen</IonButton></IonItem>}
      <Fout tekst={f} />
    </IonList>
  </>;
}

// ---------------------------------------------------------------------
// Vervolgbon
// ---------------------------------------------------------------------
export function Vervolg({ t, bon, melding }: { t: string; bon: Werkbon; melding: Melding | null }) {
  const history = useHistory();
  const [vorige, setVorige] = useState<Pick<Werkbon, 'id' | 'number' | 'title'> | null>(null);
  const [volgende, setVolgende] = useState<Pick<Werkbon, 'id' | 'number' | 'title' | 'status'>[]>([]);
  const [bezig, setBezig] = useState(false);
  const [f, setF] = useState<string | null>(null);
  useEffect(() => {
    setVorige(null);
    if (bon.follow_up_of_id) haalBonKort(bon.follow_up_of_id).then(setVorige);
    haalVervolgbonnen(bon.id).then(setVolgende);
  }, [bon.id, bon.follow_up_of_id]);

  async function maak() {
    setBezig(true); setF(null);
    try { const n = await vervolgbonMaken(t, bon, melding); history.push(`/werkbonnen/${n.id}`); }
    catch (x) { setF(fout(x)); }
    finally { setBezig(false); }
  }
  if (!vorige && volgende.length === 0 && !bon.follow_up_needed) return null;
  return (
    <>
      {vorige && <IonItem routerLink={`/werkbonnen/${vorige.id}`} detail>
        <IonLabel className="ion-text-wrap"><p>Vervolg op</p><h3>{vorige.number} {vorige.title}</h3></IonLabel>
      </IonItem>}
      {volgende.map(v => (
        <IonItem key={v.id} routerLink={`/werkbonnen/${v.id}`} detail>
          <IonLabel className="ion-text-wrap"><p>Vervolgbon</p><h3>{v.number} {v.title}</h3></IonLabel>
          <IonNote slot="end">{statusNamen[v.status]}</IonNote>
        </IonItem>
      ))}
      {bon.follow_up_needed && volgende.length === 0 && (
        <IonItem lines="none">
          <IonButton slot="end" size="small" fill="outline" disabled={bezig} onClick={maak}>{bezig ? <IonSpinner name="crescent" /> : 'Vervolgbon maken'}</IonButton>
        </IonItem>
      )}
      <Fout tekst={f} />
    </>
  );
}

// ---------------------------------------------------------------------
// Inklappen: een kop met een korte samenvatting; tik om te openen.
// Met 'altijd' blijft de inhoud bestaan als hij dicht is (alleen verborgen), zodat
// de onderdelen hun samenvatting kunnen blijven doorgeven.
// ---------------------------------------------------------------------
export function Inklap({ titel, samenvatting, open, zet, altijd, children }: {
  titel: string; samenvatting?: React.ReactNode; open: boolean; zet: (v: boolean) => void; altijd?: boolean; children: React.ReactNode;
}) {
  return <>
    <button type="button" className={`r360-inklap${open ? ' is-open' : ''}`} aria-expanded={open} onClick={() => zet(!open)}>
      <span className="r360-inklap__tekst">
        <span className="r360-inklap__titel">{titel}</span>
        {!open && samenvatting && <span className="r360-inklap__kort">{samenvatting}</span>}
      </span>
      <span className="r360-inklap__pijl" aria-hidden>›</span>
    </button>
    {altijd ? <div hidden={!open}>{children}</div> : open && children}
  </>;
}
