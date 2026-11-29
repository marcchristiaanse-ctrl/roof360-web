// BAG opzoeken (Nederlands gebouwenregister), zoals "Zoeken via BAG" in de iOS-app.
//
// De iOS-app gebruikt de BAG-API van het Kadaster; die vraagt een geheime sleutel. Deze
// web-app staat openbaar, dus daar kan geen sleutel in. Daarom halen we DEZELFDE BAG-gegevens
// bij PDOK (de open kaartdienst van de overheid, geen sleutel nodig). De iOS-app gebruikt
// PDOK zelf ook al voor de BAG-contouren bij de dakherkenning.
//
//   Locatieserver  adres zoeken            -> nummeraanduiding + verblijfsobject
//   BAG OGC API    verblijfsobject, pand    -> pand-id, bouwjaar, status, contour (RD-coördinaten)
//
// Alleen lezen: hier wordt niets opgeslagen.

const LOCATIESERVER = 'https://api.pdok.nl/bzk/locatieserver/search/v3_1/free';
const BAG_OGC = 'https://api.pdok.nl/kadaster/bag/ogc/v2/collections';
const RD_CRS = 'http://www.opengis.net/def/crs/EPSG/0/28992';
const VELDEN = 'id weergavenaam straatnaam huisnummer huisletter huisnummertoevoeging postcode woonplaatsnaam ' +
  'nummeraanduiding_id adresseerbaarobject_id centroide_ll centroide_rd';

export type RD = { x: number; y: number };

export type BagAdres = {
  id: string;
  nummeraanduidingID: string;
  verblijfsobjectID: string | null;
  straat: string | null;
  huisnummer: number | null;
  huisletter: string | null;
  toevoeging: string | null;
  postcode: string | null;
  woonplaats: string | null;
  weergavenaam: string;
  lat: number | null;
  lon: number | null;
  rd: RD | null;           // ligging van het adres in RD-coördinaten (voor de kaart)
};

export type BagPand = {
  id: string;              // BAG pand-identificatie (16 cijfers)
  status: string | null;
  bouwjaar: number | null;
  vlakken: RD[][][];       // polygonen, elk met ringen (eerste = buitenrand)
};

export type BagResultaat = { adres: BagAdres; verblijfsobjectStatus: string | null; panden: BagPand[] };

// Zelfde teksten als BAGError in de iOS-app.
export const BAG_FOUT = {
  ongeldigAdres: 'Vul een geldige Nederlandse postcode en een huisnummer in.',
  ongeldigeTekst: 'Vul een adres, gebouwnaam of postcode met huisnummer in.',
  geenAdres: 'Geen adressen gevonden.',
  geenVerblijfsobject: 'Bij dit BAG-adres is geen verblijfsobject gevonden.',
  geenPand: 'Bij dit verblijfsobject is geen BAG-pand gekoppeld.',
};

export class BagFout extends Error {}

async function haalJson(url: string): Promise<any> {
  let antwoord: Response;
  try {
    antwoord = await fetch(url, { headers: { Accept: 'application/json' } });
  } catch {
    throw new BagFout('Netwerk/API-fout. Controleer je internet en probeer het opnieuw.');
  }
  if (!antwoord.ok) throw new BagFout(`BAG gaf een fout terug (${antwoord.status}). Probeer het later opnieuw.`);
  return antwoord.json();
}

const leeg = (t: unknown) => (typeof t === 'string' && t.trim() ? t.trim() : null);

function naarAdres(d: any): BagAdres {
  const rd = /POINT\(([-\d.]+) ([-\d.]+)\)/.exec(d.centroide_rd ?? '');
  const punt = /POINT\(([-\d.]+) ([-\d.]+)\)/.exec(d.centroide_ll ?? '');
  return {
    id: String(d.id),
    nummeraanduidingID: String(d.nummeraanduiding_id ?? ''),
    verblijfsobjectID: leeg(d.adresseerbaarobject_id),
    straat: leeg(d.straatnaam),
    huisnummer: typeof d.huisnummer === 'number' ? d.huisnummer : d.huisnummer ? Number(d.huisnummer) : null,
    huisletter: leeg(d.huisletter),
    toevoeging: leeg(d.huisnummertoevoeging),
    postcode: leeg(d.postcode),
    woonplaats: leeg(d.woonplaatsnaam),
    weergavenaam: String(d.weergavenaam ?? ''),
    lat: punt ? Number(punt[2]) : null,
    lon: punt ? Number(punt[1]) : null,
    rd: rd ? { x: Number(rd[1]), y: Number(rd[2]) } : null,
  };
}

