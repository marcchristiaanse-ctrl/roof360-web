// "Handmatig toevoegen": een gebouw zonder BAG, bijvoorbeeld in het buitenland.
// Nagebouwd van BuildingFormView in de iOS-app. Het gebouw gaat meteen op de Roof360-server
// (create_building_and_link). Bestaat het adres daar al, dan tonen we die match om te koppelen.
import {
  IonBackButton, IonButton, IonButtons, IonContent, IonHeader, IonIcon, IonInput, IonItem, IonLabel, IonList,
  IonPage, IonSelect, IonSelectOption, IonSpinner, IonText, IonTitle, IonToolbar,
} from '@ionic/react';
import { linkOutline } from 'ionicons/icons';
import { useMemo, useState, type FormEvent } from 'react';
import { useHistory } from 'react-router-dom';
import { koppelAanServer, MAG_GEBOUWEN_TOEVOEGEN, ServerFout, zetOpServer, zoekOpServer, type ServerKandidaat } from '../gebouwServer';
import { nieuweId } from '../opslaan';
import { useBedrijf } from '../useBedrijf';
import { Melding, NietIngelogd } from './Gebouwen';
import './Account.css';
import './Gebouwen.css';

// Landen in Europa (Nederland eerst); de naam komt in het Nederlands uit de browser.
const LANDEN = ['NL', 'BE', 'DE', 'LU', 'FR', 'GB', 'IE', 'DK', 'NO', 'SE', 'FI', 'PL', 'CZ', 'AT', 'CH', 'IT', 'ES', 'PT', 'GR',
  'HU', 'SK', 'SI', 'HR', 'RO', 'BG', 'EE', 'LV', 'LT', 'MT', 'CY', 'IS', 'LI', 'MC', 'TR'];

