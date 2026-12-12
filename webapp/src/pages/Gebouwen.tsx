// Gebouwen van je bedrijf, alleen lezen uit Supabase (dezelfde als in de iOS-app).
import {
  IonBackButton, IonButton, IonButtons, IonContent, IonHeader, IonItem, IonLabel, IonList,
  IonIcon, IonNote, IonPage, IonSearchbar, IonSelect, IonSelectOption, IonSpinner, IonText, IonTitle, IonToolbar,
} from '@ionic/react';
import { addOutline, cloudUploadOutline, searchOutline } from 'ionicons/icons';
import { KANTOOR } from '../rollen';
import { useEffect, useMemo, useState } from 'react';
import { haalWerkbonnen } from '../werkbon';
import { adresRegel, besteVersie, bronNaam, gebouwTitel, haalGebouwen, haalVersies, type GebouwLink, type TekeningVersie } from '../gegevens';
import { useBedrijf } from '../useBedrijf';
import { useBreed } from '../useBreed';
import { useHistory } from 'react-router-dom';
import './Account.css';
import './Gebouwen.css';

export default function Gebouwen() {
  const { sessie, laden, fout: bedrijfFout, bedrijven, bedrijf, wissel } = useBedrijf();
  const [gebouwen, setGebouwen] = useState<GebouwLink[] | null>(null);
  const [versies, setVersies] = useState<Map<string, TekeningVersie>>(new Map());
  const [fout, setFout] = useState<string | null>(null);
  const [zoek, setZoek] = useState('');
  // Gebouw centraal: per gebouw hoeveel werkbonnen er nog openstaan (bolletje in de lijst).
  const [open, setOpen] = useState<Map<string, number>>(new Map());
  useEffect(() => {
    if (!bedrijf) return;
    haalWerkbonnen(bedrijf.tenant_id).then(l => {
      const m = new Map<string, number>();
      l.filter(b => ['draft', 'planned', 'en_route', 'on_site'].includes(b.status)).forEach(b => m.set(b.building_id, (m.get(b.building_id) ?? 0) + 1));
      setOpen(m);
    }).catch(() => {});
  }, [bedrijf?.tenant_id]);
  // Computer: gebouwen als donkerblauwe kaarten (keuze Marc 11-12, voorbeeld B).
  const breed = useBreed();
  const history = useHistory();

  useEffect(() => {
    if (!bedrijf) { setGebouwen(null); return; }
    let actief = true;
    setFout(null); setGebouwen(null);
    Promise.all([haalGebouwen(bedrijf.tenant_id), haalVersies(bedrijf.tenant_id)])
      .then(([g, v]) => {
        if (!actief) return;
        const perGebouw = new Map<string, TekeningVersie[]>();
        v.forEach(x => perGebouw.set(x.building_id, [...(perGebouw.get(x.building_id) ?? []), x]));
        const beste = new Map<string, TekeningVersie>();
        perGebouw.forEach((lijst, id) => { const b = besteVersie(lijst); if (b) beste.set(id, b); });
        setGebouwen(g); setVersies(beste);
      })
      .catch(e => actief && setFout(e.message));
    return () => { actief = false; };
  }, [bedrijf?.tenant_id]);

  // Marc 12-12: alles op alfabet; wat de afgelopen 7 dagen nieuw bij ons kwam staat eerst bovenaan
  // (nieuwste eerst) en schuift daarna vanzelf op zijn plek in het alfabet.
  const alfabet = useMemo(() => [...(gebouwen ?? [])].sort((a, b) =>
    gebouwTitel(a).localeCompare(gebouwTitel(b), 'nl', { numeric: true, sensitivity: 'base' })), [gebouwen]);
  const zichtbaar = useMemo(() => {
    const z = zoek.trim().toLowerCase().replace(/\s+/g, '');
    if (!z) return alfabet;
    return alfabet.filter(l => {
      const b = l.building;
      return [gebouwTitel(l), adresRegel(b), b?.postal_code, b?.roof360_building_id, b?.city, l.legacy_local_code]
        .some(t => t?.toLowerCase().replace(/\s+/g, '').includes(z));
    });
  }, [alfabet, zoek]);
  const grens = Date.now() - NIEUW_DAGEN * 86400000;
  const isNieuw = (l: GebouwLink) => !!l.created_at && Date.parse(l.created_at) >= grens;
  const nieuw = zoek.trim() ? [] : zichtbaar.filter(isNieuw)
    .sort((a, b) => (b.created_at ?? '').localeCompare(a.created_at ?? ''));
  const rest = nieuw.length ? zichtbaar.filter(l => !isNieuw(l)) : zichtbaar;

  const toon = (lijst: GebouwLink[]) => breed ? (
    <div className="r360-gbk">
      {lijst.map(l => <GebouwKaart key={l.id} l={l} v={l.building ? versies.get(l.building.id) : undefined} openWerk={l.building ? open.get(l.building.id) : undefined}
        nieuw={isNieuw(l)} open={() => l.building && history.push(`/gebouwen/${l.building.id}`)} />)}
    </div>
  ) : (
    <IonList inset className="r360-gb-lijst">
      {lijst.map(l => {
        const v = l.building && versies.get(l.building.id);
        return (
          <IonItem key={l.id} button detail routerLink={l.building ? `/gebouwen/${l.building.id}` : undefined}>
            <IonLabel>
              <h2 className="r360-row-title">{gebouwTitel(l)}{isNieuw(l) && <span className="r360-nieuw">Nieuw</span>}</h2>
              {l.local_display_name && l.local_display_name.trim() !== adresRegel(l.building).trim() && <p>{adresRegel(l.building)}</p>}
              <p>{[l.building?.roof360_building_id, l.legacy_local_code].filter(Boolean).join(' · ')}</p>
              {l.building && open.get(l.building.id) ? <p className="r360-open-werk"><span aria-hidden="true">●</span> {openTekst(open.get(l.building.id)!)}</p> : null}
            </IonLabel>
            <IonNote slot="end" className={v ? 'r360-heeft-tekening' : ''}>
              {v ? `${bronNaam[v.source_type]}${v.total_area_m2 ? ` · ${Math.round(v.total_area_m2)} m²` : ''}` : 'Geen tekening'}
            </IonNote>
          </IonItem>
        );
      })}
    </IonList>
  );

  return (
    <IonPage>
      <IonHeader translucent>
        <IonToolbar>
          <IonButtons slot="start"><IonBackButton defaultHref="/" text="Start" /></IonButtons>
          <IonTitle>Gebouwen</IonTitle>
        </IonToolbar>
        {gebouwen && gebouwen.length > 0 && (
          <IonToolbar>
            <IonSearchbar placeholder="Zoek op adres, postcode, code of eigen nummer" value={zoek}
              onIonInput={e => setZoek(String(e.detail.value ?? ''))} />
          </IonToolbar>
        )}
      </IonHeader>
      <IonContent fullscreen className="r360-form">
        <div className="r360-form__body r360-form__body--raster">
          {laden ? (
            <div className="r360-midden"><IonSpinner name="crescent" /></div>
          ) : !sessie ? (
            <NietIngelogd />
          ) : bedrijfFout ? (
            <Melding tekst={bedrijfFout} />
          ) : !bedrijf ? (
            <Melding tekst="Je bent nog geen actief lid van een bedrijf. Vraag je beheerder om een uitnodiging." />
          ) : (
            <>
              {bedrijven.length > 1 && (
                <IonList inset>
                  <IonItem>
                    <IonSelect label="Bedrijf" value={bedrijf.tenant_id} interface="action-sheet"
                      onIonChange={e => wissel(String(e.detail.value))}>
                      {bedrijven.map(b => <IonSelectOption key={b.tenant_id} value={b.tenant_id}>{b.tenant_name}</IonSelectOption>)}
                    </IonSelect>
                  </IonItem>
                </IonList>
              )}
              {!zoek.trim() && <GebouwToevoegen kantoor={KANTOOR.includes(bedrijf.role)} />}
              <div className="r360-section">
                {bedrijven.length > 1 ? 'Gebouwen' : `Gebouwen van ${bedrijf.tenant_name}`}
                {gebouwen && ` · ${gebouwen.length}`}
              </div>
              {fout ? <Melding tekst={fout} /> : gebouwen === null ? (
                <div className="r360-midden"><IonSpinner name="crescent" /></div>
              ) : gebouwen.length === 0 ? (
                <Melding tekst="Je bedrijf heeft nog geen gebouwen op de server. Voeg er hierboven een toe." />
              ) : zichtbaar.length === 0 ? (
                <>
                  <Melding tekst="Geen gebouw gevonden met deze zoekterm. Zoek via BAG of voeg het gebouw handmatig toe." />
                  <GebouwToevoegen />
                </>
              ) : (<>
                {nieuw.length > 0 && <>
                  <div className="r360-section">Nieuw toegevoegd · {nieuw.length}</div>
                  {toon(nieuw)}
                  <div className="r360-section">Alle andere gebouwen (A-Z)</div>
                </>}
                {toon(rest)}
              </>)}
              <p className="r360-uitleg">
                Een nieuw gebouw komt op de Roof360-server en is daarna ook voor de rest van je bedrijf te zien.
              </p>
            </>
          )}
        </div>
      </IonContent>
    </IonPage>
  );
}

