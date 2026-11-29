// Foto's bij een project, dakvlak of detail, zoals iOS RoofMediaSectionView:
// kop "Foto's (n)", raster met miniaturen (2 naast elkaar, 4:3), "Foto maken" en "Uit Foto's".
// Een foto aantikken opent het fotoscherm (RoofMediaDetailSheet): bijschrift, "Opnemen in rapport",
// delen en verwijderen.
import {
  IonButton, IonButtons, IonContent, IonHeader, IonItem, IonLabel, IonList, IonModal, IonSpinner, IonText,
  IonTextarea, IonTitle, IonToggle, IonToolbar,
} from '@ionic/react';
import { useEffect, useRef, useState } from 'react';
import { fotoBewaren, fotoToevoegen, fotoVerwijderen, haalFotos, links, type Eigenaar, type Foto } from './media';

type Props = {
  t: string;
  eigenaar: Eigenaar | null;              // null: het detail bestaat nog niet (eerst opslaan)
  maakEigenaar?: () => Promise<Eigenaar | null>; // maakt het detail aan als dat nog niet bestaat
  titel?: (n: number) => string;
  naWijziging?: () => void | Promise<unknown>;  // iOS onMediaChanged (bijvoorbeeld onderdeel op Bezig)
  los?: boolean;                          // zonder eigen sectiekop/IonList (in een kaart)
};

export function FotoSectie({ t, eigenaar, maakEigenaar, titel = n => `Foto's (${n})`, naWijziging, los }: Props) {
  const [fotos, setFotos] = useState<Foto[]>([]);
  const [url, setUrl] = useState<Record<string, string>>({});
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState<string | null>(null);
  const [open, setOpen] = useState<Foto | null>(null);
  const camera = useRef<HTMLInputElement>(null);
  const album = useRef<HTMLInputElement>(null);

  async function laad(e = eigenaar) {
    if (!e) { setFotos([]); return; }
    try {
      const f = await haalFotos(e); setFotos(f);
      setUrl(await links(f.map(x => x.thumbnail_path ?? x.storage_path)));
    } catch (x) { setFout((x as Error).message); }
  }
  useEffect(() => { laad(); }, [eigenaar?.id]);

  async function toevoegen(lijst: FileList | null) {
    if (!lijst || lijst.length === 0) return;
    setFout(null); setBezig(true);
    try {
      const e = eigenaar ?? (await maakEigenaar?.()) ?? null;
      if (!e) return;
      let volgorde = fotos.reduce((m, f) => Math.max(m, f.sort_order), -1) + 1;
      for (const b of Array.from(lijst)) {
        try { await fotoToevoegen(t, e, b, volgorde++); }
        catch (x) { setFout(`Media kon niet worden geimporteerd: ${(x as Error).message}`); }
      }
      await laad(e);
      await naWijziging?.();
    } catch (x) { setFout((x as Error).message); }
    finally { setBezig(false); if (camera.current) camera.current.value = ''; if (album.current) album.current.value = ''; }
  }

  const inhoud = (
    <>
      {fotos.length === 0
        ? <IonItem lines={los ? 'none' : undefined}><IonLabel className="r360-detail-label">Nog geen foto's toegevoegd</IonLabel></IonItem>
        : <IonItem lines={los ? 'none' : undefined}><div className="r360-fotoraster">
          {fotos.map(f => (
            <button key={f.id} type="button" className="r360-fototegel" onClick={() => setOpen(f)} aria-label={f.caption || 'Foto'}>
              {url[f.thumbnail_path ?? f.storage_path] ? <img src={url[f.thumbnail_path ?? f.storage_path]} alt={f.caption || 'Foto'} loading="lazy" /> : <IonSpinner name="crescent" />}
            </button>
          ))}
        </div></IonItem>}
      <IonItem lines={los ? 'none' : undefined}>
        <div className="r360-fotoknoppen">
          <IonButton fill="clear" size="small" disabled={bezig} onClick={() => camera.current?.click()}>Foto maken</IonButton>
          <IonButton fill="clear" size="small" disabled={bezig} onClick={() => album.current?.click()}>🖼 Uit Foto's</IonButton>
          {bezig && <span className="r360-small r360-detail-label"><IonSpinner name="crescent" /> Media verwerken...</span>}
        </div>
      </IonItem>
      {fout && <IonItem lines="none"><IonText color="danger" className="r360-small ion-text-wrap">{fout}</IonText></IonItem>}
      <input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={e => toevoegen(e.target.files)} />
      <input ref={album} type="file" accept="image/*" multiple hidden onChange={e => toevoegen(e.target.files)} />
      <FotoScherm t={t} foto={open} sluit={() => setOpen(null)}
        gewijzigd={async () => { await laad(); await naWijziging?.(); }} />
    </>
  );
  if (los) return <div className="r360-fotolos"><div className="r360-row-title r360-small">{titel(fotos.length)}</div>{inhoud}</div>;
  return (<><div className="r360-section">{titel(fotos.length)}</div><IonList inset>{inhoud}</IonList></>);
}