export default function NieuwGebouw() {
  const history = useHistory();
  const { sessie, laden, fout: bedrijfFout, bedrijf } = useBedrijf();
  const [naam, setNaam] = useState('');
  const [complex, setComplex] = useState('');
  const [land, setLand] = useState('NL');
  const [straat, setStraat] = useState('');
  const [huisnummer, setHuisnummer] = useState('');
  const [toevoeging, setToevoeging] = useState('');
  const [postcode, setPostcode] = useState('');
  const [plaats, setPlaats] = useState('');
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState<string | null>(null);
  const [match, setMatch] = useState<ServerKandidaat[] | null>(null);
  // Zelfde id's bij opnieuw proberen, zodat er nooit twee gebouwen ontstaan.
  const [ids, setIds] = useState<{ mutatie: string; gebouw: string; aangemaakt: string } | null>(null);

  const landNamen = useMemo(() => {
    let namen: Intl.DisplayNames | null = null;
    try { namen = new Intl.DisplayNames(['nl'], { type: 'region' }); } catch { /* oude browser */ }
    return LANDEN.map(c => ({ code: c, naam: namen?.of(c) ?? c }));
  }, []);

  const t = (s: string) => s.trim();
  const kanOpslaan = !!(t(straat) || t(naam) || t(complex)) && !bezig;
  const magToevoegen = !!bedrijf && MAG_GEBOUWEN_TOEVOEGEN.includes(bedrijf.role);

  function wijzig(zet: (v: string) => void) {
    return (e: CustomEvent) => { zet(String(e.detail.value ?? '')); setMatch(null); setFout(null); setIds(null); };
  }

  async function opslaan(e: FormEvent) {
    e.preventDefault();
    if (!bedrijf || !kanOpslaan) return;
    if (!t(postcode) || !t(huisnummer)) {
      setFout('Vul ook postcode en huisnummer in. Die zijn nodig om het gebouw op de Roof360-server te zetten.');
      return;
    }
    setFout(null); setBezig(true);
    const nu = ids ?? { mutatie: nieuweId(), gebouw: nieuweId(), aangemaakt: new Date().toISOString() };
    setIds(nu);
    const straatRegel = [t(straat), t(huisnummer), t(toevoeging)].filter(Boolean).join(' ');
    const adres = [straatRegel, [t(postcode), t(plaats)].filter(Boolean).join(' ')].filter(Boolean).join(', ');
    try {
      const r = await zetOpServer(bedrijf.tenant_id, nu.mutatie, nu.gebouw, {
        name: naam, complex_name: complex, country_code: land, street: straat, house_number: huisnummer,
        house_number_addition: toevoeging, postal_code: postcode, city: plaats, formatted_address: adres,
      }, {}, t(naam) || adres, nu.aangemaakt);
      history.replace(`/gebouwen/${r.id}`);
    } catch (err) {
      const f = err instanceof ServerFout ? err : null;
      if (f?.code === 'R3001') {
        // Bestaat al: laat de match zien, zoals "Mogelijke bestaande match" in de iOS-app.
        setIds(null);
        try {
          setMatch(await zoekOpServer(bedrijf.tenant_id, { land, postcode, huisnummer, toevoeging }));
        } catch (e2) { setFout((e2 as Error).message); }
      } else if (f?.code && ['R3002', '22023', '42501'].includes(f.code)) {
        setIds(null); setFout(f.message);
      } else {
        setFout(`${(err as Error).message} Tik nog eens op "Gebouw opslaan"; er komt dan geen tweede gebouw.`);
      }
    } finally { setBezig(false); }
  }

  async function koppel(k: ServerKandidaat) {
    if (!bedrijf) return;
    setBezig(true); setFout(null);
    try {
      if (!k.is_linked) await koppelAanServer(bedrijf.tenant_id, nieuweId(), k.building_id, t(naam) || null);
      history.replace(`/gebouwen/${k.building_id}`);
    } catch (err) { setFout((err as Error).message); } finally { setBezig(false); }
  }

  return (
    <IonPage>
      <IonHeader translucent>
        <IonToolbar>
          <IonButtons slot="start"><IonBackButton defaultHref="/gebouwen" text="Gebouwen" /></IonButtons>
          <IonTitle>Nieuw gebouw</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent fullscreen className="r360-form">
        <div className="r360-form__body">
          {laden ? <div className="r360-midden"><IonSpinner name="crescent" /></div>
            : !sessie ? <NietIngelogd />
            : bedrijfFout ? <Melding tekst={bedrijfFout} />
            : !bedrijf ? <Melding tekst="Je bent nog geen actief lid van een bedrijf." />
            : (
              <form onSubmit={opslaan}>
                <div className="r360-section">Gebouw</div>
                <IonList inset>
                  <IonItem><IonInput label="Naam" labelPlacement="stacked" value={naam} onIonInput={wijzig(setNaam)} /></IonItem>
                  <IonItem><IonInput label="Complexnaam" labelPlacement="stacked" value={complex} onIonInput={wijzig(setComplex)} /></IonItem>
                </IonList>

                <div className="r360-section">Adres</div>
                <IonList inset>
                  <IonItem>
                    <IonSelect label="Land" interface="action-sheet" value={land}
                      onIonChange={e => { setLand(String(e.detail.value)); setMatch(null); setIds(null); }}>
                      {landNamen.map(l => <IonSelectOption key={l.code} value={l.code}>{l.naam}</IonSelectOption>)}
                    </IonSelect>
                  </IonItem>
                  <IonItem><IonInput label="Straat" labelPlacement="stacked" value={straat} autocomplete="address-line1" onIonInput={wijzig(setStraat)} /></IonItem>
                  <IonItem><IonInput label="Huisnummer" labelPlacement="stacked" value={huisnummer} onIonInput={wijzig(setHuisnummer)} /></IonItem>
                  <IonItem><IonInput label="Huisnummertoevoeging" labelPlacement="stacked" value={toevoeging} onIonInput={wijzig(setToevoeging)} /></IonItem>
                  <IonItem><IonInput label="Postcode" labelPlacement="stacked" value={postcode} autocapitalize="characters" autocomplete="postal-code" onIonInput={wijzig(setPostcode)} /></IonItem>
                  <IonItem><IonInput label="Plaats" labelPlacement="stacked" value={plaats} autocomplete="address-level2" onIonInput={wijzig(setPlaats)} /></IonItem>
                </IonList>

                {match && match.length > 0 && (
                  <>
                    <div className="r360-section">Mogelijke bestaande match</div>
                    <IonList inset>
                      {match.map(k => (
                        <IonItem key={k.building_id}>
                          <IonLabel className="ion-text-wrap">
                            <h2 className="r360-row-title">{k.formatted_address ?? k.roof360_building_id}</h2>
                            <p>{k.roof360_building_id} · {k.is_linked ? 'al gekoppeld aan je bedrijf' : 'nog niet gekoppeld'}</p>
                            <IonButton size="small" fill="outline" disabled={bezig} onClick={() => koppel(k)}>
                              <IonIcon slot="start" icon={linkOutline} />{k.is_linked ? 'Gebouw openen' : 'Koppel aan dit gebouw'}
                            </IonButton>
                          </IonLabel>
                        </IonItem>
                      ))}
                      <IonItem><IonText className="r360-small">
                        Dit adres lijkt al als gebouw te bestaan. Controleer de bestaande match voordat je een nieuw gebouw aanmaakt.
                      </IonText></IonItem>
                    </IonList>
                  </>
                )}
                {match && match.length === 0 && (
                  <Melding tekst="Er staat al een gebouw met dit adres op de server, maar het is niet terug te vinden. Controleer het adres." />
                )}

                {fout && <IonList inset><IonItem><IonText color="danger" className="r360-small">{fout}</IonText></IonItem></IonList>}
                {!magToevoegen && <p className="r360-uitleg">Je rol in dit bedrijf mag geen gebouwen toevoegen. Vraag je beheerder om de rol opnemer of planner.</p>}
                <div className="r360-form__actions">
                  <IonButton type="submit" expand="block" disabled={!kanOpslaan || !magToevoegen || !!(match && match.length)}>
                    {bezig ? <IonSpinner name="crescent" /> : 'Gebouw opslaan'}
                  </IonButton>
                </div>
                <p className="r360-uitleg">Voor Nederlandse adressen is "Zoeken via BAG" beter: dan komt het BAG-pand mee.</p>
              </form>
            )}
        </div>
      </IonContent>
    </IonPage>
  );
}
