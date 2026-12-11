// Agenda voor telefoon en computer (migratie 0041).
// Telefoon: daglijst (vegen of tikken naar een andere dag) met "+" voor een nieuwe afspraak.
// Computer (breed scherm): weekrooster met kolom per dag; afspraken en werkbonnen kun je slepen.
// Afspraken hangen aan gebouw, opdrachtgever, werkbon of opname (project); werkbonnen met een planning
// komen er vanzelf in te staan.
import {
  IonBackButton, IonButton, IonButtons, IonCheckbox, IonContent, IonHeader, IonIcon, IonInput, IonItem, IonLabel,
  IonList, IonModal, IonNote, IonPage, IonSelect, IonSelectOption, IonSpinner, IonText, IonTextarea, IonTitle, IonToggle,
  IonToolbar, useIonViewWillEnter,
} from '@ionic/react';
import { add } from 'ionicons/icons';
import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent, type TouchEvent } from 'react';
import { useHistory, useLocation } from 'react-router-dom';
import {
  AGENDA_NIET_KLAAR, afspraakBewaren, afspraakWeg, begin, dagInvoer, haalAfspraken, haalAfsprakenGebouw, haalAbonneerCode, nieuweAbonneerCode, abonneerLinks, haalAgendaInstellingen, zetAgendaAan, AGENDA_UIT, type AgendaInstelling, haalGeplandeBonnen, haalMensen,
  maandag, opDag, plusDagen, regelsVan, soortVan, soorten, tijdInvoer, tijdTekst, uitInvoer, weeknummer, zelfdeDag,
  WERKBON_KLEUR, type AgendaRegel, type Afspraak, type AfspraakInvoer, type AfspraakSoort, type Persoon,
} from '../agenda';
import { gebouwTitel, haalGebouwen, type GebouwLink } from '../gegevens';
import { haalOpdrachtgevers, haalWerkbonnen, werkbonBewaren, type Opdrachtgever, type Werkbon } from '../werkbon';
import { haalProjecten } from '../opslaan';
import { metCache, useVers } from '../offline';
import { statusVoorBedrijf, useAbonnementen } from '../onderdelen';
import { BEHEER, KANTOOR, mag } from '../rollen';
import { rolNamen, type Rol } from '../medewerkers';
import { useBedrijf } from '../useBedrijf';
import { useBreed } from '../useBreed';
import { Melding, NietIngelogd } from './Gebouwen';
import { t } from '../taal';
import './Account.css';
import './Gebouwen.css';
import './HomeComputer.css';
import './Agenda.css';

const VELD_ROLLEN = ['service', 'worker'];
const hoofdletter = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const dagNaam = (d: Date, opties: Intl.DateTimeFormatOptions) => hoofdletter(d.toLocaleDateString('nl-NL', opties));
const initialen = (naam: string) => naam.split(/\s+/).filter(Boolean).slice(0, 2).map(x => x[0]!.toUpperCase()).join('');

// Rooster op de computer: van 6 tot 21 uur, 48 px per uur, slepen per kwartier.
const UUR_VAN = 6, UUR_TOT = 21, PX_UUR = 48;

