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

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);

startOffline();

// Staan meldingen aan op dit apparaat? Dan opnieuw aanmelden voor wie nu ingelogd is.
setTimeout(() => { pushBijwerken(); }, 3000);
