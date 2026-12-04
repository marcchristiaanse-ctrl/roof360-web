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
import { useBedrijf } from '../useBedrijf';
import { supabase } from '../supabase';
import { rolNamen, type Rol } from '../medewerkers';
import MonteurHome from './MonteurHome';
import './Home.css';

// Wie welke tegel ziet. Geen rol bekend (niet ingelogd) = alles tonen zoals voorheen.
const BEHEER = ['owner', 'admin'];
const KANTOOR = ['owner', 'admin', 'planner'];
const OPNAME = ['owner', 'admin', 'planner', 'inspector', 'calculator'];
const SERVICE = ['owner', 'admin', 'planner', 'inspector', 'service', 'worker'];
const onderdeelRollen: Record<OnderdeelCode, string[]> = { measure: OPNAME, service: SERVICE, maintenance: KANTOOR, quote: KANTOOR };
const mag = (rollen: string[] | undefined, rol: string | undefined) => !rol || !rollen || rollen.includes(rol);

// Voorbeeld zolang er nog geen inlog en gegevens zijn. Later komt dit uit Supabase.
const laatsteWerk = { titel: 'Voorbeeldstraat 1 · DV-01', regel: t('home.resume.exampleLine') };
const agendaVandaag = t('home.agenda.empty');

export const onderdeelIcoon: Record<OnderdeelCode, ReactNode> = {
  measure: <IconRuler />, service: <IconWrench />, maintenance: <IconClipboardCheck />, quote: <IconCalculator />,
};

const opnameTegels = [
  { title: t('home.tile.newProject.title'), subtitle: t('home.tile.newProject.subtitle'), icon: <IconPlusSquare />, href: '/nieuw-project', rollen: OPNAME },
  { title: t('home.tile.projects.title'), subtitle: t('home.tile.projects.subtitle'), icon: <IconFolder />, href: '/projecten', rollen: OPNAME },
  { title: t('home.tile.buildings.title'), subtitle: t('home.tile.buildings.subtitle'), icon: <IconBuilding />, href: '/gebouwen', rollen: OPNAME },
  { title: t('home.tile.quickPhotos.title'), subtitle: t('home.tile.quickPhotos.subtitle'), icon: <IconCamera />, href: '/snelle-fotos', rollen: OPNAME },
];

const serviceTegels = [
  { title: t('home.tile.newWorkOrder.title'), subtitle: t('home.tile.newWorkOrder.subtitle'), icon: <IconPlusSquare />, href: '/werkbonnen/nieuw' },
  { title: t('home.tile.workOrders.title'), subtitle: t('home.tile.workOrders.subtitle'), icon: <IconWrench />, href: '/werkbonnen' },
  { title: t('home.tile.materials.title'), subtitle: t('home.tile.materials.subtitle'), icon: <IconFolder />, href: '/materiaallijsten', rollen: BEHEER },
  { title: t('home.tile.rates.title'), subtitle: t('home.tile.rates.subtitle'), icon: <IconCalculator />, href: '/tarieven', rollen: BEHEER },
];

const algemeneTegels = [
  { title: t('home.tile.clients.title'), subtitle: t('home.tile.clients.subtitle'), icon: <IconBuildings />, href: '/opdrachtgevers', rollen: KANTOOR },
  { title: t('home.tile.team.title'), subtitle: t('home.tile.team.subtitle'), icon: <IconPersonCircle />, href: '/medewerkers', rollen: BEHEER },
  { title: t('home.tile.account.title'), subtitle: t('home.tile.account.subtitle'), icon: <IconPersonCircle />, href: '/account' },
];

const datum = (iso: string) =>
  new Date(iso).toLocaleDateString(locale(), { day: 'numeric', month: 'short' });

