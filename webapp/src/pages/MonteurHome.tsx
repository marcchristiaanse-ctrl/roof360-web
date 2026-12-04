// Startscherm voor de monteur (rol worker of service): meteen zien wat er voor hem klaarstaat.
// Geen onderdelen-keuze, proefperiode of reclametekst; die zijn voor kantoor.
import { useIonViewWillEnter } from '@ionic/react';
import { useCallback, useEffect, useState, type MouseEvent } from 'react';
import { useHistory } from 'react-router-dom';
import { Chevron, IconPersonCircle, IconPlusSquare, IconWrench } from '../components/icons';
import { gebouwTitel, haalGebouwen, type GebouwLink } from '../gegevens';
import { haalWerkbonnen, statusNamen, type Werkbon } from '../werkbon';
import { Meldingen } from './Meldingen';
import './MonteurHome.css';

const groet = () => { const u = new Date().getHours(); return u < 6 ? 'Goedenacht' : u < 12 ? 'Goedemorgen' : u < 18 ? 'Goedemiddag' : 'Goedenavond'; };
const vandaag = () => new Date().toLocaleDateString('nl-NL', { weekday: 'long', day: 'numeric', month: 'long' });
const AFGESLOTEN = ['completed', 'invoiced', 'cancelled'];

export default function MonteurHome({ naam, tenantId, bedrijfNaam }: { naam: string | null; tenantId: string; bedrijfNaam: string }) {
  const history = useHistory();
  const [bonnen, setBonnen] = useState<Werkbon[] | null>(null);
  const [gebouwen, setGebouwen] = useState<Record<string, GebouwLink>>({});
  const laad = useCallback(() => {
    haalWerkbonnen(tenantId).then(setBonnen).catch(() => setBonnen([]));
    haalGebouwen(tenantId).then(l => setGebouwen(Object.fromEntries(l.filter(g => g.building).map(g => [g.building!.id, g])))).catch(() => {});
  }, [tenantId]);
  useEffect(laad, [laad]);
  useIonViewWillEnter(laad, [laad]);

  const adres = (b: Werkbon) => (gebouwen[b.building_id] ? gebouwTitel(gebouwen[b.building_id]) : '');
  const wacht = (bonnen ?? []).filter(b => b.assignment_status === 'pending');
  const open = (bonnen ?? []).filter(b => b.assignment_status !== 'pending' && !AFGESLOTEN.includes(b.status));
  const voornaam = naam?.trim().split(' ')[0];

  const ga = (e: MouseEvent) => {
    const link = (e.target as HTMLElement).closest('a[data-router-link]');
    if (!link) return;
    e.preventDefault();
    history.push(link.getAttribute('href')!);
  };

  return (
    <div className="r360-mh" onClick={ga}>
      <header className="r360-mh__kop">
        <img src={`${import.meta.env.BASE_URL}icoon-180.png`} alt="" className="r360-mh__logo" />
        <div className="r360-mh__groet">
          <h1>{groet()}{voornaam ? `, ${voornaam}` : ''}</h1>
          <p>{vandaag()}</p>
          <p className="r360-mh__bedrijf">{bedrijfNaam}</p>
        </div>
        <a href="/account" data-router-link className="r360-mh__account" aria-label="Account"><IconPersonCircle /></a>
      </header>

      <main className="r360-mh__body">
        {!voornaam && <a href="/account" data-router-link className="r360-mh__tip">Vul onder Account je naam in, dan weet kantoor wie je bent. <Chevron /></a>}

        {wacht.length > 0 && <section>
          <div className="r360-mh__sectie r360-mh__sectie--let-op">{wacht.length === 1 ? 'Nieuwe werkbon voor jou' : `${wacht.length} nieuwe werkbonnen voor jou`}</div>
          {wacht.map(b => (
            <a key={b.id} href={`/werkbonnen/${b.id}`} data-router-link className="r360-mh__bon r360-mh__bon--nieuw">
              <span className="r360-mh__nr">{b.number}</span>
              <span className="r360-mh__titel">{b.title}</span>
              {adres(b) && <span className="r360-mh__adres">{adres(b)}</span>}
              <span className="r360-mh__knop">Bekijken en accepteren</span>
            </a>
          ))}
        </section>}

        <Meldingen alleenAlsUit kaart />

        <section>
          <div className="r360-mh__sectie">Mijn werkbonnen</div>
          {bonnen === null ? <div className="r360-mh__leeg">Even laden…</div>
            : open.length === 0 ? <div className="r360-mh__leeg">{wacht.length ? 'Nog geen geaccepteerde werkbonnen.' : 'Je hebt geen openstaande werkbonnen.'}</div>
            : open.map(b => (
              <a key={b.id} href={`/werkbonnen/${b.id}`} data-router-link className="r360-mh__bon">
                <span className="r360-mh__rij"><span className="r360-mh__nr">{b.number}</span><span className={`r360-mh__status is-${b.status}`}>{statusNamen[b.status]}</span></span>
                <span className="r360-mh__titel">{b.title}</span>
                {adres(b) && <span className="r360-mh__adres">{adres(b)}</span>}
              </a>
            ))}
        </section>

        <a href="/werkbonnen/nieuw" data-router-link className="r360-mh__nieuw"><IconPlusSquare /> Nieuwe werkbon</a>

        <nav className="r360-mh__onder">
          <a href="/werkbonnen" data-router-link><IconWrench /> Alle werkbonnen</a>
          <a href="/account" data-router-link><IconPersonCircle /> Account</a>
        </nav>
      </main>
    </div>
  );
}
