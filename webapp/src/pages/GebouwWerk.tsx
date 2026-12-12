// Gebouwpagina als middelpunt (Marc 5-12, "gebouw centraal"): alles wat bij dit pand loopt op één plek.
// - Snelknoppen: nieuwe werkbon of opname met het adres al ingevuld, klantpagina, route.
// - Nu lopend: open werkbonnen en (kantoor) nieuwe aanvragen en mails van dit pand.
// - Historie: werkbonnen, aanvragen/mails en opnames in één lijst, nieuwste boven.
// - Documenten: opdrachtbonnen die klanten bij dit pand stuurden.
// Een monteur ziet alleen de eigen werkbonnen (dat regelt de database, migratie 0018) en geen aanvragen.
import { IonButton, IonItem, IonLabel, IonList, IonNote, IonSpinner, IonText } from '@ionic/react';
import { useEffect, useMemo, useState } from 'react';
import { haalWerkbonnen, haalLekplekken, statusNamen, type Lekplek, type Werkbon } from '../werkbon';
import { aanvraagNamen, haalAanvragen, opdrachtbonLink, type Aanvraag } from '../klantpagina';
import { KANTOOR, OPNAME, SERVICE } from '../rollen';
import { metCache } from '../offline';
import type { Project } from '../opslaan';
import type { Gebouw } from '../gegevens';
import { KlantpaginaInstellingen } from './KlantKantoor';
import { locale } from '../taal';

export const OPEN_STATUS: Werkbon['status'][] = ['draft', 'planned', 'en_route', 'on_site'];
export const isOpen = (w: Pick<Werkbon, 'status'>) => OPEN_STATUS.includes(w.status);
const dag = (iso: string) => new Date(iso).toLocaleDateString(locale(), { day: 'numeric', month: 'short', year: 'numeric' });
const dagKort = (iso: string) => new Date(iso).toLocaleDateString(locale(), { weekday: 'short', day: 'numeric', month: 'short' });
const aanvraagTitel = (a: Aanvraag) =>
  a.kind === 'mail' ? `Mail: ${a.subject || '(geen onderwerp)'}` : (aanvraagNamen as Record<string, string>)[a.kind] ?? 'Aanvraag';

/** Werkbonnen, aanvragen en lekplekken van één gebouw. Gedeeld door de blokken op de gebouwpagina. */
export function useGebouwWerk(t: string | undefined, rol: string | undefined, gebouwId: string, herladen = 0) {
  const [bonnen, setBonnen] = useState<Werkbon[] | null>(null);
  const [aanvragen, setAanvragen] = useState<Aanvraag[]>([]);
  const [lekken, setLekken] = useState<Lekplek[]>([]);
  useEffect(() => {
    if (!t) return;
    let actief = true;
    haalWerkbonnen(t).then(l => actief && setBonnen(l.filter(b => b.building_id === gebouwId))).catch(() => actief && setBonnen([]));
    if (rol && KANTOOR.includes(rol))
      haalAanvragen(t).then(l => actief && setAanvragen(l.filter(a => a.building_id === gebouwId))).catch(() => actief && setAanvragen([]));
    metCache(`lekplekken:${gebouwId}`, () => haalLekplekken(t, gebouwId)).then(l => actief && setLekken(l)).catch(() => actief && setLekken([]));
    return () => { actief = false; };
  }, [t, rol, gebouwId, herladen]);
  return { bonnen, aanvragen, lekken };
}

/** Rij knoppen bovenaan: nieuw werk met het adres al ingevuld, klantpagina, route. */
export function GebouwKnoppen({ t, rol, b }: { t: string; rol?: string; b: Gebouw }) {
  const [klant, setKlant] = useState(false);
  const kantoor = !!rol && KANTOOR.includes(rol);
  const route = b.latitude != null && b.longitude != null
    ? `https://maps.apple.com/?daddr=${b.latitude},${b.longitude}`
    : `https://maps.apple.com/?daddr=${encodeURIComponent([b.street, b.house_number, b.postal_code, b.city].filter(Boolean).join(' '))}`;
  return <>
    <div className="r360-gbknoppen" data-testid="gebouw-knoppen">
      {(!rol || SERVICE.includes(rol)) && <IonButton size="small" fill="outline" routerLink={`/werkbonnen/nieuw?gebouw=${b.id}`}>+ Werkbon</IonButton>}
      {(!rol || OPNAME.includes(rol)) && <IonButton size="small" fill="outline" routerLink={`/nieuw-project?gebouw=${b.id}`}>+ Opname</IonButton>}
      {kantoor && <IonButton size="small" fill={klant ? 'solid' : 'outline'} onClick={() => setKlant(k => !k)}>Klantpagina</IonButton>}
      <IonButton size="small" fill="outline" href={route} target="_blank" rel="noopener">Route</IonButton>
    </div>
    {klant && kantoor && (
      <IonList inset data-testid="gebouw-klantpagina">
        <KlantpaginaInstellingen t={t} gebouwId={b.id} ligging={b} />
      </IonList>
    )}
  </>;
}