export default function Home() {
  const history = useHistory();
  const abon = useAbonnementen();
  const { sessie, bedrijf } = useBedrijf();
  const rol = bedrijf?.role;
  const naam = useNaam(sessie?.user.id);
  // Een onderdeel tonen als je rol er iets mee mag. Een onderdeel dat uit staat ziet alleen de eigenaar/beheerder (om het aan te zetten).
  const zichtbaar = (code: OnderdeelCode) => mag(onderdeelRollen[code], rol) && (!rol || BEHEER.includes(rol) || statusVoorBedrijf(code, abon) === 'aan');
  const eersteZichtbaar = () => onderdelen.find(o => zichtbaar(o.code) && statusVoorBedrijf(o.code, abon) === 'aan')?.code;
  const [gekozen, setGekozen] = useState<OnderdeelCode>(() => laatsteOnderdeel(abon));
  // Staat het gekozen onderdeel niet (meer) aan, of mag je rol er niets mee, kies dan een dat wel kan.
  useEffect(() => {
    if (statusVoorBedrijf(gekozen, abon) !== 'aan' || !zichtbaar(gekozen)) {
      const l = laatsteOnderdeel(abon);
      setGekozen(zichtbaar(l) ? l : eersteZichtbaar() ?? l);
    }
  }, [abon, rol]);
  const tegels = <T extends { rollen?: string[] }>(lijst: T[]) => lijst.filter(x => mag(x.rollen, rol));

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

  if (bedrijf && ['worker', 'service'].includes(bedrijf.role)) {
    return (
      <IonPage>
        <IonContent fullscreen className="r360-home">
          <MonteurHome naam={naam} tenantId={bedrijf.tenant_id} bedrijfNaam={bedrijf.tenant_name} />
        </IonContent>
      </IonPage>
    );
  }

  return (
    <IonPage>
      <IonContent fullscreen className="r360-home">
        <div className="r360-home__hero" aria-hidden />
        <main className="r360-home__body" onClick={open}>
          <header className="r360-home__header">
            <h1>Roof360{naam && <span className="r360-home__naam"> · {naam.split(' ')[0]}</span>}</h1>
            {bedrijf && <p className="r360-home__wie">{naam ? `${naam} · ` : ''}{rolNamen[bedrijf.role as Rol] ?? bedrijf.role} bij {bedrijf.tenant_name}</p>}
            <p className="r360-home__subtitle">{t('home.subtitle')}</p>
            <p className="r360-home__slogan">{t('home.slogan')}</p>
          </header>

          <section aria-label={t('home.modules.title')}>
            <div className="r360-home__section">{t('home.modules.title')}</div>
            <div className="r360-modules" role="tablist">
              {onderdelen.filter(o => zichtbaar(o.code)).map(o => {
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

          {gekozen === 'measure' && zichtbaar('measure') && <>
            <HomeCard icon={<IconResume />} caption={t('home.resume.caption')}
              title={laatsteWerk.titel} lines={[laatsteWerk.regel]} href="/projecten" />
            <HomeCard icon={<IconCalendarClock />} title={t('home.agenda.title')} lines={[agendaVandaag]} href="/agenda" />
            <nav className="r360-home__grid" aria-label={t('module.measure.name')}>
              {tegels(opnameTegels).map(({ rollen: _, ...x }) => <HomeTile key={x.href} {...x} />)}
            </nav>
          </>}

          {gekozen === 'service' && zichtbaar('service') &&
            <nav className="r360-home__grid" aria-label={t('module.service.name')}>
              {tegels(serviceTegels).map(({ rollen: _, ...x }) => <HomeTile key={x.href} {...x} />)}
            </nav>}

          <section aria-label={t('home.general.title')}>
            <div className="r360-home__section">{t('home.general.title')}</div>
            <nav className="r360-home__grid">
              {tegels(algemeneTegels).map(({ rollen: _, ...x }) => <HomeTile key={x.href} {...x} />)}
            </nav>
          </section>
        </main>
      </IonContent>
    </IonPage>
  );
}

// Naam van wie is ingelogd (eigen profiel), voor achter "Roof360".
function useNaam(userId?: string) {
  const [naam, setNaam] = useState<string | null>(null);
  useEffect(() => {
    if (!userId) { setNaam(null); return; }
    supabase.from('profiles').select('display_name').eq('id', userId).maybeSingle()
      .then(({ data }) => setNaam((data as { display_name: string | null } | null)?.display_name ?? null));
  }, [userId]);
  return naam;
}
