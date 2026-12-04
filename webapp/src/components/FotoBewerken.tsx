// Foto bewerken: een pijl, cirkel of eigen lijn op de foto zetten, zodat de opdrachtgever ziet waar het om gaat.
// Alles gebeurt op de telefoon; het resultaat is een nieuwe JPEG.
import { IonButton, IonButtons, IonContent, IonHeader, IonModal, IonSpinner, IonTitle, IonToolbar } from '@ionic/react';
import { useEffect, useRef, useState } from 'react';
import './FotoBewerken.css';

type Punt = { x: number; y: number };
type Vorm = { soort: 'pijl' | 'cirkel' | 'lijn'; kleur: string; punten: Punt[] };
type Gereedschap = Vorm['soort'];

const KLEUREN = ['#e5322d', '#ffd400', '#ffffff'];

export function tekenVorm(ctx: CanvasRenderingContext2D, v: Vorm, dikte: number) {
  ctx.strokeStyle = v.kleur; ctx.fillStyle = v.kleur;
  ctx.lineWidth = dikte; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  // Donkere rand eromheen, zodat rood en geel op elke achtergrond goed te zien zijn.
  ctx.shadowColor = 'rgba(0,0,0,0.55)'; ctx.shadowBlur = dikte * 0.8;
  const [a, b] = [v.punten[0], v.punten[v.punten.length - 1]];
  if (!a || !b) return;
  if (v.soort === 'lijn') {
    ctx.beginPath(); ctx.moveTo(a.x, a.y);
    for (const p of v.punten.slice(1)) ctx.lineTo(p.x, p.y);
    ctx.stroke();
  } else if (v.soort === 'cirkel') {
    const rx = Math.abs(b.x - a.x) / 2, ry = Math.abs(b.y - a.y) / 2;
    if (rx < 1 && ry < 1) return;
    ctx.beginPath(); ctx.ellipse((a.x + b.x) / 2, (a.y + b.y) / 2, Math.max(rx, 1), Math.max(ry, 1), 0, 0, Math.PI * 2); ctx.stroke();
  } else {
    const hoek = Math.atan2(b.y - a.y, b.x - a.x), lengte = Math.hypot(b.x - a.x, b.y - a.y);
    if (lengte < 2) return;
    const punt = Math.min(dikte * 4.5, lengte * 0.5);
    const voet = { x: b.x - Math.cos(hoek) * punt * 0.8, y: b.y - Math.sin(hoek) * punt * 0.8 };
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(voet.x, voet.y); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(b.x, b.y);
    ctx.lineTo(b.x - Math.cos(hoek - 0.45) * punt, b.y - Math.sin(hoek - 0.45) * punt);
    ctx.lineTo(b.x - Math.cos(hoek + 0.45) * punt, b.y - Math.sin(hoek + 0.45) * punt);
    ctx.closePath(); ctx.fill();
  }
  ctx.shadowBlur = 0;
}

export function FotoBewerken({ url, open, sluit, bewaar }: {
  url: string | null; open: boolean; sluit: () => void; bewaar: (b: Blob) => Promise<void>;
}) {
  const doek = useRef<HTMLCanvasElement>(null);
  const [beeld, setBeeld] = useState<HTMLImageElement | null>(null);
  const [vormen, setVormen] = useState<Vorm[]>([]);
  const [bezig, setBezig] = useState<Vorm | null>(null);
  const [gereedschap, setGereedschap] = useState<Gereedschap>('pijl');
  const [kleur, setKleur] = useState(KLEUREN[0]);
  const [opslaan, setOpslaan] = useState(false);
  const [fout, setFout] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !url) return;
    setVormen([]); setBezig(null); setBeeld(null); setFout(null);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => setBeeld(img);
    img.onerror = () => setFout('De foto kon niet worden geladen. Probeer het opnieuw als je bereik hebt.');
    img.src = url;
  }, [open, url]);

  const dikte = beeld ? Math.max(4, Math.round(Math.max(beeld.naturalWidth, beeld.naturalHeight) / 160)) : 6;

  useEffect(() => {
    const c = doek.current;
    if (!c || !beeld) return;
    c.width = beeld.naturalWidth; c.height = beeld.naturalHeight;
    const ctx = c.getContext('2d')!;
    ctx.drawImage(beeld, 0, 0);
    for (const v of [...vormen, ...(bezig ? [bezig] : [])]) tekenVorm(ctx, v, dikte);
  }, [beeld, vormen, bezig, dikte]);

  const punt = (e: React.PointerEvent<HTMLCanvasElement>): Punt => {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: (e.clientX - r.left) * e.currentTarget.width / r.width, y: (e.clientY - r.top) * e.currentTarget.height / r.height };
  };

  async function klaar() {
    if (!doek.current) return;
    setOpslaan(true); setFout(null);
    try {
      const blob = await new Promise<Blob | null>(r => doek.current!.toBlob(r, 'image/jpeg', 0.88));
      if (!blob) throw new Error('De foto kon niet worden gemaakt.');
      await bewaar(blob);
      sluit();
    } catch (x) { setFout((x as Error).message); }
    finally { setOpslaan(false); }
  }

  return (
    <IonModal isOpen={open} onDidDismiss={sluit} className="r360-fb">
      <IonHeader>
        <IonToolbar>
          <IonButtons slot="start"><IonButton onClick={sluit} disabled={opslaan}>Annuleren</IonButton></IonButtons>
          <IonTitle>Foto bewerken</IonTitle>
          <IonButtons slot="end">
            <IonButton strong onClick={klaar} disabled={!beeld || vormen.length === 0 || opslaan}>
              {opslaan ? <IonSpinner name="crescent" /> : 'Bewaren'}
            </IonButton>
          </IonButtons>
        </IonToolbar>
      </IonHeader>
      <IonContent className="r360-fb__inhoud">
        <div className="r360-fb__werk">
          {fout && <p className="r360-fb__fout">{fout}</p>}
          {!beeld && !fout && <IonSpinner name="crescent" />}
          <canvas ref={doek} className="r360-fb__doek" hidden={!beeld}
            onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); const p = punt(e); setBezig({ soort: gereedschap, kleur, punten: [p, p] }); }}
            onPointerMove={e => {
              if (!bezig) return;
              const p = punt(e);
              setBezig({ ...bezig, punten: bezig.soort === 'lijn' ? [...bezig.punten, p] : [bezig.punten[0], p] });
            }}
            onPointerUp={() => { if (bezig) setVormen(v => [...v, bezig]); setBezig(null); }}
            onPointerCancel={() => setBezig(null)} />
        </div>
      </IonContent>
      <div className="r360-fb__balk">
        <div className="r360-fb__groep" role="group" aria-label="Wat teken je">
          {(['pijl', 'cirkel', 'lijn'] as const).map(g => (
            <button key={g} type="button" className={gereedschap === g ? 'is-aan' : ''} onClick={() => setGereedschap(g)}>
              {g === 'pijl' ? '➜ Pijl' : g === 'cirkel' ? '◯ Cirkel' : '✎ Tekenen'}
            </button>
          ))}
        </div>
        <div className="r360-fb__groep" role="group" aria-label="Kleur">
          {KLEUREN.map(k => (
            <button key={k} type="button" aria-label={`Kleur ${k}`} className={`r360-fb__kleur ${kleur === k ? 'is-aan' : ''}`}
              style={{ background: k }} onClick={() => setKleur(k)} />
          ))}
          <button type="button" disabled={!vormen.length} onClick={() => setVormen(v => v.slice(0, -1))}>↶ Terug</button>
        </div>
      </div>
    </IonModal>
  );
}
