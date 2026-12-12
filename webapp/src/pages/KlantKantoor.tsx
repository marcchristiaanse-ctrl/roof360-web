// Kantoor-kant van de klantpagina: per pand de geheime link en het onderhoudscontract,
// en de lijst met aanvragen die klanten via hun pagina hebben gedaan.
import { IonButton, IonInput, IonItem, IonLabel, IonList, IonNote, IonSpinner, IonText, IonToggle } from '@ionic/react';
import { useEffect, useState } from 'react';
import { Link, useHistory } from 'react-router-dom';
import { GebouwKiezer } from '../components/GebouwKiezer';
import { gebouwTitel, haalGebouwen, type GebouwLink } from '../gegevens';
import { metCache } from '../offline';
import { pandVoorAanvraag } from '../aanvraagPand';
import {
  aanvraagNamen, haalAanvragen, opdrachtbonLink, opdrachtbonnenVanAanvraag, redenNamen, haalContract, haalKlantLink, klantLinkAdres, trekKlantLinkIn, zetAanvraagStatus, zetContract,
  type Aanvraag, type Contract, type KlantLink, mailKoppelen, aanvraagGebouwKoppelen, gebouwVoorstel, isSchadeFoto, klantUploadLinks } from '../klantpagina';
import { opdrachtbonnenVanWerkbon } from '../werkbon';
import { haalBonTekening, maakBonTekening } from '../bonTekening';
import { datum } from '../taal';

const fout = (x: unknown) => (x as Error).message;

/** Foto's van de schade die de klant bij een lekmelding meestuurde (klein, tik = groot openen). */
export function KlantFotos({ paden }: { paden: string[] }) {
  const [links, setLinks] = useState<Record<string, string>>({});
  const sleutel = paden.join('|');
  useEffect(() => { klantUploadLinks(paden).then(setLinks).catch(() => setLinks({})); }, [sleutel]);
  if (!paden.length) return null;
  return <div className="r360-klantfotos">
    {paden.map((p, i) => links[p]
      ? <a key={p} href={links[p]} target="_blank" rel="noreferrer"><img src={links[p]} alt={`Foto ${i + 1} van de klant`} loading="lazy" /></a>
      : <span key={p} className="r360-klantfotos__leeg" />)}
  </div>;
}

/** In "Naar de klant" (kantoor, ingeklapt): de klantpagina-link van dit pand en het onderhoudscontract.
 *  Versturen gaat via de knoppen van "Naar de klant"; hier alleen beheren. */
