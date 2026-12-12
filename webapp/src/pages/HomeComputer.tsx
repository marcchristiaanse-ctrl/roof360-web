// Startscherm voor de computer (breed scherm). De telefoon houdt het startscherm met tegels (Home.tsx).
// Hier: begroeting, tellers van wat op je wacht, de planning van vandaag en je laatst geopende gebouwen.
import { ZoekAlles } from '../components/ZoekAlles';
import { IonContent, IonPage, useIonViewWillEnter } from '@ionic/react';
import { useEffect, useState } from 'react';
import { useHistory } from 'react-router-dom';
import type { Lidmaatschap } from '../supabase';
import type { OnderdeelCode } from '../onderdelen';
import { gebouwTitel, haalGebouwen, type GebouwLink } from '../gegevens';
import { metCache } from '../offline';
import { statusNamen } from '../werkbon';
import { useWerkOverzicht, verversOverzicht } from '../werkOverzicht';
import { KANTOOR, OPNAME, mag } from '../rollen';
import { rolNamen, type Rol } from '../medewerkers';
import { locale, t } from '../taal';
import { IconBuilding } from '../components/icons';
import './Werkbon.css';
import './HomeComputer.css';

type Props = { naam: string | null; bedrijf: Lidmaatschap; userId: string; zichtbaar: (c: OnderdeelCode) => boolean };

const groet = () => {
  const u = new Date().getHours();
  return u < 12 ? 'Goedemorgen' : u < 18 ? 'Goedemiddag' : 'Goedenavond';
};
const tijd = (iso?: string | null) => (iso ? new Date(iso).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' }) : '');

export default function HomeComputer({ naam, bedrijf, userId, zichtbaar }: Props) {
  const history = useHistory();
  const rol = bedrijf.role;
  const service = zichtbaar('service');
  const opname = zichtbaar('measure');
  const kantoor = mag(KANTOOR, rol);
  const w = useWerkOverzicht(bedrijf.tenant_id, rol, userId, service);
  const [gebouwen, setGebouwen] = useState<GebouwLink[] | null>(null);

  useEffect(() => {
    metCache(`gebouwen:${bedrijf.tenant_id}`, () => haalGebouwen(bedrijf.tenant_id)).then(setGebouwen).catch(() => setGebouwen([]));
  }, [bedrijf.tenant_id]);
  // Terug op het startscherm: tellers bijwerken (hooguit eens per minuut).
  useIonViewWillEnter(() => { if (service) verversOverzicht(bedrijf.tenant_id, rol, userId); }, [service, bedrijf.tenant_id, rol, userId]);

  const adresVan = (id: string) => {
    const g = gebouwen?.find(x => x.building?.id === id);
    return g ? gebouwTitel(g) : '';
  };
  const naar = (pad: string) => history.push(pad);
  const voornaam = naam?.split(' ')[0];
  const vandaagTekst = new Date().toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'long' });
  const toonGebouwen = mag(OPNAME, rol);
  const recent = (gebouwen ?? []).filter(g => g.building).slice(0, 6);

  const tellers = [
    kantoor && { getal: w.nieuweAanvragen, tekst: 'Nieuwe aanvragen', knop: 'Bekijken', pad: '/werkbonnen?filter=aanvragen' },
    { getal: w.voorMij, tekst: 'Wachten op jou (accepteren)', knop: 'Bekijken', pad: '/werkbonnen?filter=mij' },
    { getal: w.vandaag.length, tekst: 'Vandaag ingepland', knop: 'Naar planning', pad: '/werkbonnen?filter=planning' },
    kantoor && { getal: w.teFactureren, tekst: 'Klaar, nog factureren', knop: 'Naar facturen', pad: '/werkbonnen?filter=factureren' },
  ].filter(Boolean) as { getal: number; tekst: string; knop: string; pad: string }[];

  return (
    <IonPage>
      <IonContent className="r360-hc">
        <div className="r360-hc__balk">
          <h1>Start</h1>
          <span className="r360-hc__datum">{vandaagTekst}</span>
          <div className="r360-hc__knoppen">
            {opname && <button type="button" className="r360-knop r360-knop--licht" onClick={() => naar('/nieuw-project')}>+ {t('home.tile.newProject.title')}</button>}
            {service && <button type="button" className="r360-knop" onClick={() => naar('/werkbonnen/nieuw')}>+ {t('home.tile.newWorkOrder.title')}</button>}
          </div>
        </div>

        <div className="r360-hc__body">
          <header className="r360-hc__hero">
            <h2>{groet()}{voornaam ? ` ${voornaam}` : ''}</h2>
            <p>{t('home.subtitle')} · {rolNamen[rol as Rol] ?? rol} bij {bedrijf.tenant_name}</p>
          </header>
          <ZoekAlles t={bedrijf.tenant_id} rol={rol} />

          {service && (
            <div className="r360-hc__tellers" style={{ gridTemplateColumns: `repeat(${tellers.length}, minmax(0, 1fr))` }}>
              {tellers.map(x => (
                <button key={x.tekst} type="button" className="r360-hc__teller" onClick={() => naar(x.pad)}>
                  <span className="r360-hc__getal">{x.getal}</span>
                  <span className="r360-hc__tekst">{x.tekst}</span>
                  <span className="r360-hc__link">{x.knop} →</span>
                </button>
              ))}
            </div>
          )}

          <div className={`r360-hc__kolommen${service && toonGebouwen ? '' : ' is-een'}`}>
            {service && (
              <section className="r360-hc__kaart">
                <h3>Vandaag <button type="button" onClick={() => naar('/werkbonnen?filter=planning')}>Hele planning</button></h3>
                {w.vandaag.length === 0
                  ? <p className="r360-hc__leeg">Niets ingepland voor vandaag.</p>
                  : w.vandaag.map(b => (
                    <button key={b.id} type="button" className="r360-hc__rij" onClick={() => naar(`/werkbonnen/${b.id}`)}>
                      <span className="r360-hc__tijd">{tijd(b.planned_start)}</span>
                      <span className="r360-hc__wat">
                        <span className="r360-hc__titel">{b.title}</span>
                        <span className="r360-hc__sub">{b.number}{adresVan(b.building_id) ? ` · ${adresVan(b.building_id)}` : ''}</span>
                      </span>
                      <span className={`r360-wb-status is-${b.status}`}>{statusNamen[b.status]}</span>
                    </button>
                  ))}
              </section>
            )}

            {toonGebouwen && (
              <section className="r360-hc__kaart">
                <h3>Laatst geopende gebouwen <button type="button" onClick={() => naar('/gebouwen')}>Alle gebouwen</button></h3>
                {gebouwen === null ? <p className="r360-hc__leeg">Laden…</p>
                  : recent.length === 0 ? <p className="r360-hc__leeg">Nog geen gebouwen.</p>
                  : recent.map(g => (
                    <button key={g.id} type="button" className="r360-hc__rij" onClick={() => naar(`/gebouwen/${g.building!.id}`)}>
                      <span className="r360-hc__icoon"><IconBuilding width={20} height={20} /></span>
                      <span className="r360-hc__wat">
                        <span className="r360-hc__titel">{gebouwTitel(g)}</span>
                        {g.last_used_at && <span className="r360-hc__sub">Laatst geopend {new Date(g.last_used_at).toLocaleDateString(locale(), { day: 'numeric', month: 'long' })}</span>}
                      </span>
                    </button>
                  ))}
              </section>
            )}
          </div>
        </div>
      </IonContent>
    </IonPage>
  );
}
