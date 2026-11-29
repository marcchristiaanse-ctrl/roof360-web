// Alles wat de opname-schermen van één dakvlak nodig hebben, in één keer ophalen.
import { useCallback, useEffect, useState } from 'react';
import { useIonViewWillEnter } from '@ionic/react';
import { haalDakranden, haalDakvlak, type Dakrand, type Dakvlak } from '../opslaan';
import { useBedrijf } from '../useBedrijf';
import { haalDetails, haalOnderdelen, type Detail, type Onderdeel } from './opslag';
import { telFotosOpDakvlak } from './media';

export function useOpname(dakvlakId: string) {
  const b = useBedrijf();
  const [dakvlak, setDakvlak] = useState<Dakvlak | null | undefined>(undefined);
  const [onderdelen, setOnderdelen] = useState<Onderdeel[]>([]);
  const [details, setDetails] = useState<Detail[]>([]);
  const [randen, setRanden] = useState<Dakrand[]>([]);
  const [fout, setFout] = useState<string | null>(null);
  const [fotos, setFotos] = useState<Record<string, number>>({});

  const ophalen = useCallback(async () => {
    try {
      const [d, o, ds, r, f] = await Promise.all([haalDakvlak(dakvlakId), haalOnderdelen(dakvlakId), haalDetails(dakvlakId), haalDakranden(dakvlakId), telFotosOpDakvlak(dakvlakId)]);
      setDakvlak(d); setOnderdelen(o); setDetails(ds); setRanden(r); setFotos(f); setFout(null);
      return { dakvlak: d, onderdelen: o, details: ds, fotos: f, randen: r };
    } catch (e) { setFout((e as Error).message); if (dakvlak === undefined) setDakvlak(null); return null; }
  }, [dakvlakId]);
  useEffect(() => { if (b.bedrijf) ophalen(); }, [b.bedrijf?.tenant_id, ophalen]);
  // Terug van een ander scherm: opnieuw ophalen, zodat status en tellingen kloppen.
  useIonViewWillEnter(() => { if (b.bedrijf) ophalen(); }, [b.bedrijf?.tenant_id, ophalen]);

  const omgeving = dakvlak ? { dakvlak, details, omtrek: omtrekVan(dakvlak, randen), fotos, t: b.bedrijf?.tenant_id ?? '', gebruiker: b.sessie?.user.id ?? null } : null;
  return { ...b, t: b.bedrijf?.tenant_id ?? '', dakvlak, onderdelen, details, randen, omgeving, fout, setFout, ophalen, setOnderdelen };
}

// Lengte van alle dakranden op schaal (zelfde rekenwijze als het dakvlakscherm). Alleen bij een gesloten contour.
export const randLengte = (d: Dakvlak, r: Dakrand) => {
  const schaalbaar = r.source === 'measured' || r.measurement_source === 'bag_reference' || r.measurement_source === 'drawn';
  return !schaalbaar ? r.length_m : r.checked_length_m ?? r.length_m * (d.scale_factor ?? 1);
};
export function omtrekVan(d: Dakvlak, randen: Dakrand[]): number | null {
  const n = randen.reduce((t, r) => t + randLengte(d, r), 0);
  return d.contour_status === 'closed' && n > 0 ? n : null;
}