export function KlantpaginaInstellingen({ t, gebouwId, ligging, sleutel }: {
  t: string; gebouwId: string; sleutel?: string;
  ligging?: { latitude?: number | null; longitude?: number | null } | null;
}) {
  const [link, setLink] = useState<KlantLink | null | undefined>(undefined);
  const [contract, setContract] = useState<Contract | null>(null);
  const [bezig, setBezig] = useState(false);
  const [gekopieerd, setGekopieerd] = useState(false);
  const [f, setF] = useState<string | null>(null);

  useEffect(() => {
    haalKlantLink(t, gebouwId, false).then(setLink).catch(x => { setLink(null); setF(fout(x)); });
  }, [t, gebouwId, sleutel]);
  useEffect(() => { haalContract(t, gebouwId).then(setContract).catch(() => setContract(null)); }, [t, gebouwId]);

  async function doe(actie: () => Promise<void>) {
    setBezig(true); setF(null);
    try { await actie(); } catch (x) { setF(fout(x)); } finally { setBezig(false); }
  }
  const adresLink = link ? klantLinkAdres(link.token) : '';

  return <>
      {link === undefined ? <IonItem lines="none"><IonSpinner name="crescent" /></IonItem>
        : !link ? (
          <IonItem lines="none">
            <IonLabel className="ion-text-wrap r360-small">Dit pand heeft nog geen klantpagina.</IonLabel>
            <IonButton slot="end" size="small" disabled={bezig}
              onClick={() => doe(async () => {
                // Eerst zorgen dat het dak een tekening heeft (dakherkenning, anders BAG), dan pas de link.
                if (!(await haalBonTekening(t, gebouwId).catch(() => null))) {
                  await maakBonTekening(t, { id: gebouwId, ...ligging }, true).catch(() => null);
                }
                setLink(await haalKlantLink(t, gebouwId, true));
              })}>{bezig ? 'Dak tekenen…' : 'Link maken'}</IonButton>
          </IonItem>
        ) : <>
          <IonItem lines="none">
            <IonLabel className="ion-text-wrap r360-small">
              {link.open_count === 0 ? 'Klantpagina nog niet geopend door de klant.'
                : `Klantpagina ${link.open_count}× geopend, laatst op ${datum(link.last_opened_at!, { day: 'numeric', month: 'short' })}.`}
            </IonLabel>
          </IonItem>
          <IonItem lines="none" className="r360-wb-knoppen">
            <IonButton size="small" fill="outline" onClick={async () => {
              try { await navigator.clipboard.writeText(adresLink); setGekopieerd(true); setTimeout(() => setGekopieerd(false), 2000); }
              catch { window.prompt('Kopieer de link', adresLink); }
            }}>{gekopieerd ? 'Gekopieerd' : 'Kopieer link'}</IonButton>
            <IonButton size="small" fill="outline" href={adresLink} target="_blank" rel="noopener">Bekijken</IonButton>
            <IonButton size="small" fill="clear" color="danger" disabled={bezig}
              onClick={() => { if (window.confirm('Link intrekken? De klant kan de pagina dan niet meer openen. Je kunt daarna een nieuwe maken.')) doe(async () => { await trekKlantLinkIn(t, gebouwId); setLink(null); }); }}>
              Intrekken
            </IonButton>
          </IonItem>
        </>}
      {contract && <>
        <IonItem>
          <IonToggle checked={contract.actief} disabled={bezig}
            onIonChange={e => { const n = { actief: e.detail.checked, volgende: e.detail.checked ? contract.volgende : null };
              doe(async () => { await zetContract(t, gebouwId, n.actief, n.volgende); setContract(n); }); }}>
            Onderhoudscontract
          </IonToggle>
        </IonItem>
        {contract.actief && <IonItem>
          <IonInput type="month" label="Volgende beurt" labelPlacement="stacked" value={contract.volgende?.slice(0, 7) ?? ''}
            onIonChange={e => { const v = String(e.detail.value ?? '') || null;
              doe(async () => { await zetContract(t, gebouwId, true, v); setContract({ actief: true, volgende: v ? `${v}-01` : null }); }); }} />
        </IonItem>}
      </>}
      {f && <IonItem lines="none"><IonText color="danger" className="r360-small ion-text-wrap">{f}</IonText></IonItem>}
  </>;
}

