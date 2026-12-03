// Plaatselijk oprekken (nieuw t.o.v. iOS). Een herkende tekening staat al in echte meters (RD), dus één
// schaal voor het hele gebouw is niet goed: dan verandert alles een beetje door één maat. Hier krijgt de
// gemeten lijn precies zijn lengte:
//   - de hoeken aan beide uiteinden schuiven langs de lijn (elk de helft van het verschil);
//   - in het dakdeel van die lijn schuift alles wat "voorbij" een uiteinde ligt mee, zodat rechte hoeken
//     recht blijven (zoals het rekken in een tekenprogramma);
//   - lijnen dwars op de gemeten lijn schuiven in hun geheel mee, ook in andere delen (rechte hoeken blijven);
//   - andere lijnen die aan een verschoven hoek vastzitten, rekken mee;
//   - de rest van de tekening blijft staan.
// Met meer maten herhalen we dat tot alle maten passen. Opnieuw rekken met dezelfde maten verandert niets.
// Voor schetsen zonder echte meters (dakvlak getekend in de app) blijft schaal.ts met één schaal gelden.

import type { DakDeel, MeetLijn, RDPunt } from './gegevens';

const MARGE = 0.01; // m: punten binnen 1 cm zijn dezelfde hoek
const VOORBIJ = 0.05; // m: zo ver vóór een uiteinde telt een hoek nog als "aan die kant"
const KLAAR = 0.001; // m: kleiner verschil is precies genoeg
const RONDES = 25;
const DWARS = Math.sin((10 * Math.PI) / 180); // een rand binnen 10° van haaks op de gemeten lijn telt als dwars

export type Gerekt = {
  /** De delen met verschoven hoeken en het nieuwe oppervlak. */
  delen: DakDeel[];
  /** Punt van de oorspronkelijke tekening naar de opgerekte tekening (en terug). */
  naar: (p: RDPunt) => RDPunt;
  terug: (p: RDPunt) => RDPunt;
  /** Lengte na het rekken van een lijn (punten van de oorspronkelijke tekening), of null als die er niet in staat. */
  lengte: (m: { start: RDPunt; end: RDPunt }) => number | null;
};

type Hoeken = { oud: RDPunt[]; nu: RDPunt[]; vind: (p: RDPunt, lijst: RDPunt[]) => number };

function hoekenVan(delen: DakDeel[]): { hoeken: Hoeken; ringen: number[][][] } {
  const oud: RDPunt[] = [];
  const raster = new Map<string, number[]>();
  const sleutel = (x: number, y: number) => `${Math.floor(x / 0.05)},${Math.floor(y / 0.05)}`;
  const zoek = (p: RDPunt, lijst: RDPunt[], r: Map<string, number[]> | null) => {
    if (r) {
      const cx = Math.floor(p.x / 0.05), cy = Math.floor(p.y / 0.05);
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
        for (const i of r.get(`${cx + dx},${cy + dy}`) ?? []) if (Math.hypot(lijst[i].x - p.x, lijst[i].y - p.y) <= MARGE) return i;
      }
      return -1;
    }
    return lijst.findIndex(q => Math.hypot(q.x - p.x, q.y - p.y) <= MARGE);
  };
  const ringen = delen.map(d => (d.rings ?? []).map(ring => ring.map(p => {
    let i = zoek(p, oud, raster);
    if (i < 0) {
      i = oud.length;
      oud.push({ x: p.x, y: p.y });
      const k = sleutel(p.x, p.y);
      raster.set(k, [...(raster.get(k) ?? []), i]);
    }
    return i;
  })));
  return { hoeken: { oud, nu: oud.map(p => ({ ...p })), vind: (p, lijst) => zoek(p, lijst, lijst === oud ? raster : null) }, ringen };
}

const opp = (r: RDPunt[]) => r.reduce((s, p, i) => { const q = r[(i + 1) % r.length]; return s + p.x * q.y - q.x * p.y; }, 0) / 2;

