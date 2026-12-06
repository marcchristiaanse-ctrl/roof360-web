// Klantversie van een werkbon als PDF (A4), voor de klant en als bijlage bij de factuur.
// Alles wordt in de browser gemaakt; bedragen komen uit de database (work_order_price), hier alleen getoond.
import type { Melding, Prijs, Regel, Werkbon } from './werkbon';
import { euro, soortNaam, statusNamen } from './werkbon';

import type { jsPDF as JsPdf } from 'jspdf';
import { faseNamen, opdrachtgeverAdres, type FotoFase, type Opdrachtgever } from './werkbon';
import type { DakDeel, RDPunt } from './gegevens';
import { korteNaam } from './components/DakTekening';

/** Daktekening met de plekken van de lekken (oranje, genummerd als het er meer zijn). */
export type PdfTekening = { delen: DakDeel[]; lekken: { x: number; y: number; dak?: string | null }[]; automatisch?: boolean };

export type PdfFoto = { url: string; toelichting: string; fase?: FotoFase | null };
export type WerkbonPdfGegevens = {
  bon: Werkbon; melding: Melding | null; adres: string; bedrijf: string; monteur: string | null;
  regels: Regel[]; prijs: Prijs | null; fotos: PdfFoto[]; opdrachtgever?: Opdrachtgever | null; besteller?: string | null;
  tekening?: PdfTekening | null;
  klantLink?: string | null;   // klantpagina van dit pand (zonder inloggen)
  handtekening?: string | null; // link naar de handtekening van de klant (migratie 0028)
  uitleg?: string | null;       // korte uitleg voor de klant, alleen als die voor de mail aan staat (migratie 0030)
};

const NAVY: [number, number, number] = [1, 33, 66];
const GRIJS: [number, number, number] = [95, 100, 110];
const datumLang = (iso: string | null | undefined) => iso ? new Date(iso).toLocaleDateString('nl-NL', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
const getal = (n: number) => n.toLocaleString('nl-NL', { maximumFractionDigits: 2 });
const blokTekst: Record<string, string> = { evening: 'avond', weekend: 'weekend', holiday: 'feestdag' };

/** Foto ophalen en verkleinen tot JPEG voor in de PDF. */
async function fotoData(url: string): Promise<{ data: string; b: number; h: number } | null> {
  try {
    const blob = await (await fetch(url)).blob();
    const beeld = await createImageBitmap(blob);
    const s = Math.min(1, 1200 / Math.max(beeld.width, beeld.height));
    const c = document.createElement('canvas');
    c.width = Math.round(beeld.width * s); c.height = Math.round(beeld.height * s);
    c.getContext('2d')!.drawImage(beeld, 0, 0, c.width, c.height);
    beeld.close();
    return { data: c.toDataURL('image/jpeg', 0.82), b: c.width, h: c.height };
  } catch { return null; }
}

/** De klantversie als PDF-bestand (om te delen of te bewaren). */
export async function maakWerkbonPdf(g: WerkbonPdfGegevens): Promise<File> {
  return maakWerkbonnenPdf([g], `Werkbon ${g.bon.number}.pdf`);
}
/** Eén PDF met meerdere werkbonnen, elk vanaf een nieuwe pagina (bijvoorbeeld bij het factureren). */
export async function maakWerkbonnenPdf(lijst: WerkbonPdfGegevens[], naam: string): Promise<File> {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });
  const delen: { van: number; tot: number; g: WerkbonPdfGegevens }[] = [];
  for (const [i, g] of lijst.entries()) {
    if (i > 0) doc.addPage();
    const van = doc.getNumberOfPages();
    await tekenBon(doc, g);
    delen.push({ van, tot: doc.getNumberOfPages(), g });
  }
  // Voettekst op elke pagina, per bon geteld
  for (const { van, tot, g } of delen) {
    for (let i = van; i <= tot; i++) {
      doc.setPage(i);
      doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5); doc.setTextColor(140, 145, 155);
      doc.text(`${g.bedrijf} · werkbon ${g.bon.number}`, 15, 290);
      doc.text(`Pagina ${i - van + 1} van ${tot - van + 1}`, 195, 290, { align: 'right' });
    }
  }
  return new File([doc.output('blob')], naam, { type: 'application/pdf' });
}

