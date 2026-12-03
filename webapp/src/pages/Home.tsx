// Thuisscherm, nagebouwd van HomeView.swift in de iOS-app.
import { IonContent, IonPage } from '@ionic/react';
import { useHistory } from 'react-router-dom';
import type { MouseEvent } from 'react';
import { HomeTile } from '../components/HomeTile';
import { HomeCard } from '../components/HomeCard';
import {
  IconBuilding, IconBuildings, IconCalendarClock, IconCamera,
  IconFolder, IconPersonCircle, IconPlusSquare, IconResume,
} from '../components/icons';
import { useBedrijf } from '../useBedrijf';
import { useServiceAan } from '../modules/service/gegevens';
import { t } from '../taal';
import './Home.css';

// Voorbeeld zolang er nog geen inlog en gegevens zijn. Later komt dit uit Supabase.
const laatsteWerk = { titel: 'Voorbeeldstraat 1 · DV-01', regel: t('home.resume.exampleLine') };
const agendaVandaag = t('home.agenda.empty');

const tegels = [
  { title: t('home.tile.newProject.title'), subtitle: t('home.tile.newProject.subtitle'), icon: <IconPlusSquare />, href: '/nieuw-project' },
  { title: t('home.tile.projects.title'), subtitle: t('home.tile.projects.subtitle'), icon: <IconFolder />, href: '/projecten' },
  { title: t('home.tile.clients.title'), subtitle: t('home.tile.clients.subtitle'), icon: <IconBuildings />, href: '/opdrachtgevers' },
  { title: t('home.tile.buildings.title'), subtitle: t('home.tile.buildings.subtitle'), icon: <IconBuilding />, href: '/gebouwen' },
  { title: t('home.tile.quickPhotos.title'), subtitle: t('home.tile.quickPhotos.subtitle'), icon: <IconCamera />, href: '/snelle-fotos' },
  { title: t('home.tile.account.title'), subtitle: t('home.tile.account.subtitle'), icon: <IconPersonCircle />, href: '/account' },
];

export default function Home() {
  const history = useHistory();
  // Modules: een tegel verschijnt alleen als de module aan staat voor je bedrijf.
  const { bedrijf } = useBedrijf();
  const serviceAan = useServiceAan(bedrijf?.tenant_id);
  const alleTegels = serviceAan
    ? [...tegels, { title: t('home.tile.service.title'), subtitle: t('home.tile.service.subtitle'), icon: <IconCalendarClock />, href: '/calamiteiten' }]
    : tegels;
  // Klikken op een tegel of kaart: binnen de app naar het volgende scherm.
  const open = (e: MouseEvent) => {
    const link = (e.target as HTMLElement).closest('a[data-router-link]');
    if (!link) return;
    e.preventDefault();
    history.push(link.getAttribute('href')!);
  };

  return (
    <IonPage>
      <IonContent fullscreen className="r360-home">
        <div className="r360-home__hero" aria-hidden />
        <main className="r360-home__body" onClick={open}>
          <header className="r360-home__header">
            <h1>Roof360 Measure</h1>
            <p className="r360-home__subtitle">{t('home.subtitle')}</p>
            <p className="r360-home__slogan">{t('home.slogan')}</p>
          </header>

          <HomeCard icon={<IconResume />} caption={t('home.resume.caption')}
            title={laatsteWerk.titel} lines={[laatsteWerk.regel]} href="/projecten" />
          <HomeCard icon={<IconCalendarClock />} title={t('home.agenda.title')} lines={[agendaVandaag]} href="/agenda" />

          <nav className="r360-home__grid">
            {alleTegels.map(t => <HomeTile key={t.href} {...t} />)}
          </nav>
        </main>
      </IonContent>
    </IonPage>
  );
}
