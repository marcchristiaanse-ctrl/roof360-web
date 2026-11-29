// PDF van de daktekening: de tekening zoals je hem ziet (met de lagen die aan staan), het gebouw en een
// tabel met de daken. Wordt in de browser gemaakt uit de opgeslagen tekening, dus je kunt hem altijd opnieuw
// maken. Om in te tekenen of naar een klant te sturen.
//
// jsPDF en svg2pdf worden pas geladen als je op de knop drukt, zodat de app zelf klein blijft.

export type PdfRij = { naam: string; helling: string; vanBoven: string; echt: string };
export type PdfGegevens = {
  bedrijf?: string;
  adres: string;
  regels: [string, string][];   // Roof360-code, BAG-pand, versie, schaal ...
  rijen: PdfRij[];
  totalen: [string, string][];  // "Totaal daken, van boven" -> "301 m²"
  bestandsnaam: string;
};

// De standaardletter van een PDF kent geen ≈ en ✓: die schrijven we anders.
const pdfTekst = (t: string) => t.replace(/≈\s?/g, '± ').replace(/✓\s?/g, '');

// Stijlen uit de CSS-bestanden direct op elk element zetten: svg2pdf leest geen losse CSS.
const EIGENSCHAPPEN = ['fill', 'fill-opacity', 'stroke', 'stroke-width', 'stroke-opacity', 'stroke-dasharray',
  'stroke-linejoin', 'stroke-linecap', 'opacity', 'font-size', 'font-weight', 'display', 'visibility'] as const;

function kloonMetStijl(svg: SVGSVGElement): SVGSVGElement {
  const kloon = svg.cloneNode(true) as SVGSVGElement;
  const bron = [svg, ...Array.from(svg.querySelectorAll('*'))];
  const doel = [kloon, ...Array.from(kloon.querySelectorAll('*'))];
  bron.forEach((el, i) => {
    const stijl = getComputedStyle(el);
    const d = doel[i] as SVGElement;
    for (const e of EIGENSCHAPPEN) {
      const w = stijl.getPropertyValue(e);
      if (w) d.style.setProperty(e, w);
    }
    if (d.tagName === 'text') {
      d.textContent = pdfTekst(d.textContent ?? '');
      d.style.setProperty('font-family', 'helvetica');
      // svg2pdf kent alleen normal en bold.
      d.style.setProperty('font-weight', Number(stijl.fontWeight) >= 600 || stijl.fontWeight === 'bold' ? 'bold' : 'normal');
    }
    // Onzichtbare aantikstroken en lege tekst hoeven niet in de PDF.
    if (d.getAttribute('stroke') === 'transparent') d.remove();
  });
  kloon.removeAttribute('class');
  return kloon;
}

export async function maakDaktekeningPdf(svg: SVGSVGElement, g: PdfGegevens) {
  const [{ jsPDF }, { svg2pdf }] = await Promise.all([import('jspdf'), import('svg2pdf.js')]);
  const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });
  const L = 15, B = 180; // linkermarge en breedte
  let y = 18;

  doc.setTextColor(10, 26, 46);
  doc.setFont('helvetica', 'bold'); doc.setFontSize(18);
  doc.text('Daktekening', L, y);
  if (g.bedrijf) {
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(100, 100, 110);
    doc.text(g.bedrijf, L + B, y, { align: 'right' });
  }
  y += 7;
  doc.setTextColor(10, 26, 46); doc.setFont('helvetica', 'normal'); doc.setFontSize(11);
  doc.splitTextToSize(g.adres, B).forEach((r: string) => { doc.text(r, L, y); y += 5; });
  y += 1;
  doc.setFontSize(8.5); doc.setTextColor(90, 90, 100);
  for (const [k, w] of g.regels) { doc.text(`${k}: ${w}`, L, y); y += 4; }
  y += 2;

  // De tekening, zo groot mogelijk binnen het kader, met de juiste verhouding.
  const vb = svg.viewBox.baseVal;
  const maxH = 150;
  let w = B, h = vb.height / vb.width * B;
  if (h > maxH) { h = maxH; w = vb.width / vb.height * maxH; }
  const x = L + (B - w) / 2;
  doc.setDrawColor(220, 224, 230); doc.setLineWidth(0.2);
  doc.roundedRect(L, y, B, h + 6, 2, 2);
  const kloon = kloonMetStijl(svg);
  // svg2pdf heeft het element in de pagina nodig om tekstmaten te kunnen meten.
  kloon.style.position = 'absolute'; kloon.style.left = '-10000px';
  document.body.appendChild(kloon);
  try { await svg2pdf(kloon, doc, { x, y: y + 3, width: w, height: h }); } finally { kloon.remove(); }
  // Noordpijl: de tekening staat altijd met het noorden boven.
  const nx = L + B - 8, ny = y + 6;
  doc.setFillColor(10, 26, 46);
  doc.triangle(nx, ny, nx - 2, ny + 5, nx + 2, ny + 5, 'F');
  doc.setFontSize(7); doc.setTextColor(10, 26, 46); doc.text('N', nx, ny + 9, { align: 'center' });
  y += h + 12;

  // Tabel met de daken.
  const kol = [L, L + 70, L + 100, L + 140];
  const kop = () => {
    doc.setFont('helvetica', 'bold'); doc.setFontSize(9); doc.setTextColor(10, 26, 46);
    ['Dak', 'Helling', 'Van boven', 'Echt dakvlak'].forEach((t, i) => doc.text(t, kol[i] + (i ? 30 : 0), y, { align: i ? 'right' : 'left' }));
    y += 1.5; doc.setDrawColor(10, 26, 46); doc.line(L, y, L + 170, y); y += 4.5;
    doc.setFont('helvetica', 'normal');
  };
  kop();
  for (const r of g.rijen) {
    if (y > 280) { doc.addPage(); y = 18; kop(); }
    doc.setTextColor(40, 40, 50);
    [r.naam, r.helling, r.vanBoven, r.echt].forEach((t, i) => doc.text(pdfTekst(t), kol[i] + (i ? 30 : 0), y, { align: i ? 'right' : 'left' }));
    y += 5;
  }
  doc.setDrawColor(200, 200, 205); doc.line(L, y - 3, L + 170, y - 3); y += 1;
  doc.setFont('helvetica', 'bold');
  for (const [k, t] of g.totalen) {
    if (y > 285) { doc.addPage(); y = 18; }
    doc.text(k, L, y); doc.text(t, L + 170, y, { align: 'right' }); y += 5;
  }
  doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5); doc.setTextColor(120, 120, 130);
  const voet = 'Lengtes met ± zijn berekend uit de tekening (ongeveer 0,5 m nauwkeurig); zonder ± zijn ze ingemeten of op schaal gebracht. '
    + 'Lengtes van bovenaf gezien. Gemaakt met Roof360 op ' + new Date().toLocaleString('nl-NL', { dateStyle: 'long', timeStyle: 'short' }) + '.';
  doc.text(doc.splitTextToSize(voet, B - 5), L, 288);
  doc.save(g.bestandsnaam);
}
