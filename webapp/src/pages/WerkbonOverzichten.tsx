// Overzichten bij Werkbonnen: planning per week (kantoor en monteur) en "te factureren" (kantoor).
import { haalFactuurvoorstel, snelstartCsv, soortNamenFactuur, type Factuurvoorstel } from '../boekhouding';
import { IonButton, IonCheckbox, IonItem, IonLabel, IonList, IonNote, IonSpinner, IonText } from '@ionic/react';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { gebouwTitel, type GebouwLink } from '../gegevens';
import { links } from '../details/media';
import { metCache } from '../offline';
import { pdfTekening } from '../bonTekening';
import {
  euro, haalMelding, haalOpdrachtgevers, haalPlanning, haalRegels, haalTeFactureren, haalWerkbonFotos, lokaleFotos,
  statusNamen, werkbonBewaren, werkbonPrijs, type Opdrachtgever, type Prijs, type Werkbon,
} from '../werkbon';
import { bewaarBestand, deelOfBewaar, maakWerkbonnenPdf, type WerkbonPdfGegevens } from '../werkbonPdf';
import { datum } from '../taal';
import { controleerInSnelstart, haalBoekingen, haalSnelstartStatus, naarSnelstart, type Boeking, type Controle } from '../snelstart';

const tijd = (iso: string) => new Date(iso).toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit' });
const dagSleutel = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
function maandag(d: Date) { const m = new Date(d); m.setHours(0, 0, 0, 0); m.setDate(m.getDate() - ((m.getDay() + 6) % 7)); return m; }
function weeknummer(d: Date) {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  t.setUTCDate(t.getUTCDate() + 4 - (t.getUTCDay() || 7));
  return Math.ceil(((t.getTime() - Date.UTC(t.getUTCFullYear(), 0, 1)) / 864e5 + 1) / 7);
}

// ---------------------------------------------------------------------
// Planning
// ---------------------------------------------------------------------
export function Planning({ t, adres, namen, mij, alleen, open }: {
  t: string; adres: (id: string) => string; namen: Record<string, string>; mij: string | null;
  alleen?: 'vandaag'; open?: Werkbon[];
}) {
  const [week, setWeek] = useState(() => maandag(new Date()));
  const [bonnen, setBonnen] = useState<Werkbon[] | null>(null);
  const [fout, setFout] = useState<string | null>(null);
  const van = alleen ? (() => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; })() : week;
  const tot = new Date(van); tot.setDate(tot.getDate() + (alleen ? 1 : 7));
  useEffect(() => {
    setBonnen(null); setFout(null);
    metCache(`planning:${t}:${van.toISOString()}:${alleen ?? 'week'}`, () => haalPlanning(t, van.toISOString(), tot.toISOString()))
      .then(l => setBonnen(l.filter(b => b.status !== 'cancelled'))).catch(e => setFout(e.message));
  }, [t, van.getTime()]);

  const vandaag = dagSleutel(new Date());
  const dagen = Array.from({ length: alleen ? 1 : 7 }, (_, i) => { const d = new Date(van); d.setDate(d.getDate() + i); return d; });
  const nietGepland = (open ?? []).filter(b => !b.planned_start && !['completed', 'invoiced', 'cancelled'].includes(b.status));

  const rij = (b: Werkbon) => (
    <IonItem key={b.id} button detail routerLink={`/werkbonnen/${b.id}`}>
      <span slot="start" className="r360-wb-tijd">{tijd(b.planned_start!)}</span>
      <IonLabel className="ion-text-wrap">
        <h3 className="r360-row-title">{b.title}</h3>
        <p>{b.number} · {adres(b.building_id)}</p>
        <p>{b.assigned_user_id ? (b.assigned_user_id === mij ? 'Jij' : namen[b.assigned_user_id] ?? 'Medewerker') : 'Nog niemand'}
          {' · '}<span className={`r360-wb-status is-${b.status}`}>{statusNamen[b.status]}</span></p>
      </IonLabel>
    </IonItem>
  );

  if (alleen) {
    if (!bonnen || bonnen.length === 0) return null;
    return <>
      <div className="r360-section">Vandaag gepland</div>
      <IonList inset>{bonnen.map(rij)}</IonList>
    </>;
  }
  return <>
    <div className="r360-wb-week">
      <IonButton fill="clear" size="small" onClick={() => setWeek(w => { const n = new Date(w); n.setDate(n.getDate() - 7); return n; })}>‹ Vorige</IonButton>
      <strong>Week {weeknummer(week)}</strong>
      <IonButton fill="clear" size="small" onClick={() => setWeek(w => { const n = new Date(w); n.setDate(n.getDate() + 7); return n; })}>Volgende ›</IonButton>
    </div>
    {dagSleutel(week) !== dagSleutel(maandag(new Date())) && (
      <div className="r360-wb-week"><IonButton fill="clear" size="small" onClick={() => setWeek(maandag(new Date()))}>Naar deze week</IonButton></div>
    )}
    {fout ? <IonList inset><IonItem lines="none"><IonText color="danger" className="r360-small ion-text-wrap">{fout}</IonText></IonItem></IonList>
      : !bonnen ? <div className="r360-midden"><IonSpinner name="crescent" /></div>
      : dagen.map(d => {
        const van_dag = bonnen.filter(b => dagSleutel(new Date(b.planned_start!)) === dagSleutel(d));
        const weekend = d.getDay() === 0 || d.getDay() === 6;
        const voorbij = dagSleutel(d) !== vandaag && d < new Date();
        if ((weekend || voorbij) && van_dag.length === 0) return null;
        return <div key={d.toISOString()}>
          <div className={`r360-wb-dag ${dagSleutel(d) === vandaag ? 'is-vandaag' : ''}`}>
            {(x => x[0].toUpperCase() + x.slice(1))(d.toLocaleDateString('nl-NL', { weekday: 'long', day: 'numeric', month: 'long' }))}{dagSleutel(d) === vandaag ? ' (vandaag)' : ''}
          </div>
          <IonList inset>
            {van_dag.length === 0 ? <IonItem lines="none"><IonLabel className="r360-small">Niets gepland.</IonLabel></IonItem> : van_dag.map(rij)}
          </IonList>
        </div>;
      })}
    {nietGepland.length > 0 && <>
      <div className="r360-section">Nog niet gepland ({nietGepland.length})</div>
      <IonList inset>
        {nietGepland.slice(0, 30).map(b => (
          <IonItem key={b.id} button detail routerLink={`/werkbonnen/${b.id}`}>
            <IonLabel className="ion-text-wrap"><h3 className="r360-row-title">{b.title}</h3><p>{b.number} · {adres(b.building_id)}</p></IonLabel>
          </IonItem>
        ))}
      </IonList>
    </>}
  </>;
}

