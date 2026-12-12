// "Gebouw centraal" (Marc 5-12): op elk scherm dat bij een pand hoort dezelfde smalle balk met het adres.
// Tik erop = naar de gebouwpagina, waar alles van dat pand bij elkaar staat. Eronder klein wat er nog meer loopt.
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { haalWerkbonnen } from '../werkbon';
import { haalAanvragen } from '../klantpagina';
import { KANTOOR } from '../rollen';
import './GebouwBalk.css';

const OPEN = ['draft', 'planned', 'en_route', 'on_site'];

export function GebouwBalk({ t, rol, gebouwId, adres, huidigeBon }: {
  t?: string; rol?: string; gebouwId: string | null | undefined; adres: string; huidigeBon?: string;
}) {
  const [bonnen, setBonnen] = useState<number | null>(null);
  const [aanvragen, setAanvragen] = useState(0);
  useEffect(() => {
    if (!t || !gebouwId) return;
    let actief = true;
    haalWerkbonnen(t).then(l => actief && setBonnen(l.filter(b => b.building_id === gebouwId && b.id !== huidigeBon && OPEN.includes(b.status)).length))
      .catch(() => undefined);
    if (rol && KANTOOR.includes(rol))
      haalAanvragen(t).then(l => actief && setAanvragen(l.filter(a => a.building_id === gebouwId && a.status === 'new').length)).catch(() => undefined);
    return () => { actief = false; };
  }, [t, rol, gebouwId, huidigeBon]);
  if (!gebouwId) return null;
  const extra = [
    bonnen ? `${bonnen} ${huidigeBon ? 'andere ' : ''}open werkbon${bonnen > 1 ? 'nen' : ''}` : '',
    aanvragen ? `${aanvragen} nieuwe aanvra${aanvragen > 1 ? 'gen' : 'ag'}` : '',
  ].filter(Boolean).join(' · ');
  return (
    <Link to={`/gebouwen/${gebouwId}`} className="r360-gbalk" data-testid="gebouw-balk">
      <svg className="r360-gbalk__ico" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M3 10.5 12 4l9 6.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
      </svg>
      <span className="r360-gbalk__tekst">
        <span className="r360-gbalk__adres">{adres || 'Gebouw'}</span>
        <span className="r360-gbalk__sub">{extra || 'Alles van dit pand'}</span>
      </span>
      <span className="r360-gbalk__pijl" aria-hidden="true">›</span>
    </Link>
  );
}
