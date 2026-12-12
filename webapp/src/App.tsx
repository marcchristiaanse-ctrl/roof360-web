import type React from 'react';
// Startpunt van de app: welke schermen er zijn en hoe je ertussen navigeert.
import { IonApp, IonRouterOutlet, setupIonicReact } from '@ionic/react';
import { IonReactMemoryRouter, IonReactRouter } from '@ionic/react-router';
import { createMemoryHistory } from 'history';
import { Route } from 'react-router-dom';
import Home from './pages/Home';
import Binnenkort from './pages/Binnenkort';
import OverRoof360 from './pages/OverRoof360';
import Account from './pages/Account';
import Gebouwen from './pages/Gebouwen';
import GebouwenImporteren from './pages/GebouwenImporteren';
import Gebouw from './pages/Gebouw';
import TekeningBewerken from './pages/TekeningBewerken';
import BagZoeken from './pages/BagZoeken';
import NieuwGebouw from './pages/NieuwGebouw';
import Projecten from './pages/Projecten';
import NieuwProject from './pages/NieuwProject';
import ProjectScherm from './pages/ProjectScherm';
import DakvlakScherm from './pages/DakvlakScherm';
import OpnameOverzicht from './pages/OpnameOverzicht';
import OnderdeelScherm from './pages/OnderdeelScherm';
import DetailScherm from './pages/DetailScherm';
import OnderdeelInfo from './pages/OnderdeelInfo';
import Werkbonnen from './pages/Werkbonnen';
import Agenda from './pages/Agenda';
import WerkbonNieuw from './pages/WerkbonNieuw';
import WerkbonScherm from './pages/WerkbonScherm';
import Materiaallijsten from './pages/Materiaallijsten';
import Tarieven from './pages/Tarieven';
import Medewerkers from './pages/Medewerkers';
import Klantpagina from './pages/Klantpagina';
import KlantPortaal from './pages/KlantPortaal';
import Opdrachtgevers, { OpdrachtgeverScherm } from './pages/Opdrachtgevers';
import MeldingenGebruikers, { MeldKnop } from './pages/Melden';
import { t } from './taal';
import { Schil } from './components/Zijbalk';

// Altijd iPhone-stijl, ook op Android en Windows, zodat het overal hetzelfde voelt.
setupIonicReact({ mode: 'ios' });

const schermen = [
  { pad: '/snelle-fotos', titel: t('home.tile.quickPhotos.title') },
];

// Voorbeeldversie (npm run voorbeeld): werkt los van een webadres, voor een snelle preview.
const isVoorbeeld = import.meta.env.MODE === 'voorbeeld';
const voorbeeldHistory = createMemoryHistory();
function Router({ children }: { children: React.ReactNode }) {
  return isVoorbeeld
    ? <IonReactMemoryRouter history={voorbeeldHistory}>{children}</IonReactMemoryRouter>
    : <IonReactRouter basename="/roof360-web/nieuw">{children}</IonReactRouter>;
}

export default function App() {
  return (
    <IonApp>
      <Router>
        <Schil>
        <IonRouterOutlet id="r360-main">
          <Route exact path="/" component={Home} />
          <Route exact path="/account" component={Account} />
          <Route exact path="/over-roof360" component={OverRoof360} />
          <Route exact path="/onderdelen/:code" component={OnderdeelInfo} />
          <Route exact path="/agenda" component={Agenda} />
          <Route exact path="/werkbonnen" component={Werkbonnen} />
          <Route exact path="/werkbonnen/nieuw" component={WerkbonNieuw} />
          <Route exact path="/werkbonnen/:id([0-9a-fA-F-]{36})" component={WerkbonScherm} />
          <Route exact path="/materiaallijsten" component={Materiaallijsten} />
          <Route exact path="/tarieven" component={Tarieven} />
          <Route exact path="/medewerkers" component={Medewerkers} />
          <Route exact path="/klant" component={KlantPortaal} />
          <Route exact path="/klant/mijn/:code" component={Klantpagina} />
          <Route exact path="/klant/:code" component={Klantpagina} />
          <Route exact path="/opdrachtgevers" component={Opdrachtgevers} />
          <Route exact path="/opdrachtgevers/:id" component={OpdrachtgeverScherm} />
          <Route exact path="/meldingen-gebruikers" component={MeldingenGebruikers} />
          <Route exact path="/gebouwen" component={Gebouwen} />
          <Route exact path="/gebouwen-inlezen" component={GebouwenImporteren} />
          <Route exact path="/gebouwen/:id" component={Gebouw} />
          <Route exact path="/gebouwen/:id/aanpassen" component={TekeningBewerken} />
          <Route exact path="/gebouw-toevoegen/bag" component={BagZoeken} />
          <Route exact path="/gebouw-toevoegen/handmatig" component={NieuwGebouw} />
          <Route exact path="/projecten" component={Projecten} />
          <Route exact path="/nieuw-project" component={NieuwProject} />
          <Route exact path="/projecten/:id" component={ProjectScherm} />
          <Route exact path="/projecten/:projectId/dakvlakken/:id" component={DakvlakScherm} />
          <Route exact path="/projecten/:projectId/dakvlakken/:id/opname" component={OpnameOverzicht} />
          <Route exact path="/projecten/:projectId/dakvlakken/:id/opname/:onderdeelId" component={OnderdeelScherm} />
          <Route exact path="/projecten/:projectId/dakvlakken/:id/opname/:onderdeelId/:detailId" component={DetailScherm} />
          {schermen.map(s => (
            <Route key={s.pad} exact path={s.pad} render={() => <Binnenkort titel={s.titel} />} />
          ))}
        </IonRouterOutlet>
        </Schil>
        <MeldKnop />
      </Router>
    </IonApp>
  );
}
