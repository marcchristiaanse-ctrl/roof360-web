import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { pushBijwerken } from './pushmeldingen';
import { startOffline } from './offline';

import '@ionic/react/css/core.css';
import '@ionic/react/css/normalize.css';
import '@ionic/react/css/structure.css';
import '@ionic/react/css/typography.css';
import '@ionic/react/css/padding.css';
import './theme/roof360.css';

// Geopend vanaf het beginscherm van de telefoon: altijd op de startpagina van Roof360 beginnen.
// (iPhone opent anders de pagina waar je de vorige keer was.) Niet als je via een pushmelding
// binnenkomt (die opent de werkbon) en niet op een klantpagina.
try {
  const app = window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
  const basis = import.meta.env.BASE_URL.replace(/\/$/, '');
  const pad = location.pathname.replace(/\/$/, '');
  const viaMelding = new URLSearchParams(location.search).has('van');
  if (app && !sessionStorage.getItem('roof360:gestart') && !viaMelding && !/\/klant(\/|$)/.test(pad) && pad !== basis)
    history.replaceState(null, '', basis + '/');
  sessionStorage.setItem('roof360:gestart', '1');
} catch { /* privé-venster: gewoon doorgaan */ }

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);

startOffline();

// Staan meldingen aan op dit apparaat? Dan opnieuw aanmelden voor wie nu ingelogd is.
setTimeout(() => { pushBijwerken(); }, 3000);