// iOS RoofMediaDetailSheet
function FotoScherm({ t, foto, sluit, gewijzigd }: { t: string; foto: Foto | null; sluit: () => void; gewijzigd: () => Promise<void> }) {
  const [bijschrift, setBijschrift] = useState('');
  const [rapport, setRapport] = useState(true);
  const [beeld, setBeeld] = useState<string | null>(null);
  const [versie, setVersie] = useState<Foto | null>(null);
  const [vragen, setVragen] = useState(false);
  const [fout, setFout] = useState<string | null>(null);
  useEffect(() => {
    if (!foto) return;
    setBijschrift(foto.caption); setRapport(foto.include_in_report); setVersie(foto); setVragen(false); setFout(null); setBeeld(null);
    links([foto.storage_path]).then(l => setBeeld(l[foto.storage_path] ?? null)).catch(() => setFout('Deze foto is niet meer beschikbaar.'));
  }, [foto?.id]);

  async function bewaarMeta(w: { caption?: string; include_in_report?: boolean }) {
    if (!versie) return true;
    if ((w.caption === undefined || w.caption.trim() === versie.caption) && (w.include_in_report === undefined || w.include_in_report === versie.include_in_report)) return true;
    try { const n = await fotoBewaren(t, versie, { ...w, ...(w.caption !== undefined ? { caption: w.caption.trim() } : {}) }); setVersie(n); await gewijzigd(); return true; }
    catch (x) { setFout(`Mediawijziging kon niet worden opgeslagen: ${(x as Error).message}`); return false; }
  }
  async function delen() {
    if (!beeld) return;
    try {
      const blob = await (await fetch(beeld)).blob();
      const bestand = new File([blob], 'foto.jpg', { type: 'image/jpeg' });
      if (navigator.canShare?.({ files: [bestand] })) await navigator.share({ files: [bestand], title: bijschrift || 'Foto' });
      else window.open(beeld, '_blank');
    } catch { /* gebruiker brak delen af */ }
  }
  async function weg() {
    if (!versie) return;
    try { await fotoVerwijderen(t, versie); await gewijzigd(); sluit(); }
    catch (x) { setFout((x as Error).message); }
  }
  return (
    <IonModal isOpen={!!foto} onDidDismiss={sluit}>
      <IonHeader><IonToolbar>
        <IonTitle>Foto</IonTitle>
        <IonButtons slot="end"><IonButton strong onClick={async () => { if (await bewaarMeta({ caption: bijschrift })) sluit(); }}>Gereed</IonButton></IonButtons>
      </IonToolbar></IonHeader>
      <IonContent className="r360-form">
        {fout && <IonList inset><IonItem><IonText color="danger" className="r360-small ion-text-wrap">{fout}</IonText></IonItem></IonList>}
        <div className="r360-section">Media</div>
        <IonList inset><IonItem lines="none"><div className="r360-fotogroot">{beeld ? <img src={beeld} alt={bijschrift || 'Foto'} /> : <IonSpinner name="crescent" />}</div></IonItem></IonList>
        <div className="r360-section">Bijschrift</div>
        <IonList inset><IonItem><IonTextarea aria-label="Bijschrift" placeholder="Bijschrift" autoGrow rows={2} value={bijschrift}
          onIonInput={e => setBijschrift(String(e.detail.value ?? ''))} onIonBlur={() => bewaarMeta({ caption: bijschrift })} /></IonItem></IonList>
        <div className="r360-section">Rapport</div>
        <IonList inset><IonItem><IonToggle checked={rapport} onIonChange={e => { setRapport(e.detail.checked); bewaarMeta({ include_in_report: e.detail.checked }); }}>Opnemen in rapport</IonToggle></IonItem></IonList>
        <div className="r360-section">Acties</div>
        <IonList inset>
          <IonItem button detail={false} onClick={delen}><IonLabel color="primary">Delen</IonLabel></IonItem>
          {!vragen
            ? <IonItem button detail={false} onClick={() => setVragen(true)}><IonLabel color="danger">Verwijderen</IonLabel></IonItem>
            : <>
              <IonItem><IonLabel className="ion-text-wrap"><b>Media verwijderen?</b><p>De foto en de miniatuur worden verwijderd.</p></IonLabel></IonItem>
              <IonItem button detail={false} onClick={weg}><IonLabel color="danger">Media verwijderen</IonLabel></IonItem>
              <IonItem button detail={false} onClick={() => setVragen(false)}><IonLabel>Annuleren</IonLabel></IonItem>
            </>}
        </IonList>
      </IonContent>
    </IonModal>
  );
}