export default function Agenda() {
  const { sessie, laden, fout: bedrijfFout, bedrijf } = useBedrijf();
  const breed = useBreed();
  const history = useHistory();
  const { search } = useLocation();
  const abon = useAbonnementen();
  const rol = bedrijf?.role;
  const mij = sessie?.user.id ?? null;
  const veld = !!rol && VELD_ROLLEN.includes(rol);
  const kantoor = mag(KANTOOR, rol) && !!rol;
  const serviceAan = statusVoorBedrijf('service', abon) === 'aan';

  const [dag, setDag] = useState(() => begin(new Date()));
  const week = maandag(dag);
  const van = breed ? week : maandag(dag);           // telefoon laadt ook de hele week (dagstrip met stipjes)
  const tot = plusDagen(van, 7);

  const [afspraken, setAfspraken] = useState<Afspraak[] | null>(null);
  const [bonnen, setBonnen] = useState<Werkbon[]>([]);
  const [mensen, setMensen] = useState<Persoon[]>([]);
  const [gebouwen, setGebouwen] = useState<Record<string, GebouwLink>>({});
  const [persoon, setPersoon] = useState<string>('alle');
  const [fout, setFout] = useState<string | null>(null);
  const [melding, setMelding] = useState<string | null>(null);
  const [form, setForm] = useState<AfspraakInvoer | null>(null);
  const veeg = useRef<number | null>(null);
  const [eigen, setEigen] = useState(false);
  const [instellingen, setInstellingen] = useState(false);

  const ophalen = useCallback(() => {
    if (!bedrijf) return;
    const tid = bedrijf.tenant_id;
    setFout(null);
    haalAfspraken(tid, van, tot).then(setAfspraken).catch(e => { setFout(e.message); setAfspraken([]); });
    if (serviceAan) haalGeplandeBonnen(tid, van, tot).then(setBonnen).catch(() => setBonnen([]));
    metCache(`agenda-mensen:${tid}`, () => haalMensen(tid)).then(setMensen).catch(() => undefined);
    metCache(`gebouwen:${tid}`, () => haalGebouwen(tid))
      .then(l => setGebouwen(Object.fromEntries(l.filter(g => g.building).map(g => [g.building!.id, g])))).catch(() => undefined);
  }, [bedrijf?.tenant_id, van.getTime(), serviceAan]);
  useEffect(ophalen, [ophalen]);
  useIonViewWillEnter(ophalen, [ophalen]);
  useVers(ophalen);

  // Vanaf een gebouw of werkbon: /agenda?nieuw=1&gebouw=...&werkbon=...
  useEffect(() => {
    const p = new URLSearchParams(search);
    if (!p.has('nieuw') || !bedrijf) return;
    const s = new Date(); s.setMinutes(0, 0, 0); s.setHours(s.getHours() + 1);
    setForm({ soort: (p.get('soort') as AfspraakSoort) ?? 'survey', titel: p.get('titel') ?? '',
      start: s.toISOString(), eind: new Date(s.getTime() + 3600e3).toISOString(),
      gebouw_id: p.get('gebouw'), werkbon_id: p.get('werkbon'), opdrachtgever_id: p.get('opdrachtgever'), project_id: p.get('project'),
      mensen: mij ? [mij] : [] });
    history.replace('/agenda');
  }, [search, bedrijf?.tenant_id]);

  const adres = (id: string) => (gebouwen[id] ? gebouwTitel(gebouwen[id]) : '');
  const volleNaam = (id: string) => mensen.find(m => m.user_id === id)?.name ?? 'Medewerker';
  const naamVan = (id: string) => id === mij ? 'Jij' : volleNaam(id);
  const regels = useMemo(() => {
    const alle = regelsVan(afspraken ?? [], bonnen, adres);
    return persoon === 'alle' ? alle : alle.filter(r => r.mensen.includes(persoon));
  }, [afspraken, bonnen, gebouwen, persoon]);

  function nieuw(start?: Date) {
    const s = start ?? (() => { const d = new Date(dag); const nu = new Date(); d.setHours(zelfdeDag(d, nu) ? nu.getHours() + 1 : 8, 0, 0, 0); return d; })();
    setForm({ soort: 'appointment', titel: '', start: s.toISOString(), eind: new Date(s.getTime() + 3600e3).toISOString(),
      mensen: persoon !== 'alle' ? [persoon] : mij ? [mij] : [] });
  }
  function open(r: AgendaRegel) {
    if (r.werkbon) { history.push(`/werkbonnen/${r.werkbon.id}`); return; }
    const a = r.afspraak!;
    setForm({ ...a, mensen: a.mensen.map(m => m.id) });
  }
  const magSlepen = (r: AgendaRegel) => r.werkbon ? kantoor : !veld || r.afspraak?.gemaakt_door === mij;

  async function verplaats(r: AgendaRegel, start: Date) {
    if (!bedrijf || !magSlepen(r)) return;
    const duur = r.eind.getTime() - r.start.getTime();
    const eind = new Date(start.getTime() + duur);
    setMelding(null);
    try {
      if (r.werkbon) {
        const nieuw = await werkbonBewaren(bedrijf.tenant_id, r.werkbon, { planned_start: start.toISOString(), planned_end: eind.toISOString() });
        setBonnen(l => l.map(b => b.id === nieuw.id ? nieuw : b));
      } else {
        const a = await afspraakBewaren(bedrijf.tenant_id, { id: r.afspraak!.id, versie: r.afspraak!.versie, start: start.toISOString(), eind: eind.toISOString() });
        setAfspraken(l => (l ?? []).map(x => x.id === a.id ? a : x));
      }
      setMelding(`${r.titel} verplaatst naar ${dagNaam(start, { weekday: 'long', day: 'numeric', month: 'long' })} ${tijdTekst(start)}.`);
    } catch (e) { setMelding((e as Error).message); ophalen(); }
  }

  const titel = t('home.agenda.title');
  const uit = fout === AGENDA_UIT;
  const kopKnoppen = bedrijf && !uit && !fout?.includes(AGENDA_NIET_KLAAR.slice(0, 20));
  const beheer = !!rol && mag(BEHEER, rol);
  const filter = kantoor && mensen.length > 1 && (
    <div className="r360-ag-mensen" role="group" aria-label="Wie">
      <button type="button" className={persoon === 'alle' ? 'is-aan' : ''} onClick={() => setPersoon('alle')}>Iedereen</button>
      {mensen.map(m => (
        <button key={m.user_id} type="button" className={persoon === m.user_id ? 'is-aan' : ''} onClick={() => setPersoon(m.user_id)}>
          <span className="r360-ag-av">{initialen(m.name)}</span>{m.user_id === mij ? 'Ik' : m.name}
        </button>
      ))}
    </div>
  );

  const inhoud = laden ? <div className="r360-midden"><IonSpinner name="crescent" /></div>
    : !sessie ? <NietIngelogd />
    : bedrijfFout ? <Melding tekst={bedrijfFout} />
    : !bedrijf ? <Melding tekst="Je bent nog geen actief lid van een bedrijf. Vraag je beheerder om een uitnodiging." />
    : null;

  // -------------------------------------------------------------- computer
  if (breed) {
    return (
      <IonPage>
        <IonContent className="r360-hc">
          <div className="r360-hc__balk">
            <h1>{titel}</h1>
            <span className="r360-hc__datum">Week {weeknummer(week)} · {dagNaam(week, { day: 'numeric', month: 'long' })} – {dagNaam(plusDagen(week, 6), { day: 'numeric', month: 'long', year: 'numeric' })}</span>
            <div className="r360-hc__knoppen">
              <button type="button" className="r360-knop r360-knop--licht" onClick={() => setDag(d => plusDagen(d, -7))} aria-label="Vorige week">‹</button>
              <button type="button" className="r360-knop r360-knop--licht" onClick={() => setDag(begin(new Date()))}>Vandaag</button>
              <button type="button" className="r360-knop r360-knop--licht" onClick={() => setDag(d => plusDagen(d, 7))} aria-label="Volgende week">›</button>
              {beheer && <button type="button" className="r360-knop r360-knop--licht" onClick={() => setInstellingen(true)}>Wie heeft de agenda</button>}
              {kopKnoppen && <button type="button" className="r360-knop r360-knop--licht" onClick={() => setEigen(true)}>In je eigen agenda</button>}
              {kopKnoppen && <button type="button" className="r360-knop" onClick={() => nieuw()}>+ Afspraak</button>}
            </div>
          </div>
          <div className="r360-ag-computer">
            {inhoud ?? <>
              {filter}
              {fout && <Melding tekst={fout} />}
              {melding && <p className="r360-ag-melding" role="status">{melding}</p>}
              {uit ? null : afspraken === null ? <div className="r360-midden"><IonSpinner name="crescent" /></div>
                : <WeekRooster week={week} regels={regels} naamVan={volleNaam} magSlepen={magSlepen}
                    onOpen={open} onNieuw={nieuw} onVerplaats={verplaats} />}
              <Legenda serviceAan={serviceAan} />
            </>}
          </div>
          {form && bedrijf && <AfspraakModal invoer={form} tenantId={bedrijf.tenant_id} mensen={mensen} mij={mij} veld={veld}
            gebouwen={gebouwen} onSluit={() => setForm(null)} onKlaar={() => { setForm(null); ophalen(); }} />}
          {eigen && bedrijf && <EigenAgendaModal tenantId={bedrijf.tenant_id} onSluit={() => setEigen(false)} />}
          {instellingen && bedrijf && <AgendaInstellingenModal tenantId={bedrijf.tenant_id} mij={mij} onSluit={() => setInstellingen(false)} />}
        </IonContent>
      </IonPage>
    );
  }

  // -------------------------------------------------------------- telefoon
  const vanDag = regels.filter(r => opDag(r, dag));
  const onStart = (e: TouchEvent) => { veeg.current = e.touches[0]?.clientX ?? null; };
  const onEind = (e: TouchEvent) => {
    if (veeg.current == null) return;
    const dx = (e.changedTouches[0]?.clientX ?? veeg.current) - veeg.current;
    veeg.current = null;
    if (Math.abs(dx) > 70) setDag(d => plusDagen(d, dx < 0 ? 1 : -1));
  };
  return (
    <IonPage>
      <IonHeader translucent>
        <IonToolbar>
          <IonButtons slot="start"><IonBackButton defaultHref="/" text={t('common.start')} /></IonButtons>
          <IonTitle>{titel}</IonTitle>
          {kopKnoppen && <IonButtons slot="end">
            <IonButton onClick={() => nieuw()} aria-label="Nieuwe afspraak"><IonIcon icon={add} /></IonButton>
          </IonButtons>}
        </IonToolbar>
      </IonHeader>
      <IonContent fullscreen className="r360-form">
        <div className="r360-form__body" onTouchStart={onStart} onTouchEnd={onEind}>
          {inhoud ?? <>
            <div className="r360-ag-strip">
              <button type="button" className="r360-ag-pijl" onClick={() => setDag(d => plusDagen(d, -7))} aria-label="Vorige week">‹</button>
              {Array.from({ length: 7 }, (_, i) => plusDagen(week, i)).map(d => {
                const n = regels.filter(r => opDag(r, d)).length;
                return (
                  <button key={d.toISOString()} type="button" onClick={() => setDag(d)}
                    className={`r360-ag-dag${zelfdeDag(d, dag) ? ' is-gekozen' : ''}${zelfdeDag(d, new Date()) ? ' is-vandaag' : ''}`}>
                    <small>{d.toLocaleDateString('nl-NL', { weekday: 'short' }).slice(0, 2)}</small>
                    <strong>{d.getDate()}</strong>
                    <span className="r360-ag-stip" style={{ opacity: n ? 1 : 0 }} />
                  </button>
                );
              })}
              <button type="button" className="r360-ag-pijl" onClick={() => setDag(d => plusDagen(d, 7))} aria-label="Volgende week">›</button>
            </div>
            <div className="r360-section">
              {dagNaam(dag, { weekday: 'long', day: 'numeric', month: 'long' })}{zelfdeDag(dag, new Date()) ? ' (vandaag)' : ''}
              {!zelfdeDag(dag, new Date()) && <button type="button" className="r360-ag-vandaag" onClick={() => setDag(begin(new Date()))}>Naar vandaag</button>}
            </div>
            {filter}
            {fout && <Melding tekst={fout} />}
            {melding && <p className="r360-ag-melding" role="status">{melding}</p>}
            {uit ? null : afspraken === null ? <div className="r360-midden"><IonSpinner name="crescent" /></div> : (
              <IonList inset>
                {vanDag.length === 0
                  ? <IonItem lines="none"><IonLabel className="r360-small ion-text-wrap">Niets gepland. Tik op + voor een afspraak.</IonLabel></IonItem>
                  : vanDag.map(r => (
                    <IonItem key={r.sleutel} button detail onClick={() => open(r)}>
                      <span slot="start" className="r360-ag-tijd" style={{ borderColor: r.kleur }}>
                        {r.heleDag ? 'Hele dag' : <>{tijdTekst(r.start)}<small>{tijdTekst(r.eind)}</small></>}
                      </span>
                      <IonLabel className="ion-text-wrap">
                        <h3 className="r360-row-title">{r.titel}</h3>
                        <p>{r.sub}</p>
                        {r.mensen.length > 0 && <p>{r.mensen.map(naamVan).join(', ')}</p>}
                      </IonLabel>
                    </IonItem>
                  ))}
              </IonList>
            )}
            <p className="r360-uitleg">{veld ? 'Je ziet je eigen afspraken en werkbonnen. ' : ''}Veeg naar links of rechts voor een andere dag.</p>
            <div className="r360-form__actions">
              {!uit && <IonButton expand="block" fill="outline" onClick={() => setEigen(true)}>In je eigen agenda (Apple, Google, Outlook)</IonButton>}
              {beheer && <IonButton expand="block" fill="clear" onClick={() => setInstellingen(true)}>Wie heeft de agenda</IonButton>}
            </div>
          </>}
        </div>
        {form && bedrijf && <AfspraakModal invoer={form} tenantId={bedrijf.tenant_id} mensen={mensen} mij={mij} veld={veld}
          gebouwen={gebouwen} onSluit={() => setForm(null)} onKlaar={() => { setForm(null); ophalen(); }} />}
          {eigen && bedrijf && <EigenAgendaModal tenantId={bedrijf.tenant_id} onSluit={() => setEigen(false)} />}
          {instellingen && bedrijf && <AgendaInstellingenModal tenantId={bedrijf.tenant_id} mij={mij} onSluit={() => setInstellingen(false)} />}
      </IonContent>
    </IonPage>
  );
}

