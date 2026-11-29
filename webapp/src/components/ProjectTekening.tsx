// Op het projectscherm: zorgen dat er een gebouw en een daktekening is om mee te werken.
//   geen gebouw          -> "Gebouw koppelen via BAG" (zoals in de iOS-app: BAG zoeken vanuit het project)
//   gebouw, geen tekening -> "Dak automatisch herkennen" (zoals in de iOS-app, via de dakherkenning-server)
//                            of "Begin met BAG-contour" (de omtrek van het pand wordt Dak 1)
//   gebouw met tekening   -> "Daktekening openen" (maten invullen, delen bekijken)
import { IonButton, IonItem, IonList, IonSpinner, IonText, useIonViewWillEnter } from '@ionic/react';
import { useEffect, useState } from 'react';
import { bagPandVanGebouw, startTekeningUitBag } from '../bagTekening';
import { startTekeningUitHerkenning } from '../dakherkenning';
import { haalGebouw } from '../gegevens';
import { bewaarTekening, haalProject, type Project } from '../opslaan';
import { laadGebouwTekening, type GebouwTekening } from '../tekenwerk';

type Props = {
  tenantId: string;
  project: Project;
  gebouw: GebouwTekening | null;
  onProject: (p: Project) => void;
  onGebouw: (g: GebouwTekening | null) => void;
};

export function ProjectTekening({ tenantId, project, gebouw, onProject, onGebouw }: Props) {
  const [bagPand, setBagPand] = useState<string | null | undefined>(undefined);
  const [bezig, setBezig] = useState<'bag' | 'herkennen' | null>(null);
  const [fout, setFout] = useState<string | null>(null);

  // Terug van "Gebouw koppelen": project opnieuw ophalen, dan staat het gebouw erbij.
  useIonViewWillEnter(() => {
    if (project.building_id) return;
    haalProject(project.id).then(p => {
      if (p?.building_id) {
        onProject(p);
        laadGebouwTekening(tenantId, p.building_id).then(onGebouw).catch(() => onGebouw(null));
      }
    }).catch(() => undefined);
  }, [project.id, project.building_id, tenantId]);

  useEffect(() => {
    setBagPand(undefined);
    if (project.building_id && !gebouw) bagPandVanGebouw(project.building_id).then(setBagPand).catch(() => setBagPand(null));
  }, [project.building_id, !!gebouw]);

  async function begin(manier: 'bag' | 'herkennen') {
    if (!project.building_id || !bagPand) return;
    setBezig(manier); setFout(null);
    try {
      let versie;
      if (manier === 'herkennen') versie = await startTekeningUitHerkenning(bagPand);
      else {
        const b = (await haalGebouw(tenantId, project.building_id))?.building;
        versie = await startTekeningUitBag(bagPand, { lat: b?.latitude ?? null, lon: b?.longitude ?? null });
      }
      await bewaarTekening(tenantId, project.building_id, versie);
      onGebouw(await laadGebouwTekening(tenantId, project.building_id));
    } catch (e) { setFout((e as Error).message); } finally { setBezig(null); }
  }

  if (project.building_id && gebouw) {
    return (
      <div className="r360-form__actions r360-knoppen">
        <IonButton expand="block" fill="outline" routerLink={`/gebouwen/${project.building_id}`}>Daktekening openen</IonButton>
      </div>
    );
  }

  return (
    <>
      <div className="r360-section">Daktekening</div>
      <IonList inset>
        <IonItem><IonText className="r360-small">
          {!project.building_id
            ? 'Dit project heeft nog geen gebouw. Koppel eerst het gebouw; daarna kun je de daken laten herkennen.'
            : bagPand === undefined ? 'Even kijken of er een BAG-pand bij dit gebouw hoort...'
            : bagPand
              ? 'Er is nog geen daktekening. Laat de daken automatisch herkennen uit de hoogtekaart (AHN), of begin met alleen de omtrek van het pand uit de BAG (Dak 1). Daarna kun je overnemen in de opname en dakdelen tekenen.'
              : 'Er is nog geen daktekening, en bij dit gebouw is geen BAG-pand bekend. Meet de dakvlakken met de Emlid.'}
        </IonText></IonItem>
        {bezig === 'herkennen' && <IonItem><IonText className="r360-small">Daken herkennen... dit duurt meestal een paar seconden, bij grote gebouwen tot een halve minuut.</IonText></IonItem>}
        {fout && <IonItem><IonText color="danger" className="r360-small">{fout}</IonText></IonItem>}
      </IonList>
      <div className="r360-form__actions r360-knoppen">
        {!project.building_id && (
          <IonButton expand="block" routerLink={`/gebouw-toevoegen/bag?project=${project.id}`} data-testid="gebouw-koppelen">
            Gebouw koppelen via BAG</IonButton>
        )}
        {project.building_id && bagPand && (<>
          <IonButton expand="block" onClick={() => begin('herkennen')} disabled={!!bezig} data-testid="project-herken-dak">
            {bezig === 'herkennen' ? <IonSpinner name="crescent" /> : 'Dak automatisch herkennen'}</IonButton>
          <IonButton expand="block" fill="outline" onClick={() => begin('bag')} disabled={!!bezig} data-testid="project-begin-bag">
            {bezig === 'bag' ? <IonSpinner name="crescent" /> : 'Begin met BAG-contour'}</IonButton>
        </>)}
      </div>
    </>
  );
}