/** Werkbonnen > Aanvragen: wat klanten via hun pagina vroegen. */
export function Aanvragen({ t, adres, opAantal }: { t: string; adres: (gebouwId: string) => string; opAantal?: (n: number) => void }) {
  const [lijst, setLijst] = useState<Aanvraag[] | null>(null);
  const [f, setF] = useState<string | null>(null);
  const [pandBezig, setPandBezig] = useState<string | null>(null);
  const [kiesVoor, setKiesVoor] = useState<string | null>(null);  // losse mail waarvoor je een melding kiest
  const [gebouwVoor, setGebouwVoor] = useState<string | null>(null);  // aanvraag waarvoor je een gebouw kiest
  const [gebouwen, setGebouwen] = useState<GebouwLink[]>([]);
  useEffect(() => { metCache(`gebouwen:${t}`, () => haalGebouwen(t)).then(setGebouwen).catch(() => {}); }, [t]);
  const history = useHistory();
  const laad = () => haalAanvragen(t).then(l => { setLijst(l); opAantal?.(l.filter(a => a.status === 'new').length); })
    .catch(x => { setF(fout(x)); setLijst([]); });
  useEffect(() => { laad(); }, [t]);
  async function koppel(mailId: string, aanvraagId: string | null) {
    setF(null);
    try { await mailKoppelen(mailId, aanvraagId); setKiesVoor(null); await laad(); }
    catch (x) { setF(fout(x)); }
  }
  // Gebouw centraal (0043): aanvraag of losse mail aan een gebouw hangen, of weer los maken.
  async function aanGebouw(a: Aanvraag, gebouwId: string | null) {
    setF(null);
    await aanvraagGebouwKoppelen(t, a.id, gebouwId);
    setGebouwVoor(null); await laad();
  }
  async function losVanGebouw(a: Aanvraag) {
    if (!window.confirm(`"${a.subject || 'Deze aanvraag'}" los maken van ${waarVan(a) || 'dit gebouw'}?`)) return;
    try { await aanGebouw(a, null); } catch (x) { setF(fout(x)); }
  }
  const voorstelVoor = (a: Aanvraag) => {
    if (a.building_id) return null;
    const g = gebouwVoorstel([a.other_building?.adres, a.subject, a.body].filter(Boolean).join('\n'),
      gebouwen.filter(l => l.building).map(l => ({ ...l.building!, link: l })));
    return g?.link ?? null;
  };
  async function zet(a: Aanvraag, status: Aanvraag['status']) {
    try { await zetAanvraagStatus(t, a.id, status); const n = (lijst ?? []).map(x => x.id === a.id ? { ...x, status } : x); setLijst(n); opAantal?.(n.filter(x => x.status === 'new').length); }
    catch (x) { setF(fout(x)); }
  }
  async function openBon(pad: string) {
    // Eerst een leeg venster openen (anders blokkeert Safari het), dan de tijdelijke link erin zetten.
    const w = window.open('', '_blank');
    try { const url = await opdrachtbonLink(pad); if (w) w.location.href = url; else window.location.href = url; }
    catch (x) { w?.close(); setF(fout(x)); }
  }
  // Werkbon maken: bij een nieuw pand eerst het pand toevoegen (BAG), dan het werkbonformulier, alles ingevuld.
  const bonAdres = (a: Aanvraag, gebouwId: string) => `/werkbonnen/nieuw?${new URLSearchParams({
    gebouw: gebouwId, aanvraag: a.id, titel: (a.kind !== 'mail' && aanvraagNamen[a.kind]) || a.subject,
    omschrijving: [a.body ?? '', a.reference ? `Kenmerk klantpagina: ${a.reference}` : ''].filter(Boolean).join('\n'),
    contact: a.sender_name ?? '', telefoon: a.sender_phone ?? '',
    ...(a.leak_point ? { lek_x: String(a.leak_point.x), lek_y: String(a.leak_point.y), dak: a.roof_part ?? '' } : {}) })}`;
  async function werkbonMaken(a: Aanvraag) {
    if (a.building_id && !a.other_building) { history.push(bonAdres(a, a.building_id)); return; }
    if (!a.other_building) return;
    setPandBezig(a.id); setF(null);
    try { history.push(bonAdres(a, await pandVoorAanvraag(t, a.other_building))); }
    catch (x) { setF(`${fout(x)}`); }
    finally { setPandBezig(null); }
  }
  async function weg(a: Aanvraag) {
    if (!window.confirm(`Aanvraag "${a.subject}" weggooien? Hij verdwijnt dan uit deze lijst.`)) return;
    try { await zetAanvraagStatus(t, a.id, 'ignored'); const n = (lijst ?? []).filter(x => x.id !== a.id); setLijst(n); opAantal?.(n.filter(x => x.status === 'new').length); }
    catch (x) { setF(fout(x)); }
  }
  if (lijst === null) return <div className="r360-midden"><IonSpinner name="crescent" /></div>;
  // Weggegooid (ignored) laten we niet meer zien.
  const open = lijst.filter(a => a.status === 'new'), klaar = lijst.filter(a => a.status === 'processed');

  const waarVan = (a: Aanvraag) => a.other_building?.adres ?? (a.building_id ? adres(a.building_id) : '');
  // Meldingen van de klantpagina waar een losse mail bij kan horen (open eerst, dan afgehandeld).
  const meldingen = [...open, ...klaar].filter(a => a.kind !== 'mail');
  const kaart = (a: Aanvraag) => {
    const waar = waarVan(a);
    return (
      <IonList inset key={a.id} className={`r360-ak${a.status !== 'new' ? ' r360-aanvraag--klaar' : ''}`}>
        <IonItem lines="none">
          <IonLabel className="ion-text-wrap">
            <h2 className="r360-row-title">{a.kind === 'mail' ? `✉️ ${a.subject ?? '(geen onderwerp)'}` : a.subject}</h2>
            {a.kind === 'mail' && <p>Mail aan het opdracht-adres die niet aan een melding gekoppeld kon worden</p>}
            <p>{a.building_id && !a.other_building
              ? <Link to={`/gebouwen/${a.building_id}`} className="r360-link-gebouw">{waar || 'Gebouw'} ›</Link>
              : waar}{a.other_building ? ' · nieuw pand (wordt toegevoegd bij Werkbon maken)' : ''}
              {!a.building_id && !a.other_building ? 'Nog geen gebouw' : ''}</p>
          </IonLabel>
          <IonNote slot="end">{datum(a.received_at, { day: 'numeric', month: 'short' })}</IonNote>
        </IonItem>
        {a.body && <IonItem lines="none"><IonText className="r360-small ion-text-wrap">“{a.body}”</IonText></IonItem>}
        {(a.roof_part || a.leak_point) && <IonItem lines="none"><IonLabel className="ion-text-wrap r360-small">
          Plek van het lek volgens de klant: <strong>{a.roof_part ?? 'naast het dak'}</strong>
          {a.leak_point ? ' (staat al op de tekening als je de werkbon maakt)' : ''}
        </IonLabel></IonItem>}
        {(a.mails ?? []).map(m => <IonItem key={m.id} lines="none"><IonLabel className="ion-text-wrap r360-small">
          ✉️ Opdracht per mail ontvangen{m.reden ? ` (gekoppeld ${redenNamen[m.reden] ?? m.reden})` : ''}: <strong>{m.onderwerp ?? '(geen onderwerp)'}</strong>
          {m.van ? <> · van {m.email ? <a href={`mailto:${m.email}`}>{m.van}</a> : m.van}</> : null} · {datum(m.datum, { day: 'numeric', month: 'short' })}
          {' · '}<a href="#" onClick={e => { e.preventDefault();
            if (window.confirm(`Mail "${m.onderwerp ?? ''}" los maken van deze melding? Hij komt dan weer los bij Aanvragen.`)) koppel(m.id, null); }}>los maken</a>
        </IonLabel></IonItem>)}
        {(a.order_files ?? []).some(b => isSchadeFoto(b.pad)) && <IonItem lines="none"><IonLabel className="ion-text-wrap r360-small">
          Foto's van de klant:
          <KlantFotos paden={a.order_files!.filter(b => isSchadeFoto(b.pad)).map(b => b.pad)} />
        </IonLabel></IonItem>}
        {(a.order_via || bonnenVan(a).length > 0) && <IonItem lines="none"><IonLabel className="ion-text-wrap r360-small">
          {a.kind === 'mail' ? 'Bijlage' : 'Opdracht'}{a.reference ? <> (kenmerk <strong>{a.reference}</strong>)</> : null}:{' '}
          {bonnenVan(a).length > 0
            ? bonnenVan(a).map((b, i) => <span key={b.pad}>{i > 0 ? ', ' : ''}<a href="#" onClick={e => { e.preventDefault(); openBon(b.pad); }}>📄 {b.naam.replace(/^\d+-/, '')}</a></span>)
            : a.order_via === 'mail' ? <strong>{(a.mails?.length ?? 0) > 0 ? 'per mail ontvangen (zonder bijlage)' : 'klant stuurt de opdracht per mail (nog niet ontvangen)'}</strong>
            : <strong>opdrachtbon ontbreekt (upload mislukt)</strong>}
        </IonLabel></IonItem>}
        <IonItem lines="none">
          <IonLabel className="ion-text-wrap r360-small">
            {a.sender_name ?? 'Onbekend'}
            {a.sender_phone && <> · <a href={`tel:${a.sender_phone}`}>{a.sender_phone}</a></>}
            {a.sender_email && <> · <a href={`mailto:${a.sender_email}`}>{a.sender_email}</a></>}
          </IonLabel>
        </IonItem>
        {a.kind === 'mail' && kiesVoor === a.id && <IonItem lines="none"><IonLabel className="ion-text-wrap">
          <p className="r360-small">Bij welke melding hoort deze mail? De bijlagen komen dan bij die melding en in de werkbon.</p>
          {meldingen.length === 0 && <p className="r360-small">Er zijn geen meldingen van de laatste 30 dagen.</p>}
          {meldingen.map(b => <IonButton key={b.id} expand="block" fill="outline" size="small" className="r360-koppel-keuze" onClick={() => koppel(a.id, b.id)}>
            <span className="ion-text-wrap" style={{ textAlign: 'left', width: '100%' }}>
              <strong>{waarVan(b) || b.subject}</strong><br />
              {(aanvraagNamen[b.kind as keyof typeof aanvraagNamen] ?? b.subject)}{b.reference ? ` · ${b.reference}` : ''} · {b.sender_name ?? 'onbekend'} · {datum(b.received_at, { day: 'numeric', month: 'short' })}
            </span>
          </IonButton>)}
          <IonButton size="small" fill="clear" onClick={() => setKiesVoor(null)}>Annuleren</IonButton>
        </IonLabel></IonItem>}
        {gebouwVoor !== a.id && (() => { const v = voorstelVoor(a); return v && (
          <IonItem lines="none" data-testid="gebouw-voorstel"><IonLabel className="ion-text-wrap r360-small">
            Hoort dit bij <strong>{gebouwTitel(v)}</strong>?{' '}
            <IonButton size="small" onClick={() => aanGebouw(a, v.building!.id).catch(x => setF(fout(x)))}>Ja, koppelen</IonButton>
          </IonLabel></IonItem>); })()}
        {gebouwVoor === a.id && <GebouwKiezer t={t} niet={a.other_building ? null : a.building_id}
          tekst={[a.other_building?.adres, a.subject, a.body].filter(Boolean).join('\n')}
          uitleg={a.kind === 'mail' ? 'De mail komt dan bij dat gebouw te staan, ook op de gebouwpagina.' : 'De aanvraag komt dan bij dat gebouw te staan; Werkbon maken gebruikt dat gebouw.'}
          onKies={id => aanGebouw(a, id)} onAnnuleer={() => setGebouwVoor(null)} />}
        <div className="r360-aanvraag-knoppen">
          {a.kind === 'mail' && kiesVoor !== a.id && <IonButton size="small" onClick={() => setKiesVoor(a.id)}>Koppelen aan melding</IonButton>}
          {gebouwVoor !== a.id && <IonButton size="small" fill="outline" onClick={() => { setGebouwVoor(a.id); setKiesVoor(null); }}>
            {a.building_id && !a.other_building ? 'Ander gebouw' : 'Koppel aan gebouw'}</IonButton>}
          {a.building_id && !a.other_building && gebouwVoor !== a.id && <IonButton size="small" fill="clear" onClick={() => losVanGebouw(a)}>Los maken</IonButton>}
          {a.status === 'new' ? <>
            {(a.building_id || a.other_building) && <IonButton size="small" disabled={pandBezig === a.id} onClick={() => werkbonMaken(a)}>
              {pandBezig === a.id ? <><IonSpinner name="dots" /> Pand toevoegen…</> : 'Werkbon maken'}</IonButton>}
            <IonButton size="small" fill="outline" onClick={() => zet(a, 'processed')}>Afgehandeld</IonButton>
          </> : <IonButton size="small" fill="clear" onClick={() => zet(a, 'new')}>Terug naar open</IonButton>}
          <IonButton size="small" fill="clear" color="danger" onClick={() => weg(a)}>Weggooien</IonButton>
        </div>
      </IonList>
    );
  };

  return <>
    {f && <p className="r360-uitleg">{f}</p>}
    <div className="r360-section">{open.length === 0 ? 'Geen open aanvragen' : open.length === 1 ? '1 open aanvraag' : `${open.length} open aanvragen`}</div>
    {open.length === 0 && <p className="r360-uitleg">Klanten doen een aanvraag via hun klantpagina (de link in de werkbon-PDF). Je krijgt dan ook een melding op je telefoon.</p>}
    <div className="r360-akr">{open.map(kaart)}</div>
    {klaar.length > 0 && <><div className="r360-section">Afgehandeld (laatste 30 dagen)</div><div className="r360-akr">{klaar.map(kaart)}</div></>}
  </>;
}

