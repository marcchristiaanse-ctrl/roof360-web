// Zijbalk voor de computerversie (scherm vanaf 900 px breed).
// Op de telefoon zie je deze niet: daar blijft het startscherm met tegels zoals het was.
// Alle onderdelen staan hier onder elkaar, met tellertjes voor wat op je wacht.
import { IonContent, IonMenu, IonSplitPane } from '@ionic/react';
import type { ReactNode } from 'react';
import { useHistory, useLocation } from 'react-router-dom';
import { useBedrijf } from '../useBedrijf';
import { abonnementVan, onderdelen, statusVoorBedrijf, useAbonnementen, type OnderdeelCode } from '../onderdelen';
import { BEHEER, KANTOOR, OPNAME, mag, onderdeelRollen } from '../rollen';
import { useNaam } from '../pages/Home';
import { rolNamen, type Rol } from '../medewerkers';
import { useWerkOverzicht } from '../werkOverzicht';
import { locale, t } from '../taal';
import './Zijbalk.css';
import '../theme/computer.css';

import { BREED } from '../useBreed';
import { useAgendaAan } from '../useAgendaAan';

// Lijn-iconen voor de zijbalk (rustiger dan de gevulde tegel-iconen).
const lijnen: Record<string, ReactNode> = {
  start: <path d="M3 11l9-8 9 8v10h-6v-6H9v6H3z" />,
  gebouwen: <path d="M5 21V3h10v18M15 9h4v12M8 7h2M8 11h2M8 15h2M3 21h18" />,
  opdrachtgevers: <path d="M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21c0-4 3-6 7-6s7 2 7 6M17 11a3 3 0 1 0 0-6M22 21c0-3-2-5-5-5" />,
  projecten: <path d="M3 6h7l2 2h9v12H3z" />,
  nieuw: <path d="M12 5v14M5 12h14" />,
  aanvragen: <path d="M3 13h5l2 3h4l2-3h5M5 5h14l2 8v6H3v-6z" />,
  werkbonnen: <path d="M14 6a4 4 0 0 0 5 5l-9 9-3-3 9-9a4 4 0 0 1-2-2z" />,
  agenda: <path d="M4 6h16v15H4zM4 10h16M8 3v5M16 3v5M8 14h3v3H8z" />,
  planning: <path d="M4 6h16v15H4zM4 10h16M8 3v5M16 3v5" />,
  factureren: <path d="M17 6a7 7 0 1 0 0 12M4 10h9M4 14h9" />,
  materiaal: <path d="M3 7l9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4M12 11v10" />,
  tarieven: <path d="M20 12l-8 8-9-9V3h8zM7.5 7.5h.01" />,
  medewerkers: <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM19 8v6M22 11h-6" />,
  meldingen: <path d="M6 16v-5a6 6 0 0 1 12 0v5l2 2H4zM10 21h4" />,
  onderhoud: <path d="M9 4h6v3H9zM6 5h3M15 5h3v16H6V5M9 14l2 2 4-4" />,
  calculatie: <path d="M6 3h12v18H6zM9 7h6M9 12h1M14 12h1M9 16h1M14 16h1" />,
  over: <path d="M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 16v-4M12 8h.01" />,
  slot: <path d="M6 11h12v10H6zM8 11V7a4 4 0 0 1 8 0v4" />,
};
const Lijn = ({ naam }: { naam: string }) => (
  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden>{lijnen[naam]}</svg>
);
const moduleIcoon: Record<OnderdeelCode, string> = { measure: 'projecten', service: 'werkbonnen', maintenance: 'onderhoud', quote: 'calculatie' };

const HOOFDSCHERMEN = ['/', '/gebouwen', '/opdrachtgevers', '/projecten', '/nieuw-project', '/werkbonnen', '/materiaallijsten',
  '/tarieven', '/medewerkers', '/meldingen-gebruikers', '/account'];

