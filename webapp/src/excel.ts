// Een materiaallijst lezen uit Excel (.xlsx) of CSV, helemaal in de browser.
// Het bestand zelf gaat niet naar de server; alleen de gekozen kolommen per artikel.
import readExcelFile from 'read-excel-file/browser';
import type { ArtikelRij } from './werkbon';

export type Tabel = { bladen: string[]; blad: string; rijen: string[][] };
export type Veld = keyof ArtikelRij;
export const velden: { veld: Veld; naam: string; verplicht?: boolean; woorden: string[] }[] = [
  { veld: 'code', naam: 'Artikelnummer', verplicht: true, woorden: ['artikelnummer', 'artikelnr', 'art.nr', 'artnr', 'code', 'artikelcode', 'sku', 'item', 'nummer', 'nr'] },
  { veld: 'name', naam: 'Omschrijving', verplicht: true, woorden: ['omschrijving', 'naam', 'artikel', 'description', 'product', 'benaming', 'artikelomschrijving'] },
  { veld: 'unit', naam: 'Eenheid', woorden: ['eenheid', 'unit', 'eh', 'verpakking', 'per'] },
  { veld: 'category', naam: 'Groep', woorden: ['groep', 'categorie', 'category', 'artikelgroep', 'soort', 'hoofdgroep'] },
  { veld: 'supplier', naam: 'Leverancier', woorden: ['leverancier', 'supplier', 'merk', 'fabrikant', 'brand'] },
  { veld: 'cost_price', naam: 'Inkoopprijs', woorden: ['inkoopprijs', 'inkoop', 'netto', 'nettoprijs', 'kostprijs', 'cost'] },
  { veld: 'sale_price', naam: 'Verkoopprijs', woorden: ['verkoopprijs', 'verkoop', 'bruto', 'brutoprijs', 'adviesprijs', 'prijs', 'price'] },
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
    if (i < 0) i = norm.findIndex((c, k) => !bezet.has(k) && c !== '' && v.woorden.some(w => w.length > 3 && c.includes(w)));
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

export function maakArtikelen(rijen: string[][], kopRegel: number, kolom: Record<Veld, number>): { goed: ArtikelRij[]; overgeslagen: number } {
  const goed: ArtikelRij[] = []; let overgeslagen = 0;
  const pak = (r: string[], v: Veld) => (kolom[v] >= 0 ? (r[kolom[v]] ?? '').trim() : '');
  for (const r of rijen.slice(kopRegel + 1)) {
    if (r.every(c => c === '')) continue;
    const code = pak(r, 'code'), name = pak(r, 'name');
    if (!code || !name) { overgeslagen++; continue; }
    const a: ArtikelRij = { code, name };
    for (const v of ['unit', 'category', 'supplier'] as const) { const w = pak(r, v); if (w) a[v] = w; }
    for (const v of ['cost_price', 'sale_price'] as const) { const w = prijs(pak(r, v)); if (w) a[v] = w; }
    goed.push(a);
  }
  return { goed, overgeslagen };
}
