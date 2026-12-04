// Klantversie van een werkbon als PDF (A4), voor de klant en als bijlage bij de factuur.
// Alles wordt in de browser gemaakt; bedragen komen uit de database (work_order_price), hier alleen getoond.
import type { Melding, Prijs, Regel, Werkbon } from './werkbon';
import { euro, soortNaam, statusNamen } from './werkbon';

export type PdfFoto = { url: string; toelichting: string };
export type WerkbonPdfGegevens = {
  bon: Werkbon; melding: Melding | null; adres: string; bedrijf: string; monteur: string | null;
  regels: Regel[]; prijs: Prijs | null; fotos: PdfFoto[];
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

export async function maakWerkbonPdf(g: WerkbonPdfGegevens): Promise<void> {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });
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
    ['Adres', g.adres], ['Onderwerp', g.bon.title],
    ...(g.melding ? [['Melding', `${g.melding.number} van ${datumLang(g.melding.reported_at)}`] as [string, string]] : []),
    ...(g.melding?.contact_name ? [['Contactpersoon', g.melding.contact_name] as [string, string]] : []),
    ...(g.monteur ? [['Monteur', g.monteur] as [string, string]] : []),
    ['Status', statusNamen[g.bon.status] + (g.bon.completed_at ? ` op ${datumLang(g.bon.completed_at)}` : '')],
  ].filter(([, w]) => w) as [string, string][];
  doc.setFontSize(9.5);
  for (const [k, w] of gegevens) {
    const rijen = doc.splitTextToSize(w, B - 40) as string[];
    ruimte(rijen.length * 4.6);
    doc.setFont('helvetica', 'bold'); doc.setTextColor(...GRIJS); doc.text(k, L, y);
    doc.setFont('helvetica', 'normal'); doc.setTextColor(30, 35, 45); doc.text(rijen, L + 40, y);
    y += rijen.length * 4.6;
  }

  if (g.melding?.description) { kopje('Melding'); alinea(g.melding.description); }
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
      tot('Subtotaal', euro(p.subtotal)); tot(`Btw ${getal(p.vat_pct)}%`, euro(p.vat)); tot('Totaal', euro(p.total), true);
      if (p.missing_prices > 0) { doc.setFont('helvetica', 'italic'); doc.setFontSize(8); doc.setTextColor(...GRIJS); doc.text('Regels zonder prijs (—) zijn nog niet meegerekend.', L + B, y, { align: 'right' }); y += 5; }
    }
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
        const tekst = f.toelichting ? doc.splitTextToSize(f.toelichting, W) as string[] : [];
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

  // Voettekst op elke pagina
  const n = doc.getNumberOfPages();
  for (let i = 1; i <= n; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5); doc.setTextColor(140, 145, 155);
    doc.text(`${g.bedrijf} · werkbon ${g.bon.number}`, L, 290);
    doc.text(`Pagina ${i} van ${n}`, L + B, 290, { align: 'right' });
  }
  doc.save(`Werkbon ${g.bon.number}.pdf`);
}