/** Om de schermen heen: op een breed scherm de zijbalk links, op de telefoon niets extra's. */
export function Schil({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const { sessie, bedrijf } = useBedrijf();
  // Klantpagina (zonder inloggen) en niet-ingelogd: geen zijbalk.
  const toon = !!sessie && !!bedrijf && !pathname.startsWith('/klant');
  // Hoofdscherm = bereikbaar via de zijbalk; daar is op de computer geen terugknop nodig.
  const hoofd = HOOFDSCHERMEN.includes(pathname) || pathname.startsWith('/onderdelen/');
  return (
    <IonSplitPane contentId="r360-main" when={BREED} disabled={!toon} className={`r360-schil${hoofd ? ' r360-schil--hoofd' : ''}`}>
      <IonMenu contentId="r360-main" menuId="zijbalk" swipeGesture={false} disabled={!toon} className="r360-zijbalk-menu">
        {toon && <Zijbalk />}
      </IonMenu>
      {children}
    </IonSplitPane>
  );
}

function Zijbalk() {
  const history = useHistory();
  const { pathname, search } = useLocation();
  const { sessie, bedrijf } = useBedrijf();
  const abon = useAbonnementen();
  const rol = bedrijf?.role;
  const naam = useNaam(sessie?.user.id);
  const aan = (code: OnderdeelCode) => statusVoorBedrijf(code, abon) === 'aan' && mag(onderdeelRollen[code], rol);
  const kantoor = mag(KANTOOR, rol);
  const agendaAan = useAgendaAan(bedrijf?.tenant_id);
  const w = useWerkOverzicht(bedrijf?.tenant_id, rol, sessie?.user.id, aan('service'));
  const filter = new URLSearchParams(search).get('filter') ?? (new URLSearchParams(search).has('aanvragen') ? 'aanvragen' : 'alle');

  const naar = (pad: string) => history.push(pad);
  const item = (sleutel: string, tekst: string, pad: string, actief: boolean, teller?: number, uit?: boolean) => (
    <button key={sleutel} type="button" className={`r360-zb__item${actief ? ' is-actief' : ''}${uit ? ' is-uit' : ''}`}
      aria-current={actief ? 'page' : undefined} onClick={() => naar(pad)}>
      <Lijn naam={sleutel} />
      <span className="r360-zb__tekst">{tekst}</span>
      {!!teller && <span className="r360-zb__teller">{teller}</span>}
      {uit && <span className="r360-zb__slot"><Lijn naam="slot" /></span>}
    </button>
  );
  const opWerkbonnen = pathname.startsWith('/werkbonnen') && pathname !== '/werkbonnen/nieuw';
  const proef = abonnementVan('service', abon);
  const proefTekst = proef?.status === 'trial' && proef.tot
    ? `${t('module.status.trial')} ${new Date(proef.tot).toLocaleDateString(locale(), { day: 'numeric', month: 'short' })}` : '';
  const nietAan = onderdelen.filter(o => !aan(o.code) && mag(BEHEER, rol));

  return (
    <IonContent className="r360-zb" scrollY>
      <div className="r360-zb__binnen">
        <button type="button" className="r360-zb__logo" title="Wat kan Roof360" onClick={() => naar('/over-roof360')}>
          <img src={`${import.meta.env.BASE_URL}icoon-180.png`} alt="" onError={e => { (e.target as HTMLImageElement).style.display = 'none'; }} />
          <span>Roof360</span>
        </button>

        <nav aria-label="Hoofdmenu">
          {item('start', 'Start', '/', pathname === '/')}
          {agendaAan && item('agenda', t('home.agenda.title'), '/agenda', pathname === '/agenda')}
          {mag(OPNAME, rol) && item('gebouwen', t('home.tile.buildings.title'), '/gebouwen', pathname.startsWith('/gebouw'))}
          {kantoor && item('opdrachtgevers', t('home.tile.clients.title'), '/opdrachtgevers', pathname.startsWith('/opdrachtgevers'))}

          {aan('measure') && <>
            <div className="r360-zb__groep">{t('module.measure.name')}</div>
            {item('projecten', t('home.tile.projects.title'), '/projecten', pathname.startsWith('/projecten'))}
            {item('nieuw', t('home.tile.newProject.title'), '/nieuw-project', pathname === '/nieuw-project')}
          </>}

          {aan('service') && <>
            <div className="r360-zb__groep">{t('module.service.name')}{proefTekst && <span>{proefTekst}</span>}</div>
            {kantoor && item('aanvragen', 'Aanvragen', '/werkbonnen?filter=aanvragen', opWerkbonnen && filter === 'aanvragen', w.nieuweAanvragen)}
            {item('werkbonnen', t('home.tile.workOrders.title'), '/werkbonnen?filter=alle', opWerkbonnen && (filter === 'alle' || filter === 'mij'), w.voorMij)}
            {item('planning', 'Planning', '/werkbonnen?filter=planning', opWerkbonnen && filter === 'planning')}
            {kantoor && item('factureren', 'Te factureren', '/werkbonnen?filter=factureren', opWerkbonnen && filter === 'factureren', w.teFactureren)}
            {mag(BEHEER, rol) && item('materiaal', t('home.tile.materials.title'), '/materiaallijsten', pathname === '/materiaallijsten')}
            {mag(BEHEER, rol) && item('tarieven', t('home.tile.rates.title'), '/tarieven', pathname === '/tarieven')}
          </>}

          {nietAan.length > 0 && <>
            <div className="r360-zb__groep">Meer onderdelen</div>
            {nietAan.map(o => item(moduleIcoon[o.code], t(o.naam), `/onderdelen/${o.code}`, pathname === `/onderdelen/${o.code}`, 0, true))}
          </>}
        </nav>

        <div className="r360-zb__ruimte" />

        <nav aria-label="Beheer">
          {mag(BEHEER, rol) && item('medewerkers', t('home.tile.team.title'), '/medewerkers', pathname === '/medewerkers')}
          {mag(BEHEER, rol) && item('meldingen', 'Meldingen', '/meldingen-gebruikers', pathname === '/meldingen-gebruikers')}
          {item('over', 'Wat kan Roof360', '/over-roof360', pathname === '/over-roof360')}
        </nav>
        <button type="button" className={`r360-zb__ik${pathname === '/account' ? ' is-actief' : ''}`} onClick={() => naar('/account')}>
          <span className="r360-zb__av">{(naam ?? sessie?.user.email ?? '?').slice(0, 1).toUpperCase()}</span>
          <span className="r360-zb__wie">
            <span>{naam ?? sessie?.user.email}</span>
            <small>{rolNamen[rol as Rol] ?? rol} · {bedrijf?.tenant_name}</small>
          </span>
        </button>
      </div>
    </IonContent>
  );
}
