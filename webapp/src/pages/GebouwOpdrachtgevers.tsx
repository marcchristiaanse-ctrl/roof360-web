// Op de gebouwpagina (kantoor): de opdrachtgevers van dit gebouw, met rol en wie standaard betaalt.
// Overzetten naar een andere klant: de oude koppeling blijft als historie staan; bij een nieuwe
// eigenaar wordt de klantpagina-link vernieuwd (de oude eigenaar kijkt niet meer mee).
import { IonButton, IonItem, IonLabel, IonList, IonNote, IonSearchbar, IonSegment, IonSegmentButton, IonSpinner, IonText, IonToggle } from '@ionic/react';
import { useEffect, useMemo, useState } from 'react';
import {
  haalAlleOpdrachtgevers, haalGebouwPartijen, partijKoppelen, partijOntkoppelen, partijOverzetten, rolNamen,
  type GebouwPartij, type GebouwRol, type OpdrachtgeverVol,
} from '../opdrachtgevers';
import { klantLinkAdres } from '../klantpagina';
import { metCache } from '../offline';
import { datumKort } from './Projecten';

type Bezig = { soort: 'koppelen' } | { soort: 'overzetten'; van: GebouwPartij } | null;

export function GebouwOpdrachtgevers({ t, gebouwId }: { t: string; gebouwId: string }) {
  const [lijst, setLijst] = useState<GebouwPartij[] | null>(null);
  const [alle, setAlle] = useState<OpdrachtgeverVol[]>([]);
  const [open, setOpen] = useState<string | null>(null);
  const [actie, setActie] = useState<Bezig>(null);
  const [zoek, setZoek] = useState('');
  const [kies, setKies] = useState<OpdrachtgeverVol | null>(null);
  const [rol, setRol] = useState<GebouwRol>('owner');
  const [betaalt, setBetaalt] = useState(true);
  const [bezig, setBezig] = useState(false);
  const [f, setF] = useState<string | null>(null);
  const [melding, setMelding] = useState<{ tekst: string; link?: string } | null>(null);
  const [historie, setHistorie] = useState(false);

  const laad = () => haalGebouwPartijen(t, gebouwId).then(setLijst).catch(x => { setF((x as Error).message); setLijst([]); });
  useEffect(() => { laad(); }, [t, gebouwId]);
  useEffect(() => { if (actie && !alle.length) metCache(`opdrachtgevers-alle:${t}`, () => haalAlleOpdrachtgevers(t)).then(setAlle).catch(() => {}); }, [actie]);

  const actief = (lijst ?? []).filter(p => !p.tot), oud = (lijst ?? []).filter(p => p.tot);
  const treffers = useMemo(() => {
    const z = zoek.trim().toLowerCase();
    return alle.filter(o => !o.is_archived && (!z || [o.company_name, o.city, o.customer_number].some(x => x?.toLowerCase().includes(z)))).slice(0, 20);
  }, [alle, zoek]);

  function start(a: Bezig) {
    setActie(a); setKies(null); setZoek(''); setF(null); setMelding(null); setOpen(null);
    if (a?.soort === 'koppelen') { setRol(actief.some(p => p.rol === 'owner') ? 'manager' : 'owner'); setBetaalt(!actief.some(p => p.betaalt)); }
  }
  async function doe(fn: () => Promise<unknown>, tekst?: string) {
    setBezig(true); setF(null);
    try { await fn(); if (tekst) setMelding({ tekst }); setActie(null); setOpen(null); await laad(); }
    catch (x) { setF((x as Error).message); }
    finally { setBezig(false); }
  }
  async function overzetten(van: GebouwPartij, naar: OpdrachtgeverVol) {
    const eigenaar = van.rol === 'owner';
    if (!window.confirm(`${rolNamen[van.rol]} wordt ${naar.company_name} in plaats van ${van.naam}.\n\n${van.naam} blijft als historie staan; oude werkbonnen veranderen niet.`
      + (eigenaar ? '\n\nDe klantpagina-link van dit pand wordt vernieuwd: de oude eigenaar kan dan niet meer meekijken.' : ''))) return;
    setBezig(true); setF(null);
    try {
      const r = await partijOverzetten(t, gebouwId, van.rol, naar.id);
      setMelding({ tekst: `Overgezet naar ${naar.company_name}.` + (r.link_ingetrokken ? ' De oude klantpagina-link werkt niet meer; hieronder staat de nieuwe.' : ''),
        link: r.nieuwe_link ? klantLinkAdres(r.nieuwe_link) : undefined });
      setActie(null); await laad();
    } catch (x) { setF((x as Error).message); }
    finally { setBezig(false); }
  }

  const kiezer = (titel: string, gekozen: (o: OpdrachtgeverVol) => void, weg: string[]) => <>
    <IonItem lines="none"><IonLabel className="ion-text-wrap"><strong>{titel}</strong></IonLabel></IonItem>
    <IonSearchbar placeholder="Zoek opdrachtgever" value={zoek} onIonInput={e => setZoek(String(e.detail.value ?? ''))} />
    {!alle.length ? <IonItem lines="none"><IonSpinner name="crescent" /></IonItem>
      : treffers.filter(o => !weg.includes(o.id)).map(o => (
        <IonItem key={o.id} button detail={false} onClick={() => gekozen(o)} color={kies?.id === o.id ? 'light' : undefined}>
          <IonLabel className="ion-text-wrap"><h3>{o.company_name}</h3><p>{[o.city, o.customer_number && `klant ${o.customer_number}`].filter(Boolean).join(' · ')}</p></IonLabel>
          {kies?.id === o.id && <IonNote slot="end">gekozen</IonNote>}
        </IonItem>))}
    <IonItem lines="none" routerLink="/opdrachtgevers/nieuw" detail><IonLabel className="r360-small">Staat er niet bij? Nieuwe opdrachtgever maken</IonLabel></IonItem>
  </>;

  return <>
    <div className="r360-section">Opdrachtgevers van dit gebouw</div>
    <IonList inset>
      {lijst === null ? <IonItem lines="none"><IonSpinner name="crescent" /></IonItem> : <>
        {actief.length === 0 && !actie && <IonItem lines="none"><IonLabel className="ion-text-wrap r360-small">
          Nog geen opdrachtgever gekoppeld. Koppel de eigenaar, beheerder of VvE; wie standaard betaalt, komt vanzelf op een nieuwe werkbon.</IonLabel></IonItem>}
        {actief.map(p => <div key={p.id}>
          <IonItem button detail={false} onClick={() => setOpen(open === p.id ? null : p.id)}>
            <IonLabel className="ion-text-wrap">
              <h3 className="r360-row-title">{p.naam}</h3>
              <p>{rolNamen[p.rol]}{p.betaalt ? ' · betaalt standaard' : ''} · sinds {datumKort(p.van)}</p>
            </IonLabel>
            {p.betaalt && <IonNote slot="end" color="success">€</IonNote>}
          </IonItem>
          {open === p.id && <IonItem lines="full" className="r360-wb-knoppen">
            <IonButton size="small" routerLink={`/opdrachtgevers/${p.party_id}`}>Bekijken</IonButton>
            <IonButton size="small" fill="outline" disabled={bezig} onClick={() => start({ soort: 'overzetten', van: p })}>Overzetten naar andere klant</IonButton>
            {!p.betaalt && <IonButton size="small" fill="outline" disabled={bezig} onClick={() => doe(() => partijKoppelen(t, gebouwId, p.party_id, p.rol, true), `${p.naam} betaalt nu standaard.`)}>Betaalt standaard</IonButton>}
            <IonButton size="small" fill="clear" color="danger" disabled={bezig}
              onClick={() => { if (window.confirm(`${p.naam} los maken van dit gebouw? Hij blijft als historie staan.`)) doe(() => partijOntkoppelen(t, p.id), `${p.naam} is losgemaakt.`); }}>Los maken</IonButton>
          </IonItem>}
        </div>)}

        {actie?.soort === 'overzetten' && <>
          {kiezer(`${rolNamen[actie.van.rol]}: ${actie.van.naam} overzetten naar…`, o => overzetten(actie.van, o), [actie.van.party_id])}
          <IonItem lines="none"><IonButton slot="end" size="small" fill="clear" onClick={() => setActie(null)}>Annuleren</IonButton></IonItem>
        </>}

        {actie?.soort === 'koppelen' && <>
          {kiezer('Opdrachtgever koppelen', o => setKies(o), actief.map(p => p.party_id))}
          <IonItem lines="none">
            <IonSegment value={rol} onIonChange={e => setRol(String(e.detail.value) as GebouwRol)}>
              {(Object.keys(rolNamen) as GebouwRol[]).map(r => <IonSegmentButton key={r} value={r}><IonLabel>{r === 'tenant' ? 'Huurder' : rolNamen[r]}</IonLabel></IonSegmentButton>)}
            </IonSegment>
          </IonItem>
          <IonItem lines="none"><IonToggle checked={betaalt} onIonChange={e => setBetaalt(e.detail.checked)}>Betaalt standaard (komt op nieuwe werkbonnen)</IonToggle></IonItem>
          <IonItem lines="none">
            <IonButton slot="start" disabled={bezig || !kies} onClick={() => kies && doe(() => partijKoppelen(t, gebouwId, kies.id, rol, betaalt), `${kies.company_name} gekoppeld als ${rolNamen[rol].toLowerCase()}.`)}>
              {bezig ? <IonSpinner name="crescent" /> : kies ? `${kies.company_name} koppelen` : 'Kies eerst een opdrachtgever'}</IonButton>
            <IonButton slot="end" fill="clear" onClick={() => setActie(null)}>Annuleren</IonButton>
          </IonItem>
        </>}

        {!actie && <IonItem lines="none"><IonButton size="small" fill="outline" onClick={() => start({ soort: 'koppelen' })}>+ Opdrachtgever koppelen</IonButton></IonItem>}
        {melding && <IonItem lines="none"><IonLabel className="ion-text-wrap">
          <IonText color="success" className="r360-small">{melding.tekst}</IonText>
          {melding.link && <p className="r360-small" style={{ overflowWrap: 'anywhere' }}>{melding.link}{' '}
            <a href="#" onClick={e => { e.preventDefault(); navigator.clipboard?.writeText(melding.link!).then(() => setMelding({ ...melding, tekst: 'Nieuwe link gekopieerd.' })); }}>Kopiëren</a></p>}
        </IonLabel></IonItem>}
        {f && <IonItem lines="none"><IonText color="danger" className="r360-small ion-text-wrap">{f}</IonText></IonItem>}
        {oud.length > 0 && <IonItem button detail={false} lines="none" onClick={() => setHistorie(!historie)}>
          <IonLabel className="r360-small">{historie ? 'Historie verbergen' : `Historie (${oud.length})`}</IonLabel></IonItem>}
        {historie && oud.map(p => <IonItem key={p.id} lines="none" routerLink={`/opdrachtgevers/${p.party_id}`} detail>
          <IonLabel className="ion-text-wrap r360-small"><h3>{p.naam}</h3><p>{rolNamen[p.rol]} · {datumKort(p.van)} tot {datumKort(p.tot!)}</p></IonLabel>
        </IonItem>)}
      </>}
    </IonList>
  </>;
}