export function rekken(delen: DakDeel[], metingen: MeetLijn[]): Gerekt {
  const { hoeken, ringen } = hoekenVan(delen);
  const { oud, nu } = hoeken;
  const paar = (m: { start: RDPunt; end: RDPunt }): [number, number] | null => {
    const a = hoeken.vind(m.start, oud), b = hoeken.vind(m.end, oud);
    return a >= 0 && b >= 0 && a !== b ? [a, b] : null;
  };
  // Welke delen hebben de lijn a-b als rand?
  const delenMet = (a: number, b: number) => ringen.flatMap((rs, k) =>
    rs.some(r => r.some((i, j) => { const n = r[(j + 1) % r.length]; return (i === a && n === b) || (i === b && n === a); })) ? [k] : []);
  // Buren van elke hoek langs een rand.
  const buren: Set<number>[] = oud.map(() => new Set<number>());
  for (const rs of ringen) for (const r of rs) r.forEach((i, j) => { const n = r[(j + 1) % r.length]; if (i !== n) { buren[i].add(n); buren[n].add(i); } });
  const gemeten = metingen.flatMap(m => { const p = paar(m); return p && delenMet(p[0], p[1]).length ? [{ m, a: p[0], b: p[1] }] : []; });

  for (let ronde = 0; ronde < RONDES; ronde++) {
    let grootste = 0;
    for (const { m, a, b } of gemeten) {
      const len = Math.hypot(nu[b].x - nu[a].x, nu[b].y - nu[a].y);
      const verschil = m.lengthMeters - len;
      grootste = Math.max(grootste, Math.abs(verschil));
      if (Math.abs(verschil) < KLAAR || len < MARGE) continue;
      const ux = (nu[b].x - nu[a].x) / len, uy = (nu[b].y - nu[a].y) / len;
      const langs = (i: number) => nu[i].x * ux + nu[i].y * uy;
      const sa = langs(a), sb = langs(b);
      const schuif = new Map<number, number>(); // hoek -> verschuiving langs de lijn
      for (const k of delenMet(a, b)) for (const r of ringen[k]) for (const i of r) {
        const s = langs(i);
        if (s >= sb - VOORBIJ) schuif.set(i, verschil / 2);
        else if (s <= sa + VOORBIJ) schuif.set(i, -verschil / 2);
      }
      schuif.set(a, -verschil / 2);
      schuif.set(b, verschil / 2);
      // Lijnen dwars op de gemeten lijn schuiven in hun geheel mee (ook in andere delen): rechte hoeken blijven recht.
      const stapel = [...schuif.keys()];
      while (stapel.length) {
        const i = stapel.pop()!;
        for (const n of buren[i]) {
          if (schuif.has(n)) continue;
          const lx = nu[n].x - nu[i].x, ly = nu[n].y - nu[i].y, l = Math.hypot(lx, ly);
          if (l > MARGE && Math.abs(lx * ux + ly * uy) / l <= DWARS) { schuif.set(n, schuif.get(i)!); stapel.push(n); }
        }
      }
      // Een hoek van een ander deel die midden op een verschoven rand ligt (een T-aansluiting), schuift mee.
      for (const rs of ringen) for (const r of rs) r.forEach((i, j) => {
        const n = r[(j + 1) % r.length];
        const w = schuif.get(i);
        if (w === undefined || schuif.get(n) !== w) return;
        for (let h = 0; h < nu.length; h++) {
          if (schuif.has(h)) continue;
          if (opRand(nu[h], nu[i], nu[n])) schuif.set(h, w);
        }
      });
      for (const [i, w] of schuif) nu[i] = { x: nu[i].x + ux * w, y: nu[i].y + uy * w };
    }
    if (grootste < KLAAR) break;
  }

  const nieuweDelen = delen.map((d, k) => {
    const rings = ringen[k].map(r => r.map(i => ({ ...nu[i] })));
    const oudOpp = (d.rings ?? []).reduce((s, r) => s + opp(r), 0);
    const nieuwOpp = rings.reduce((s, r) => s + opp(r), 0);
    const f = Math.abs(oudOpp) > 1e-9 ? nieuwOpp / oudOpp : 1;
    const ids = ringen[k].flat();
    const dx = ids.reduce((s, i) => s + nu[i].x - oud[i].x, 0) / (ids.length || 1);
    const dy = ids.reduce((s, i) => s + nu[i].y - oud[i].y, 0) / (ids.length || 1);
    if (Math.abs(f - 1) < 1e-12 && Math.abs(dx) < 1e-12 && Math.abs(dy) < 1e-12) return d;
    return {
      ...d,
      rings,
      areaSquareMeters: d.areaSquareMeters * f,
      ...(typeof d.slopedAreaSquareMeters === 'number' ? { slopedAreaSquareMeters: d.slopedAreaSquareMeters * f } : {}),
      labelPoint: { x: d.labelPoint.x + dx, y: d.labelPoint.y + dy },
    };
  });
  return {
    delen: nieuweDelen,
    naar: p => { const i = hoeken.vind(p, oud); return i >= 0 ? { ...nu[i] } : p; },
    terug: p => { const i = hoeken.vind(p, nu); return i >= 0 ? { ...oud[i] } : p; },
    lengte: m => {
      const a = hoeken.vind(m.start, oud), b = hoeken.vind(m.end, oud);
      return a >= 0 && b >= 0 ? Math.hypot(nu[b].x - nu[a].x, nu[b].y - nu[a].y) : null;
    },
  };
}

/** Ligt p (binnen 1 cm) op de rand a-b, niet op een uiteinde? */
function opRand(p: RDPunt, a: RDPunt, b: RDPunt): boolean {
  const lx = b.x - a.x, ly = b.y - a.y, l2 = lx * lx + ly * ly;
  if (l2 < MARGE * MARGE) return false;
  const t = ((p.x - a.x) * lx + (p.y - a.y) * ly) / l2;
  if (t <= 0.001 || t >= 0.999) return false;
  return Math.hypot(a.x + t * lx - p.x, a.y + t * ly - p.y) <= MARGE;
}