/** Delen (mail, WhatsApp, AirDrop) waar het kan; anders downloaden. */
export async function deelOfBewaar(bestand: File, tekst: string): Promise<'gedeeld' | 'bewaard' | 'gestopt'> {
  const n = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (n.share && n.canShare?.({ files: [bestand] })) {
    try { await n.share({ files: [bestand], title: bestand.name.replace(/\.pdf$/, ''), text: tekst }); return 'gedeeld'; }
    catch (x) { if ((x as Error).name === 'AbortError') return 'gestopt'; }
  }
  bewaarBestand(bestand);
  return 'bewaard';
}
export function bewaarBestand(bestand: Blob & { name?: string }, naam = bestand.name ?? 'bestand') {
  const url = URL.createObjectURL(bestand);
  const a = document.createElement('a'); a.href = url; a.download = naam; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

async function tekenBon(doc: JsPdf, g: WerkbonPdfGegevens) {
  const L = 15, B = 180, ONDER = 280;
  let y = 18;
  const nieuwePagina = () => { doc.addPage(); y = 18; };
  const ruimte = (h: number) => { if (y + h > ONDER) nieuwePagina(); };
  const kopje = (t: string) => {
    ruimte(14); y += 3;
    doc.setFont('helvetica', 'bold'); doc.setFontSize(11); doc.setTextColor(...NAVY);
    doc.text(t, L, y); y += 1.8; doc.setDrawColor(...NAVY); doc.setLineWidth(0.3); doc.line(L, y, L + B, y); y += 5;
  };
  const alinea = (t: string, grootte = 10) => {
    doc.setFont('helvetica', 'normal'); doc.setFontSize(grootte); doc.setTextColor(30, 35, 45);
    for (const r of doc.splitTextToSize(t, B) as string[]) { ruimte(5); doc.text(r, L, y); y += grootte * 0.45; }
    y += 1.5;
  };
  const veld = (label: string, t: string | null | undefined) => {
    if (!t?.trim()) return;
    ruimte(10);
    doc.setFont('helvetica', 'bold'); doc.setFontSize(9); doc.setTextColor(...GRIJS); doc.text(label, L, y); y += 4.5;
    alinea(t.trim());
  };

  // Kop
  doc.setFillColor(...NAVY); doc.rect(0, 0, 210, 30, 'F');
  doc.setTextColor(255, 255, 255); doc.setFont('helvetica', 'bold'); doc.setFontSize(20);
  doc.text('Werkbon', L, 15);
  doc.setFontSize(11); doc.setFont('helvetica', 'normal'); doc.text(g.bon.number, L, 22);
  doc.setFont('helvetica', 'bold'); doc.setFontSize(12); doc.text(g.bedrijf, L + B, 15, { align: 'right' });
  doc.setFont('helvetica', 'normal'); doc.setFontSize(9);
  doc.text(datumLang(g.bon.completed_at ?? g.bon.updated_at), L + B, 22, { align: 'right' });
  y = 40;

  // Gegevens in twee kolommen
  const gegevens: [string, string][] = [
    ...(g.opdrachtgever ? [['Opdrachtgever', [g.opdrachtgever.company_name, ...opdrachtgeverAdres(g.opdrachtgever)].join('\n')] as [string, string]] : []),
    ...(g.besteller ? [['Besteld door', g.besteller] as [string, string]] : []),
    ...(g.bon.client_reference ? [['Uw referentie', g.bon.client_reference] as [string, string]] : []),
    ['Adres', g.adres], ['Onderwerp', g.bon.title],
    ...(g.melding ? [['Melding', `${g.melding.number} van ${datumLang(g.melding.reported_at)}`] as [string, string]] : []),
    ...(g.melding?.contact_name ? [['Contactpersoon', g.melding.contact_name] as [string, string]] : []),
    ...(g.monteur ? [['Monteur', g.monteur] as [string, string]] : []),
    ['Status', statusNamen[g.bon.status] + (g.bon.completed_at ? ` op ${datumLang(g.bon.completed_at)}` : '')],
  ].filter(([, w]) => w) as [string, string][];
  doc.setFontSize(9.5);
  for (const [k, w] of gegevens) {
    const rijen = w.split('\n').flatMap(d => doc.splitTextToSize(d, B - 40) as string[]);
    ruimte(rijen.length * 4.6);
    doc.setFont('helvetica', 'bold'); doc.setTextColor(...GRIJS); doc.text(k, L, y);
    doc.setFont('helvetica', 'normal'); doc.setTextColor(30, 35, 45); doc.text(rijen, L + 40, y);
    y += rijen.length * 4.6;
  }

  // In het kort: wat er aan de hand was en wat we gedaan hebben (kantoor zet dit aan of uit).
  if (g.uitleg?.trim()) {
    doc.setFontSize(10);
    const rijen = doc.splitTextToSize(g.uitleg.trim(), B - 8) as string[];
    const h = 9 + rijen.length * 4.6;
    y += 4; ruimte(h);
    doc.setFillColor(234, 243, 252); doc.setDrawColor(30, 95, 168); doc.setLineWidth(0.3);
    doc.roundedRect(L, y, B, h, 2, 2, 'FD');
    doc.setFont('helvetica', 'bold'); doc.setFontSize(9.5); doc.setTextColor(...NAVY);
    doc.text('In het kort', L + 4, y + 5.5);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(10); doc.setTextColor(30, 35, 45);
    doc.text(rijen, L + 4, y + 10.5);
    y += h + 2;
  }

  if (g.melding?.description) { kopje('Melding'); alinea(g.melding.description); }

  // Daktekening met de plek van het lek
  const delen = (g.tekening?.delen ?? []).filter(d => d.rings?.[0]?.length >= 3);
  if (delen.length) {
    const pts = delen.flatMap(d => d.rings[0]);
    const minX = Math.min(...pts.map(p => p.x)), maxX = Math.max(...pts.map(p => p.x));
    const minY = Math.min(...pts.map(p => p.y)), maxY = Math.max(...pts.map(p => p.y));
    const maxH = 85, schaal = Math.min(B / Math.max(maxX - minX, 0.1), maxH / Math.max(maxY - minY, 0.1));
    const h = (maxY - minY) * schaal, w = (maxX - minX) * schaal;
    ruimte(h + 26);
    const lekken = g.tekening!.lekken ?? [];
    const daken = [...new Set(lekken.map(l => l.dak).filter(Boolean))];
    kopje(lekken.length > 1 ? `Plekken van de lekken (${lekken.length})${daken.length ? ` · ${daken.join(', ')}` : ''}`
      : lekken.length ? `Plek van het lek${daken.length ? ` (${daken[0]})` : ''}` : 'Daktekening');
    const x0 = L + (B - w) / 2, y0 = y;
    const px = (p: RDPunt) => x0 + (p.x - minX) * schaal, py = (p: RDPunt) => y0 + (maxY - p.y) * schaal;
    const veelhoek = (r: RDPunt[], stijl: 'FD' | 'F') => {
      const d = r.slice(1).map((p, i) => [px(p) - px(r[i]), py(p) - py(r[i])]);
      doc.lines(d, px(r[0]), py(r[0]), [1, 1], stijl, true);
    };
    const opp = (d: DakDeel) => Math.abs(d.rings[0].reduce((s2, a, i, r) => { const b = r[(i + 1) % r.length]; return s2 + a.x * b.y - b.x * a.y; }, 0));
    doc.setLineWidth(0.3); doc.setDrawColor(...NAVY);
    for (const d of [...delen].sort((a, b) => opp(b) - opp(a))) {
      if (d.soort) doc.setFillColor(215, 222, 230); else if (d.kind === 'roof') doc.setFillColor(222, 241, 251); else doc.setFillColor(238, 242, 246);
      veelhoek(d.rings[0], 'FD');
      doc.setFillColor(255, 255, 255);
      for (const gat of d.rings.slice(1)) if (gat.length >= 3) veelhoek(gat, 'FD');
    }
    doc.setFont('helvetica', 'normal'); doc.setFontSize(7); doc.setTextColor(...NAVY);
    for (const d of delen) if (opp(d) * schaal * schaal > 120) doc.text(korteNaam(d), px(d.labelPoint), py(d.labelPoint), { align: 'center', baseline: 'middle' });
    lekken.forEach((lek, i) => {
      doc.setDrawColor(242, 138, 28); doc.setLineWidth(0.5); doc.circle(px(lek), py(lek), 3.2, 'S');
      doc.setFillColor(242, 138, 28); doc.setDrawColor(255, 255, 255); doc.setLineWidth(0.3); doc.circle(px(lek), py(lek), 1.5, 'FD');
      if (lekken.length > 1) {
        doc.setFont('helvetica', 'bold'); doc.setFontSize(8); doc.setTextColor(178, 94, 0);
        doc.text(String(i + 1), px(lek) + 3.8, py(lek) - 2.2);
      }
    });
    if (g.klantLink) doc.link(x0, y0, w, h, { url: g.klantLink });
    y = y0 + h + 5;
    doc.setFont('helvetica', 'italic'); doc.setFontSize(7.5); doc.setTextColor(...GRIJS);
    doc.text(`Bovenaanzicht, noorden boven.${lekken.length > 1 ? ' Oranje stippen = plekken van de lekken.' : lekken.length ? ' Oranje stip = plek van het lek.' : ''}${g.tekening!.automatisch ? ' Tekening automatisch gemaakt (BAG/AHN), kan afwijken.' : ''}`, L, y);
    y += 6;
  }
  if (g.klantLink) {
    ruimte(18);
    doc.setFillColor(255, 244, 230); doc.setDrawColor(242, 138, 28); doc.setLineWidth(0.4);
    doc.roundedRect(L, y, B, 13, 2, 2, 'FD');
    doc.setFont('helvetica', 'bold'); doc.setFontSize(9.5); doc.setTextColor(...NAVY);
    doc.text('Uw dak online: tekening, alle meldingen en wat we hebben gedaan', L + 4, y + 5.2);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); doc.setTextColor(30, 95, 168);
    doc.text('Klik hier of op de tekening. U hoeft niet in te loggen.', L + 4, y + 10);
    doc.link(L, y, B, 13, { url: g.klantLink });
    y += 18;
  }
  if (g.bon.findings || g.bon.cause || g.bon.solution || g.bon.work_performed || g.bon.repair_type || g.bon.follow_up_needed) {
    kopje('Bevindingen en oplossing');
    veld('Bevindingen', g.bon.findings);
    veld('Oorzaak', g.bon.cause);
    veld('Uitgevoerd werk', g.bon.solution ?? g.bon.work_performed);
    if (g.bon.repair_type) veld('Soort herstel', g.bon.repair_type === 'permanent' ? 'Definitief' : 'Tijdelijk');
    if (g.bon.follow_up_needed) veld('Vervolg nodig', g.bon.follow_up_note || 'Ja');
  }

  // Werkzaamheden en materiaal
  const metPrijs = !!g.prijs;
  const rijen = metPrijs
    ? g.prijs!.lines.map(r => ({
        oms: r.line_type === 'callout' ? r.description : `${r.description}${r.block && r.block !== 'normal' ? ` (${blokTekst[r.block] ?? r.block})` : ''}`,
        soort: r.line_type === 'callout' ? '' : soortNaam(r.line_type), aantal: `${getal(Number(r.quantity))} ${r.unit ?? ''}`.trim(),
        prijs: r.unit_price == null ? '—' : euro(r.unit_price), bedrag: r.amount == null ? '—' : euro(r.amount) }))
    : g.regels.map(r => ({ oms: r.description, soort: soortNaam(r.line_type), aantal: `${getal(Number(r.quantity))} ${r.unit ?? ''}`.trim(), prijs: '', bedrag: '' }));
  if (rijen.length) {
    kopje('Werkzaamheden en materiaal');
    const kol = metPrijs ? { oms: L, soort: L + 92, aantal: L + 135, prijs: L + 158, bedrag: L + B } : { oms: L, soort: L + 120, aantal: L + B, prijs: 0, bedrag: 0 };
    const kop = () => {
      doc.setFont('helvetica', 'bold'); doc.setFontSize(8.5); doc.setTextColor(...GRIJS);
      doc.text('Omschrijving', kol.oms, y); doc.text('Soort', kol.soort, y);
      doc.text('Aantal', kol.aantal, y, { align: 'right' });
      if (metPrijs) { doc.text('Prijs', kol.prijs, y, { align: 'right' }); doc.text('Bedrag', kol.bedrag, y, { align: 'right' }); }
      y += 5;
    };
    kop();
    doc.setFontSize(9.5);
    rijen.forEach((r, i) => {
      const oms = doc.splitTextToSize(r.oms, (metPrijs ? 88 : 115)) as string[];
      const h = oms.length * 4.4 + 1.6;
      if (y + h > ONDER) { nieuwePagina(); kop(); doc.setFontSize(9.5); }
      if (i % 2 === 0) { doc.setFillColor(243, 247, 252); doc.rect(L - 1, y - 3.6, B + 2, h, 'F'); }
      doc.setFont('helvetica', 'normal'); doc.setTextColor(30, 35, 45);
      doc.text(oms, kol.oms, y); doc.setTextColor(...GRIJS); doc.text(r.soort, kol.soort, y);
      doc.setTextColor(30, 35, 45); doc.text(r.aantal, kol.aantal, y, { align: 'right' });
      if (metPrijs) { doc.text(r.prijs, kol.prijs, y, { align: 'right' }); doc.text(r.bedrag, kol.bedrag, y, { align: 'right' }); }
      y += h;
    });
    if (metPrijs) {
      const p = g.prijs!;
      ruimte(22); y += 2; doc.setDrawColor(200, 205, 212); doc.line(L + 100, y - 2, L + B, y - 2); y += 2;
      const tot = (k: string, w: string, vet = false) => {
        doc.setFont('helvetica', vet ? 'bold' : 'normal'); doc.setFontSize(vet ? 11 : 9.5); doc.setTextColor(...(vet ? NAVY : [30, 35, 45] as [number, number, number]));
        doc.text(k, L + 135, y, { align: 'right' }); doc.text(w, L + B, y, { align: 'right' }); y += vet ? 6 : 5;
      };
      tot('Subtotaal', euro(p.subtotal)); tot(p.vat_reverse_charge ? 'Btw verlegd' : `Btw ${getal(p.vat_pct)}%`, euro(p.vat)); tot('Totaal', euro(p.total), true);
      if (p.missing_prices > 0) { doc.setFont('helvetica', 'italic'); doc.setFontSize(8); doc.setTextColor(...GRIJS); doc.text('Regels zonder prijs (—) zijn nog niet meegerekend.', L + B, y, { align: 'right' }); y += 5; }
    }
  }

  // Afgetekend door de klant
  if (g.bon.signed_by_name) {
    const hd = g.handtekening ? await fotoData(g.handtekening) : null;
    ruimte(hd ? 40 : 16);
    kopje('Afgetekend');
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5); doc.setTextColor(30, 35, 45);
    doc.text(`${g.bon.signed_by_name}${g.bon.signed_at ? ` · ${datumLang(g.bon.signed_at)}` : ''}`, L, y); y += 3;
    if (hd) {
      const h = 22, w = Math.min(70, h * hd.b / hd.h);
      doc.addImage(hd.data, 'JPEG', L, y, w, h, undefined, 'FAST');
      y += h + 4;
    } else y += 3;
  }

  // Foto's: twee naast elkaar, met toelichting eronder
  if (g.fotos.length) {
    const data = await Promise.all(g.fotos.map(f => fotoData(f.url)));
    ruimte(85); // kopje niet los onderaan de pagina, maar samen met de eerste foto's
    kopje(`Foto's (${g.fotos.length})`);
    const W = 87, G = 6;
    for (let i = 0; i < g.fotos.length; i += 2) {
      const paar = [0, 1].map(j => ({ f: g.fotos[i + j], d: data[i + j] })).filter(x => x.f);
      const maten = paar.map(({ f, d }) => {
        const h = d ? Math.min(W * d.h / d.b, 100) : 20;
        doc.setFontSize(8.5);
        const t = [f.fase ? faseNamen[f.fase] : '', f.toelichting].filter(Boolean).join(': ');
        const tekst = t ? doc.splitTextToSize(t, W) as string[] : [];
        return { h, tekst };
      });
      const rijH = Math.max(...maten.map(m => m.h + m.tekst.length * 3.8 + 4));
      ruimte(rijH);
      paar.forEach(({ d }, j) => {
        const x = L + j * (W + G), m = maten[j];
        if (d) {
          const w = Math.min(W, m.h * d.b / d.h);
          doc.addImage(d.data, 'JPEG', x + (W - w) / 2, y, w, m.h, undefined, 'FAST');
        } else { doc.setDrawColor(200, 205, 212); doc.rect(x, y, W, m.h); doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor(...GRIJS); doc.text('Foto niet beschikbaar', x + 3, y + 6); }
        doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); doc.setTextColor(30, 35, 45);
        if (m.tekst.length) doc.text(m.tekst, x, y + m.h + 4);
      });
      y += rijH + 2;
    }
  }
}
