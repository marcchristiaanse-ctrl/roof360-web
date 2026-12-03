// Startscherm van Roof360. Bovenaan kies je het onderdeel (Opname, Service, ...),
// daaronder staan de tegels van dat onderdeel en de algemene tegels.
// De opmaak is nagebouwd van HomeView.swift in de iOS-app.
import { IonContent, IonPage } from '@ionic/react';
import { useHistory } from 'react-router-dom';
import { useState, type MouseEvent, type ReactNode } from 'react';
import { HomeTile } from '../components/HomeTile';
import { HomeCard } from '../components/HomeCard';
import {
  IconBuilding, IconBuildings, IconCalculator, IconCalendarClock, IconCamera, IconClipboardCheck,
  IconFolder, IconLock, IconPersonCircle, IconPlusSquare, IconResume, IconRuler, IconWrench,
} from '../components/icons';
import { t } from '../taal';
import {
  bewaarOnderdeel, laatsteOnderdeel, onderdelen, statusVoorBedrijf, type OnderdeelCode,
} from '../onderdelen';
import { useBedrijf } from '../useBedrijf';
import { useServiceAan } from '../modules/service/gegevens';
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
  { title: t('home.tile.service.title'), subtitle: t('home.tile.service.subtitle'), icon: <IconCalendarClock />, href: '/calamiteiten' },
];

const algemeneTegels = [
  { title: t('home.tile.clients.title'), subtitle: t('home.tile.clients.subtitle'), icon: <IconBuildings />, href: '/opdrachtgevers' },
  { title: t('home.tile.account.title'), subtitle: t('home.tile.account.subtitle'), icon: <IconPersonCircle />, href: '/account' },
];

export default function Home() {
  const history = useHistory();
  const [gekozen, setGekozen] = useState<OnderdeelCode>(laatsteOnderdeel);

  // Service staat aan als de server dat voor dit bedrijf zegt (tenant_modules via my_modules).
  // Het echte slot zit in de database; dit bepaalt alleen wat je ziet.
  const { bedrijf } = useBedrijf();
  const serviceAan = useServiceAan(bedrijf?.tenant_id);
  const status = (code: OnderdeelCode) => (code === 'service' && serviceAan ? 'aan' : statusVoorBedrijf(code));

  // Klikken op een tegel of kaart: binnen de app naar het volgende scherm.
  const open = (e: MouseEvent) => {
    const link = (e.target as HTMLElement).closest('a[data-router-link]');
    if (!link) return;
    e.preventDefault();
    history.push(link.getAttribute('href')!);
  };

  const kies = (code: OnderdeelCode) => {
    if (status(code) !== 'aan') { history.push(`/onderdelen/${code}`); return; }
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
                const st = status(o.code);
                const aan = st === 'aan';
                const actief = aan && o.code === gekozen;
                return (
                  <button key={o.code} type="button" role="tab" aria-selected={actief}
                    className={`r360-module${actief ? ' is-actief' : ''}${aan ? '' : ' is-uit'}`}
                    onClick={() => kies(o.code)}>
                    <span className="r360-module__icon">{onderdeelIcoon[o.code]}</span>
                    <span className="r360-module__text">
                      <span className="r360-module__name">{t(o.naam)}</span>
                      <span className="r360-module__status">
                        {aan ? t(o.kort) : <><IconLock /> {t(st === 'binnenkort' ? 'module.status.soon' : 'module.status.off')}</>}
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

          {gekozen === 'service' && serviceAan && (
            <nav className="r360-home__grid" aria-label={t('module.service.name')}>
              {serviceTegels.map(x => <HomeTile key={x.href} {...x} />)}
            </nav>
          )}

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
