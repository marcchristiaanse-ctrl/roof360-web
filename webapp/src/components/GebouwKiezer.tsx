// "Koppel aan gebouw" (gebouw centraal, Marc 5-12): overal dezelfde manier om iets aan een pand te hangen.
// Zoek op adres, postcode of Roof360-code in je eigen gebouwen. Staat het pand er niet in, dan zoek je het in de
// BAG (PDOK, gratis) en zet Roof360 het gebouw meteen bij je bedrijf.
import { IonButton, IonItem, IonLabel, IonList, IonNote, IonSearchbar, IonSpinner, IonText } from '@ionic/react';
import { useEffect, useMemo, useState } from 'react';
import { haalGebouwen, gebouwTitel, type GebouwLink } from '../gegevens';
import { metCache } from '../offline';
import { volledigAdres, zoekAdressen, type BagAdres } from '../bag';
import { pandVoorAanvraag } from '../aanvraagPand';
import { gebouwVoorstel } from '../klantpagina';

export function GebouwKiezer({ t, uitleg, tekst = '', niet, onKies, onAnnuleer }: {
  t: string;
  uitleg: string;                      // wat er gebeurt als je kiest
  tekst?: string;                      // tekst van de mail/aanvraag: daaruit komt een voorstel
  niet?: string | null;                // het huidige gebouw (niet nog eens aanbieden)
  onKies: (gebouwId: string, titel: string) => Promise<void>;
  onAnnuleer: () => void;
}) {
  const [gebouwen, setGebouwen] = useState<GebouwLink[] | null>(null);
  const [zoek, setZoek] = useState('');
  const [bag, setBag] = useState<BagAdres[] | null>(null);
  const [bezig, setBezig] = useState<string | null>(null);
  const [f, setF] = useState<string | null>(null);
  useEffect(() => {
    metCache(`gebouwen:${t}`, () => haalGebouwen(t)).then(setGebouwen).catch(x => { setGebouwen([]); setF((x as Error).message); });
  }, [t]);
  useEffect(() => { setBag(null); }, [zoek]);

  const metGebouw = (gebouwen ?? []).filter(g => g.building && g.building.id !== niet);
  const voorstel = useMemo(() => {
    if (!tekst) return null;
    const g = gebouwVoorstel(tekst, metGebouw.map(l => ({ ...l.building!, link: l })));
    return g ? g.link : null;
  }, [tekst, gebouwen]);
  const treffers = useMemo(() => {
    const w = zoek.trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (!w.length) return [];
    return metGebouw.filter(l => {
      const b = l.building!;
      const hooi = [gebouwTitel(l), b.postal_code, (b.postal_code ?? '').replace(/\s/g, ''), b.roof360_building_id, b.city, b.name].join(' ').toLowerCase();
      return w.every(x => hooi.includes(x));
    }).slice(0, 8);
  }, [zoek, gebouwen]);

  async function kies(id: string, titel: string) {
    setBezig(id); setF(null);
    try { await onKies(id, titel); }
    catch (x) { setF((x as Error).message); }
    finally { setBezig(null); }
  }
  async function zoekBag() {
    setBezig('bag'); setF(null);
    try { setBag(await zoekAdressen(zoek.trim())); }
    catch (x) { setF((x as Error).message); setBag([]); }
    finally { setBezig(null); }
  }
  async function kiesBag(a: BagAdres) {
    const titel = volledigAdres(a);
    setBezig(titel); setF(null);
    try { await onKies(await pandVoorAanvraag(t, { adres: titel }), titel); }
    catch (x) { setF((x as Error).message); }
    finally { setBezig(null); }
  }

  const rij = (l: GebouwLink, extra?: string) => (
    <IonItem key={l.building!.id} button detail={false} disabled={!!bezig} onClick={() => kies(l.building!.id, gebouwTitel(l))}>
      <IonLabel className="ion-text-wrap"><h3>{gebouwTitel(l)}</h3><p>{[l.building!.postal_code, l.building!.city].filter(Boolean).join(' ')}</p></IonLabel>
      {bezig === l.building!.id ? <IonSpinner slot="end" name="dots" /> : extra ? <IonNote slot="end" color="primary">{extra}</IonNote> : null}
    </IonItem>
  );

  return (
    <IonList inset className="r360-gebouwkiezer" data-testid="gebouw-kiezer">
      <IonItem lines="none"><IonLabel className="ion-text-wrap"><strong>Koppel aan gebouw</strong><p>{uitleg}</p></IonLabel></IonItem>
      {voorstel && !zoek && <>
        <IonItem lines="none"><IonLabel className="r360-small">Voorstel uit de tekst:</IonLabel></IonItem>
        {rij(voorstel, 'Ja, koppelen')}
      </>}
      <IonSearchbar placeholder="Zoek adres, postcode of code" value={zoek} debounce={150}
        onIonInput={e => setZoek(String(e.detail.value ?? ''))} data-testid="gebouw-kiezer-zoek" />
      {gebouwen === null ? <IonItem lines="none"><IonSpinner name="crescent" /></IonItem> : treffers.map(l => rij(l))}
      {zoek.trim().length >= 3 && bag === null && (
        <IonItem lines="none" button detail disabled={!!bezig} onClick={zoekBag}>
          <IonLabel className="ion-text-wrap r360-small">{treffers.length ? 'Toch een ander pand? ' : 'Niet bij je gebouwen. '}Zoek “{zoek.trim()}” in de BAG</IonLabel>
          {bezig === 'bag' && <IonSpinner slot="end" name="dots" />}
        </IonItem>
      )}
      {bag && bag.length === 0 && <IonItem lines="none"><IonLabel className="r360-small">Niets gevonden in de BAG. Probeer postcode en huisnummer.</IonLabel></IonItem>}
      {bag?.slice(0, 6).map(a => (
        <IonItem key={volledigAdres(a)} button detail={false} disabled={!!bezig} onClick={() => kiesBag(a)}>
          <IonLabel className="ion-text-wrap"><h3>{volledigAdres(a)}</h3><p>Nieuw pand, wordt toegevoegd</p></IonLabel>
          {bezig === volledigAdres(a) && <IonSpinner slot="end" name="dots" />}
        </IonItem>
      ))}
      {f && <IonItem lines="none"><IonText color="danger" className="r360-small ion-text-wrap">{f}</IonText></IonItem>}
      <IonItem lines="none"><IonButton fill="clear" size="small" onClick={onAnnuleer}>Annuleren</IonButton></IonItem>
    </IonList>
  );
}