// Donkerblauwe gebouwkaart voor de computer: adres, postcode + code, m² groot en de soort tekening.
const NIEUW_DAGEN = 7;
const openTekst = (n: number) => `${n} open werkbon${n > 1 ? 'nen' : ''}`;

function GebouwKaart({ l, v, open, openWerk, nieuw }: { l: GebouwLink; v?: TekeningVersie; open: () => void; openWerk?: number; nieuw?: boolean }) {
  const b = l.building;
  const straat = b ? [b.street, [b.house_number, b.house_number_addition].filter(Boolean).join(' ')].filter(Boolean).join(' ') : '';
  const titel = l.local_display_name?.trim() || b?.name || (straat && b?.city ? `${straat}, ${b.city}` : gebouwTitel(l));
  const sub = [b?.postal_code, b?.roof360_building_id, l.legacy_local_code].filter(Boolean).join(' · ');
  return (
    <button type="button" className="r360-gbk__kaart" onClick={open}>
      <span className="r360-gbk__tekst">
        <span className="r360-gbk__titel">{titel}{nieuw && <span className="r360-nieuw">Nieuw</span>}</span>
        {sub && <span className="r360-gbk__sub">{sub}</span>}
        <span className="r360-gbk__onder">
          {v ? <>
            {v.total_area_m2 ? <span className="r360-gbk__m2">{Math.round(v.total_area_m2).toLocaleString('nl-NL')} <small>m²</small></span> : null}
            <span className="r360-gbk__label">{bronNaam[v.source_type]}</span>
          </> : <span className="r360-gbk__label is-leeg">Nog geen daktekening</span>}
          {openWerk ? <span className="r360-gbk__label is-open">{openTekst(openWerk)}</span> : null}
        </span>
      </span>
      <span className="r360-gbk__pijl" aria-hidden>›</span>
    </button>
  );
}

