// Overige details (iOS RoofMiscDetailsView + RoofMiscDetailCard): kaarten "1. Leidingwerk" / "2. Anders"
// die je openklapt en met "Onderdeel opslaan" afrondt. Elke kaart is één detail met code "Diverse N".
import { useState } from 'react';
import { IonButton, IonItem, IonLabel, IonList } from '@ionic/react';
import { JaNee, Keuze, Notitie, Tekst, bool, str } from '../velden';
import type { Soort, SchermProps } from '../soort';
import { bewaarDetail, nieuwDetail, verwijderDetail, volgendNummer, zetBezig, type Data, type Detail } from '../opslag';
import { naamVan, type Opt } from './gedeeld';
import { FotoSectie } from '../FotoSectie';

const typen: Opt = [['pipework', 'Leidingwerk / leidingbruggen'], ['other', 'Anders']];
const kort = (t: string) => t === 'pipework' ? 'Leidingwerk' : 'Anders';
const titel = (d: Data) => { const t = str(d, 'type') || 'other'; return t === 'other' && str(d, 'customTitle').trim() ? str(d, 'customTitle').trim() : kort(t); };
const samenvatting = (d: Detail, fotos: number) => {
  const delen = [`Diverse ${d.sequence_number}`];
  if ((str(d.data, 'type') || 'other') === 'pipework') {
    const p = bool(d.data, 'pipeworkPresent');
    delen.push(`Leidingwerk aanwezig: ${p == null ? 'Kies' : p ? 'Ja' : 'Nee'}`);
  }
  delen.push(fotos === 1 ? '1 foto' : `${fotos} foto's`);
  return delen.join(' · ');
};
// iOS completeRoofMiscDetail / validateRoofMiscDetailCanComplete
const controleer = (d: Data, fotos: number) => {
  const t = str(d, 'type') || 'other';
  if (t === 'other' && !str(d, 'customTitle').trim()) return 'Vul Naam onderdeel in voordat je dit Diverse-onderdeel opslaat.';
  if (t === 'pipework' && bool(d, 'pipeworkPresent') == null) return 'Kies Ja of Nee bij Leidingwerk aanwezig voordat je dit Diverse-onderdeel opslaat.';
  if (t === 'pipework' && bool(d, 'pipeworkPresent') === true && fotos === 0) return 'Voeg minimaal één foto toe bij iedere Diverse-registratie met leidingwerk aanwezig voordat je Overige details Gereed meldt.';
  return null;
};
const schoon = (d: Data): Data => (str(d, 'type') || 'other') === 'pipework'
  ? { ...d, customTitle: null, note: str(d, 'note').trim() } : { ...d, pipeworkPresent: null, customTitle: str(d, 'customTitle').trim(), note: str(d, 'note').trim() };

function Kaart({ t, d, nr, open, wissel, bewaar, weg, fotos, dakvlak }: {
  t: string; d: Detail; nr: number; open: boolean; wissel: () => void; fotos: number; dakvlak: { id: string; project_id: string };
  bewaar: (data: Data, af: boolean) => Promise<boolean>; weg: () => Promise<void>;
}) {
  const [data, setData] = useState<Data>({ ...d.data });
  const [gewijzigd, setGewijzigd] = useState(false);
  const [vragen, setVragen] = useState(false);
  const zet = (w: Data) => { setData(x => ({ ...x, ...w, isCompleted: false })); setGewijzigd(true); };
  const af = d.data.isCompleted === true && !gewijzigd;
  const notitie = str(open ? data : d.data, 'note').trim().split('\n')[0]?.trim();
  const soortNu = str(data, 'type') || 'other';
  return (
    <div className="r360-kaart">
      <div role="button" tabIndex={0} style={{ cursor: 'pointer', display: 'flex', gap: 10 }}
        onClick={async () => { if (open && gewijzigd && await bewaar(data, false)) setGewijzigd(false); wissel(); }}>
        <div style={{ flex: 1 }}>
          <div className="r360-row-title">{nr}. {titel(open ? data : d.data)}</div>
          <div className="r360-small" style={{ color: af ? '#1E9E4A' : 'rgba(60,60,67,0.6)' }}>{af ? '✓ Afgerond' : '◌ Concept'}</div>
          <div className="r360-small r360-detail-label">{samenvatting(d, fotos)}</div>
          {notitie && <div className="r360-small r360-detail-label">{notitie}</div>}
        </div>
        <span className="r360-detail-label">{open ? '▲' : '▼'}</span>
      </div>
      {open && (
        <IonList lines="full" style={{ background: 'transparent', marginTop: 8 }}>
          <Keuze label="Type onderdeel" opties={typen} waarde={soortNu}
            onWijzig={w => zet(w === 'pipework' ? { type: w, customTitle: null } : { type: w, pipeworkPresent: null })} />
          {soortNu === 'other' && <Tekst boven={false} label="Naam onderdeel" waarde={str(data, 'customTitle')} onWijzig={x => zet({ customTitle: x })} />}
          {soortNu === 'pipework' && <JaNee label="Leidingwerk aanwezig" waarde={bool(data, 'pipeworkPresent')} onWijzig={b => zet({ pipeworkPresent: b })} />}
          <Notitie label="Omschrijving / toelichting" waarde={str(data, 'note')} onWijzig={x => zet({ note: x })} />
          {/* iOS: een fotowijziging zet de kaart terug op Concept */}
          <FotoSectie los t={t} eigenaar={{ soort: 'roof_survey_detail', id: d.id, projectId: dakvlak.project_id, dakvlakId: dakvlak.id }}
            titel={n => n === 1 ? '1 foto Diverse' : `${n} foto's Diverse`}
            naWijziging={async () => { if (await bewaar(data, false)) setGewijzigd(false); }} />
          {!vragen
            ? <IonButton expand="block" fill="outline" color="danger" onClick={() => setVragen(true)}>Diverse registratie verwijderen</IonButton>
            : <>
              <IonItem lines="none"><IonLabel className="ion-text-wrap"><b>Diverse registratie verwijderen?</b><p>Alleen deze Diverse-registratie wordt uit de huidige opname verwijderd.</p></IonLabel></IonItem>
              <IonButton expand="block" color="danger" onClick={weg}>Verwijderen</IonButton>
              <IonButton expand="block" fill="clear" onClick={() => setVragen(false)}>Annuleren</IonButton>
            </>}
          <IonButton expand="block" onClick={async () => { if (await bewaar(data, true)) { setGewijzigd(false); wissel(); } }}>✓ Onderdeel opslaan</IonButton>
        </IonList>
      )}
    </div>
  );
}

