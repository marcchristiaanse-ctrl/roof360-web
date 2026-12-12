// Gebouwenlijst inlezen (Marc 11-12): elk soort lijst, ook als de kolommen anders heten of anders staan.
//
//   1. lezen      Excel (.xlsx/.xlsm/.xls), LibreOffice (.ods), Numbers, CSV/TXT (komma, puntkomma, tab, |)
//                 of geplakte regels uit Excel/mail. Alles gebeurt in de browser.
//   2. kolommen   kopregel zoeken, per kolom raden wat het is (op kopje EN op inhoud), zelf aan te passen.
//   3. BAG        elk adres opzoeken bij PDOK (gratis, geen sleutel): groen / oranje / rood.
//   4. inlezen    in porties naar de server (import_building_rows, migratie 0045).
import { haalPanden, zoekAdressen, zoekOpPostcode, volledigAdres, type BagAdres } from './bag';
import { supabase, foutInHetNederlands } from './supabase';

export type Tabel = { bladen: string[]; blad: string; rijen: string[][] };

// ---------------------------------------------------------------------
// 1. Lezen
// ---------------------------------------------------------------------
const celTekst = (c: unknown): string => {
  if (c == null) return '';
  if (c instanceof Date) return c.toISOString().slice(0, 10);
  if (typeof c === 'number') return Number.isInteger(c) ? String(c) : String(c).replace('.', ',');
  return String(c).replace(/\s+/g, ' ').trim();
};

/** Tekst met scheidingstekens (CSV, TXT, geplakt). Raadt zelf het scheidingsteken. */
export function leesTekst(inhoud: string): string[][] {
  const tekst = inhoud.replace(/^﻿/, '').replace(/\r\n?/g, '\n');
  const proef = tekst.split('\n').filter(r => r.trim()).slice(0, 20);
  const tel = (r: string, s: string) => { let n = 0, binnen = false; for (const c of r) { if (c === '"') binnen = !binnen; else if (c === s && !binnen) n++; } return n; };
  // Het scheidingsteken dat op de meeste regels even vaak (en minstens 1x) voorkomt.
  let scheiding = '\t', best = -1;
  for (const s of ['\t', ';', ',', '|']) {
    const aantallen = proef.map(r => tel(r, s));
    const gewoon = aantallen.sort((a, b) => aantallen.filter(x => x === b).length - aantallen.filter(x => x === a).length)[0] ?? 0;
    const score = gewoon > 0 ? proef.map(r => tel(r, s)).filter(x => x === gewoon).length * 10 + gewoon : 0;
    if (score > best) { best = score; scheiding = s; }
  }
  if (best <= 0) return proef.length ? tekst.split('\n').filter(r => r.trim()).map(r => [r.trim()]) : [];
  const rijen: string[][] = [];
  let rij: string[] = [], veld = '', binnen = false;
  for (let i = 0; i < tekst.length; i++) {
    const c = tekst[i];
    if (c === '"') { if (binnen && tekst[i + 1] === '"') { veld += '"'; i++; } else binnen = !binnen; }
    else if (c === scheiding && !binnen) { rij.push(veld.trim()); veld = ''; }
    else if (c === '\n' && !binnen) { rij.push(veld.trim()); if (rij.some(Boolean)) rijen.push(rij); rij = []; veld = ''; }
    else veld += c;
  }
  rij.push(veld.trim()); if (rij.some(Boolean)) rijen.push(rij);
  return rijen.map(r => r.map(c => c.replace(/\s+/g, ' ')));
}

/** Tekstbestand: UTF-8, en anders Windows-1252 (oude Excel-CSV met é, ë). */
async function leesTekstBestand(bestand: File): Promise<string> {
  const bytes = new Uint8Array(await bestand.arrayBuffer());
  const utf8 = new TextDecoder('utf-8').decode(bytes);
  if (!utf8.includes('�')) return utf8;
  try { return new TextDecoder('windows-1252').decode(bytes); } catch { return utf8; }
}

const TEKST_BESTAND = /\.(csv|txt|tsv|tab|prn)$/i;
export const BESTANDSSOORTEN = '.xlsx,.xlsm,.xlsb,.xls,.ods,.fods,.numbers,.csv,.txt,.tsv,.tab,.prn,.xml,.html,.htm,.dbf';

