// "Gebouw centraal": één zoekvak op het startscherm. Zoekt op adres, postcode, Roof360-code, opdrachtgever
// en nummers (WB-…, M-…, L-…). Elke treffer gaat naar het gebouw of meteen naar die bon.
import { useMemo, useRef, useState } from 'react';
import { useHistory } from 'react-router-dom';
import { gebouwTitel, haalGebouwen, type GebouwLink } from '../gegevens';
import { haalWerkbonnen, statusNamen, type Werkbon } from '../werkbon';
import { haalAanvragen, kenmerk, type Aanvraag } from '../klantpagina';
import { haalAlleOpdrachtgevers, type OpdrachtgeverVol } from '../opdrachtgevers';
import { metCache } from '../offline';
import { KANTOOR } from '../rollen';
import './ZoekAlles.css';

type Treffer = { sleutel: string; soort: string; titel: string; sub: string; naar: string };
type Data = { gebouwen: GebouwLink[]; bonnen: Werkbon[]; opdrachtgevers: OpdrachtgeverVol[]; aanvragen: Aanvraag[] };

const plat = (x: string | null | undefined) => (x ?? '').toLowerCase().replace(/\s+/g, '');

export function ZoekAlles({ t, rol }: { t: string; rol?: string }) {
  const [vraag, setVraag] = useState('');
  const [data, setData] = useState<Data | null>(null);
  const laden = useRef(false);
  const history = useHistory();
  const kantoor = !!rol && KANTOOR.includes(rol);

  function laad() {
    if (laden.current) return;
    laden.current = true;
    const leeg = <T,>(p: Promise<T[]>) => p.catch(() => [] as T[]);
    Promise.all([
      leeg(metCache(`gebouwen:${t}`, () => haalGebouwen(t))),
      leeg(haalWerkbonnen(t)),
      kantoor ? leeg(metCache(`opdrachtgevers-alle:${t}`, () => haalAlleOpdrachtgevers(t))) : Promise.resolve([]),
      kantoor ? leeg(haalAanvragen(t)) : Promise.resolve([]),
    ]).then(([gebouwen, bonnen, opdrachtgevers, aanvragen]) => setData({ gebouwen, bonnen, opdrachtgevers, aanvragen }));
  }

  const treffers = useMemo((): Treffer[] => {
    const woorden = vraag.trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (!data || !woorden.length || vraag.trim().length < 2) return [];
    const past = (...velden: (string | null | undefined)[]) => {
      const hooi = velden.map(v => (v ?? '').toLowerCase()).join(' ') + ' ' + velden.map(plat).join(' ');
      return woorden.every(w => hooi.includes(w));
    };
    const adres = new Map(data.gebouwen.filter(g => g.building).map(g => [g.building!.id, gebouwTitel(g)]));
    const uit: Treffer[] = [];
    data.gebouwen.filter(g => g.building && past(gebouwTitel(g), g.building.postal_code, g.building.city, g.building.roof360_building_id, g.building.name))
      .slice(0, 5).forEach(g => uit.push({ sleutel: 'g' + g.id, soort: 'Gebouw', titel: gebouwTitel(g),
        sub: [g.building!.postal_code, g.building!.city].filter(Boolean).join(' '), naar: `/gebouwen/${g.building!.id}` }));
    data.bonnen.filter(b => past(b.number, b.title, b.client_reference, adres.get(b.building_id)))
      .slice(0, 5).forEach(b => uit.push({ sleutel: 'w' + b.id, soort: 'Werkbon', titel: `${b.number} · ${b.title}`,
        sub: [statusNamen[b.status], adres.get(b.building_id)].filter(Boolean).join(' · '), naar: `/werkbonnen/${b.id}` }));
    data.opdrachtgevers.filter(o => !o.is_archived && past(o.company_name, o.customer_number, o.city))
      .slice(0, 5).forEach(o => uit.push({ sleutel: 'o' + o.id, soort: 'Opdrachtgever', titel: o.company_name,
        sub: [o.customer_number && `klant ${o.customer_number}`, o.city].filter(Boolean).join(' · '), naar: `/opdrachtgevers/${o.id}` }));
    data.aanvragen.filter(a => past(a.reference, kenmerk(a.id), a.subject, a.sender_name, a.building_id ? adres.get(a.building_id) : a.other_building?.adres))
      .slice(0, 5).forEach(a => uit.push({ sleutel: 'a' + a.id, soort: 'Aanvraag', titel: `${a.reference ?? kenmerk(a.id)} · ${a.subject || 'Aanvraag'}`,
        sub: (a.building_id ? adres.get(a.building_id) : a.other_building?.adres) ?? '',
        naar: a.building_id ? `/gebouwen/${a.building_id}` : '/werkbonnen?filter=aanvragen' }));
    return uit;
  }, [vraag, data]);

  const ga = (naar: string) => { setVraag(''); history.push(naar); };
  return (
    <div className="r360-zoekalles" onClick={e => e.stopPropagation()}>
      <div className="r360-zoekalles__veld">
        <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5" fill="none" stroke="currentColor" strokeWidth="2" /><path d="m16 16 4.5 4.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
        <input type="search" value={vraag} placeholder={kantoor ? 'Zoek adres, klant of nummer (WB-, M-, L-)' : 'Zoek adres of werkbon'}
          aria-label="Zoeken in Roof360" onFocus={laad} onChange={e => { laad(); setVraag(e.target.value); }}
          onKeyDown={e => { if (e.key === 'Enter' && treffers[0]) ga(treffers[0].naar); if (e.key === 'Escape') setVraag(''); }}
          data-testid="zoek-alles" />
      </div>
      {vraag.trim().length >= 2 && (
        <div className="r360-zoekalles__lijst" role="listbox">
          {!data ? <p className="r360-zoekalles__leeg">Zoeken…</p>
            : treffers.length === 0 ? <p className="r360-zoekalles__leeg">Niets gevonden voor “{vraag.trim()}”.</p>
            : treffers.map(x => (
              <button key={x.sleutel} type="button" role="option" className="r360-zoekalles__rij" onClick={() => ga(x.naar)}>
                <span className="r360-zoekalles__soort">{x.soort}</span>
                <span className="r360-zoekalles__tekst"><span className="r360-zoekalles__titel">{x.titel}</span>{x.sub && <span className="r360-zoekalles__sub">{x.sub}</span>}</span>
              </button>
            ))}
        </div>
      )}
    </div>
  );
}