// Huisletter en toevoeging samen, met een spatie (zoals de iOS-app ze in het gebouw zet).
export function toevoegingTekst(a: BagAdres): string {
  return [a.huisletter, a.toevoeging].filter(Boolean).join(' ');
}
export function straatRegel(a: BagAdres): string {
  return [a.straat, [a.huisnummer, a.huisletter, a.toevoeging].filter(x => x != null && x !== '').join(' ')]
    .filter(Boolean).join(' ');
}
export function postcodePlaats(a: BagAdres): string {
  return [a.postcode, a.woonplaats].filter(Boolean).join(' ');
}
export function volledigAdres(a: BagAdres): string {
  return [straatRegel(a), postcodePlaats(a)].filter(Boolean).join(', ');
}

// Vrij zoeken: "Zoek adres of gebouw" (maximaal 10 resultaten, zoals de iOS-app).
export async function zoekAdressen(tekst: string): Promise<BagAdres[]> {
  const q = tekst.trim();
  if (!q) throw new BagFout(BAG_FOUT.ongeldigeTekst);
  const data = await haalJson(`${LOCATIESERVER}?q=${encodeURIComponent(q)}&fq=type:adres&rows=10&fl=${encodeURIComponent(VELDEN)}`);
  return (data?.response?.docs ?? []).map(naarAdres);
}

// Postcode + huisnummer (+ toevoeging). Eén letter als toevoeging = huisletter, net als in de iOS-app.
export function controleerPostcode(postcode: string, huisnummer: string): { postcode: string; huisnummer: number } {
  const pc = postcode.trim().replace(/\s/g, '').toUpperCase();
  const nr = Number(huisnummer.trim());
  if (!/^[1-9][0-9]{3}[A-Z]{2}$/.test(pc) || !Number.isInteger(nr) || nr <= 0) throw new BagFout(BAG_FOUT.ongeldigAdres);
  return { postcode: pc, huisnummer: nr };
}

export async function zoekOpPostcode(postcode: string, huisnummer: string, toevoeging: string): Promise<{ exact: BagAdres | null; varianten: BagAdres[] }> {
  const { postcode: pc, huisnummer: nr } = controleerPostcode(postcode, huisnummer);
  const data = await haalJson(`${LOCATIESERVER}?q=*:*&fq=type:adres&fq=postcode:${pc}&fq=huisnummer:${nr}&rows=50&fl=${encodeURIComponent(VELDEN)}`);
  const lijst: BagAdres[] = (data?.response?.docs ?? []).map(naarAdres);
  const t = toevoeging.trim();
  const letter = /^[A-Za-z]$/.test(t) ? t.toUpperCase() : null;
  const exact = lijst.find(a => letter
    ? (a.huisletter ?? '').toUpperCase() === letter && !a.toevoeging
    : t
      ? [a.huisletter, a.toevoeging].filter(Boolean).join('').toLowerCase() === t.replace(/[\s-]/g, '').toLowerCase()
        || (a.toevoeging ?? '').toLowerCase() === t.toLowerCase()
      : !a.huisletter && !a.toevoeging) ?? null;
  return { exact, varianten: lijst };
}

function naarVlakken(geometrie: any): RD[][][] {
  const ring = (r: number[][]) => r.map(([x, y]) => ({ x, y }));
  if (geometrie?.type === 'Polygon') return [geometrie.coordinates.map(ring)];
  if (geometrie?.type === 'MultiPolygon') return geometrie.coordinates.map((p: number[][][]) => p.map(ring));
  return [];
}

function naarPand(f: any): BagPand {
  const p = f?.properties ?? {};
  return {
    id: String(p.identificatie ?? ''),
    status: leeg(p.status),
    bouwjaar: p.bouwjaar ? Number(String(p.bouwjaar).slice(0, 4)) : null,
    vlakken: naarVlakken(f?.geometry),
  };
}