// Zelfde twee knoppen als "Nieuw gebouw toevoegen" in de iOS-app.
function GebouwToevoegen({ kantoor = false }: { kantoor?: boolean }) {
  return (
    <>
      <div className="r360-section">Nieuw gebouw toevoegen</div>
      <IonList inset className={`r360-raster ${kantoor ? 'r360-raster--drie' : 'r360-raster--twee'}`}>
        <IonItem button detail routerLink="/gebouw-toevoegen/bag" data-testid="zoeken-via-bag">
          <IonIcon slot="start" icon={searchOutline} className="r360-actie-icoon" />
          <IonLabel>
            <h2>Zoeken via BAG</h2>
            <p>Zoek een Nederlands adres via de BAG</p>
          </IonLabel>
        </IonItem>
        <IonItem button detail routerLink="/gebouw-toevoegen/handmatig">
          <IonIcon slot="start" icon={addOutline} className="r360-actie-icoon" />
          <IonLabel className="ion-text-wrap">
            <h2>Handmatig toevoegen</h2>
            <p>Voor buitenlandse adressen of wanneer BAG niet gebruikt kan worden</p>
          </IonLabel>
        </IonItem>
        {kantoor && (
          <IonItem button detail routerLink="/gebouwen-inlezen" data-testid="lijst-inlezen">
            <IonIcon slot="start" icon={cloudUploadOutline} className="r360-actie-icoon" />
            <IonLabel className="ion-text-wrap">
              <h2>Lijst inlezen</h2>
              <p>Veel gebouwen tegelijk uit Excel, CSV of geplakte regels</p>
            </IonLabel>
          </IonItem>
        )}
      </IonList>
    </>
  );
}

export function NietIngelogd() {
  return (
    <>
      <Melding tekst="Log eerst in om de gebouwen van je bedrijf te zien." />
      <div className="r360-form__actions">
        <IonButton expand="block" routerLink="/account">Naar inloggen</IonButton>
      </div>
    </>
  );
}

export function Melding({ tekst }: { tekst: string }) {
  return (
    <IonList inset>
      <IonItem><IonText className="r360-small">{tekst}</IonText></IonItem>
    </IonList>
  );
}