export async function leesBestand(bestand: File, blad?: string): Promise<Tabel> {
  if (TEKST_BESTAND.test(bestand.name) || bestand.type.startsWith('text/plain')) {
    return { bladen: ['Lijst'], blad: 'Lijst', rijen: leesTekst(await leesTekstBestand(bestand)) };
  }
  // De spreadsheet-lezer is groot; hij wordt pas geladen als iemand een bestand kiest.
  const XLSX = await import('@e965/xlsx');
  let boek;
  try { boek = XLSX.read(await bestand.arrayBuffer(), { type: 'array', cellDates: true, dense: true }); }
  catch (x) { throw new Error(`Dit bestand kan niet worden gelezen (${(x as Error).message}). Probeer het in Excel op te slaan als .xlsx of .csv.`); }
  const bladen = boek.SheetNames;
  const naarRijen = (naam: string) => (XLSX.utils.sheet_to_json<unknown[]>(boek.Sheets[naam], { header: 1, raw: true, defval: '', blankrows: false }) as unknown[][])
    .map(r => r.map(celTekst)).filter(r => r.some(Boolean));
  const gekozen = bladen.includes(blad ?? '') ? blad! : bladen.find(n => naarRijen(n).length > 0) ?? bladen[0];
  return { bladen, blad: gekozen ?? '', rijen: gekozen ? naarRijen(gekozen) : [] };
}

// ---------------------------------------------------------------------
// 2. Kolommen herkennen
// ---------------------------------------------------------------------
export type Veld =
  | 'adres' | 'straat' | 'huisnummer' | 'toevoeging' | 'postcode' | 'plaats'
  | 'naam' | 'eigen_nummer' | 'bag_pand'
  | 'opdrachtgever' | 'klantnummer' | 'og_email' | 'og_telefoon'
  | 'contact' | 'contact_email' | 'contact_telefoon' | 'opmerking';

export const velden: { veld: Veld; naam: string; groep: 'Adres' | 'Gebouw' | 'Opdrachtgever'; woorden: string[] }[] = [
  { veld: 'adres', groep: 'Adres', naam: 'Volledig adres', woorden: ['volledig adres', 'adresregel', 'locatie', 'objectadres', 'werkadres', 'bezoekadres', 'adres object', 'full address'] },
  { veld: 'straat', groep: 'Adres', naam: 'Straat (+ nummer)', woorden: ['straat', 'straatnaam', 'adres', 'street', 'address', 'openbare ruimte', 'straat + nr', 'straat en huisnummer'] },
  { veld: 'huisnummer', groep: 'Adres', naam: 'Huisnummer', woorden: ['huisnummer', 'huisnr', 'nr', 'nummer', 'no', 'number', 'house number', 'hnr'] },
  { veld: 'toevoeging', groep: 'Adres', naam: 'Toevoeging', woorden: ['toevoeging', 'huisletter', 'toev', 'huisnummertoevoeging', 'letter', 'addition', 'suffix'] },
  { veld: 'postcode', groep: 'Adres', naam: 'Postcode', woorden: ['postcode', 'pc', 'zip', 'zipcode', 'postal code', 'post code'] },
  { veld: 'plaats', groep: 'Adres', naam: 'Plaats', woorden: ['plaats', 'woonplaats', 'stad', 'gemeente', 'city', 'vestigingsplaats', 'plaatsnaam'] },
  { veld: 'naam', groep: 'Gebouw', naam: 'Naam gebouw', woorden: ['naam', 'gebouw', 'gebouwnaam', 'object', 'objectnaam', 'complex', 'complexnaam', 'pand', 'locatienaam', 'name', 'school'] },
  { veld: 'eigen_nummer', groep: 'Gebouw', naam: 'Eigen nummer', woorden: ['objectnummer', 'objectnr', 'complexnummer', 'complexnr', 'code', 'id', 'nummer object', 'referentie', 'kenmerk', 'vhe', 'vhe nummer', 'eenheid', 'gebouwnummer', 'pandnummer'] },
  { veld: 'bag_pand', groep: 'Gebouw', naam: 'BAG pand-id', woorden: ['bag', 'bag id', 'pand id', 'pandid', 'bag pand', 'bag-id', 'pand-id'] },
  { veld: 'opdrachtgever', groep: 'Opdrachtgever', naam: 'Opdrachtgever', woorden: ['opdrachtgever', 'klant', 'klantnaam', 'eigenaar', 'beheerder', 'bedrijf', 'bedrijfsnaam', 'relatie', 'debiteur', 'customer', 'client', 'vve', 'corporatie'] },
  { veld: 'klantnummer', groep: 'Opdrachtgever', naam: 'Klantnummer', woorden: ['klantnummer', 'klantnr', 'debiteurnummer', 'debiteurnr', 'relatienummer', 'relatienr', 'customer number'] },
  { veld: 'og_email', groep: 'Opdrachtgever', naam: 'E-mail opdrachtg.', woorden: ['email opdrachtgever', 'e-mail klant', 'email klant', 'factuur email', 'factuurmail'] },
  { veld: 'og_telefoon', groep: 'Opdrachtgever', naam: 'Telefoon opdrachtg.', woorden: ['telefoon opdrachtgever', 'telefoon klant', 'tel klant'] },
  { veld: 'contact', groep: 'Opdrachtgever', naam: 'Contactpersoon', woorden: ['contactpersoon', 'contact', 'aanspreekpunt', 'beheerder naam', 'naam contactpersoon', 'tav', 't.a.v.', 'huurder'] },
  { veld: 'contact_email', groep: 'Opdrachtgever', naam: 'E-mail contact', woorden: ['email', 'e-mail', 'mail', 'emailadres', 'e-mailadres'] },
  { veld: 'contact_telefoon', groep: 'Opdrachtgever', naam: 'Telefoon contact', woorden: ['telefoon', 'tel', 'telefoonnummer', 'mobiel', 'gsm', 'phone', 'tel.'] },
  { veld: 'opmerking', groep: 'Gebouw', naam: 'Opmerking', woorden: ['opmerking', 'opmerkingen', 'notitie', 'notities', 'memo', 'omschrijving', 'bijzonderheden', 'toelichting'] },
];
export const veldNaam = Object.fromEntries(velden.map(v => [v.veld, v.naam])) as Record<Veld, string>;
export type Kolommen = Partial<Record<Veld, number>>;