const bonnenVan = (a: Aanvraag) => (a.order_files ?? []).filter(b => !isSchadeFoto(b.pad));

/** Op de werkbon (kantoor): de opdrachtbon die de klant bij de aanvraag meestuurde. */
export function OpdrachtbonBlok({ t, aanvraagId, werkbonId }: { t: string; aanvraagId: string; werkbonId?: string }) {
  const [bonnen, setBonnen] = useState<{ pad: string; naam: string }[]>([]);
  const [f, setF] = useState<string | null>(null);
  useEffect(() => {
    // Bij een werkbon: via de database (kantoor en de monteur van de bon, migratie 0028).
    // Anders (of vóór 0028) via de aanvraag (ook bijlagen van gekoppelde mails), of direct uit de map.
    (werkbonId ? opdrachtbonnenVanWerkbon(t, werkbonId) : Promise.reject())
      .catch(() => haalAanvragen(t).then(l => l.find(a => a.id === aanvraagId)?.order_files ?? Promise.reject()))
      .catch(() => opdrachtbonnenVanAanvraag(aanvraagId))
      .then(b => setBonnen(b.map(x => ({ ...x, naam: x.naam.replace(/^\d+-/, '') })))).catch(() => setBonnen([]));
  }, [t, aanvraagId, werkbonId]);
  if (!bonnen.length) return null;
  const fotos = bonnen.filter(b => isSchadeFoto(b.pad)), papier = bonnen.filter(b => !isSchadeFoto(b.pad));
  async function open(pad: string) {
    const w = window.open('', '_blank');
    try { const url = await opdrachtbonLink(pad); if (w) w.location.href = url; else window.location.href = url; }
    catch (x) { w?.close(); setF(fout(x)); }
  }
  return <>
    {fotos.length > 0 && <>
      <div className="r360-section">Foto's van de klant</div>
      <IonList inset><IonItem lines="none"><IonLabel><KlantFotos paden={fotos.map(b => b.pad)} /></IonLabel></IonItem></IonList>
    </>}
    {papier.length > 0 && <div className="r360-section">Opdrachtbon van de klant</div>}
    {(papier.length > 0 || f) && <IonList inset>
      {papier.map(b => <IonItem key={b.pad} button detail={false} onClick={() => open(b.pad)}>
        <IonLabel className="ion-text-wrap">📄 {b.naam}</IonLabel><IonNote slot="end">Openen</IonNote>
      </IonItem>)}
      {f && <IonItem lines="none"><IonText color="danger" className="r360-small ion-text-wrap">{f}</IonText></IonItem>}
    </IonList>}
  </>;
}
