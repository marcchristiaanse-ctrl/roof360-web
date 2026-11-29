// Onderdelen met één invulscherm per dakvlak (Airco, Dakluik, Dakveiligheid, Kooiladder, PV panelen,
// Bliksembeveiliging). Het detail wordt bij de eerste keer opslaan aangemaakt (volgnummer 1).
import { IonButton, IonItem, IonList, IonSpinner, IonText } from '@ionic/react';
import { useEffect, useState, type ReactNode } from 'react';
import { bewaarDetail, nieuwDetail, zetBezig, type Data, type Onderdeel } from './opslag';
import type { Omgeving, Soort } from './soort';
import { heeftOngeldig } from './velden';
import { FotoSectie } from './FotoSectie';

export function EnkelFormulier({ soort, onderdeel, omgeving, t, statusKiezer, opnieuw, eerstOpslaan }: {
  soort: Soort; onderdeel: Onderdeel; omgeving: Omgeving; t: string; statusKiezer: ReactNode;
  opnieuw: () => Promise<unknown>; setFout: (f: string | null) => void;
  // Zoals iOS: bij "Gereed melden" / "Niet aanwezig" eerst de wijzigingen opslaan
  eerstOpslaan?: { current: (() => Promise<boolean>) | null };
}) {
  const bestaand = omgeving.details.find(d => d.section_type === soort.soort);
  const [data, setData] = useState<Data | null>(null);
  const [gewijzigd, setGewijzigd] = useState(false);
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState<string | null>(null);
  useEffect(() => { if (data === null || !gewijzigd) setData(bestaand ? { ...bestaand.data } : soort.nieuw()); }, [bestaand?.id, bestaand?.version]);
  if (!data) return null;
  const zet = (w: Data) => { setData(d => ({ ...(d ?? {}), ...w })); setGewijzigd(true); setFout(null); };

  // Opslaan; geeft de id van het detail terug (null als het niet lukte)
  async function bewaarNu(): Promise<string | null> {
    if (!data) return null;
    const f = (heeftOngeldig(data) ? 'Controleer de rood gemarkeerde getallen.' : null) ?? soort.controleer?.(data, 1) ?? null;
    if (f) { setFout(f); return null; }
    setBezig(true); setFout(null);
    try {
      const schoon = Object.fromEntries(Object.entries(data).map(([k, v]) => [k, typeof v === 'string' ? v.trim() : v]));
      const id = bestaand
        ? (await bewaarDetail(t, { id: bestaand.id, data: schoon }, bestaand.version)).id
        : (await nieuwDetail(t, omgeving.dakvlak.id, soort.soort, 1, soort.code(1), schoon)).id;
      await zetBezig(t, onderdeel);
      setGewijzigd(false);
      await opnieuw();
      return id;
    } catch (e) { setFout((e as Error).message); return null; } finally { setBezig(false); }
  }
  const opslaan = async () => (await bewaarNu()) !== null;
  // Een foto hoort bij het detail: bestaat dat nog niet (of zijn er wijzigingen), dan eerst opslaan
  const eigenaarVan = (id: string) => ({ soort: 'roof_survey_detail' as const, id, projectId: omgeving.dakvlak.project_id, dakvlakId: omgeving.dakvlak.id });
  async function maakEigenaar() {
    const id = bestaand && !gewijzigd ? bestaand.id : await bewaarNu();
    return id ? eigenaarVan(id) : null;
  }
  if (eerstOpslaan) eerstOpslaan.current = async () => !gewijzigd || await opslaan();
  const nep = bestaand ?? { id: '', roof_plane_id: omgeving.dakvlak.id, section_type: soort.soort, sequence_number: 1, code: soort.code(1), quantity: 1, data, version: 0, deleted_at: null };
  return (
    <>
      <div className="r360-section">Status</div>
      <IonList inset>{statusKiezer}</IonList>
      {fout && <IonList inset><IonItem><IonText color="danger" className="r360-small ion-text-wrap"><b>{soort.naam} kon niet worden opgeslagen</b><br />{fout}</IonText></IonItem></IonList>}
      <soort.Formulier data={data} zet={zet} aantal={1} zetAantal={() => undefined} code={nep.code} omgeving={omgeving} detail={nep} />
      <div className="r360-form__actions">
        <IonButton expand="block" onClick={opslaan} disabled={bezig || !gewijzigd}>
          {bezig ? <IonSpinner name="crescent" /> : gewijzigd ? 'Opslaan' : 'Opgeslagen ✓'}
        </IonButton>
      </div>
      {/* iOS: de fotosectie staat er alleen als het onderdeel aanwezig is */}
      {data.isPresent === true && <FotoSectie t={t} eigenaar={bestaand ? eigenaarVan(bestaand.id) : null} maakEigenaar={maakEigenaar}
        naWijziging={async () => { await zetBezig(t, onderdeel); await opnieuw(); }} />}
    </>
  );
}