function Legenda({ serviceAan }: { serviceAan: boolean }) {
  return (
    <div className="r360-ag-legenda">
      {soorten.map(s => <span key={s.code}><i style={{ background: s.kleur }} />{s.naam}</span>)}
      {serviceAan && <span><i style={{ background: WERKBON_KLEUR }} />Werkbon</span>}
    </div>
  );
}

// ---------------------------------------------------------------------
// Weekrooster (computer)
// ---------------------------------------------------------------------
function WeekRooster({ week, regels, naamVan, magSlepen, onOpen, onNieuw, onVerplaats }: {
  week: Date; regels: AgendaRegel[]; naamVan: (id: string) => string; magSlepen: (r: AgendaRegel) => boolean;
  onOpen: (r: AgendaRegel) => void; onNieuw: (start: Date) => void; onVerplaats: (r: AgendaRegel, start: Date) => void;
}) {
  const dagen = Array.from({ length: 7 }, (_, i) => plusDagen(week, i));
  const [sleep, setSleep] = useState<string | null>(null);
  const [doel, setDoel] = useState<{ dag: number; min: number } | null>(null);
  const hoogte = (UUR_TOT - UUR_VAN) * PX_UUR;
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => { scroller.current?.scrollTo({ top: (7 - UUR_VAN) * PX_UUR - 12 }); }, []);

  const minutenUit = (e: { clientY: number }, el: HTMLElement, stap: number) => {
    const y = e.clientY - el.getBoundingClientRect().top;
    const m = Math.round((y / PX_UUR * 60) / stap) * stap;
    return Math.max(0, Math.min((UUR_TOT - UUR_VAN) * 60 - stap, m));
  };
  const opTijd = (d: Date, min: number) => { const x = new Date(d); x.setHours(UUR_VAN, 0, 0, 0); return new Date(x.getTime() + min * 60e3); };

  // Overlappende regels naast elkaar: per groep die elkaar raakt, banen naast elkaar.
  function banen(lijst: AgendaRegel[]) {
    const uit: { r: AgendaRegel; baan: number; van: number }[] = [];
    let groep: { r: AgendaRegel; baan: number }[] = [], eindes: number[] = [], groepEind = 0;
    const sluit = () => { for (const g of groep) uit.push({ ...g, van: eindes.length }); groep = []; eindes = []; };
    for (const r of [...lijst].sort((a, b) => a.start.getTime() - b.start.getTime())) {
      if (groep.length && r.start.getTime() >= groepEind) sluit();
      let b = eindes.findIndex(e => e <= r.start.getTime());
      if (b < 0) { b = eindes.length; eindes.push(0); }
      eindes[b] = r.eind.getTime();
      groepEind = Math.max(groep.length ? groepEind : 0, r.eind.getTime());
      groep.push({ r, baan: b });
    }
    sluit();
    return uit;
  }

  const heleDagen = dagen.map(d => regels.filter(r => opDag(r, d) && (r.heleDag || !zelfdeDag(r.start, r.eind) && !zelfdeDag(r.start, d))));
  const heeftHeleDag = heleDagen.some(l => l.length > 0);

  return (
    <div className="r360-ag-rooster">
      <div className="r360-ag-kop">
        <div />
        {dagen.map(d => (
          <div key={d.toISOString()} className={`r360-ag-kopdag${zelfdeDag(d, new Date()) ? ' is-vandaag' : ''}`}>
            <small>{d.toLocaleDateString('nl-NL', { weekday: 'short' })}</small><strong>{d.getDate()}</strong>
          </div>
        ))}
      </div>
      {heeftHeleDag && <div className="r360-ag-kop r360-ag-heledag">
        <div className="r360-ag-uurtekst">hele dag</div>
        {heleDagen.map((l, i) => <div key={i}>{l.map(r => (
          <button key={r.sleutel} type="button" className="r360-ag-blok is-kort" style={{ ['--kleur' as string]: r.kleur }} onClick={() => onOpen(r)}>{r.titel}</button>
        ))}</div>)}
      </div>}
      <div className="r360-ag-scroll" ref={scroller}>
        <div className="r360-ag-raster" style={{ height: hoogte }}>
          <div className="r360-ag-uren">
            {Array.from({ length: UUR_TOT - UUR_VAN }, (_, i) => <div key={i} style={{ height: PX_UUR }}><span>{String(UUR_VAN + i).padStart(2, '0')}:00</span></div>)}
          </div>
          {dagen.map((d, di) => {
            const lijst = regels.filter(r => opDag(r, d) && !r.heleDag && zelfdeDag(r.start, d));
            const nu = new Date();
            const nuMin = (nu.getHours() - UUR_VAN) * 60 + nu.getMinutes();
            return (
              <div key={d.toISOString()} className={`r360-ag-kolom${d.getDay() === 0 || d.getDay() === 6 ? ' is-weekend' : ''}`}
                onClick={e => { if (e.target === e.currentTarget) onNieuw(opTijd(d, minutenUit(e, e.currentTarget, 30))); }}
                onDragOver={(e: DragEvent<HTMLDivElement>) => { if (!sleep) return; e.preventDefault(); setDoel({ dag: di, min: minutenUit(e, e.currentTarget, 15) }); }}
                onDragLeave={() => setDoel(x => x?.dag === di ? null : x)}
                onDrop={(e: DragEvent<HTMLDivElement>) => {
                  e.preventDefault();
                  const r = regels.find(x => x.sleutel === sleep);
                  setSleep(null); setDoel(null);
                  if (r) {
                    // Blok wordt bij het bovenste randje vastgepakt: neem de muispositie min de greep.
                    const greep = Number(e.dataTransfer.getData('text/greep') || 0);
                    const min = Math.max(0, Math.round(((e.clientY - e.currentTarget.getBoundingClientRect().top - greep) / PX_UUR * 60) / 15) * 15);
                    onVerplaats(r, opTijd(d, min));
                  }
                }}>
                {Array.from({ length: UUR_TOT - UUR_VAN }, (_, i) => <div key={i} className="r360-ag-lijn" style={{ top: i * PX_UUR }} />)}
                {zelfdeDag(d, nu) && nuMin > 0 && nuMin < (UUR_TOT - UUR_VAN) * 60 && <div className="r360-ag-nu" style={{ top: nuMin / 60 * PX_UUR }} />}
                {doel?.dag === di && <div className="r360-ag-doel" style={{ top: doel.min / 60 * PX_UUR }}>{tijdTekst(opTijd(d, doel.min))}</div>}
                {banen(lijst).map(({ r, baan, van }) => {
                  const top = Math.max(0, ((r.start.getHours() - UUR_VAN) * 60 + r.start.getMinutes()) / 60 * PX_UUR);
                  const h = Math.max(22, (r.eind.getTime() - r.start.getTime()) / 3600e3 * PX_UUR - 2);
                  const sleepbaar = magSlepen(r);
                  return (
                    <button key={r.sleutel} type="button" draggable={sleepbaar}
                      className={`r360-ag-blok${h < 40 ? ' is-kort' : ''}${sleep === r.sleutel ? ' is-sleep' : ''}${sleepbaar ? ' is-sleepbaar' : ''}`}
                      style={{ top, height: h, left: `calc(${(baan / van) * 100}% + 2px)`, width: `calc(${100 / van}% - 4px)`, ['--kleur' as string]: r.kleur }}
                      title={`${r.titel}\n${tijdTekst(r.start)}–${tijdTekst(r.eind)}\n${r.sub}${sleepbaar ? '\nSleep om te verplaatsen' : ''}`}
                      onClick={() => onOpen(r)}
                      onDragStart={e => { setSleep(r.sleutel); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/greep', String(e.clientY - e.currentTarget.getBoundingClientRect().top)); }}
                      onDragEnd={() => { setSleep(null); setDoel(null); }}>
                      <strong>{tijdTekst(r.start)} {r.titel}</strong>
                      {h >= 40 && <span>{r.sub}</span>}
                      {h >= 58 && r.mensen.length > 0 && <span className="r360-ag-wie">{r.mensen.map(id => <i key={id} title={naamVan(id)}>{initialen(naamVan(id))}</i>)}</span>}
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>
      <p className="r360-uitleg">Klik op een leeg vak voor een nieuwe afspraak. Sleep een afspraak of werkbon naar een andere dag of tijd.</p>
    </div>
  );
}

// ---------------------------------------------------------------------
// Afspraak maken of wijzigen (telefoon en computer, ook vanaf de gebouwpagina)
// ---------------------------------------------------------------------
export function AfspraakModal({ invoer, tenantId, mensen, mij, veld, gebouwen, onSluit, onKlaar }: {
  invoer: AfspraakInvoer; tenantId: string; mensen: Persoon[]; mij: string | null; veld: boolean;
  gebouwen: Record<string, GebouwLink>; onSluit: () => void; onKlaar: () => void;
}) {
  const history = useHistory();
  const s0 = new Date(invoer.start ?? Date.now()), e0 = new Date(invoer.eind ?? Date.now() + 3600e3);
  const [soort, setSoort] = useState<AfspraakSoort>(invoer.soort ?? 'appointment');
  const [titel, setTitel] = useState(invoer.titel ?? '');
  const [dag, setDag] = useState(dagInvoer(s0));
  const [van, setVan] = useState(tijdInvoer(s0));
  const [tot, setTot] = useState(tijdInvoer(e0));
  const [totDag, setTotDag] = useState(dagInvoer(e0));
  const [heleDag, setHeleDag] = useState(!!invoer.hele_dag);
  const [wie, setWie] = useState<string[]>(invoer.mensen ?? (mij ? [mij] : []));
  const [gebouw, setGebouw] = useState<string | null>(invoer.gebouw_id ?? null);
  const [opdrachtgever, setOpdrachtgever] = useState<string | null>(invoer.opdrachtgever_id ?? null);
  const [werkbon, setWerkbon] = useState<string | null>(invoer.werkbon_id ?? null);
  const [project, setProject] = useState<string | null>(invoer.project_id ?? null);
  const [plaats, setPlaats] = useState(invoer.plaats ?? '');
  const [notitie, setNotitie] = useState(invoer.notitie ?? '');
  const [zoek, setZoek] = useState('');
  const [opdrachtgevers, setOpdrachtgevers] = useState<Opdrachtgever[]>([]);
  const [bonnen, setBonnen] = useState<Werkbon[]>([]);
  const [projecten, setProjecten] = useState<{ id: string; name: string }[]>([]);
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState<string | null>(null);
  const [zekerWeg, setZekerWeg] = useState(false);
  const bestaand = !!invoer.id;
  const alleenLezen = bestaand && veld && invoer.gemaakt_door !== mij;

  useEffect(() => {
    metCache(`opdrachtgevers:${tenantId}`, () => haalOpdrachtgevers(tenantId)).then(setOpdrachtgevers).catch(() => undefined);
  }, [tenantId]);
  useEffect(() => {
    if (!gebouw) { setBonnen([]); setProjecten([]); return; }
    haalWerkbonnen(tenantId).then(l => setBonnen(l.filter(b => b.building_id === gebouw && !['invoiced', 'cancelled'].includes(b.status)))).catch(() => setBonnen([]));
    haalProjecten(tenantId, gebouw).then(l => setProjecten((l as { id: string; name: string }[]) ?? [])).catch(() => setProjecten([]));
  }, [gebouw, tenantId]);

  const treffers = useMemo(() => {
    const z = zoek.trim().toLowerCase();
    if (z.length < 2) return [];
    return Object.entries(gebouwen).filter(([, g]) => gebouwTitel(g).toLowerCase().includes(z)).slice(0, 8);
  }, [zoek, gebouwen]);

  async function bewaar() {
    setFout(null);
    const start = heleDag ? uitInvoer(dag, '00:00') : uitInvoer(dag, van);
    const eind = heleDag ? plusDagen(uitInvoer(totDag < dag ? dag : totDag, '00:00'), 1) : uitInvoer(totDag < dag ? dag : totDag, tot);
    if (!titel.trim()) { setFout('Geef de afspraak een titel.'); return; }
    if (isNaN(start.getTime()) || isNaN(eind.getTime()) || eind <= start) { setFout('De eindtijd moet na de begintijd liggen.'); return; }
    setBezig(true);
    try {
      await afspraakBewaren(tenantId, {
        ...(bestaand ? { id: invoer.id, versie: invoer.versie } : {}),
        soort, titel: titel.trim(), start: start.toISOString(), eind: eind.toISOString(), hele_dag: heleDag,
        gebouw_id: gebouw, opdrachtgever_id: opdrachtgever, werkbon_id: werkbon, project_id: project,
        plaats: plaats.trim(), notitie: notitie.trim(), mensen: wie,
      });
      onKlaar();
    } catch (e) { setFout((e as Error).message); } finally { setBezig(false); }
  }
  async function weg() {
    if (!invoer.id) return;
    if (!zekerWeg) { setZekerWeg(true); return; }
    setBezig(true);
    try { await afspraakWeg(tenantId, invoer.id); onKlaar(); } catch (e) { setFout((e as Error).message); setBezig(false); }
  }
  const ga = (pad: string) => { onSluit(); history.push(pad); };
  const zetSoort = (s: AfspraakSoort) => {
    // Titel invullen als die nog leeg is of nog de naam van de vorige soort had.
    if (!titel.trim() || soorten.some(x => x.naam === titel.trim())) setTitel(soortVan(s).naam);
    setSoort(s);
  };

  return (
    <IonModal isOpen onDidDismiss={onSluit} className="r360-ag-modal">
      <IonHeader>
        <IonToolbar>
          <IonButtons slot="start"><IonButton onClick={onSluit}>Annuleer</IonButton></IonButtons>
          <IonTitle>{bestaand ? 'Afspraak' : 'Nieuwe afspraak'}</IonTitle>
          {!alleenLezen && <IonButtons slot="end"><IonButton strong disabled={bezig} onClick={bewaar}>{bezig ? <IonSpinner name="crescent" /> : 'Bewaar'}</IonButton></IonButtons>}
        </IonToolbar>
      </IonHeader>
      <IonContent className="r360-form">
        <div className="r360-form__body">
          {alleenLezen && <p className="r360-uitleg">Deze afspraak is door kantoor gemaakt. Je kunt hem bekijken, maar niet wijzigen.</p>}
          <div className="r360-ag-soorten" role="radiogroup" aria-label="Soort afspraak">
            {soorten.map(s => (
              <button key={s.code} type="button" role="radio" aria-checked={soort === s.code} disabled={alleenLezen}
                className={soort === s.code ? 'is-aan' : ''} style={{ ['--kleur' as string]: s.kleur }} onClick={() => zetSoort(s.code)}>{s.naam}</button>
            ))}
          </div>
          <IonList inset>
            <IonItem><IonInput label="Titel" labelPlacement="stacked" value={titel} disabled={alleenLezen} placeholder="Bijv. Dakopname"
              onIonInput={e => setTitel(String(e.detail.value ?? ''))} /></IonItem>
            <IonItem><IonToggle checked={heleDag} disabled={alleenLezen} onIonChange={e => setHeleDag(e.detail.checked)}>Hele dag</IonToggle></IonItem>
            <IonItem><IonInput label="Datum" labelPlacement="stacked" type="date" value={dag} disabled={alleenLezen}
              onIonChange={e => { const d = String(e.detail.value ?? ''); if (totDag <= dag || totDag < d) setTotDag(d); setDag(d); }} /></IonItem>
            {!heleDag && <IonItem><IonInput label="Van" labelPlacement="stacked" type="time" step="900" value={van} disabled={alleenLezen}
              onIonChange={e => {
                const v = String(e.detail.value ?? '');
                // Eindtijd schuift mee (zelfde duur).
                const duur = uitInvoer(totDag, tot).getTime() - uitInvoer(dag, van).getTime();
                const n = new Date(uitInvoer(dag, v).getTime() + (duur > 0 ? duur : 3600e3));
                setVan(v); setTot(tijdInvoer(n)); setTotDag(dagInvoer(n));
              }} /></IonItem>}
            {!heleDag && <IonItem><IonInput label="Tot" labelPlacement="stacked" type="time" step="900" value={tot} disabled={alleenLezen}
              onIonChange={e => setTot(String(e.detail.value ?? ''))} /></IonItem>}
            {(heleDag || totDag !== dag) && <IonItem><IonInput label="Tot en met datum" labelPlacement="stacked" type="date" value={totDag} min={dag} disabled={alleenLezen}
              onIonChange={e => setTotDag(String(e.detail.value ?? ''))} /></IonItem>}
            {!heleDag && totDag === dag && !alleenLezen && <IonItem lines="none"><IonButton size="small" fill="clear" onClick={() => setTotDag(dagInvoer(plusDagen(uitInvoer(dag, '00:00'), 1)))}>Duurt meer dagen</IonButton></IonItem>}
          </IonList>

          {!veld && mensen.length > 0 && <>
            <div className="r360-section">Wie</div>
            <IonList inset>
              {mensen.map(m => (
                <IonItem key={m.user_id}>
                  <IonCheckbox checked={wie.includes(m.user_id)} disabled={alleenLezen}
                    onIonChange={e => setWie(l => e.detail.checked ? [...l, m.user_id] : l.filter(x => x !== m.user_id))}>
                    {m.user_id === mij ? `${m.name} (ik)` : m.name}
                  </IonCheckbox>
                </IonItem>
              ))}
            </IonList>
          </>}

          <div className="r360-section">Koppelen</div>
          <IonList inset>
            {gebouw ? (
              <IonItem>
                <IonLabel className="ion-text-wrap"><p>Gebouw</p><h3>{gebouwen[gebouw] ? gebouwTitel(gebouwen[gebouw]) : 'Gebouw'}</h3></IonLabel>
                <IonButton slot="end" fill="clear" size="small" onClick={() => ga(`/gebouwen/${gebouw}`)}>Open</IonButton>
                {!alleenLezen && <IonButton slot="end" fill="clear" size="small" color="medium" onClick={() => { setGebouw(null); setWerkbon(null); setProject(null); }}>Los</IonButton>}
              </IonItem>
            ) : !alleenLezen && <>
              <IonItem><IonInput label="Gebouw" labelPlacement="stacked" placeholder="Zoek op adres of naam" value={zoek}
                onIonInput={e => setZoek(String(e.detail.value ?? ''))} /></IonItem>
              {treffers.map(([id, g]) => (
                <IonItem key={id} button detail={false} onClick={() => {
                  setGebouw(id); setZoek('');
                  if (!plaats.trim()) setPlaats(gebouwTitel(g));
                }}><IonLabel className="ion-text-wrap r360-small">{gebouwTitel(g)}</IonLabel></IonItem>
              ))}
            </>}
            <IonItem>
              <IonSelect label="Opdrachtgever" labelPlacement="stacked" interface="popover" value={opdrachtgever ?? ''} disabled={alleenLezen}
                onIonChange={e => setOpdrachtgever(String(e.detail.value ?? '') || null)}>
                <IonSelectOption value="">Geen</IonSelectOption>
                {opdrachtgevers.map(o => <IonSelectOption key={o.id} value={o.id}>{o.company_name}</IonSelectOption>)}
              </IonSelect>
            </IonItem>
            {gebouw && bonnen.length > 0 && <IonItem>
              <IonSelect label="Werkbon" labelPlacement="stacked" interface="popover" value={werkbon ?? ''} disabled={alleenLezen}
                onIonChange={e => setWerkbon(String(e.detail.value ?? '') || null)}>
                <IonSelectOption value="">Geen</IonSelectOption>
                {bonnen.map(b => <IonSelectOption key={b.id} value={b.id}>{b.number} · {b.title}</IonSelectOption>)}
              </IonSelect>
            </IonItem>}
            {werkbon && <IonItem button detail onClick={() => ga(`/werkbonnen/${werkbon}`)}><IonLabel className="r360-small">Open de werkbon</IonLabel></IonItem>}
            {gebouw && projecten.length > 0 && <IonItem>
              <IonSelect label="Opname (project)" labelPlacement="stacked" interface="popover" value={project ?? ''} disabled={alleenLezen}
                onIonChange={e => setProject(String(e.detail.value ?? '') || null)}>
                <IonSelectOption value="">Geen</IonSelectOption>
                {projecten.map(p => <IonSelectOption key={p.id} value={p.id}>{p.name}</IonSelectOption>)}
              </IonSelect>
            </IonItem>}
            {project && <IonItem button detail onClick={() => ga(`/projecten/${project}`)}><IonLabel className="r360-small">Open de opname</IonLabel></IonItem>}
          </IonList>

          <IonList inset>
            <IonItem><IonInput label="Plaats" labelPlacement="stacked" value={plaats} disabled={alleenLezen} placeholder="Adres of plek"
              onIonInput={e => setPlaats(String(e.detail.value ?? ''))} /></IonItem>
            <IonItem><IonTextarea label="Notitie" labelPlacement="stacked" autoGrow value={notitie} disabled={alleenLezen}
              onIonInput={e => setNotitie(String(e.detail.value ?? ''))} /></IonItem>
          </IonList>

          {fout && <IonList inset><IonItem lines="none"><IonText color="danger" className="r360-small ion-text-wrap">{fout}</IonText></IonItem></IonList>}
          {bestaand && !alleenLezen && (
            <div className="r360-form__actions">
              <IonButton expand="block" fill="clear" color="danger" disabled={bezig} onClick={weg}>
                {zekerWeg ? 'Zeker weten? Tik nog een keer' : 'Afspraak weghalen'}
              </IonButton>
            </div>
          )}
          {bestaand && invoer.bron && invoer.bron !== 'roof360' && <IonNote className="r360-small">Komt uit {invoer.bron === 'outlook' ? 'Outlook' : 'Google Agenda'}.</IonNote>}
        </div>
      </IonContent>
    </IonModal>
  );
}

// ---------------------------------------------------------------------
// Op de gebouwpagina: afspraken bij dit gebouw + knop om er een te plannen.
// Staat de agenda nog niet in Supabase, dan zie je alleen de knop niet (geen foutmelding).
// ---------------------------------------------------------------------
export function GebouwAfspraken({ t: tenantId, gebouwId }: { t: string; gebouwId: string }) {
  const [lijst, setLijst] = useState<Afspraak[] | null>(null);
  const [klaar, setKlaar] = useState(true);
  useEffect(() => {
    haalAfsprakenGebouw(tenantId, gebouwId)
      .then(setLijst).catch(e => { setLijst([]); if ((e as Error).message === AGENDA_NIET_KLAAR) setKlaar(false); });
  }, [tenantId, gebouwId]);
  if (!klaar) return null;
  const nu = Date.now();
  const komend = (lijst ?? []).filter(a => new Date(a.eind).getTime() >= nu).reverse();
  const eerder = (lijst ?? []).filter(a => new Date(a.eind).getTime() < nu).slice(0, 5);
  const rij = (a: Afspraak) => (
    <IonItem key={a.id} button detail routerLink="/agenda">
      <span slot="start" className="r360-ag-tijd" style={{ borderColor: soortVan(a.soort).kleur }}>
        {new Date(a.start).toLocaleDateString('nl-NL', { day: 'numeric', month: 'short' })}<small>{a.hele_dag ? 'hele dag' : tijdTekst(new Date(a.start))}</small>
      </span>
      <IonLabel className="ion-text-wrap">
        <h3 className="r360-row-title">{a.titel}</h3>
        <p>{[soortVan(a.soort).naam, a.mensen.map(m => m.naam).join(', ')].filter(Boolean).join(' · ')}</p>
      </IonLabel>
    </IonItem>
  );
  return <>
    <div className="r360-section">Afspraken bij dit gebouw</div>
    {lijst === null ? <div className="r360-midden"><IonSpinner name="crescent" /></div>
      : lijst.length > 0 && <IonList inset>
        {komend.map(rij)}
        {eerder.length > 0 && <IonItem lines="none"><IonLabel className="r360-small">Eerder</IonLabel></IonItem>}
        {eerder.map(rij)}
      </IonList>}
    <div className="r360-form__actions">
      <IonButton expand="block" fill="outline" routerLink={`/agenda?nieuw=1&soort=survey&gebouw=${gebouwId}`}>Afspraak plannen bij dit gebouw</IonButton>
    </div>
  </>;
}

// ---------------------------------------------------------------------
// "In je eigen agenda": abonneerlink voor Apple Agenda, Outlook en Google Agenda (alleen lezen).
// ---------------------------------------------------------------------
export function EigenAgendaModal({ tenantId, onSluit }: { tenantId: string; onSluit: () => void }) {
  const [code, setCode] = useState<string | null>(null);
  const [fout, setFout] = useState<string | null>(null);
  const [gekopieerd, setGekopieerd] = useState(false);
  const [zeker, setZeker] = useState(false);
  const [bezig, setBezig] = useState(false);
  useEffect(() => { haalAbonneerCode(tenantId).then(setCode).catch(e => setFout((e as Error).message)); }, [tenantId]);
  const l = code ? abonneerLinks(code) : null;
  async function kopieer() {
    if (!l) return;
    try { await navigator.clipboard.writeText(l.https); setGekopieerd(true); window.setTimeout(() => setGekopieerd(false), 2500); }
    catch { window.prompt('Kopieer deze link:', l.https); }
  }
  async function vernieuw() {
    if (!zeker) { setZeker(true); return; }
    setBezig(true); setFout(null);
    try { setCode(await nieuweAbonneerCode(tenantId)); setZeker(false); } catch (e) { setFout((e as Error).message); } finally { setBezig(false); }
  }
  const knop = (href: string, tekst: string, sub: string) => (
    <IonItem button detail href={href} target="_blank" rel="noopener">
      <IonLabel className="ion-text-wrap"><h3 className="r360-row-title">{tekst}</h3><p>{sub}</p></IonLabel>
    </IonItem>
  );
  return (
    <IonModal isOpen onDidDismiss={onSluit} className="r360-ag-modal">
      <IonHeader>
        <IonToolbar>
          <IonTitle>In je eigen agenda</IonTitle>
          <IonButtons slot="end"><IonButton onClick={onSluit}>Klaar</IonButton></IonButtons>
        </IonToolbar>
      </IonHeader>
      <IonContent className="r360-form">
        <div className="r360-form__body">
          <p className="r360-uitleg">Zet je Roof360-afspraken en je geplande werkbonnen in de agenda die je al gebruikt. Je doet dit één keer; daarna werkt je agenda zichzelf bij. Wijzigen doe je in Roof360.</p>
          {fout ? <Melding tekst={fout} /> : !l ? <div className="r360-midden"><IonSpinner name="crescent" /></div> : <>
            <IonList inset>
              {knop(l.webcal, 'Apple Agenda (iPhone, iPad, Mac)', 'Tik en kies "Abonneer". Ververst meestal binnen een kwartier tot een uur.')}
              {knop(l.google, 'Google Agenda', 'Open in je browser en kies "Toevoegen". Google ververst trager, soms pas na een paar uur.')}
              {knop(l.outlook, 'Outlook.com (privé)', 'Open in je browser en kies "Importeren".')}
              {knop(l.outlookWerk, 'Outlook (werk / Microsoft 365)', 'Open in je browser en kies "Importeren".')}
            </IonList>
            <IonList inset>
              <IonItem button detail={false} onClick={kopieer}>
                <IonLabel className="ion-text-wrap"><h3 className="r360-row-title">{gekopieerd ? 'Gekopieerd' : 'Link kopiëren'}</h3><p>Voor een andere agenda-app: plak de link bij "Agenda toevoegen via internet / URL".</p></IonLabel>
              </IonItem>
            </IonList>
            <p className="r360-uitleg">Deze link is van jou alleen: wie hem heeft, ziet je afspraken. Deel hem niet. Kwijt of gedeeld? Maak een nieuwe link, dan werkt de oude meteen niet meer.</p>
            <div className="r360-form__actions">
              <IonButton expand="block" fill="clear" color={zeker ? 'danger' : 'medium'} disabled={bezig} onClick={vernieuw}>
                {zeker ? 'Zeker weten? De oude link stopt. Tik nog een keer' : 'Nieuwe link maken'}
              </IonButton>
            </div>
          </>}
        </div>
      </IonContent>
    </IonModal>
  );
}

// ---------------------------------------------------------------------
// Eigenaar/beheerder: per medewerker de agenda aan- of uitzetten.
// ---------------------------------------------------------------------
export function AgendaInstellingenModal({ tenantId, mij, onSluit }: { tenantId: string; mij: string | null; onSluit: () => void }) {
  const [lijst, setLijst] = useState<AgendaInstelling[] | null>(null);
  const [fout, setFout] = useState<string | null>(null);
  const [bezig, setBezig] = useState<string | null>(null);
  useEffect(() => { haalAgendaInstellingen(tenantId).then(setLijst).catch(e => { setFout((e as Error).message); setLijst([]); }); }, [tenantId]);
  async function zet(p: AgendaInstelling, aan: boolean) {
    setBezig(p.user_id); setFout(null);
    try {
      await zetAgendaAan(tenantId, p.user_id, aan);
      setLijst(l => (l ?? []).map(x => x.user_id === p.user_id ? { ...x, agenda_on: aan } : x));
    } catch (e) { setFout((e as Error).message); } finally { setBezig(null); }
  }
  return (
    <IonModal isOpen onDidDismiss={onSluit} className="r360-ag-modal">
      <IonHeader>
        <IonToolbar>
          <IonTitle>Wie heeft de agenda</IonTitle>
          <IonButtons slot="end"><IonButton onClick={onSluit}>Klaar</IonButton></IonButtons>
        </IonToolbar>
      </IonHeader>
      <IonContent className="r360-form">
        <div className="r360-form__body">
          <p className="r360-uitleg">Staat de agenda uit voor iemand, dan ziet die persoon geen agenda in de app, werkt zijn link naar Apple/Google/Outlook niet meer en kun je hem niet in een afspraak zetten. Bestaande afspraken blijven bewaard.</p>
          {fout && <Melding tekst={fout} />}
          {lijst === null ? <div className="r360-midden"><IonSpinner name="crescent" /></div> : (
            <IonList inset>
              {lijst.map(p => (
                <IonItem key={p.user_id}>
                  <IonToggle checked={p.agenda_on} disabled={bezig === p.user_id} onIonChange={e => zet(p, e.detail.checked)}>
                    <IonLabel className="ion-text-wrap">
                      <h3 className="r360-row-title">{p.name}{p.user_id === mij ? ' (ik)' : ''}</h3>
                      <p>{rolNamen[p.role as Rol] ?? p.role} · {p.agenda_on ? 'Agenda aan' : 'Agenda uit'}</p>
                    </IonLabel>
                  </IonToggle>
                </IonItem>
              ))}
            </IonList>
          )}
        </div>
      </IonContent>
    </IonModal>
  );
}
