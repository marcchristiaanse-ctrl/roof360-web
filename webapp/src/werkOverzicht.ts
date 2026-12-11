// Tellers en lijstjes voor de computerversie (zijbalk en startscherm):
// hoeveel nieuwe aanvragen, wat wacht op jou, wat staat vandaag gepland, wat moet nog gefactureerd.
// Eén keer per minuut ophalen is genoeg; zijbalk en startscherm delen hetzelfde resultaat.
import { useEffect, useState } from 'react';
import { haalWerkbonnen, magPrijzenZien, type Werkbon } from './werkbon';
import { haalAanvragen } from './klantpagina';

export type WerkOverzicht = {
  bonnen: Werkbon[];
  nieuweAanvragen: number;
  voorMij: number;       // aan mij toegewezen, nog niet geaccepteerd
  teFactureren: number;  // afgerond, nog niet gefactureerd
  vandaag: Werkbon[];    // vandaag ingepland, op tijd gesorteerd
};

const LEEG: WerkOverzicht = { bonnen: [], nieuweAanvragen: 0, voorMij: 0, teFactureren: 0, vandaag: [] };
let laatste: { sleutel: string; tijd: number; waarde: WerkOverzicht } | null = null;
let bezig: { sleutel: string; belofte: Promise<WerkOverzicht> } | null = null;
const luisteraars = new Set<(w: WerkOverzicht) => void>();

const isVandaag = (iso: string | null | undefined) => {
  if (!iso) return false;
  const d = new Date(iso), n = new Date();
  return d.getFullYear() === n.getFullYear() && d.getMonth() === n.getMonth() && d.getDate() === n.getDate();
};

async function haal(tenantId: string, rol: string, mij: string): Promise<WerkOverzicht> {
  const kantoor = magPrijzenZien(rol);
  const [bonnen, aanvragen] = await Promise.all([
    haalWerkbonnen(tenantId).catch(() => [] as Werkbon[]),
    kantoor ? haalAanvragen(tenantId).catch(() => []) : Promise.resolve([]),
  ]);
  return {
    bonnen,
    nieuweAanvragen: aanvragen.filter(a => a.status === 'new').length,
    voorMij: bonnen.filter(b => b.assigned_user_id === mij && b.assignment_status === 'pending').length,
    teFactureren: kantoor ? bonnen.filter(b => b.status === 'completed').length : 0,
    vandaag: bonnen.filter(b => isVandaag(b.planned_start) && b.status !== 'cancelled')
      .sort((a, b) => (a.planned_start ?? '').localeCompare(b.planned_start ?? '')),
  };
}

/** Haalt het overzicht opnieuw op (bijvoorbeeld na het openen van een scherm). Hooguit eens per minuut. */
export function verversOverzicht(tenantId: string, rol: string, mij: string, forceer = false) {
  const sleutel = `${tenantId}:${rol}:${mij}`;
  if (!forceer && laatste?.sleutel === sleutel && Date.now() - laatste.tijd < 60_000) return;
  if (bezig?.sleutel === sleutel) return;
  const belofte = haal(tenantId, rol, mij);
  bezig = { sleutel, belofte };
  belofte.then(w => {
    laatste = { sleutel, tijd: Date.now(), waarde: w };
    luisteraars.forEach(f => f(w));
  }).finally(() => { if (bezig?.belofte === belofte) bezig = null; });
}

export function useWerkOverzicht(tenantId?: string, rol?: string, mij?: string, aan = true): WerkOverzicht {
  const sleutel = tenantId && rol && mij ? `${tenantId}:${rol}:${mij}` : null;
  const [w, setW] = useState<WerkOverzicht>(() => (laatste && laatste.sleutel === sleutel ? laatste.waarde : LEEG));
  useEffect(() => {
    if (!sleutel || !aan) return;
    if (laatste?.sleutel === sleutel) setW(laatste.waarde);
    luisteraars.add(setW);
    verversOverzicht(tenantId!, rol!, mij!);
    return () => { luisteraars.delete(setW); };
  }, [sleutel, aan]);
  return w;
}
