// Pagina "Wat kan Roof360": wat er nu al in zit en waar we aan werken.
// Te openen via de voorpagina, het menu en Account. De eerste keer na inloggen kom je hier vanzelf.
import { IonContent, IonPage } from '@ionic/react';
import { useHistory } from 'react-router-dom';
import { useEffect, useState, type ReactNode } from 'react';
import {
  IconBuilding, IconBuildings, IconCalculator, IconCalendarClock, IconClipboardCheck,
  IconFolder, IconPersonCircle, IconRuler, IconWrench,
} from '../components/icons';
import { useSessie } from '../gegevens';
import './Welkom.css';
import './OverRoof360.css';

// Verhoog OVER_VERSIE als er iets nieuws op deze pagina komt, en geef dat blok versie: OVER_VERSIE.
// Wie de pagina sinds die versie nog niet zag, komt er na het inloggen vanzelf op, met 'Nieuw' bij wat er bij kwam.
export const OVER_VERSIE = 1;
type Blok = { icoon: ReactNode; titel: string; tekst: string; versie?: number };

const nu: Blok[] = [
  { icoon: <IconBuilding />, titel: 'Het gebouw centraal', tekst: 'Elk gebouw met tekening, historie, werkbonnen, documenten en opdrachtgevers op één plek. Gebouwen toevoegen via het adres of een hele lijst tegelijk inlezen.' },
  { icoon: <IconRuler />, titel: 'Dak automatisch tekenen', tekst: 'In een paar klikken een tekening van het dak, met daknummers en m². Aan te passen op de luchtfoto.' },
  { icoon: <IconWrench />, titel: 'Service en lekkages', tekst: 'Meldingen per mail of via de klantpagina. Werkbon met uren, materiaal, foto’s voor en na, handtekening van de klant en een nette PDF.' },
  { icoon: <IconCalendarClock />, titel: 'Planning en agenda', tekst: 'Werkbonnen toewijzen aan monteurs, de planning in je eigen agenda en een pushmelding op de telefoon.' },
  { icoon: <IconPersonCircle />, titel: 'Inlog voor opdrachtgevers', tekst: 'Je opdrachtgever logt zelf in en ziet hoe de werkbonnen worden afgehandeld, met foto’s, historie en lekplekken per gebouw. Een nieuwe lekkage meldt hij zelf.' },
  { icoon: <IconBuildings />, titel: 'Opdrachtgevers', tekst: 'Opdrachtgevers met vestigingen en contactpersonen. Klaar voor facturen: een lijst met alles wat nog gefactureerd moet worden.' },
];

const straks: Blok[] = [
  { icoon: <IconClipboardCheck />, titel: 'Opname van daken', tekst: 'Het hele dak opnemen: details, dakranden, dakconditie en een meetstaat als PDF. Inspreken mag ook.' },
  { icoon: <IconCalculator />, titel: 'Calculatie', tekst: 'Arbeid, materiaal en marge per onderdeel. Toeslagen zoals dakranden en lichtkoepels rekent Roof360 zelf.' },
  { icoon: <IconFolder />, titel: 'Offerte', tekst: 'Van opname en calculatie in één keer naar een nette offerte voor je klant.' },
  { icoon: <IconCalendarClock />, titel: 'Onderhoud', tekst: 'Onderhoudscontracten met vaste bezoeken per jaar, die zelf de werkbonnen klaarzetten.' },
  { icoon: <IconWrench />, titel: 'Factuur via SnelStart', tekst: 'Een afgeronde werkbon met één klik als factuur in je boekhouding.' },
];

export default function OverRoof360() {
  const history = useHistory();
  const sessie = useSessie();
  const verder = () => history.replace('/');
  // Wat je de vorige keer zag; daarna geldt deze versie als gezien.
  const [eerder, setEerder] = useState(0);
  useEffect(() => {
    if (sessie === undefined) return; // nog aan het laden
    setEerder(gezienVersie(sessie?.user.id));
    markeerGezien(sessie?.user.id);
  }, [sessie?.user.id, sessie === undefined]);
  const isNieuw = (b: Blok) => eerder > 0 && (b.versie ?? 1) > eerder;
  const knop = sessie ? 'Naar start' : 'Inloggen';
  return (
    <IonPage>
      <IonContent fullscreen className="r360-wk r360-ov">
        <div className="r360-wk__achter" aria-hidden />
        <div className="r360-wk__gloed" aria-hidden />
        <main className="r360-ov__body">
          <header className="r360-ov__kop">
            <div className="r360-wk__merk">Roof360</div>
            <h1>Eén plek voor al je<br /><span>platte daken.</span></h1>
            <p className="r360-wk__intro">
              Gemaakt voor dakdekkers van platte daken. Van eerste meting tot werkbon en factuur, met het gebouw centraal.
              En je opdrachtgevers loggen zelf in om te zien hoe hun werkbonnen worden afgehandeld.
            </p>
            <button type="button" className="r360-ov__knop" onClick={verder}>{knop} <span aria-hidden>→</span></button>
          </header>

          <section aria-label="Nu in Roof360">
            <div className="r360-ov__kopje"><span className="r360-ov__pil is-nu">Nu beschikbaar</span><h2>Dit doet Roof360 vandaag</h2></div>
            <div className="r360-ov__raster">
              {nu.map(b => (
                <article key={b.titel} className="r360-ov__kaart">
                  <span className="r360-wk__icoon">{b.icoon}</span>
                  <h3>{b.titel}{isNieuw(b) && <span className="r360-ov__nieuw">Nieuw</span>}</h3>
                  <p>{b.tekst}</p>
                </article>
              ))}
            </div>
          </section>

          <section aria-label="Waar we aan werken">
            <div className="r360-ov__kopje"><span className="r360-ov__pil">In ontwikkeling</span><h2>Waar we aan werken</h2></div>
            <ol className="r360-ov__lijn">
              {straks.map((b, i) => (
                <li key={b.titel}>
                  <span className="r360-ov__stap">{i + 1}</span>
                  <span className="r360-ov__lijnicoon">{b.icoon}</span>
                  <span><strong>{b.titel}{isNieuw(b) && <span className="r360-ov__nieuw">Nieuw</span>}</strong><small>{b.tekst}</small></span>
                </li>
              ))}
            </ol>
          </section>

          <footer className="r360-ov__voet">
            <p className="r360-wk__slogan">SNEL · NAUWKEURIG · PROFESSIONEEL</p>
            <button type="button" className="r360-ov__knop" onClick={verder}>{knop} <span aria-hidden>→</span></button>
          </footer>
        </main>
      </IonContent>
    </IonPage>
  );
}

// Welke versie van deze pagina heeft deze persoon gezien (in deze browser)? 0 = nog nooit.
const SLEUTEL = 'roof360.overGezien.';
function gezienVersie(userId?: string): number {
  try { return Number(localStorage.getItem(SLEUTEL + (userId ?? 'gast')) ?? 0) || 0; } catch { return OVER_VERSIE; }
}
function markeerGezien(userId?: string) {
  try { localStorage.setItem(SLEUTEL + (userId ?? 'gast'), String(OVER_VERSIE)); } catch { /* niet erg */ }
}
/** Na inloggen: is er iets op deze pagina dat je nog niet zag? (eerste keer, of er kwam iets nieuws bij) */
export function overHeeftNieuws(userId: string): boolean {
  return gezienVersie(userId) < OVER_VERSIE;
}
