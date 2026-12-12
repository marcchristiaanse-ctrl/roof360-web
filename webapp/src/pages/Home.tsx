// Startscherm van Roof360. Bovenaan kies je het onderdeel (Opname, Service, ...),
// daaronder staan de tegels van dat onderdeel en de algemene tegels.
// De opmaak is nagebouwd van HomeView.swift in de iOS-app.
import { ZoekAlles } from '../components/ZoekAlles';
import { IonContent, IonPage } from '@ionic/react';
import { useHistory } from 'react-router-dom';
import { useEffect, useState, type MouseEvent, type ReactNode } from 'react';
import { HomeTile } from '../components/HomeTile';
import {
  IconBuilding, IconBuildings, IconCalculator, IconCalendarClock, IconClipboardCheck,
  IconFolder, IconLock, IconPersonCircle, IconPlusSquare, IconRuler, IconWrench,
} from '../components/icons';
import { locale, t } from '../taal';
import {
  abonnementVan, bewaarOnderdeel, laatsteOnderdeel, onderdelen, statusVoorBedrijf, useAbonnementen,
  type OnderdeelCode,
} from '../onderdelen';
import { useBedrijf } from '../useBedrijf';
import { supabase } from '../supabase';
import { useBreed } from '../useBreed';
import HomeComputer from './HomeComputer';
import { rolNamen, type Rol } from '../medewerkers';
import MonteurHome from './MonteurHome';
import Welkom from './Welkom';
import './Home.css';

import { BEHEER, KANTOOR, OPNAME, mag, onderdeelRollen } from '../rollen';
import { useAgendaAan } from '../useAgendaAan';
import { heeftKlantToegang } from '../klantInlog';

// Snelle foto's en 'verder waar je was' (voorbeeldgegevens) zijn verborgen tot ze echt gebouwd zijn (testfase 6-12).

export const onderdeelIcoon: Record<OnderdeelCode, ReactNode> = {
  measure: <IconRuler />, service: <IconWrench />, maintenance: <IconClipboardCheck />, quote: <IconCalculator />,
};

const opnameTegels = [
  { title: t('home.tile.newProject.title'), subtitle: t('home.tile.newProject.subtitle'), icon: <IconPlusSquare />, href: '/nieuw-project', rollen: OPNAME },
  { title: t('home.tile.projects.title'), subtitle: t('home.tile.projects.subtitle'), icon: <IconFolder />, href: '/projecten', rollen: OPNAME },
  { title: t('home.tile.buildings.title'), subtitle: t('home.tile.buildings.subtitle'), icon: <IconBuilding />, href: '/gebouwen', rollen: OPNAME },
];

const serviceTegels = [
  { title: t('home.tile.newWorkOrder.title'), subtitle: t('home.tile.newWorkOrder.subtitle'), icon: <IconPlusSquare />, href: '/werkbonnen/nieuw' },
  { title: t('home.tile.workOrders.title'), subtitle: t('home.tile.workOrders.subtitle'), icon: <IconWrench />, href: '/werkbonnen' },
  { title: t('home.tile.materials.title'), subtitle: t('home.tile.materials.subtitle'), icon: <IconFolder />, href: '/materiaallijsten', rollen: BEHEER },
  { title: t('home.tile.rates.title'), subtitle: t('home.tile.rates.subtitle'), icon: <IconCalculator />, href: '/tarieven', rollen: BEHEER },
];

const algemeneTegels = [
  { title: t('home.agenda.title'), subtitle: 'Afspraken en geplande werkbonnen', icon: <IconCalendarClock />, href: '/agenda' },
  { title: t('home.tile.clients.title'), subtitle: t('home.tile.clients.subtitle'), icon: <IconBuildings />, href: '/opdrachtgevers', rollen: KANTOOR },
  { title: 'Meldingen', subtitle: 'Problemen en ideeën van gebruikers', icon: <IconClipboardCheck />, href: '/meldingen-gebruikers', rollen: BEHEER },
  { title: t('home.tile.team.title'), subtitle: t('home.tile.team.subtitle'), icon: <IconPersonCircle />, href: '/medewerkers', rollen: BEHEER },
  { title: t('home.tile.account.title'), subtitle: t('home.tile.account.subtitle'), icon: <IconPersonCircle />, href: '/account' },
];

const datum = (iso: string) =>
  new Date(iso).toLocaleDateString(locale(), { day: 'numeric', month: 'short' });

export default function Home() {
  const history = useHistory();
  const abon = useAbonnementen();
  const { sessie, bedrijf, bedrijven, laden } = useBedrijf();
  // Ingelogd zonder bedrijf, maar wel als klant (klant-inlog)? Dan naar "Mijn gebouwen".
  useEffect(() => {
    if (laden || !sessie || bedrijven.length) return;
    let actief = true;
    heeftKlantToegang().then(ja => { if (ja && actief) history.replace('/klant'); });
    return () => { actief = false; };
  }, [laden, sessie?.user.id, bedrijven.length]);
  const rol = bedrijf?.role;
  const naam = useNaam(sessie?.user.id);
  const breed = useBreed();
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
  const agendaAan = useAgendaAan(bedrijf?.tenant_id);
  const tegels = <T extends { rollen?: string[]; href?: string }>(lijst: T[]) => lijst.filter(x => mag(x.rollen, rol) && (agendaAan || x.href !== '/agenda'));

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

  // Niet ingelogd: alleen een net inlogscherm, geen tegels. Nog aan het laden: even leeg (geen flits van oude tegels).
  if (sessie === null) return <Welkom />;
  if (sessie === undefined) return <IonPage><IonContent fullscreen className="r360-home" /></IonPage>;

  if (bedrijf && ['worker', 'service'].includes(bedrijf.role)) {
    return (
      <IonPage>
        <IonContent fullscreen className="r360-home">
          <MonteurHome naam={naam} tenantId={bedrijf.tenant_id} bedrijfNaam={bedrijf.tenant_name} />
        </IonContent>
      </IonPage>
    );
  }

  // Op de computer (breed scherm): overzicht met zijbalk in plaats van tegels.
  if (breed && bedrijf && sessie) {
    return <HomeComputer naam={naam} bedrijf={bedrijf} userId={sessie.user.id} zichtbaar={c => zichtbaar(c) && statusVoorBedrijf(c, abon) === 'aan'} />;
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
          {bedrijf && <ZoekAlles t={bedrijf.tenant_id} rol={bedrijf.role} />}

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
export function useNaam(userId?: string) {
  const [naam, setNaam] = useState<string | null>(null);
  useEffect(() => {
    if (!userId) { setNaam(null); return; }
    supabase.from('profiles').select('display_name').eq('id', userId).maybeSingle()
      .then(({ data }) => setNaam((data as { display_name: string | null } | null)?.display_name ?? null));
  }, [userId]);
  return naam;
}
