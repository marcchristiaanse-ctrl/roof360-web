// Startscherm als je NIET bent ingelogd: alleen de naam, één zin uitleg en inloggen.
// Geen tegels of onderdelen, want daar kun je zonder inloggen toch niets mee.
import { IonContent, IonPage } from '@ionic/react';
import { Link } from 'react-router-dom';
import { t } from '../taal';
import { Inloggen } from './Account';
import './Account.css';
import './Welkom.css';

export default function Welkom() {
  return (
    <IonPage>
      <IonContent fullscreen className="r360-home r360-welkom">
        <div className="r360-home__hero" aria-hidden />
        <main className="r360-welkom__body">
          <header className="r360-welkom__kop">
            <h1>Roof360</h1>
            <p className="r360-home__subtitle">{t('home.subtitle')}</p>
            <p className="r360-home__slogan">{t('home.slogan')}</p>
          </header>
          <section className="r360-welkom__kaart r360-form">
            <Inloggen />
          </section>
          <p className="r360-welkom__klant">
            Ben je klant of opdrachtgever? <Link to="/klant">Log hier in om je gebouwen te zien</Link>
          </p>
        </main>
      </IonContent>
    </IonPage>
  );
}