function Scherm({ t, onderdeel, omgeving, opnieuw, setFout }: SchermProps) {
  const eigen = omgeving.details.filter(d => d.section_type === 'other_details');
  const [open, setOpen] = useState<string | null>(null);
  async function toevoegen() {
    setFout(null);
    try {
      const nr = volgendNummer(eigen);
      const d = await nieuwDetail(t, omgeving.dakvlak.id, 'other_details', nr, `Diverse ${nr}`, { type: 'other', customTitle: '', note: '', isCompleted: false });
      await zetBezig(t, onderdeel);
      await opnieuw(); setOpen(d.id);
    } catch (e) { setFout((e as Error).message); }
  }
  async function bewaar(d: Detail, data: Data, af: boolean) {
    setFout(null);
    const s = schoon(data);
    if (af) { const f = controleer(s, omgeving.fotos[d.id] ?? 0); if (f) { setFout(f); return false; } }
    try {
      await bewaarDetail(t, { id: d.id, data: { ...s, isCompleted: af } }, d.version);
      await zetBezig(t, onderdeel); await opnieuw(); return true;
    } catch (e) { setFout((e as Error).message); await opnieuw(); return false; }
  }
  async function weg(d: Detail) {
    try { await verwijderDetail(t, d); await zetBezig(t, onderdeel); if (open === d.id) setOpen(null); await opnieuw(); }
    catch (e) { setFout((e as Error).message); }
  }
  return (
    <>
      <div className="r360-section">Diverse</div>
      <div style={{ padding: '0 20px' }}>
        <IonButton expand="block" fill="outline" onClick={toevoegen}>+ Onderdeel toevoegen</IonButton>
        {eigen.length === 0 && <p className="r360-detail-label">Nog geen diverse onderdelen geregistreerd</p>}
        {eigen.map((d, i) => <Kaart key={`${d.id}-${d.version}`} t={t} d={d} nr={i + 1} fotos={omgeving.fotos[d.id] ?? 0} dakvlak={omgeving.dakvlak} open={open === d.id}
          wissel={() => setOpen(open === d.id ? null : d.id)} bewaar={(x, af) => bewaar(d, x, af)} weg={() => weg(d)} />)}
      </div>
    </>
  );
}

export const overige: Soort = {
  soort: 'other_details', naam: 'Overige details', enkelvoud: 'Diverse registratie', code: n => `Diverse ${n}`,
  lijstKop: 'Diverse', leeg: 'Nog geen diverse onderdelen geregistreerd', geen: '', toevoegen: '+ Onderdeel toevoegen',
  notitie: true, heeftAantal: false, Scherm,
  nieuw: () => ({ type: 'other', customTitle: '', note: '', isCompleted: false }),
  regel: d => ({ kop: `${d.code}   ${titel(d.data)}`, sub: [naamVan(typen, str(d.data, 'type'))] }),
  suffix: ds => ds.length > 0 ? ` · ${ds.length} st.` : '',
  nvtKan: ds => ds.length === 0,
  gereed: (ds, o) => ds.some(d => d.data.isCompleted !== true) ? 'Sla iedere Diverse-registratie afzonderlijk op voordat je Overige details Gereed meldt.'
    : ds.map(d => controleer(d.data, o.fotos[d.id] ?? 0)).find(Boolean) ?? null,
  Formulier: () => null,
};