/** Wat er nu openstaat bij dit pand. */
export function GebouwNuLopend({ bonnen, aanvragen }: { bonnen: Werkbon[] | null; aanvragen: Aanvraag[] }) {
  const open = (bonnen ?? []).filter(isOpen);
  const nieuw = aanvragen.filter(a => a.status === 'new');
  return <>
    <div className="r360-section">Nu lopend</div>
    <IonList inset className="r360-nulopend" data-testid="nu-lopend">
      {bonnen === null ? <IonItem lines="none"><IonSpinner name="crescent" /></IonItem>
        : open.length === 0 && nieuw.length === 0
          ? <IonItem lines="none"><IonLabel className="r360-small">Er staat niets open bij dit pand.</IonLabel></IonItem>
          : <>
            {nieuw.map(a => (
              <IonItem key={a.id} button detail routerLink="/werkbonnen?filter=aanvragen">
                <IonLabel className="ion-text-wrap"><h3>{aanvraagTitel(a)}</h3><p>{a.kind === 'mail' ? a.sender_name ?? a.sender_email ?? '' : a.subject}</p></IonLabel>
                <IonNote slot="end" color="warning">nieuw</IonNote>
              </IonItem>
            ))}
            {open.map(w => (
              <IonItem key={w.id} button detail routerLink={`/werkbonnen/${w.id}`}>
                <IonLabel className="ion-text-wrap"><h3>{w.number} · {w.title}</h3>
                  <p>{statusNamen[w.status]}{w.planned_start ? ` · ${dagKort(w.planned_start)}` : ''}</p></IonLabel>
              </IonItem>
            ))}
          </>}
    </IonList>
  </>;
}

type Gebeurtenis = { id: string; wanneer: string; titel: string; sub: string; naar: string };

/** Alles wat er bij dit pand gebeurde, nieuwste boven. */
export function GebouwHistorie({ bonnen, aanvragen, projecten }: { bonnen: Werkbon[] | null; aanvragen: Aanvraag[]; projecten: Project[] }) {
  const [alles, setAlles] = useState(false);
  const lijst = useMemo(() => {
    const l: Gebeurtenis[] = [
      ...(bonnen ?? []).map(w => ({
        id: w.id, wanneer: w.completed_at ?? w.created_at, naar: `/werkbonnen/${w.id}`,
        titel: `Werkbon ${w.number} · ${w.title}`, sub: statusNamen[w.status],
      })),
      ...aanvragen.map(a => ({
        id: a.id, wanneer: a.received_at, naar: '/werkbonnen?filter=aanvragen',
        titel: aanvraagTitel(a), sub: [a.kind === 'mail' ? a.sender_name ?? a.sender_email : a.sender_name, (a.mails?.length ?? 0) > 0 ? `${a.mails!.length} mail${a.mails!.length > 1 ? 's' : ''}` : ''].filter(Boolean).join(' · '),
      })),
      ...projecten.map(p => ({ id: p.id, wanneer: p.created_at, naar: `/projecten/${p.id}`, titel: `Opname · ${p.name}`, sub: p.organization_name_snapshot })),
    ];
    return l.sort((a, b) => b.wanneer.localeCompare(a.wanneer));
  }, [bonnen, aanvragen, projecten]);
  const getoond = alles ? lijst : lijst.slice(0, 5);
  return <>
    <div className="r360-section">Historie</div>
    <IonList inset data-testid="historie">
      {bonnen === null ? <IonItem lines="none"><IonSpinner name="crescent" /></IonItem>
        : lijst.length === 0 ? <IonItem lines="none"><IonLabel className="r360-small">Nog niets gebeurd bij dit pand.</IonLabel></IonItem>
        : getoond.map(g => (
          <IonItem key={g.id} button detail routerLink={g.naar}>
            <IonLabel className="ion-text-wrap"><h3>{g.titel}</h3>{g.sub && <p>{g.sub}</p>}</IonLabel>
            <IonNote slot="end">{dag(g.wanneer)}</IonNote>
          </IonItem>
        ))}
      {lijst.length > 5 && (
        <IonItem lines="none" button detail={false} onClick={() => setAlles(a => !a)}>
          <IonLabel className="r360-small">{alles ? 'Minder tonen' : `Alles tonen (${lijst.length})`}</IonLabel>
        </IonItem>
      )}
    </IonList>
  </>;
}

/** Opdrachtbonnen die klanten bij dit pand meestuurden (kantoor). Alleen als er iets is. */
export function GebouwDocumenten({ aanvragen }: { aanvragen: Aanvraag[] }) {
  const [f, setF] = useState<string | null>(null);
  const bestanden = aanvragen.flatMap(a => (a.order_files ?? []).map(b => ({ ...b, a })));
  if (!bestanden.length) return null;
  async function open(pad: string) {
    // Eerst een leeg venster openen (anders blokkeert Safari het), dan de tijdelijke link erin zetten.
    const w = window.open('', '_blank');
    try { const url = await opdrachtbonLink(pad); if (w) w.location.href = url; else window.location.href = url; }
    catch (x) { w?.close(); setF((x as Error).message); }
  }
  return <>
    <div className="r360-section">Documenten</div>
    <IonList inset data-testid="documenten">
      {bestanden.map(b => (
        <IonItem key={b.pad} button detail onClick={() => open(b.pad)}>
          <IonLabel className="ion-text-wrap"><h3>{b.naam}</h3><p>{aanvraagTitel(b.a)} · {dag(b.a.received_at)}</p></IonLabel>
        </IonItem>
      ))}
      {f && <IonItem lines="none"><IonText color="danger" className="r360-small">{f}</IonText></IonItem>}
    </IonList>
  </>;
}