// ---------------------------------------------------------------------
// Te factureren
// ---------------------------------------------------------------------
const csvVeld = (v: unknown) => { const s = v == null ? '' : String(v); return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
const csvGetal = (n: number | null | undefined) => n == null ? '' : n.toFixed(2).replace('.', ',');

export function TeFactureren({ t, gebouwen, bedrijf }: { t: string; gebouwen: Record<string, GebouwLink>; bedrijf: string }) {
  const [bonnen, setBonnen] = useState<Werkbon[] | null>(null);
  const [prijzen, setPrijzen] = useState<Record<string, Prijs | null>>({});
  const [opdrachtgevers, setOpdrachtgevers] = useState<Record<string, Opdrachtgever>>({});
  const [gekozen, setGekozen] = useState<Set<string>>(new Set());
  const [bezig, setBezig] = useState<string | null>(null);
  const [fout, setFout] = useState<string | null>(null);
  const [melding, setMelding] = useState<string | null>(null);
  // Factuurvoorstel per bon voor SnelStart (migratie 0029); null = nog niet beschikbaar.
  const [voorstellen, setVoorstellen] = useState<Record<string, Factuurvoorstel | null>>({});
  const [openVoorstel, setOpenVoorstel] = useState<string | null>(null);
  // Koppeling met SnelStart (migratie 0046): alleen als het bedrijf gekoppeld is.
  const [gekoppeld, setGekoppeld] = useState(false);
  const [administratie, setAdministratie] = useState<string | null>(null);
  const [controles, setControles] = useState<Record<string, Controle | string | null>>({});
  const [boekingen, setBoekingen] = useState<Record<string, Boeking>>({});
  const [geboekt, setGeboekt] = useState<string[]>([]);
  const [voortgang, setVoortgang] = useState<string | null>(null);
  const adres = (id: string) => gebouwen[id] ? gebouwTitel(gebouwen[id]) : '';

  async function laad() {
    setFout(null);
    try {
      const l = await haalTeFactureren(t);
      setBonnen(l); setGekozen(new Set(l.map(b => b.id)));
      haalSnelstartStatus(t).then(st => { setGekoppeld(st.gekoppeld); setAdministratie(st.administratie); }).catch(() => setGekoppeld(false));
      haalBoekingen(t, l.map(b => b.id)).then(bs => setBoekingen(Object.fromEntries(bs.map(x => [x.work_order_id, x])))).catch(() => undefined);
      haalOpdrachtgevers(t).then(o => setOpdrachtgevers(Object.fromEntries(o.map(x => [x.id, x])))).catch(() => undefined);
      // Bedragen per bon (de database rekent), een paar tegelijk.
      for (let i = 0; i < l.length; i += 4) {
        const stuk = await Promise.all(l.slice(i, i + 4).map(b => werkbonPrijs(t, b.id).then(p => [b.id, p] as const).catch(() => [b.id, null] as const)));
        setPrijzen(p => ({ ...p, ...Object.fromEntries(stuk) }));
        const vs = await Promise.all(l.slice(i, i + 4).map(b => haalFactuurvoorstel(t, b.id).then(v => [b.id, v] as const).catch(() => [b.id, null] as const)));
        setVoorstellen(v => ({ ...v, ...Object.fromEntries(vs) }));
      }
    } catch (x) { setFout((x as Error).message); setBonnen([]); }
  }
  useEffect(() => { laad(); }, [t]);

  const keuze = useMemo(() => (bonnen ?? []).filter(b => gekozen.has(b.id)), [bonnen, gekozen]);
  const totaal = keuze.reduce((s, b) => s + Number(prijzen[b.id]?.total ?? 0), 0);

  async function pdf() {
    setBezig('pdf'); setFout(null); setMelding(null);
    try {
      const lijst: WerkbonPdfGegevens[] = [];
      for (const b of keuze) {
        const [regels, m, fotos] = await Promise.all([haalRegels(b.id), b.incident_id ? haalMelding(b.incident_id) : null, haalWerkbonFotos(b.id)]);
        const u = { ...(await links(fotos.map(f => f.storage_path)).catch(() => ({}))), ...(await lokaleFotos(b.id)) } as Record<string, string>;
        lijst.push({
          bon: b, melding: m, adres: adres(b.building_id), bedrijf, monteur: null, regels,
          prijs: prijzen[b.id] ?? await werkbonPrijs(t, b.id), opdrachtgever: b.client_party_id ? opdrachtgevers[b.client_party_id] : null,
          tekening: await pdfTekening(t, b),
          fotos: fotos.filter(f => u[f.storage_path]).map(f => ({ url: u[f.storage_path], toelichting: f.caption, fase: f.phase ?? null })),
        });
      }
      const naam = keuze.length === 1 ? `Werkbon ${keuze[0].number}.pdf` : `Werkbonnen ${new Date().toLocaleDateString('nl-NL')}.pdf`;
      const r = await deelOfBewaar(await maakWerkbonnenPdf(lijst, naam), naam.replace(/\.pdf$/, ''));
      if (r !== 'gestopt') setMelding(r === 'gedeeld' ? 'PDF gedeeld.' : 'De PDF staat in je downloads.');
    } catch (x) { setFout((x as Error).message); }
    finally { setBezig(null); }
  }

  function csv() {
    const kop = ['Werkbon', 'Afgerond', 'Opdrachtgever', 'Klantnummer', 'Referentie', 'Adres', 'Omschrijving', 'Aantal', 'Eenheid', 'Prijs', 'Bedrag', 'Btw %'];
    const rijen: string[][] = [];
    for (const b of keuze) {
      const p = prijzen[b.id];
      const o = b.client_party_id ? opdrachtgevers[b.client_party_id] : undefined;
      for (const r of p?.lines ?? []) rijen.push([
        b.number, b.completed_at ? new Date(b.completed_at).toLocaleDateString('nl-NL') : '', o?.company_name ?? '', o?.customer_number ?? '',
        b.client_reference ?? '', adres(b.building_id), r.description, csvGetal(Number(r.quantity)), r.unit ?? '',
        csvGetal(r.unit_price == null ? null : Number(r.unit_price)), csvGetal(r.amount == null ? null : Number(r.amount)), csvGetal(p ? Number(p.vat_pct) : null),
      ]);
    }
    const tekst = '﻿' + [kop, ...rijen].map(r => r.map(csvVeld).join(';')).join('\r\n');
    bewaarBestand(new Blob([tekst], { type: 'text/csv;charset=utf-8' }), `Factuurregels ${new Date().toLocaleDateString('nl-NL')}.csv`);
    setMelding('De factuurregels staan in je downloads (te openen in Excel).');
  }

  // Export voor SnelStart: één regel per factuurregel, met klantnummer, grootboek, vervaldatum.
  const metVoorstel = keuze.filter(b => voorstellen[b.id]);
  function snelstart() {
    const lijst = metVoorstel.map(b => voorstellen[b.id]!);
    const niet = lijst.filter(v => !v.klaar).length;
    bewaarBestand(new Blob([snelstartCsv(lijst)], { type: 'text/csv;charset=utf-8' }), `Facturen voor SnelStart ${new Date().toLocaleDateString('nl-NL')}.csv`);
    setMelding(`De facturen voor SnelStart staan in je downloads.${niet ? ` Let op: bij ${niet === 1 ? '1 werkbon' : `${niet} werkbonnen`} ontbreekt nog iets (zie de oranje regels).` : ''}`);
  }

  // Naar SnelStart: één voor één, alleen bonnen die klaar zijn. Gelukt = gefactureerd (verdwijnt uit deze lijst).
  const klaarVoorSnelstart = keuze.filter(b => voorstellen[b.id]?.klaar && boekingen[b.id]?.status !== 'booked');
  async function controleer(id: string) {
    if (controles[id] !== undefined) { setControles(c => { const n = { ...c }; delete n[id]; return n; }); return; }
    setControles(c => ({ ...c, [id]: null }));
    try { const r = await controleerInSnelstart(t, id); setControles(c => ({ ...c, [id]: r })); }
    catch (x) { setControles(c => ({ ...c, [id]: (x as Error).message })); }
  }

  async function snelstartBoeken() {
    const n = klaarVoorSnelstart.length;
    if (!window.confirm(`${n === 1 ? '1 werkbon' : `${n} werkbonnen`} boeken in SnelStart-administratie "${administratie ?? '?'}"?\n\nRoof360 zoekt de klant alleen op relatiecode en maakt niets aan. Een geboekte werkbon kan niet nog een keer geboekt worden.`)) return;
    setBezig('snelstart'); setFout(null); setMelding(null);
    const goed: string[] = [];
    let mis = 0;
    for (const [i, b] of klaarVoorSnelstart.entries()) {
      setVoortgang(`${i + 1} van ${klaarVoorSnelstart.length}: ${b.number}`);
      const r = await naarSnelstart(t, b.id);
      if (r.status === 'booked') goed.push(`${b.number} → factuur ${r.factuurnummer ?? ''}${r.bestond ? ' (stond er al)' : ''}`);
      else {
        mis++;
        setBoekingen(x => ({ ...x, [b.id]: { work_order_id: b.id, status: 'failed', invoice_number: null, message: r.melding ?? 'Mislukt.', booked_at: null } }));
      }
    }
    setVoortgang(null); setBezig(null);
    setGeboekt(goed);
    setMelding(`${goed.length === 1 ? '1 werkbon' : `${goed.length} werkbonnen`} in SnelStart gezet${mis ? `, ${mis} mislukt (zie de rode melding bij de werkbon)` : ''}.`);
    if (goed.length) await laad();
  }

  async function gefactureerd() {
    setBezig('fact'); setFout(null); setMelding(null);
    let n = 0;
    try { for (const b of keuze) { await werkbonBewaren(t, b, { status: 'invoiced' }); n++; } }
    catch (x) { setFout((x as Error).message); }
    finally { setBezig(null); }
    setMelding(`${n === 1 ? '1 werkbon' : `${n} werkbonnen`} op gefactureerd gezet.`);
    await laad();
  }

  if (bonnen === null) return <div className="r360-midden"><IonSpinner name="crescent" /></div>;
  return <>
    <p className="r360-uitleg">Afgeronde werkbonnen die nog niet gefactureerd zijn. Maak de PDF's en de factuurregels, en zet ze daarna op gefactureerd.</p>
    {fout && <IonList inset><IonItem lines="none"><IonText color="danger" className="r360-small ion-text-wrap">{fout}</IonText></IonItem></IonList>}
    {bonnen.length === 0 ? <IonList inset><IonItem lines="none"><IonLabel>Alles is gefactureerd. 👍</IonLabel></IonItem></IonList> : <>
      <IonList inset>
        <IonItem lines="full">
          <IonCheckbox slot="start" checked={keuze.length === bonnen.length} indeterminate={keuze.length > 0 && keuze.length < bonnen.length}
            onIonChange={e => setGekozen(new Set(e.detail.checked ? bonnen.map(b => b.id) : []))} aria-label="Alles kiezen" />
          <IonLabel>{keuze.length} van {bonnen.length} gekozen</IonLabel>
          <IonNote slot="end"><strong>{euro(totaal)}</strong> incl. btw</IonNote>
        </IonItem>
        {bonnen.map(b => {
          const p = prijzen[b.id];
          const o = b.client_party_id ? opdrachtgevers[b.client_party_id] : undefined;
          return (
            <IonItem key={b.id}>
              <IonCheckbox slot="start" checked={gekozen.has(b.id)} aria-label={`Kies ${b.number}`}
                onIonChange={e => setGekozen(s => { const n = new Set(s); if (e.detail.checked) n.add(b.id); else n.delete(b.id); return n; })} />
              <IonLabel className="ion-text-wrap">
                <h3 className="r360-row-title"><Link to={`/werkbonnen/${b.id}`}>{b.number}</Link> {b.title}</h3>
                <p>{o ? o.company_name : <span className="r360-wb-let">Geen opdrachtgever</span>}{b.client_reference ? ` · ref. ${b.client_reference}` : ''}</p>
                <p>{adres(b.building_id)}{b.completed_at ? ` · afgerond ${datum(b.completed_at, { day: 'numeric', month: 'short' })}` : ''}</p>
                {p && p.missing_prices > 0 && <p className="r360-wb-let">{p.missing_prices === 1 ? '1 regel zonder prijs' : `${p.missing_prices} regels zonder prijs`}</p>}
                {voorstellen[b.id] && <VoorstelRegel v={voorstellen[b.id]!} open={openVoorstel === b.id} wissel={() => setOpenVoorstel(openVoorstel === b.id ? null : b.id)} />}
                {boekingen[b.id]?.status === 'failed' && <p className="r360-wb-let">SnelStart: {boekingen[b.id].message}</p>}
                {boekingen[b.id]?.status === 'booked' && <p className="r360-wb-klaar">✓ Staat in SnelStart als factuur {boekingen[b.id].invoice_number}</p>}
                {gekoppeld && voorstellen[b.id]?.klaar && boekingen[b.id]?.status !== 'booked' &&
                  <p><a href="#" onClick={e => { e.preventDefault(); controleer(b.id); }}>{controles[b.id] !== undefined ? 'verberg controle' : 'controleer in SnelStart (boekt niets)'}</a></p>}
                {controles[b.id] !== undefined && <ControleBlok c={controles[b.id]} />}
              </IonLabel>
              <IonNote slot="end">{p === undefined ? <IonSpinner name="dots" /> : euro(p ? Number(p.total) : null)}</IonNote>
            </IonItem>
          );
        })}
      </IonList>
      <div className="r360-wb-fact-acties">
        <IonButton disabled={!keuze.length || !!bezig} onClick={pdf}>{bezig === 'pdf' ? <IonSpinner name="crescent" /> : `PDF${keuze.length > 1 ? ' (alle gekozen)' : ''}`}</IonButton>
        {metVoorstel.length > 0
          ? <IonButton fill="outline" disabled={!!bezig || keuze.some(b => voorstellen[b.id] === undefined)} onClick={snelstart}>Facturen voor SnelStart (Excel)</IonButton>
          : <IonButton fill="outline" disabled={!keuze.length || !!bezig || keuze.some(b => prijzen[b.id] === undefined)} onClick={csv}>Factuurregels (Excel)</IonButton>}
        {gekoppeld && <IonButton disabled={!klaarVoorSnelstart.length || !!bezig} onClick={snelstartBoeken}>
          {bezig === 'snelstart' ? <IonSpinner name="crescent" /> : `Naar SnelStart${klaarVoorSnelstart.length ? ` (${klaarVoorSnelstart.length})` : ''}`}
        </IonButton>}
        <IonButton fill="outline" color="success" disabled={!keuze.length || !!bezig} onClick={gefactureerd}>
          {bezig === 'fact' ? <IonSpinner name="crescent" /> : 'Zet op gefactureerd'}
        </IonButton>
      </div>
      {voortgang && <p className="r360-uitleg">Naar SnelStart… {voortgang}</p>}
    </>}
    {melding && <p className="r360-uitleg">{melding}</p>}
    {geboekt.length > 0 && <ul className="r360-uitleg">{geboekt.map(g => <li key={g}>{g}</li>)}</ul>}
  </>;
}

// Wat SnelStart ervan maakt: klant en grootboeken zoals ze in SnelStart heten. Er is niets geboekt.
function ControleBlok({ c }: { c: Controle | string | null }) {
  if (c === null) return <p className="r360-small"><IonSpinner name="dots" /> SnelStart wordt bekeken…</p>;
  if (typeof c === 'string') return <p className="r360-wb-let">SnelStart: {c}</p>;
  return <div className="r360-wb-voorstel">
    <p className="r360-small">Administratie <strong>{c.administratie || '?'}</strong> · klant in SnelStart: <strong>{c.klant.naam}</strong> (relatie {c.klant.relatiecode})
      {' · '}factuurnummer {c.factuurnummer ?? 'nog niet ingesteld'}
      {c.factuurnummerBestaatAl && <span className="r360-wb-let"> (bestaat al in SnelStart!)</span>}</p>
    <table className="r360-wb-voorstel__tabel"><tbody>
      {c.grootboeken.map(g => <tr key={g.nummer}><td>{g.nummer}</td><td colSpan={2}>{g.omschrijving}</td></tr>)}
      {c.regels.map((r, i) => <tr key={i}><td></td><td>{r.omschrijving} <span className="r360-small">(btw {r.btwSoort})</span></td><td className="r360-wb-voorstel__bedrag">{euro(r.bedrag)}</td></tr>)}
      {c.btw.map(b => <tr key={b.btwSoort}><td></td><td>{b.btwSoort}</td><td className="r360-wb-voorstel__bedrag">{euro(b.btwBedrag)}</td></tr>)}
      <tr><td></td><td><strong>Totaal</strong></td><td className="r360-wb-voorstel__bedrag"><strong>{euro(c.totaal)}</strong></td></tr>
    </tbody></table>
  </div>;
}

// Onder elke bon: klaar voor SnelStart of wat er nog ontbreekt, en tik voor het hele voorstel.
function VoorstelRegel({ v, open, wissel }: { v: Factuurvoorstel; open: boolean; wissel: () => void }) {
  return <div className="r360-wb-voorstel">
    <p>
      {v.klaar ? <span className="r360-wb-klaar">✓ Klaar voor SnelStart</span>
        : <span className="r360-wb-let">Voor SnelStart nog nodig: {v.ontbreekt.join('; ')}</span>}
      {' '}<a href="#" onClick={e => { e.preventDefault(); wissel(); }}>{open ? 'verberg factuur' : 'bekijk factuur'}</a>
    </p>
    {open && <table className="r360-wb-voorstel__tabel">
      <tbody>
        <tr><td colSpan={3}>{v.klant ? `${v.klant.naam}${v.klant.klantnummer ? ` · relatie ${v.klant.klantnummer}` : ''}` : 'Geen klant'}
          {' · '}factuurdatum {new Date(v.factuurdatum).toLocaleDateString('nl-NL')} · vervalt {new Date(v.vervaldatum).toLocaleDateString('nl-NL')}</td></tr>
        {v.uitleg && <tr><td colSpan={3}><em>Uitleg: {v.uitleg}</em></td></tr>}
        {v.regels.map((r, i) => <tr key={i}>
          <td>{r.grootboek ?? '—'}</td>
          <td>{r.omschrijving} <span className="r360-small">({soortNamenFactuur[r.soort] ?? r.soort}, {String(r.aantal).replace('.', ',')} {r.eenheid ?? ''})</span></td>
          <td className="r360-wb-voorstel__bedrag">{euro(r.bedrag == null ? null : Number(r.bedrag))}</td>
        </tr>)}
        {v.btw_verlegd
          ? <tr><td></td><td>Btw verlegd{v.klant?.btw_nummer ? ` (btw-nr. klant ${v.klant.btw_nummer})` : ''}</td><td className="r360-wb-voorstel__bedrag">{euro(0)}</td></tr>
          : <tr><td></td><td>Btw {String(v.btw_pct).replace('.', ',')}%</td><td className="r360-wb-voorstel__bedrag">{euro(Number(v.btw))}</td></tr>}
        <tr><td></td><td><strong>Totaal</strong></td><td className="r360-wb-voorstel__bedrag"><strong>{euro(Number(v.totaal))}</strong></td></tr>
      </tbody>
    </table>}
  </div>;
}
