// Een materiaallijst lezen uit Excel (.xlsx) of CSV, helemaal in de browser.
// Het bestand zelf gaat niet naar de server; alleen de gekozen kolommen per artikel.
import readExcelFile from 'read-excel-file/browser';
import type { ArtikelRij } from './werkbon';

export type Tabel = { bladen: string[]; blad: string; rijen: string[][] };
// Velden die in de lijst terechtkomen, plus drie hulpvelden die alleen bij het inlezen helpen
// (korte tekst als reserve-omschrijving, prijs per 100/1000 en verwijderde artikelen).
export type Veld = keyof ArtikelRij | 'short_name' | 'price_per' | 'removed' | 'pack_unit' | 'pack_size';
export const velden: { veld: Veld; naam: string; verplicht?: boolean; woorden: string[] }[] = [
  { veld: 'code', naam: 'Artikelnummer', verplicht: true, woorden: ['artikelnummer', 'artikelnr', 'art.nr', 'artnr', 'code', 'artikelcode', 'sku', 'item', 'nummer', 'nr'] },
  { veld: 'name', naam: 'Omschrijving', verplicht: true, woorden: ['omschrijving', 'naam', 'artikel', 'description', 'product', 'benaming', 'artikelomschrijving'] },
  { veld: 'short_name', naam: 'Korte tekst (reserve als omschrijving leeg is)', woorden: ['kortetekst', 'korte tekst', 'korte omschrijving', 'zoeknaam'] },
  { veld: 'unit', naam: 'Eenheid', woorden: ['eenheid', 'eenh', 'unit', 'eh', 'verpakking', 'per'] },
  { veld: 'pack_unit', naam: 'Verpakking (bijv. koker, rol)', woorden: ['verpakkingseenheid', 'verpakking', 'besteleenheid'] },
  { veld: 'pack_size', naam: 'Inhoud verpakking', woorden: ['verpakkingsgrootte', 'inhoud', 'verpakkingsinhoud'] },
  { veld: 'category', naam: 'Groep', woorden: ['groep', 'categorie', 'category', 'artikelgroep', 'soort', 'hoofdgroep'] },
  { veld: 'supplier', naam: 'Leverancier', woorden: ['leverancier', 'supplier', 'merk', 'fabrikant', 'brand'] },
  { veld: 'cost_price', naam: 'Inkoopprijs', woorden: ['inkoopprijs', 'ik', 'inkoop', 'netto', 'nettoprijs', 'kostprijs', 'cost'] },
  { veld: 'sale_price', naam: 'Verkoopprijs', woorden: ['verkoopprijs', 'vk1', 'vk', 'verkoop', 'bruto', 'brutoprijs', 'adviesprijs', 'prijs', 'price'] },
  { veld: 'price_per', naam: 'Prijs geldt per (1, 100 of 1000 stuks)', woorden: ['prijseenheid', 'prijs per', 'per aantal'] },
  { veld: 'removed', naam: 'Verwijderd (regel overslaan als hier iets staat)', woorden: ['verwijderdatum', 'verwijderd', 'vervallen', 'inactief'] },
];

const tekst = (c: unknown): string =>
  c == null ? '' : c instanceof Date ? c.toISOString().slice(0, 10) : String(c).trim();

function leesCsv(inhoud: string): string[][] {
  const regels = inhoud.replace(/^﻿/, '').split(/\r?\n/).filter(r => r.trim() !== '');
  const scheiding = (regels[0]?.split(';').length ?? 0) >= (regels[0]?.split(',').length ?? 0) ? ';' : ',';
  return regels.map(r => {
    const uit: string[] = []; let veld = '', binnen = false;
    for (let i = 0; i < r.length; i++) {
      const c = r[i];
      if (c === '"') { if (binnen && r[i + 1] === '"') { veld += '"'; i++; } else binnen = !binnen; }
      else if (c === scheiding && !binnen) { uit.push(veld.trim()); veld = ''; }
      else veld += c;
    }
    uit.push(veld.trim());
    return uit;
  });
}

export async function leesBestand(bestand: File, blad?: string): Promise<Tabel> {
  if (/\.csv$|\.txt$/i.test(bestand.name)) {
    return { bladen: ['CSV'], blad: 'CSV', rijen: leesCsv(await bestand.text()) };
  }
  if (!/\.xlsx$/i.test(bestand.name)) {
    throw new Error('Kies een Excel-bestand (.xlsx) of CSV. Een oud .xls-bestand eerst in Excel opslaan als .xlsx.');
  }
  let alle;
  try { alle = await readExcelFile(bestand); }
  catch (x) { throw new Error(`Dit Excel-bestand kan niet worden gelezen (${(x as Error).message}). Sla het in Excel opnieuw op als .xlsx en probeer het nog eens.`); }
  const bladen = alle.map(b => b.sheet);
  const gekozen = alle.find(b => b.sheet === blad) ?? alle.find(b => b.data.length > 0) ?? alle[0];
  return { bladen, blad: gekozen?.sheet ?? '', rijen: (gekozen?.data ?? []).map(r => r.map(tekst)) };
}

