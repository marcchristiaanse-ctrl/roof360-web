// Startscherm als je NIET bent ingelogd: een uitnodigende voorpagina in de donkerblauwe
// stijl van de app, met rechts (computer) of onder (telefoon) het inlogvak.
// Geen tegels of onderdelen, want daar kun je zonder inloggen toch niets mee.
import { IonContent, IonPage } from '@ionic/react';
import { useEffect } from 'react';
import { Link, useHistory } from 'react-router-dom';
import { supabase } from '../supabase';
import { overHeeftNieuws } from './OverRoof360';
import { IconBuilding, IconPersonCircle, IconRuler, IconWrench } from '../components/icons';
import { Inloggen } from './Account';
import './Account.css';
import './Welkom.css';

const punten = [
  { icoon: <IconBuilding />, titel: 'Elk gebouw centraal', tekst: 'Tekening, historie, werkbonnen en opdrachtgever op één plek.' },
  { icoon: <IconRuler />, titel: 'Daken inmeten', tekst: 'In een paar klikken een tekening van het dak, met daknummers en m².' },
  { icoon: <IconWrench />, titel: 'Service en lekkages', tekst: 'Van melding tot werkbon, foto’s en factuur.' },
  { icoon: <IconPersonCircle />, titel: 'Inlog voor opdrachtgevers', tekst: 'Je opdrachtgever ziet zelf hoe de werkbonnen worden afgehandeld.' },
];

export default function Welkom() {
  const history = useHistory();
  // Net ingelogd: naar "Wat kan Roof360" als daar iets staat dat je nog niet zag (eerste keer of iets nieuws), anders naar Start (ook als je via Account inlogde).
  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((gebeurtenis, sessie) => {
      if (gebeurtenis !== 'SIGNED_IN' || !sessie) return;
      history.replace(overHeeftNieuws(sessie.user.id) ? '/over-roof360' : '/');
    });
    return () => data.subscription.unsubscribe();
  }, []);
  return (
    <IonPage>
      <IonContent fullscreen className="r360-wk">
        <div className="r360-wk__achter" aria-hidden />
        <div className="r360-wk__gloed" aria-hidden />
        <main className="r360-wk__body">
          <section className="r360-wk__verhaal">
            <div className="r360-wk__merk">Roof360</div>
            <h1>Al uw platte daken.<br /><span>Eén overzicht.</span></h1>
            <p className="r360-wk__intro">
              De beheertool voor platdakdekkers: opnemen, service en onderhoud, van eerste meting tot werkbon en factuur. Met een eigen inlog voor je opdrachtgevers.
            </p>
          </section>

          <section className="r360-wk__kaart r360-form" aria-label="Inloggen">
            <h2>Welkom terug</h2>
            <p className="r360-wk__kaartuitleg">Log in om verder te gaan met je daken.</p>
            <Inloggen />
            <p className="r360-wk__klant">
              Klant of opdrachtgever? <Link to="/klant">Bekijk hier je gebouwen</Link>
            </p>
          </section>

          <section className="r360-wk__meer" aria-label="Wat Roof360 doet">
            <ul className="r360-wk__punten">
              {punten.map(p => (
                <li key={p.titel}>
                  <span className="r360-wk__icoon">{p.icoon}</span>
                  <span><strong>{p.titel}</strong><small>{p.tekst}</small></span>
                </li>
              ))}
            </ul>
            <p className="r360-wk__slogan">SNEL · NAUWKEURIG · PROFESSIONEEL</p>
            <Link className="r360-wk__meerlink" to="/over-roof360">Bekijk alles wat Roof360 kan <span aria-hidden>→</span></Link>
          </section>
        </main>
      </IonContent>
    </IonPage>
  );
}
