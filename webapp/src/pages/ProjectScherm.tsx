// Eén project: gegevens, opdrachtgever en de algemene opname (invullen en opslaan).
import { GebouwBalk } from '../components/GebouwBalk';
import {
  IonBackButton, IonButton, IonButtons, IonCheckbox, IonContent, IonHeader, IonInput, IonItem, IonLabel,
  IonList, IonNote, IonPage, IonSegment, IonSegmentButton, IonSelect, IonSelectOption, IonSpinner, IonText,
  IonTextarea, IonTitle, IonToolbar,
} from '@ionic/react';
import { useEffect, useState } from 'react';
import { useIonViewWillEnter } from '@ionic/react';
import { dakvlakVoorDeel, deelId, laadGebouwTekening, randenVoorDeel, type GebouwTekening } from '../tekenwerk';
import { naam } from '../components/DakTekening';
import { useHistory, useParams } from 'react-router-dom';
import {
  bewaar, haalAlgemeneOpname, haalDakvlakken, dakvlakTypes, label, type Dakvlak, haalProject, haalProjectRelaties, haalRelatie, keuzes, nieuweId,
  type AlgemeneOpname, type Project, type Relatie,
} from '../opslaan';
import { useBedrijf } from '../useBedrijf';
import { FotoSectie } from '../details/FotoSectie';
import { ProjectTekening } from '../components/ProjectTekening';
import '../details/details.css';
import { GetalInvoer } from '../components/GetalInvoer';
import { Melding, NietIngelogd } from './Gebouwen';
import { datumKort } from './Projecten';
import './Account.css';
import './Gebouwen.css';

type Opname = Omit<AlgemeneOpname, 'version' | 'deleted_at' | 'project_id' | 'id'>;
const leeg: Opname = {
  status: 'not_reviewed', roof_accessibility: null, roof_access: [], custom_roof_access: null,
  crane_possible: null, crane_permit_required: null, aerial_platform_possible: null, parking_type: null,
  parking_available: null, parking_costs: null, parking_cost_per_day: null, direct_roof_material_supply: null,
  building_in_use: null, power_available: null, water_available: null, notes: null,
};