/** Zoek de kopregel (eerste regel binnen de eerste 15 met minstens 2 bekende kopjes). */
export function zoekKop(rijen: string[][]): number {
  for (let i = 0; i < Math.min(15, rijen.length); i++) {
    const n = rijen[i].filter(c => velden.some(v => v.woorden.includes(c.toLowerCase().replace(/[:\s]+$/, '')))).length;
    if (n >= 2) return i;
  }
  return 0;
}

/** Raad welke kolom bij welk veld hoort; -1 = niet gebruiken. */
export function raadKolommen(kop: string[]): Record<Veld, number> {
  const uit = {} as Record<Veld, number>;
  const bezet = new Set<number>();
  for (const v of velden) {
    const norm = kop.map(c => c.toLowerCase().trim());
    let i = norm.findIndex((c, k) => !bezet.has(k) && v.woorden.includes(c));
    if (i < 0 && !['price_per', 'removed', 'short_name', 'pack_unit', 'pack_size'].includes(v.veld))
      i = norm.findIndex((c, k) => !bezet.has(k) && c !== '' && !/opbouw|kenmerk|code$|korting/.test(c)
        && v.woorden.some(w => w.length > 3 && c.includes(w)));
    uit[v.veld] = i; if (i >= 0) bezet.add(i);
  }
  return uit;
}

// "€ 1.234,50" of "12,5" of 12.5 -> "1234.50" / "12.5"; anders leeg.
export function prijs(c: string): string {
  let s = c.replace(/[€\s]/g, '');
  if (s === '') return '';
  if (s.includes(',') && s.includes('.')) s = s.lastIndexOf(',') > s.lastIndexOf('.') ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  else s = s.replace(',', '.');
  return /^[0-9]+(\.[0-9]+)?$/.test(s) ? s : '';
}

// Zelfde eenheid, andere schrijfwijze (Stuk, st, Stuks) -> één vorm.
const eenheden: [RegExp, string][] = [
  [/^(st|st\.|stk|stuk|stuks|stuk\(s\)|pcs|pc)$/i, 'st'],
  [/^(m|m1|m¹|mtr|meter|m\.)$/i, 'm'],
  [/^(m2|m²|vierkante meter)$/i, 'm²'],
  [/^(m3|m³)$/i, 'm³'],
  [/^(uur|uur\.|u|hr|uren)$/i, 'uur'],
  [/^(ltr|liter|l)$/i, 'l'],
];
export const eenheid = (u: string) => eenheden.find(([r]) => r.test(u.trim()))?.[1] ?? u.trim();

/** Prijs delen door "per 100" of "per 1000"; hooguit 4 decimalen (zoals de database). */
function perStuk(p: string, per: string): string {
  const n = Number(prijs(per) || '1');
  if (!p || !(n > 1)) return p;
  return String(Number((Number(p) / n).toFixed(4)));
}

export type Resultaat = { goed: ArtikelRij[]; overgeslagen: number; verwijderd: number; kopregels: number; omgerekend: number };
export function maakArtikelen(rijen: string[][], kopRegel: number, kolom: Record<Veld, number>): Resultaat {
  const goed: ArtikelRij[] = []; let overgeslagen = 0, verwijderd = 0, kopregels = 0, omgerekend = 0;
  const pak = (r: string[], v: Veld) => (kolom[v] >= 0 ? (r[kolom[v]] ?? '').trim() : '');
  for (const r of rijen.slice(kopRegel + 1)) {
    if (r.every(c => c === '')) continue;
    if (pak(r, 'removed')) { verwijderd++; continue; }
    const code = pak(r, 'code'), lang = pak(r, 'name'), kort = pak(r, 'short_name');
    const unit = pak(r, 'unit'), inkoop = prijs(pak(r, 'cost_price')), verkoop = prijs(pak(r, 'sale_price'));
    // Alleen een korte tekst, geen eenheid en geen prijs: dat is een kopje (bijv. "HULPMATERIALEN").
    if (code && !lang && kort && !unit && !inkoop && !verkoop) { kopregels++; continue; }
    // Omschrijving met de korte tekst erachter, zodat monteurs op allebei kunnen zoeken.
    let name = lang || kort;
    const lo = lang.toLowerCase(), ko = kort.toLowerCase();
    if (lang && kort && !lo.includes(ko) && !ko.includes(lo)) name = `${lang} (${kort})`;
    if (!code || !name) { overgeslagen++; continue; }
    const a: ArtikelRij = { code, name: name.slice(0, 300) };
    if (unit) a.unit = eenheid(unit);
    // Per stuk, en de verpakking is precies één stuk (kit: 1 koker)? Dan is de verpakking de eenheid.
    const pak1 = eenheid(pak(r, 'pack_unit')), inhoud = Number(prijs(pak(r, 'pack_size')) || '0');
    if (pak1 && pak1 !== 'st' && inhoud === 1 && (!a.unit || a.unit === 'st') && !/^[0-9]/.test(pak1)) a.unit = pak1.toLowerCase();
    for (const v of ['category', 'supplier'] as const) { const w = pak(r, v); if (w) a[v] = w; }
    const per = pak(r, 'price_per');
    if (inkoop) a.cost_price = perStuk(inkoop, per);
    if (verkoop) a.sale_price = perStuk(verkoop, per);
    if ((inkoop || verkoop) && Number(prijs(per) || '1') > 1) omgerekend++;
    goed.push(a);
  }
  return { goed, overgeslagen, verwijderd, kopregels, omgerekend };
}