const norm = (t: string) => t.toLowerCase().replace(/[._:#*()]/g, ' ').replace(/\s+/g, ' ').trim();
const PC = /\b([1-9][0-9]{3})\s?([a-zA-Z]{2})\b/;

/** Welke soort inhoud staat er in deze kolom? (voor lijsten zonder of met rare kopjes) */
function inhoudSoort(waarden: string[]): Veld | null {
  const w = waarden.filter(Boolean).slice(0, 40);
  if (w.length < 2) return null;
  const deel = (f: (x: string) => boolean) => w.filter(f).length / w.length;
  // Ook "4201 AB Gorinchem" (postcode + plaats in één cel) telt als postcodekolom.
  if (deel(x => /^[1-9][0-9]{3}\s?[a-zA-Z]{2}\b/.test(x)) > 0.7) return 'postcode';
  if (deel(x => /^\d{16}$/.test(x)) > 0.7) return 'bag_pand';
  if (deel(x => /@/.test(x)) > 0.7) return 'contact_email';
  if (deel(x => /^(\+|0)[\d\s-]{8,}$/.test(x)) > 0.7) return 'contact_telefoon';
  if (deel(x => /^\d{1,5}\s?[a-zA-Z]?([\s-]\w{1,4})?$/.test(x) && !/^\d{6,}$/.test(x)) > 0.8) return 'huisnummer';
  if (deel(x => PC.test(x) && /[a-zA-Z]{3,}.*\d/.test(x)) > 0.6) return 'adres';
  if (deel(x => /^[a-zA-Z'.\- ]{3,}\s\d{1,5}\s?[a-zA-Z]?(\W.*)?$/.test(x)) > 0.6) return 'straat';
  return null;
}

/** Zoek de kopregel: de eerste regel (van de eerste 20) met minstens 2 bekende kopjes. -1 = geen kopregel. */
export function zoekKop(rijen: string[][]): number {
  for (let i = 0; i < Math.min(20, rijen.length); i++) {
    const n = rijen[i].filter(c => c && velden.some(v => v.woorden.includes(norm(c)))).length;
    if (n >= 2) return i;
  }
  // Geen herkenbare kopjes: lijkt de eerste regel op data (postcode, cijfers)? Dan is er geen kopregel.
  const eerste = rijen[0] ?? [];
  if (eerste.some(c => PC.test(c) || /^\d+$/.test(c))) return -1;
  return 0;
}

/** Kopjes zoals ze getoond worden (zonder kopregel: Kolom A, B, ...). */
export function kopjes(rijen: string[][], kop: number): string[] {
  const breedte = Math.max(0, ...rijen.slice(0, 200).map(r => r.length));
  const letter = (i: number) => (i >= 26 ? String.fromCharCode(64 + Math.floor(i / 26)) : '') + String.fromCharCode(65 + (i % 26));
  return Array.from({ length: breedte }, (_, i) => (kop >= 0 ? rijen[kop]?.[i] : '') || `Kolom ${letter(i)}`);
}

/** Raad per veld de kolom: eerst exacte kopjes, dan kopjes die het woord bevatten, dan op inhoud. */
export function raadKolommen(rijen: string[][], kop: number): Kolommen {
  const kopRij = (kop >= 0 ? rijen[kop] ?? [] : []).map(c => norm(c ?? ''));
  const data = rijen.slice(kop + 1, kop + 61);
  const breedte = Math.max(0, ...rijen.slice(0, 200).map(r => r.length));
  const uit: Kolommen = {};
  const bezet = new Set<number>();
  const zet = (v: Veld, i: number) => { if (i >= 0 && !bezet.has(i) && uit[v] == null) { uit[v] = i; bezet.add(i); } };
  // a. exact kopje
  for (const v of velden) zet(v.veld, kopRij.findIndex((c, i) => !bezet.has(i) && v.woorden.includes(c)));
  // b. kopje bevat een woord (lange woorden eerst, zodat "klantnummer" niet als "klant" telt)
  for (const v of velden) {
    if (uit[v.veld] != null) continue;
    const woorden = [...v.woorden].filter(w => w.length > 3).sort((a, b) => b.length - a.length);
    zet(v.veld, kopRij.findIndex((c, i) => !bezet.has(i) && c !== '' && woorden.some(w => c.includes(w))));
  }
  // c. op inhoud (adreskolommen eerst, zodat een los nummer-kolom niet het huisnummer wordt als de straat het al heeft)
  const soorten = Array.from({ length: breedte }, (_, i) => (bezet.has(i) ? null : inhoudSoort(data.map(r => r[i] ?? ''))));
  const eerst: (Veld | null)[] = ['adres', 'straat', 'postcode'];
  soorten.forEach((soort, i) => { if (soort && eerst.includes(soort)) zet(soort, i); });
  const straatHeeftNummer = [uit.adres, uit.straat].some(k => k != null
    && data.filter(r => /[a-zA-Z]{2,}.*\s\d{1,5}/.test(r[k] ?? '')).length > data.length * 0.6);
  soorten.forEach((soort, i) => {
    if (!soort || eerst.includes(soort) || (soort === 'huisnummer' && straatHeeftNummer)) return;
    zet(soort, i);
  });
  // Eén kolom met postcode + straat erin, en geen aparte postcode: dan is het een volledig adres.
  if (uit.straat != null && uit.postcode == null && uit.adres == null) {
    const w = data.map(r => r[uit.straat!] ?? '').filter(Boolean);
    if (w.length && w.filter(x => PC.test(x)).length / w.length > 0.6) { uit.adres = uit.straat; delete uit.straat; }
  }
  return uit;
}

// ---------------------------------------------------------------------
// Adres uit de regel halen
// ---------------------------------------------------------------------
export type Adres = { straat: string; huisnummer: string; toevoeging: string; postcode: string; plaats: string };

/** "12a", "12 A", "12-3", "12 bis", "12/2" -> nummer + toevoeging. */
export function splitNummer(t: string): { huisnummer: string; toevoeging: string } {
  const m = /^\s*(\d{1,5})\s*[-/]?\s*(.*)$/.exec(t ?? '');
  if (!m) return { huisnummer: '', toevoeging: (t ?? '').trim() };
  return { huisnummer: m[1], toevoeging: m[2].replace(/^[-/\s]+/, '').trim() };
}

/** "Kerkstraat 12a, 4201 AB Gorinchem" of "Kerkstraat 12a" of "4201AB 12" uit elkaar halen. */
export function splitAdres(t: string): Partial<Adres> {
  let rest = (t ?? '').replace(/\s+/g, ' ').trim();
  const uit: Partial<Adres> = {};
  const pc = PC.exec(rest);
  if (pc) {
    uit.postcode = `${pc[1]} ${pc[2].toUpperCase()}`;
    const na = rest.slice(pc.index + pc[0].length).replace(/^[\s,]+/, '');
    rest = rest.slice(0, pc.index).replace(/[\s,]+$/, '');
    if (na && !/^\d/.test(na)) uit.plaats = na.replace(/^[\s,]+|[\s,]+$/g, '');
    else if (na) { const n = splitNummer(na); uit.huisnummer = n.huisnummer; uit.toevoeging = n.toevoeging; }
  } else {
    // "Kerkstraat 12, Gorinchem": plaats na de laatste komma als er geen cijfer in staat
    const delen = rest.split(',').map(d => d.trim()).filter(Boolean);
    if (delen.length > 1 && !/\d/.test(delen[delen.length - 1])) { uit.plaats = delen.pop(); rest = delen.join(', '); }
  }
  const m = /^(.*?[a-zA-Z.'"À-ſ)])\s*,?\s+(\d{1,5}.*)$/.exec(rest);
  if (m) { uit.straat = m[1].trim(); const n = splitNummer(m[2]); uit.huisnummer ||= n.huisnummer; uit.toevoeging ||= n.toevoeging; }
  else if (rest) uit.straat = rest;
  return uit;
}

export function adresVanRegel(r: string[], k: Kolommen): Adres {
  const v = (veld: Veld) => (k[veld] != null ? (r[k[veld]!] ?? '').trim() : '');
  const a: Adres = { straat: '', huisnummer: '', toevoeging: '', postcode: '', plaats: '' };
  const vul = (b: Partial<Adres>) => { for (const x of Object.keys(b) as (keyof Adres)[]) if (!a[x] && b[x]) a[x] = b[x]!; };
  // Losse kolommen gaan voor; een volledige-adreskolom vult aan wat ontbreekt.
  if (v('postcode')) {
    const m = PC.exec(v('postcode'));
    a.postcode = m ? `${m[1]} ${m[2].toUpperCase()}` : v('postcode');
    // "4201 AB Gorinchem" in de postcodekolom: de rest is de plaats.
    const rest = m ? v('postcode').slice(m.index + m[0].length).replace(/^[\s,]+/, '').trim() : '';
    if (rest && !/^\d/.test(rest)) a.plaats = rest;
  }
  if (v('plaats')) a.plaats = v('plaats');
  if (v('huisnummer')) { const n = splitNummer(v('huisnummer')); a.huisnummer = n.huisnummer; a.toevoeging = n.toevoeging; }
  if (v('toevoeging')) a.toevoeging = v('toevoeging');
  if (v('straat')) {
    const s = splitAdres(v('straat'));
    // Staat het nummer in de straatkolom, dan gaat dat voor (een losse nummerkolom kan iets anders zijn).
    if (s.huisnummer) { a.huisnummer = s.huisnummer; a.toevoeging = v('toevoeging') || s.toevoeging || ''; }
    vul(s); a.straat = s.straat ?? v('straat');
  }
  if (v('adres')) vul(splitAdres(v('adres')));
  return a;
}

export const adresTekst = (a: Adres) =>
  [[a.straat, [a.huisnummer, a.toevoeging].filter(Boolean).join(' ')].filter(Boolean).join(' '), [a.postcode, a.plaats].filter(Boolean).join(' ')]
    .filter(Boolean).join(', ');

// ---------------------------------------------------------------------
// 3. BAG opzoeken
// ---------------------------------------------------------------------
export type Kleur = 'groen' | 'oranje' | 'rood' | 'overslaan';
export type Regel = {
  nr: number;                 // regelnummer voor de server (1, 2, 3 ...)
  bron: number;               // regel in het bestand (voor de gebruiker)
  ruw: string[];
  adres: Adres;
  kleur: Kleur | 'bezig' | 'wacht';
  melding: string;
  bag: BagAdres | null;
  keuzes: BagAdres[];         // bij oranje: waaruit je kiest
  pand: string | null;
  zelfdePandAls: number | null;
  uitkomst?: { status: 'created' | 'linked' | 'existing' | 'error'; building_id: string | null; melding: string | null };
};

const zelfdeStraat = (a: string, b: string) => {
  const s = (x: string) => x.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, '')
    .replace(/straat$/, 'str').replace(/laan$/, 'ln').replace(/weg$/, 'wg');
  return !!a && !!b && (s(a) === s(b) || s(a).startsWith(s(b)) || s(b).startsWith(s(a)));
};

/** Zoek één regel op in de BAG. Geeft een nieuwe regel terug (de oude blijft ongewijzigd). */
export async function zoekRegel(r: Regel): Promise<Regel> {
  const a = r.adres;
  const uit: Regel = { ...r, bag: null, keuzes: [], pand: null, kleur: 'rood', melding: '' };
  try {
    let gevonden: BagAdres | null = null;
    let keuzes: BagAdres[] = [];
    const pc = a.postcode.replace(/\s/g, '');
    if (/^[1-9]\d{3}[A-Za-z]{2}$/.test(pc) && a.huisnummer) {
      const z = await zoekOpPostcode(pc, a.huisnummer, a.toevoeging);
      gevonden = z.exact; keuzes = z.varianten;
      if (!gevonden && keuzes.length === 1 && !a.toevoeging) gevonden = keuzes[0];
    }
    if (!gevonden && keuzes.length === 0 && a.straat && a.huisnummer) {
      const lijst = await zoekAdressen(`${a.straat} ${a.huisnummer}${a.toevoeging ? ' ' + a.toevoeging : ''} ${a.plaats || pc}`.trim());
      const passend = lijst.filter(x => String(x.huisnummer) === a.huisnummer && zelfdeStraat(x.straat ?? '', a.straat)
        && (!a.plaats || (x.woonplaats ?? '').toLowerCase() === a.plaats.toLowerCase()));
      const t = a.toevoeging.replace(/[\s-]/g, '').toLowerCase();
      const exact = passend.filter(x => [x.huisletter, x.toevoeging].filter(Boolean).join('').toLowerCase() === t);
      if (exact.length === 1) gevonden = exact[0];
      else if (exact.length === 0 && passend.length === 1 && !t) gevonden = passend[0];
      else keuzes = (passend.length ? passend : lijst).slice(0, 8);
    }
    if (gevonden) {
      uit.bag = gevonden;
      try { const p = await haalPanden(gevonden); uit.pand = p.panden[0]?.id ?? null; } catch { /* zonder pand gaat het ook */ }
      uit.kleur = 'groen';
      uit.melding = volledigAdres(gevonden);
    } else if (keuzes.length) {
      uit.keuzes = keuzes; uit.kleur = 'oranje';
      uit.melding = keuzes.length === 1 ? 'Bedoel je dit adres?' : `${keuzes.length} mogelijke adressen, kies er één.`;
    } else {
      uit.melding = !a.huisnummer ? 'Geen huisnummer gevonden in deze regel.'
        : !a.postcode && !a.plaats ? 'Postcode of plaats ontbreekt.' : 'Adres niet gevonden in de BAG.';
    }
  } catch (x) {
    uit.melding = (x as Error).message || 'BAG niet bereikbaar.';
  }
  return uit;
}

/** Een keuze bij oranje (of zelf gekozen adres bij rood) maakt de regel groen. */
export async function kiesAdres(r: Regel, a: BagAdres): Promise<Regel> {
  let pand: string | null = null;
  try { pand = (await haalPanden(a)).panden[0]?.id ?? null; } catch { /* geen pand */ }
  return { ...r, bag: a, keuzes: [], pand, kleur: 'groen', melding: volledigAdres(a) };
}

/** Markeer regels met hetzelfde BAG-pand (bijv. flat met veel adressen): één gebouw. */
export function markeerZelfdePand(regels: Regel[]): Regel[] {
  const eerste = new Map<string, number>();
  return regels.map(r => {
    if (r.kleur !== 'groen' || !r.pand) return r.zelfdePandAls ? { ...r, zelfdePandAls: null } : r;
    const al = eerste.get(r.pand);
    if (al == null) { eerste.set(r.pand, r.bron); return r.zelfdePandAls ? { ...r, zelfdePandAls: null } : r; }
    return { ...r, zelfdePandAls: al };
  });
}

// ---------------------------------------------------------------------
// 4. Naar de server
// ---------------------------------------------------------------------
export type Rol = 'owner' | 'manager' | 'vve' | 'tenant';
export const rolNamen: Record<Rol, string> = { owner: 'Eigenaar', manager: 'Beheerder', vve: 'VvE', tenant: 'Huurder / gebruiker' };

export type Instellingen = { kolommen: Kolommen; kopjes: string[]; kop: number; opdrachtgeverId: string | null; rol: Rol };

const zonderLeeg = <T extends Record<string, unknown>>(o: T) =>
  Object.fromEntries(Object.entries(o).filter(([, v]) => v != null && v !== '')) as Partial<T>;

/** De regel zoals de server hem wil hebben (zie import_building_rows in migratie 0045). */
export function serverRegel(r: Regel, s: Instellingen) {
  const v = (veld: Veld) => (s.kolommen[veld] != null ? (r.ruw[s.kolommen[veld]!] ?? '').trim() : '');
  const b = r.bag!;
  const gebruikt = new Set(Object.values(s.kolommen).filter((x): x is number => x != null));
  const extra: Record<string, string> = {};
  r.ruw.forEach((c, i) => { if (c && !gebruikt.has(i)) extra[s.kopjes[i] || `Kolom ${i + 1}`] = c.slice(0, 500); });
  if (v('opmerking')) extra['Opmerking'] = v('opmerking').slice(0, 1000);
  // Marc 12-12: eerst de klant kiezen. Een gekozen klant geldt voor de hele lijst; alleen bij
  // "verschillende klanten" komt de opdrachtgever per regel uit de kolom.
  const og = s.opdrachtgeverId ? { id: s.opdrachtgeverId }
    : v('opdrachtgever') || v('klantnummer')
      ? zonderLeeg({ naam: v('opdrachtgever'), klantnummer: v('klantnummer'), email: v('og_email'), telefoon: v('og_telefoon') })
      : null;
  return zonderLeeg({
    nr: r.nr,
    gebouw: zonderLeeg({
      country_code: 'NL', street: b.straat, house_number: b.huisnummer != null ? String(b.huisnummer) : '',
      house_number_addition: [b.huisletter, b.toevoeging].filter(Boolean).join(' '), postal_code: b.postcode,
      city: b.woonplaats, formatted_address: volledigAdres(b), latitude: b.lat, longitude: b.lon,
    }),
    bag: zonderLeeg({ pand: r.pand ?? v('bag_pand'), nummeraanduiding: b.nummeraanduidingID, verblijfsobject: b.verblijfsobjectID }),
    naam: v('naam'),
    eigen_nummer: v('eigen_nummer'),
    opdrachtgever: og,
    rol: og ? s.rol : null,
    contact: og && v('contact') ? zonderLeeg({ naam: v('contact'), email: v('contact_email'), telefoon: v('contact_telefoon') }) : null,
    extra: Object.keys(extra).length ? extra : null,
  });
}

async function rpc<T>(naam: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(naam, args);
  if (error) throw new Error(foutInHetNederlands(error));
  return data as T;
}

export const importStarten = (t: string, bestand: string, aantal: number) =>
  rpc<string>('building_import_start', { p_tenant_id: t, p_file_name: bestand, p_row_count: aantal });
export const importRegels = (t: string, id: string, regels: unknown[]) =>
  rpc<{ nr: number; status: 'created' | 'linked' | 'existing' | 'error'; building_id: string | null; melding: string | null }[]>(
    'import_building_rows', { p_tenant_id: t, p_import_id: id, p_rows: regels });
export type EerdereImport = { id: string; bestand: string; regels: number; op: string; door: string | null; teruggedraaid: string | null;
  nieuw: number; gekoppeld: number; bestond: number; fout: number };
export const eerdereImports = (t: string) => rpc<EerdereImport[]>('building_imports', { p_tenant_id: t });
export const importTerugdraaien = (t: string, id: string) =>
  rpc<{ weg: number; bleven: number }>('building_import_undo', { p_tenant_id: t, p_import_id: id });
export const importInfo = (t: string, gebouwId: string) =>
  rpc<{ bestand: string; op: string; extra: Record<string, string> }[]>('building_import_info', { p_tenant_id: t, p_building_id: gebouwId });

/** Werk een lijst af met maximaal n tegelijk. */
export async function metMaximaal<T>(n: number, taken: (() => Promise<T>)[]): Promise<T[]> {
  const uit: T[] = new Array(taken.length);
  let volgende = 0;
  await Promise.all(Array.from({ length: Math.min(n, taken.length) }, async () => {
    while (volgende < taken.length) { const i = volgende++; uit[i] = await taken[i](); }
  }));
  return uit;
}
