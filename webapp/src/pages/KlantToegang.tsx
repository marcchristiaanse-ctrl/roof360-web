// Kantoor, bij een opdrachtgever: contactpersonen laten inloggen ("Mijn gebouwen") en
// een beheerder in één keer koppelen aan alle gebouwen van een andere opdrachtgever.
import { IonButton, IonCheckbox, IonItem, IonLabel, IonList, IonNote, IonSelect, IonSelectOption, IonSpinner, IonText, IonToggle } from '@ionic/react';
import { useEffect, useState } from 'react';
import {
  haalKlantToegang, klantInlogAdres, klantToegangGebouwen, klantToegangGeven, klantToegangIntrekken, koppelAanGebouwenVan,
  uitlegMail, KLANT_INLOG_NIET_KLAAR, type KlantToegang as Toegang,
} from '../klantInlog';
import { contactNaam, rolNamen, type Contactpersoon, type GebouwRol, type OpdrachtgeverVol, type PartijGebouw } from '../opdrachtgevers';
import { gebouwTitel, type GebouwLink } from '../gegevens';
import { datumKort } from './Projecten';

const emailGoed = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e.trim());

export function KlantInlogBlok({ t, partij, bedrijfNaam, contacten, koppelingen, gebouwen }: {
  t: string; partij: OpdrachtgeverVol; bedrijfNaam: string; contacten: Contactpersoon[];
  koppelingen: PartijGebouw[]; gebouwen: Record<string, GebouwLink>;
}) {
  const [lijst, setLijst] = useState<Toegang[] | null>(null);
  const [nietKlaar, setNietKlaar] = useState(false);
  const [fout, setFout] = useState<string | null>(null);
  const [bezig, setBezig] = useState(false);
  const [geven, setGeven] = useState(false);
  const [kies, setKies] = useState<string>('');   // contact-id of 'los'
  const [losMail, setLosMail] = useState('');
  const [beperk, setBeperk] = useState<{ id: string; alle: boolean; gekozen: string[] } | null>(null);
  const [toonOud, setToonOud] = useState(false);

  const laad = () => haalKlantToegang(t, partij.id).then(l => { setLijst(l); setNietKlaar(false); })
    .catch(x => { if ((x as Error).message === KLANT_INLOG_NIET_KLAAR) setNietKlaar(true); else setFout((x as Error).message); setLijst([]); });
  useEffect(() => { laad(); }, [t, partij.id]);

  const actieveGebouwen = [...new Set(koppelingen.filter(k => !k.tot).map(k => k.building_id))];
  const actief = (lijst ?? []).filter(a => a.status !== 'ingetrokken');
  const oud = (lijst ?? []).filter(a => a.status === 'ingetrokken');
  const metToegang = new Set(actief.map(a => a.contact_id).filter(Boolean));
  const kandidaten = contacten.filter(c => !metToegang.has(c.id));
  const mail = (a: { email: string; naam: string | null }) => uitlegMail({ email: a.email, naam: a.naam, bedrijf: bedrijfNaam, opdrachtgever: partij.company_name });

  async function geef() {
    const contact = contacten.find(c => c.id === kies) ?? null;
    const email = kies === 'los' ? losMail.trim() : contact?.email_address ?? '';
    if (!emailGoed(email)) { setFout(contact ? `${contactNaam(contact)} heeft nog geen e-mailadres. Vul dat eerst in bij de contactpersoon.` : 'Vul een geldig e-mailadres in.'); return; }
    setBezig(true); setFout(null);
    try {
      await klantToegangGeven(t, partij.id, contact?.id ?? null, kies === 'los' ? email : null);
      await laad();
      setGeven(false); setKies(''); setLosMail('');
      // Meteen de uitleg-mail klaarzetten in het eigen mailprogramma (kantoor drukt zelf op versturen).
      window.location.href = mail({ email: email.toLowerCase(), naam: contact ? contactNaam(contact) : null });
    } catch (x) { setFout((x as Error).message); }
    finally { setBezig(false); }
  }
  async function intrekken(a: Toegang) {
    if (!window.confirm(`Toegang van ${a.naam ?? a.email} intrekken? Diegene kan dan niet meer inloggen om de gebouwen van ${partij.company_name} te zien.`)) return;
    setBezig(true); setFout(null);
    try { await klantToegangIntrekken(t, a.id); await laad(); }
    catch (x) { setFout((x as Error).message); }
    finally { setBezig(false); }
  }
  async function bewaarBeperk() {
    if (!beperk) return;
    setBezig(true); setFout(null);
    try { await klantToegangGebouwen(t, beperk.id, beperk.alle, beperk.gekozen); await laad(); setBeperk(null); }
    catch (x) { setFout((x as Error).message); }
    finally { setBezig(false); }
  }

  if (nietKlaar) return <>
    <div className="r360-section">Inloggen voor de klant</div>
    <p className="r360-uitleg">{KLANT_INLOG_NIET_KLAAR}</p>
  </>;

  return <>
    <div className="r360-section">Inloggen voor de klant</div>
    <p className="r360-uitleg">
      Contactpersonen met toegang loggen in op <strong>{klantInlogAdres().replace(/^https?:\/\//, '')}</strong> en zien daar
      {actieveGebouwen.length === 1 ? ' het gebouw' : ` de ${actieveGebouwen.length || ''} gebouwen`} van {partij.company_name}: historie, lekplekken, foto's en melden.
      Geen prijzen of uren.
    </p>
    {lijst === null ? <div className="r360-midden"><IonSpinner name="crescent" /></div> : <>
      {actief.length > 0 && <IonList inset>
        {actief.map(a => <div key={a.id}>
          <IonItem lines={beperk?.id === a.id ? 'none' : undefined}>
            <IonLabel className="ion-text-wrap">
              <h2 className="r360-row-title">{a.naam ?? a.email}</h2>
              {a.naam && <p>{a.email}</p>}
              <p>
                <span className={`r360-wb-status ${a.status === 'actief' ? 'is-completed' : 'is-planned'}`}>{a.status === 'actief' ? 'Kan inloggen' : 'Uitgenodigd, nog geen account'}</span>
                {' '}{a.alle_gebouwen ? `Ziet alle gebouwen (${a.aantal_gebouwen})` : `Ziet ${a.aantal_gebouwen} van ${actieveGebouwen.length} gebouwen`}
              </p>
              {a.laatst && <p>Laatst gekeken: {datumKort(a.laatst)}</p>}
            </IonLabel>
          </IonItem>
          {beperk?.id === a.id ? <div className="r360-form__actions">
            <IonItem lines="none">
              <IonToggle checked={beperk.alle} onIonChange={e => setBeperk({ ...beperk, alle: e.detail.checked })}>Alle gebouwen</IonToggle>
            </IonItem>
            {!beperk.alle && <IonList inset>
              {actieveGebouwen.length === 0 && <IonItem lines="none"><IonLabel className="ion-text-wrap">Er staan nog geen gebouwen op deze opdrachtgever.</IonLabel></IonItem>}
              {actieveGebouwen.map(g => <IonItem key={g}>
                <IonCheckbox checked={beperk.gekozen.includes(g)} justify="start" labelPlacement="end"
                  onIonChange={e => setBeperk({ ...beperk, gekozen: e.detail.checked ? [...beperk.gekozen, g] : beperk.gekozen.filter(x => x !== g) })}>
                  {gebouwen[g] ? gebouwTitel(gebouwen[g]) : 'Gebouw'}
                </IonCheckbox>
              </IonItem>)}
            </IonList>}
            <IonButton expand="block" disabled={bezig || (!beperk.alle && !beperk.gekozen.length)} onClick={bewaarBeperk}>Opslaan</IonButton>
            <IonButton expand="block" fill="clear" disabled={bezig} onClick={() => setBeperk(null)}>Annuleren</IonButton>
          </div> : <div className="r360-kt__knoppen">
            <IonButton size="small" fill="outline" href={mail(a)}>Uitleg mailen</IonButton>
            <IonButton size="small" fill="outline" onClick={() => setBeperk({ id: a.id, alle: a.alle_gebouwen, gekozen: a.alle_gebouwen ? actieveGebouwen : a.gebouwen })}>Gebouwen kiezen</IonButton>
            <IonButton size="small" fill="clear" color="danger" disabled={bezig} onClick={() => intrekken(a)}>Intrekken</IonButton>
          </div>}
        </div>)}
      </IonList>}

      {geven ? <>
        <IonList inset>
          <IonItem>
            <IonSelect label="Wie mag inloggen?" labelPlacement="stacked" interface="popover" value={kies} placeholder="Kies een contactpersoon"
              onIonChange={e => { setKies(String(e.detail.value ?? '')); setFout(null); }}>
              {kandidaten.map(c => <IonSelectOption key={c.id} value={c.id}>{contactNaam(c)}{c.email_address ? ` (${c.email_address})` : ' (geen e-mail)'}</IonSelectOption>)}
              <IonSelectOption value="los">Iemand anders (e-mailadres invullen)</IonSelectOption>
            </IonSelect>
          </IonItem>
          {kies === 'los' && <IonItem>
            <input className="r360-kt__invoer" type="email" inputMode="email" autoCapitalize="off" placeholder="naam@bedrijf.nl"
              value={losMail} onChange={e => setLosMail(e.target.value)} aria-label="E-mailadres" />
          </IonItem>}
        </IonList>
        <p className="r360-uitleg">Na "Toegang geven" opent je mailprogramma met een kant-en-klare uitleg. Die verstuur je zelf.</p>
        <div className="r360-form__actions">
          <IonButton expand="block" disabled={bezig || !kies} onClick={geef}>{bezig ? 'Bezig…' : 'Toegang geven'}</IonButton>
          <IonButton expand="block" fill="clear" disabled={bezig} onClick={() => { setGeven(false); setFout(null); }}>Annuleren</IonButton>
        </div>
      </> : <div className="r360-form__actions">
        <IonButton expand="block" fill="outline" onClick={() => { setGeven(true); setKies(kandidaten.find(c => c.email_address)?.id ?? 'los'); }}>
          Contactpersoon laten inloggen</IonButton>
      </div>}
      {fout && <IonList inset><IonItem lines="none"><IonText color="danger" className="r360-small ion-text-wrap">{fout}</IonText></IonItem></IonList>}
      {oud.length > 0 && <div className="r360-form__actions">
        <IonButton expand="block" fill="clear" size="small" onClick={() => setToonOud(!toonOud)}>{toonOud ? 'Verberg ingetrokken toegang' : `Ingetrokken toegang (${oud.length})`}</IonButton>
        {toonOud && <IonList inset>{oud.map(a => <IonItem key={a.id}>
          <IonLabel className="ion-text-wrap"><h3>{a.naam ?? a.email}</h3>{a.naam && <p>{a.email}</p>}</IonLabel>
          <IonNote slot="end">{a.ingetrokken ? datumKort(a.ingetrokken) : ''}</IonNote>
        </IonItem>)}</IonList>}
      </div>}
    </>}
  </>;
}

/** Bijv. MVGM als beheerder bij alle gebouwen van Havenbedrijf, in één keer. */
export function KoppelAanGebouwenVan({ t, partij, alle, klaar }: {
  t: string; partij: OpdrachtgeverVol; alle: OpdrachtgeverVol[]; klaar: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [bron, setBron] = useState('');
  const [rol, setRol] = useState<GebouwRol>('manager');
  const [bezig, setBezig] = useState(false);
  const [uitkomst, setUitkomst] = useState<{ ok: boolean; tekst: string } | null>(null);
  const andere = alle.filter(a => a.id !== partij.id && !a.is_archived).sort((a, b) => a.company_name.localeCompare(b.company_name));
  const bronNaam = andere.find(a => a.id === bron)?.company_name ?? '';

  async function koppel() {
    if (!bron) return;
    setBezig(true); setUitkomst(null);
    try {
      const n = await koppelAanGebouwenVan(t, bron, partij.id, rol);
      setUitkomst({ ok: true, tekst: n === 0 ? `${partij.company_name} stond al bij alle gebouwen van ${bronNaam}.`
        : `${partij.company_name} is nu ${rolNamen[rol].toLowerCase()} bij ${n === 1 ? '1 gebouw' : `${n} gebouwen`} van ${bronNaam}.` });
      setOpen(false); klaar();
    } catch (x) { setUitkomst({ ok: false, tekst: (x as Error).message }); }
    finally { setBezig(false); }
  }

  return <>
    {uitkomst && <IonList inset><IonItem lines="none"><IonText color={uitkomst.ok ? 'success' : 'danger'} className="r360-small ion-text-wrap">{uitkomst.tekst}</IonText></IonItem></IonList>}
    {open ? <>
      <IonList inset>
        <IonItem>
          <IonSelect label="Alle gebouwen van" labelPlacement="stacked" interface="popover" value={bron} placeholder="Kies een opdrachtgever"
            onIonChange={e => setBron(String(e.detail.value ?? ''))}>
            {andere.map(a => <IonSelectOption key={a.id} value={a.id}>{a.company_name}</IonSelectOption>)}
          </IonSelect>
        </IonItem>
        <IonItem>
          <IonSelect label={`${partij.company_name} is daar`} labelPlacement="stacked" interface="popover" value={rol}
            onIonChange={e => setRol(e.detail.value as GebouwRol)}>
            {(['manager', 'owner', 'vve', 'tenant'] as GebouwRol[]).map(r => <IonSelectOption key={r} value={r}>{rolNamen[r]}</IonSelectOption>)}
          </IonSelect>
        </IonItem>
      </IonList>
      <p className="r360-uitleg">Wie er nu betaalt, blijft hetzelfde. Een gebouw dat later bij {bronNaam || 'die opdrachtgever'} komt, koppel je bij dat gebouw.</p>
      <div className="r360-form__actions">
        <IonButton expand="block" disabled={bezig || !bron} onClick={koppel}>{bezig ? 'Bezig…' : 'Koppelen'}</IonButton>
        <IonButton expand="block" fill="clear" disabled={bezig} onClick={() => setOpen(false)}>Annuleren</IonButton>
      </div>
    </> : <div className="r360-form__actions">
      <IonButton expand="block" fill="outline" onClick={() => { setOpen(true); setUitkomst(null); }}>Koppelen aan alle gebouwen van een andere opdrachtgever</IonButton>
    </div>}
  </>;
}