// Adres gekozen: verblijfsobject en de panden waar het in ligt (met contour).
export async function haalPanden(adres: BagAdres): Promise<BagResultaat> {
  if (!adres.verblijfsobjectID) throw new BagFout(BAG_FOUT.geenVerblijfsobject);
  const vbo = await haalJson(`${BAG_OGC}/verblijfsobject/items?identificatie=${encodeURIComponent(adres.verblijfsobjectID)}&f=json`);
  const v = vbo?.features?.[0]?.properties;
  if (!v) throw new BagFout(BAG_FOUT.geenVerblijfsobject);
  const links: string[] = Array.isArray(v['pand.href']) ? v['pand.href'] : v['pand.href'] ? [v['pand.href']] : [];
  if (links.length === 0) throw new BagFout(BAG_FOUT.geenPand);
  const panden = await Promise.all(links.map(async href => {
    const u = new URL(href);
    if (u.origin !== 'https://api.pdok.nl') throw new BagFout('De BAG-service gaf een onverwacht antwoord terug.');
    u.searchParams.set('f', 'json');
    u.searchParams.set('crs', RD_CRS);
    return naarPand(await haalJson(u.toString()));
  }));
  const uniek = [...new Map(panden.filter(p => p.id).map(p => [p.id, p])).values()].sort((a, b) => a.id.localeCompare(b.id));
  if (uniek.length === 0) throw new BagFout(BAG_FOUT.geenPand);
  // De Locatieserver laat de postcode soms weg (bijvoorbeeld bij 13A-1); het verblijfsobject heeft hem wel.
  const aangevuld: BagAdres = { ...adres, postcode: adres.postcode ?? leeg(v.postcode), woonplaats: adres.woonplaats ?? leeg(v.woonplaats_naam) };
  return { adres: aangevuld, verblijfsobjectStatus: leeg(v.status), panden: uniek };
}

// Panden in de buurt, alleen om de kaart herkenbaar te maken (grijs).
export async function haalBuren(rond: BagPand[], marge = 40): Promise<BagPand[]> {
  const punten = rond.flatMap(p => p.vlakken.flat(2));
  if (punten.length === 0) return [];
  const xs = punten.map(p => p.x), ys = punten.map(p => p.y);
  const bbox = [Math.min(...xs) - marge, Math.min(...ys) - marge, Math.max(...xs) + marge, Math.max(...ys) + marge]
    .map(n => n.toFixed(1)).join(',');
  try {
    const data = await haalJson(`${BAG_OGC}/pand/items?f=json&limit=100&bbox=${bbox}&bbox-crs=${encodeURIComponent(RD_CRS)}&crs=${encodeURIComponent(RD_CRS)}`);
    const eigen = new Set(rond.map(p => p.id));
    return (data?.features ?? []).map(naarPand).filter((p: BagPand) => !eigen.has(p.id) && !/gesloopt|niet gerealiseerd/i.test(p.status ?? ''));
  } catch {
    return []; // buren zijn alleen voor de herkenbaarheid
  }
}

// Eén pand ophalen op zijn BAG-pand-id (voor de eerste daktekening van een nieuw gebouw).
// Lukt zoeken op id niet, dan zoeken we rond de ligging van het gebouw (lat/lon) en pakken we hetzelfde id.
export async function haalPandOpId(pandId: string, ligging?: { lat: number | null; lon: number | null }): Promise<BagPand | null> {
  const zoek = (data: any) => (data?.features ?? []).find((x: any) => String(x?.properties?.identificatie) === pandId);
  let f = zoek(await haalJson(`${BAG_OGC}/pand/items?identificatie=${encodeURIComponent(pandId)}&f=json&crs=${encodeURIComponent(RD_CRS)}`));
  if (!f && ligging?.lat != null && ligging?.lon != null) {
    const d = 0.002; // ongeveer 150 tot 200 meter
    const bbox = [ligging.lon - d, ligging.lat - d, ligging.lon + d, ligging.lat + d].join(',');
    f = zoek(await haalJson(`${BAG_OGC}/pand/items?bbox=${bbox}&limit=1000&f=json&crs=${encodeURIComponent(RD_CRS)}`));
  }
  return f ? naarPand(f) : null;
}
