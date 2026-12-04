// Startscherm van Roof360. Bovenaan kies je het onderdeel (Opname, Service, ...),
// daaronder staan de tegels van dat onderdeel en de algemene tegels.
// De opmaak is nagebouwd van HomeView.swift in de iOS-app.
import { IonContent, IonPage } from '@ionic/react';
import { useHistory } from 'react-router-dom';
import { useEffect, useState, type MouseEvent, type ReactNode } from 'react';
import { HomeTile } from '../components/HomeTile';
import { HomeCard } from '../components/HomeCard';
import {
  IconBuilding, IconBuildings, IconCalculator, IconCalendarClock, IconCamera, IconClipboardCheck,
  IconFolder, IconLock, IconPersonCircle, IconPlusSquare, IconResume, IconRuler, IconWrench,
} from '../components/icons';
import { locale, t } from '../taal';
import {
  abonnementVan, bewaarOnderdeel, laatsteOnderdeel, onderdelen, statusVoorBedrijf, useAbonnementen,
  type OnderdeelCode,
} from '../onderdelen';
import './Home.css';

// Voorbeeld zolang er nog geen inlog en gegevens zijn. Later komt dit uit Supabase.
const laatsteWerk = { titel: 'Voorbeeldstraat 1 · DV-01', regel: t('home.resume.exampleLine') };
const agendaVandaag = t('home.agenda.empty');

export const onderdeelIcoon: Record<OnderdeelCode, ReactNode> = {
  measure: <IconRuler />, service: <IconWrench />, maintenance: <IconClipboardCheck />, quote: <IconCalculator />,
};

const opnameTegels = [
  { title: t('home.tile.newProject.title'), subtitle: t('home.tile.newProject.subtitle'), icon: <IconPlusSquare />, href: '/nieuw-project' },
  { title: t('home.tile.projects.title'), subtitle: t('home.tile.projects.subtitle'), icon: <IconFolder />, href: '/projecten' },
  { title: t('home.tile.buildings.title'), subtitle: t('home.tile.buildings.subtitle'), icon: <IconBuilding />, href: '/gebouwen' },
  { title: t('home.tile.quickPhotos.title'), subtitle: t('home.tile.quickPhotos.subtitle'), icon: <IconCamera />, href: '/snelle-fotos' },
];

const serviceTegels = [
  { title: t('home.tile.newWorkOrder.title'), subtitle: t('home.tile.newWorkOrder.subtitle'), icon: <IconPlusSquare />, href: '/werkbonnen/nieuw' },
  { title: t('home.tile.workOrders.title'), subtitle: t('home.tile.workOrders.subtitle'), icon: <IconWrench />, href: '/werkbonnen' },
  { title: t('home.tile.materials.title'), subtitle: t('home.tile.materials.subtitle'), icon: <IconFolder />, href: '/materiaallijsten' },
  { title: t('home.tile.rates.title'), subtitle: t('home.tile.rates.subtitle'), icon: <IconCalculator />, href: '/tarieven' },
];

const algemeneTegels = [
  { title: t('home.tile.clients.title'), subtitle: t('home.tile.clients.subtitle'), icon: <IconBuildings />, href: '/opdrachtgevers' },
  { title: t('home.tile.team.title'), subtitle: t('home.tile.team.subtitle'), icon: <IconPersonCircle />, href: '/medewerkers' },
  { title: t('home.tile.account.title'), subtitle: t('home.tile.account.subtitle'), icon: <IconPersonCircle />, href: '/account' },
];

const datum = (iso: string) =>
  new Date(iso).toLocaleDateString(locale(), { day: 'numeric', month: 'short' });

export default function Home() {
  const history = useHistory();
  const abon = useAbonnementen();
  const [gekozen, setGekozen] = useState<OnderdeelCode>(() => laatsteOnderdeel(abon));
  // Staat het gekozen onderdeel niet (meer) aan voor dit bedrijf, kies dan een dat wel aan staat.
  useEffect(() => {
    if (statusVoorBedrijf(gekozen, abon) !== 'aan') setGekozen(laatsteOnderdeel(abon));
  }, [abon]);

  // Klikken op een tegel of kaart: binnen de app naar het volgende scherm.
  const open = (e: MouseEvent) => {
    const link = (e.target as HTMLElement).closest('a[data-router-link]');
    if (!link) return;
    e.preventDefault();
    history.push(link.getAttribute('href')!);
  };

  const kies = (code: OnderdeelCode) => {
    if (statusVoorBedrijf(code, abon) !== 'aan') { history.push(`/onderdelen/${code}`); return; }
    setGekozen(code);
    bewaarOnderdeel(code);
  };

  return (
    <IonPage>
      <IonContent fullscreen className="r360-home">
        <div className="r360-home__hero" aria-hidden />
        <main className="r360-home__body" onClick={open}>
          <header className="r360-home__header">
            <h1>Roof360</h1>
            <p className="r360-home__subtitle">{t('home.subtitle')}</p>
            <p className="r360-home__slogan">{t('home.slogan')}</p>
          </header>

          <section aria-label={t('home.modules.title')}>
            <div className="r360-home__section">{t('home.modules.title')}</div>
            <div className="r360-modules" role="tablist">
              {onderdelen.map(o => {
                const status = statusVoorBedrijf(o.code, abon);
                const proef = abonnementVan(o.code, abon);
                const aan = status === 'aan';
                const actief = aan && o.code === gekozen;
                return (
                  <button key={o.code} type="button" role="tab" aria-selected={actief}
                    className={`r360-module${actief ? ' is-actief' : ''}${aan ? '' : ' is-uit'}`}
                    onClick={() => kies(o.code)}>
                    <span className="r360-module__icon">{onderdeelIcoon[o.code]}</span>
                    <span className="r360-module__text">
                      <span className="r360-module__name">{t(o.naam)}</span>
                      <span className="r360-module__status">
                        {aan
                          ? (proef?.status === 'trial' && proef.tot ? `${t('module.status.trial')} ${datum(proef.tot)}` : t(o.kort))
                          : <><IconLock /> {t(status === 'binnenkort' ? 'module.status.soon' : 'module.status.off')}</>}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {gekozen === 'measure' && <>
            <HomeCard icon={<IconResume />} caption={t('home.resume.caption')}
              title={laatsteWerk.titel} lines={[laatsteWerk.regel]} href="/projecten" />
            <HomeCard icon={<IconCalendarClock />} title={t('home.agenda.title')} lines={[agendaVandaag]} href="/agenda" />
            <nav className="r360-home__grid" aria-label={t('module.measure.name')}>
              {opnameTegels.map(x => <HomeTile key={x.href} {...x} />)}
            </nav>
          </>}

          {gekozen === 'service' &&
            <nav className="r360-home__grid" aria-label={t('module.service.name')}>
              {serviceTegels.map(x => <HomeTile key={x.href} {...x} />)}
            </nav>}

          <section aria-label={t('home.general.title')}>
            <div className="r360-home__section">{t('home.general.title')}</div>
            <nav className="r360-home__grid">
              {algemeneTegels.map(x => <HomeTile key={x.href} {...x} />)}
            </nav>
          </section>
        </main>
      </IonContent>
    </IonPage>
  );
}