export default function ProjectScherm() {
  const { id } = useParams<{ id: string }>();
  const { sessie, laden, fout: bedrijfFout, bedrijf } = useBedrijf();
  const [project, setProject] = useState<Project | null | undefined>(undefined);
  const [opdrachtgever, setOpdrachtgever] = useState<Relatie | null>(null);
  const [opgeslagen, setOpgeslagen] = useState<AlgemeneOpname | null>(null);
  const [opname, setOpname] = useState<Opname>(leeg);
  const [gewijzigd, setGewijzigd] = useState(false);
  const [bezig, setBezig] = useState(false);
  const [melding, setMelding] = useState<string | null>(null);
  const [fout, setFout] = useState<string | null>(null);
  const [dakvlakken, setDakvlakken] = useState<Dakvlak[]>([]);
  const [gebouw, setGebouw] = useState<GebouwTekening | null>(null);
  const [overname, setOvername] = useState<string | null>(null);
  // Terug van een dakvlak: lijst opnieuw ophalen, zodat nieuwe maten en codes kloppen.
  useIonViewWillEnter(() => { haalDakvlakken(id).then(setDakvlakken).catch(() => undefined); });
  const history = useHistory();

  useEffect(() => {
    if (!bedrijf) return;
    let actief = true;
    (async () => {
      try {
        const [p, rel, o] = await Promise.all([haalProject(id), haalProjectRelaties(id), haalAlgemeneOpname(id)]);
        haalDakvlakken(id).then(d => actief && setDakvlakken(d)).catch(() => setDakvlakken([]));
        const client = rel.find(r => r.role === 'client');
        const og = client ? await haalRelatie(client.party_id) : null;
        if (!actief) return;
        setProject(p); setOpdrachtgever(og); setOpgeslagen(o);
        if (p?.building_id) laadGebouwTekening(bedrijf.tenant_id, p.building_id).then(g => actief && setGebouw(g)).catch(() => setGebouw(null));
        if (o) { const { version: _v, deleted_at: _d, project_id: _p, id: _i, ...rest } = o; setOpname({ ...leeg, ...rest }); }
      } catch (e) { if (actief) setFout((e as Error).message); }
    })();
    return () => { actief = false; };
  }, [bedrijf?.tenant_id, id]);

  function zet<K extends keyof Opname>(veld: K, waarde: Opname[K]) {
    setOpname(o => ({ ...o, [veld]: waarde })); setGewijzigd(true); setMelding(null);
  }

  async function opslaan() {
    if (!bedrijf || !project) return;
    setBezig(true); setFout(null);
    try {
      // Alleen velden die anders zijn dan wat er op de server staat (veldniveau).
      const basis: Opname = opgeslagen ?? leeg;
      const anders = Object.fromEntries(
        (Object.keys(opname) as (keyof Opname)[])
          .filter(k => JSON.stringify(opname[k]) !== JSON.stringify(basis[k]))
          .map(k => [k, opname[k]]));
      const nieuw = await bewaar<AlgemeneOpname>(bedrijf.tenant_id, 'project_general_surveys',
        opgeslagen ? { id: opgeslagen.id, ...anders } : { id: nieuweId(), project_id: project.id, ...anders },
        opgeslagen?.version);
      setOpgeslagen(nieuw); setGewijzigd(false); setMelding('Opgeslagen');
    } catch (e) { setFout((e as Error).message); }
    finally { setBezig(false); }
  }

  async function dakvlakToevoegen() {
    if (!bedrijf || !project) return;
    setBezig(true); setFout(null);
    try {
      const volg = Math.max(0, ...dakvlakken.map(d => d.sequence_number)) + 1;
      let code = `DV-${String(volg).padStart(2, '0')}`;
      while (dakvlakken.some(d => d.code === code)) code += 'a';
      const nieuw = await bewaar<Dakvlak>(bedrijf.tenant_id, 'roof_planes',
        { id: nieuweId(), project_id: project.id, sequence_number: volg, code, plane_type: volg === 1 ? 'main_roof' : 'unknown' });
      history.push(`/projecten/${project.id}/dakvlakken/${nieuw.id}`);
    } catch (e) { setFout((e as Error).message); }
    finally { setBezig(false); }
  }

  // Overnemen in opname (zoals de iOS-app): elk dakdeel van de tekening wordt een dakvlak.
  // Dak N krijgt DV-0N als die code vrij is (of als dat dakvlak nog leeg is); delen die al
  // in een dakvlak zitten worden overgeslagen. Ingemeten dakvlakken worden nooit veranderd.
  const teOvernemen = gebouw ? (gebouw.tekening.detectie?.parts ?? [])
    .filter(d => !dakvlakken.some(v => v.detected_part_id === deelId(d)))
    .sort((a, b) => (a.kind === b.kind ? a.number - b.number : a.kind === 'roof' ? -1 : 1)) : [];
  async function overnemenInOpname() {
    if (!bedrijf || !project || !gebouw || teOvernemen.length === 0) return;
    setBezig(true); setFout(null); setOvername(null);
    const t = bedrijf.tenant_id;
    const lijst = [...dakvlakken];
    const code2 = (n: number) => `DV-${String(n).padStart(2, '0')}`;
    const leeg = (v: Dakvlak) => !v.measurement_method && v.calculated_area_m2 == null && v.contour_status !== 'closed';
    const gedaan: string[] = [];
    try {
      for (const d of teOvernemen) {
        const wens = d.kind === 'roof' ? code2(d.number) : null;
        const bestaand = wens ? lijst.find(v => v.code === wens) : undefined;
        let vlak: Dakvlak;
        if (bestaand && leeg(bestaand)) {
          vlak = await bewaar<Dakvlak>(t, 'roof_planes', { id: bestaand.id, ...dakvlakVoorDeel(d, gebouw),
            plane_type: d.kind === 'canopy' ? 'canopy' : bestaand.plane_type }, bestaand.version);
          lijst.splice(lijst.indexOf(bestaand), 1, vlak);
        } else {
          const volg = Math.max(0, ...lijst.map(v => v.sequence_number)) + 1;
          let code = wens && !bestaand ? wens : code2(volg);
          for (let n = volg; lijst.some(v => v.code === code); n++) code = code2(n + 1);
          vlak = await bewaar<Dakvlak>(t, 'roof_planes', { id: nieuweId(), project_id: project.id, sequence_number: volg, code,
            plane_type: d.kind === 'canopy' ? 'canopy' : d.number === 1 ? 'main_roof' : 'unknown', ...dakvlakVoorDeel(d, gebouw) });
          lijst.push(vlak);
        }
        for (const r of randenVoorDeel(d, gebouw, vlak.id)) await bewaar(t, 'roof_edges', r);
        gedaan.push(`${naam(d)} → ${vlak.code}`);
      }
      setOvername(`Overgenomen: ${gedaan.join(', ')}.`);
    } catch (e) {
      setFout((e as Error).message + (gedaan.length ? ` (wel gelukt: ${gedaan.join(', ')})` : ''));
    } finally {
      setDakvlakken(await haalDakvlakken(project.id).catch(() => lijst));
      setBezig(false);
    }
  }

  const kies = (veld: keyof Opname, lijst: readonly (readonly [string, string])[], titel: string) => (
    <IonItem>
      <IonSelect label={titel} interface="action-sheet" placeholder="Kies"
        value={opname[veld] ?? ''} onIonChange={e => zet(veld, (e.detail.value || null) as never)}>
        <IonSelectOption value="">Niet ingevuld</IonSelectOption>
        {lijst.map(([w, t]) => <IonSelectOption key={w} value={w}>{t}</IonSelectOption>)}
      </IonSelect>
    </IonItem>
  );
  const jaNee = (veld: keyof Opname, titel: string) => (
    <IonItem>
      <IonLabel>{titel}</IonLabel>
      <IonSegment slot="end" className="r360-janee" value={opname[veld] === true ? 'ja' : opname[veld] === false ? 'nee' : ''}
        onIonChange={e => zet(veld, (e.detail.value === 'ja' ? true : e.detail.value === 'nee' ? false : null) as never)}>
        <IonSegmentButton value="ja">Ja</IonSegmentButton>
        <IonSegmentButton value="nee">Nee</IonSegmentButton>
      </IonSegment>
    </IonItem>
  );

  return (
    <IonPage>
      <IonHeader translucent>
        <IonToolbar>
          <IonButtons slot="start"><IonBackButton defaultHref="/projecten" text="Projecten" /></IonButtons>
          <IonTitle>Project</IonTitle>
          {gewijzigd && (
            <IonButtons slot="end">
              <IonButton strong onClick={opslaan} disabled={bezig}>{bezig ? <IonSpinner name="crescent" /> : 'Bewaar'}</IonButton>
            </IonButtons>
          )}
        </IonToolbar>
      </IonHeader>
      <IonContent fullscreen className="r360-form">
        <div className="r360-form__body">
          {laden ? <div className="r360-midden"><IonSpinner name="crescent" /></div>
            : !sessie ? <NietIngelogd />
            : bedrijfFout ? <Melding tekst={bedrijfFout} />
            : fout && project === undefined ? <Melding tekst={fout} />
            : project === undefined ? <div className="r360-midden"><IonSpinner name="crescent" /></div>
            : !project ? <Melding tekst="Dit project is niet gevonden." />
            : (
              <>
                <GebouwBalk t={bedrijf?.tenant_id} rol={bedrijf?.role} gebouwId={project.building_id} adres={project.building_address_snapshot} />
                <h1 className="r360-paginakop">{project.name}</h1>
                <div className="r360-section">Project</div>
                <IonList inset>
                  {project.building_address_snapshot && (
                    <IonItem button={!!project.building_id} detail={!!project.building_id}
                      routerLink={project.building_id ? `/gebouwen/${project.building_id}` : undefined}>
                      <IonLabel>Gebouw</IonLabel><IonNote slot="end" className="r360-waarde">{project.building_address_snapshot}</IonNote>
                    </IonItem>
                  )}
                  {project.order_reference && <IonItem><IonLabel>Ordernummer</IonLabel><IonNote slot="end">{project.order_reference}</IonNote></IonItem>}
                  <IonItem><IonLabel>Opdrachtgever</IonLabel><IonNote slot="end" className="r360-waarde">{opdrachtgever?.company_name ?? 'Nog geen'}</IonNote></IonItem>
                  <IonItem><IonLabel>Aangemaakt</IonLabel><IonNote slot="end">{datumKort(project.created_at)}</IonNote></IonItem>
                </IonList>

                <FotoSectie t={bedrijf?.tenant_id ?? ''} eigenaar={{ soort: 'project', id: project.id, projectId: project.id }}
                  titel={n => `Foto's algemeen (${n})`} />

                {bedrijf && <ProjectTekening tenantId={bedrijf.tenant_id} project={project} gebouw={gebouw} onProject={setProject} onGebouw={setGebouw} />}

                <div className="r360-section">Dakvlakken · {dakvlakken.length}</div>
                {dakvlakken.length > 0 && (
                  <IonList inset>
                    {dakvlakken.map(d => (
                      <IonItem key={d.id} button detail routerLink={`/projecten/${project.id}/dakvlakken/${d.id}`}>
                        <IonLabel>
                          <h2 className="r360-row-title">{d.code}</h2>
                          <p>{label(dakvlakTypes, d.plane_type)}{d.contour_status === 'closed' ? ' · contour gesloten' : ''}</p>
                        </IonLabel>
                        <IonNote slot="end">{(d.manual_gross_area_m2 ?? d.calculated_area_m2) != null ? `${Math.round((d.manual_gross_area_m2 ?? d.calculated_area_m2)!)} m²` : ''}</IonNote>
                      </IonItem>
                    ))}
                  </IonList>
                )}
                <div className="r360-form__actions r360-knoppen">
                  {gebouw && teOvernemen.length > 0 && (
                    <IonButton expand="block" onClick={overnemenInOpname} disabled={bezig}>
                      Overnemen in opname ({teOvernemen.length} {teOvernemen.length === 1 ? 'dakdeel' : 'dakdelen'})</IonButton>
                  )}
                  <IonButton expand="block" fill="outline" onClick={dakvlakToevoegen} disabled={bezig}>Dakvlak toevoegen</IonButton>
                </div>
                {overname && <p className="r360-uitleg r360-kwaliteit--goed">{overname}</p>}
                {gebouw && teOvernemen.length > 0 && (
                  <p className="r360-uitleg">Overnemen maakt van elk dakdeel uit de gebouwtekening dat nog niet in de opname zit een dakvlak:
                    Dak 1 wordt DV-01, Dak 2 wordt DV-02, enzovoort. Nog over: {teOvernemen.map(naam).join(', ')}.</p>
                )}

                <div className="r360-section">Algemene opname</div>
                <IonList inset>
                  {kies('status', keuzes.status, 'Status')}
                </IonList>

                <div className="r360-section">Toegang tot het dak</div>
                <IonList inset>
                  {kies('roof_accessibility', keuzes.bereikbaarheid, 'Bereikbaarheid')}
                  {keuzes.toegang.map(([w, t]) => (
                    <IonItem key={w}>
                      <IonCheckbox justify="space-between" checked={opname.roof_access.includes(w)}
                        onIonChange={e => zet('roof_access', e.detail.checked
                          ? [...opname.roof_access, w] : opname.roof_access.filter(x => x !== w))}>{t}</IonCheckbox>
                    </IonItem>
                  ))}
                  {opname.roof_access.includes('other') && (
                    <IonItem>
                      <IonInput label="Andere toegang" labelPlacement="stacked" value={opname.custom_roof_access ?? ''}
                        onIonInput={e => zet('custom_roof_access', String(e.detail.value ?? '') || null)} />
                    </IonItem>
                  )}
                </IonList>

                <div className="r360-section">Materiaal en materieel</div>
                <IonList inset>
                  {kies('crane_possible', keuzes.kraan, 'Kraan mogelijk')}
                  {opname.crane_possible === 'yes' && jaNee('crane_permit_required', 'Vergunning nodig')}
                  {kies('aerial_platform_possible', keuzes.hoogwerker, 'Hoogwerker mogelijk')}
                  {jaNee('direct_roof_material_supply', 'Materiaal direct op het dak')}
                </IonList>

                <div className="r360-section">Parkeren</div>
                <IonList inset>
                  {kies('parking_type', keuzes.parkeren, 'Parkeren')}
                  {jaNee('parking_available', 'Parkeerplek beschikbaar')}
                  {jaNee('parking_costs', 'Parkeerkosten')}
                  {opname.parking_costs && (
                    <IonItem>
                      <GetalInvoer label="Kosten per dag (€)" waarde={opname.parking_cost_per_day} onWijzig={n => zet('parking_cost_per_day', n)} />
                    </IonItem>
                  )}
                </IonList>

                <div className="r360-section">Gebouw en voorzieningen</div>
                <IonList inset>
                  {jaNee('building_in_use', 'Gebouw in gebruik')}
                  {kies('power_available', keuzes.voorziening, 'Stroom aanwezig')}
                  {kies('water_available', keuzes.voorziening, 'Water aanwezig')}
                </IonList>

                <div className="r360-section">Opmerkingen</div>
                <IonList inset>
                  <IonItem>
                    <IonTextarea autoGrow placeholder="Bijzonderheden" value={opname.notes ?? ''}
                      onIonInput={e => zet('notes', String(e.detail.value ?? '') || null)} />
                  </IonItem>
                </IonList>

                {fout && <IonList inset><IonItem><IonText color="danger" className="r360-small">{fout}</IonText></IonItem></IonList>}
                <div className="r360-form__actions">
                  <IonButton expand="block" onClick={opslaan} disabled={!gewijzigd || bezig}>
                    {bezig ? <IonSpinner name="crescent" /> : melding && !gewijzigd ? 'Opgeslagen ✓' : 'Algemene opname opslaan'}
                  </IonButton>
                </div>
                <p className="r360-uitleg">Details (HWA, lichtkoepels, ...) vul je per dakvlak in via het opname-overzicht.</p>
              </>
            )}
        </div>
      </IonContent>
    </IonPage>
  );
}
