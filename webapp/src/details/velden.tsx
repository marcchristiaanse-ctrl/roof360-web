// Bouwstenen voor de invulschermen van de details, zo veel mogelijk zoals de iOS-app:
//   Groep      = Section("...") met een grijs kopje
//   Rij        = vaste waarde rechts (Code)
//   Getal      = labeledNumberField: label boven, invulvak, eenheid rechts
//   Lengte     = UnitAwareLinearMeasurementField: invullen in mm of m¹
//   Aantal     = Stepper met invulvak
//   Keuze      = Picker
//   Menu       = menuSelectionField: vaste namen + "Anders" met eigen tekst
//   Schakelaar = Toggle
import {
  IonButton, IonInput, IonItem, IonLabel, IonList, IonNote, IonSegment, IonSegmentButton, IonSelect,
  IonSelectOption, IonTextarea, IonToggle,
} from '@ionic/react';
import { useEffect, useState, type ReactNode } from 'react';
import type { Data } from './opslag';
import { locale } from '../taal';

// ---------------------------------------------------------------------
// Getallen: komma of punt, en de Nederlandse weergave zoals iOS (MeasurementFormatters)
// ---------------------------------------------------------------------
export const ONGELDIG = Number.NaN;
export function leesTekstGetal(t: string, nulMag = false): number | null {
  const s = t.trim().replace(/\s/g, '').replace(',', '.');
  if (s === '') return null;
  const n = Number(s);
  if (!isFinite(n) || n < 0 || (!nulMag && n === 0)) return ONGELDIG;
  return n;
}
const nlGetal = (n: number, min = 2, max = 2) =>
  n.toLocaleString(locale(), { minimumFractionDigits: min, maximumFractionDigits: max });
export const fmt = {
  mm: (n: number) => nlGetal(n, 0, 0) + ' mm',
  m: (n: number) => nlGetal(n) + ' m',
  m1: (n: number) => nlGetal(n) + ' m¹',
  m2: (n: number) => nlGetal(n) + ' m²',
  m3: (n: number) => nlGetal(n) + ' m³',
  ton: (n: number) => nlGetal(n) + ' ton',
  tm3: (n: number) => nlGetal(n) + ' t/m³',
  kgm2: (n: number) => nlGetal(n) + ' kg/m²',
};
// Getal als invultekst (zoals iOS stringValue: max 2 decimalen, geen ,00)
export const alsTekst = (n: number | null | undefined, max = 2) =>
  n == null || !isFinite(n) ? '' : n.toLocaleString(locale(), { maximumFractionDigits: max, useGrouping: false });

// Velden in data lezen
export const num = (d: Data, k: string): number | null => (typeof d[k] === 'number' ? d[k] as number : null);
export const str = (d: Data, k: string): string => (typeof d[k] === 'string' ? d[k] as string : '');
export const bool = (d: Data, k: string): boolean | null => (typeof d[k] === 'boolean' ? d[k] as boolean : null);
export const pos = (n: number | null) => n != null && isFinite(n) && n > 0;

// Zit er een ongeldig getal in? Dan niet opslaan (zoals iOS "Maatvoering moet groter zijn dan 0.").
export const heeftOngeldig = (d: Data) => Object.values(d).some(v => typeof v === 'number' && Number.isNaN(v));

// ---------------------------------------------------------------------
// Opbouw
// ---------------------------------------------------------------------
export function Groep({ titel, children, voet }: { titel?: string; children: ReactNode; voet?: ReactNode }) {
  return (
    <>
      {titel && <div className="r360-section">{titel}</div>}
      <IonList inset>{children}</IonList>
      {voet}
    </>
  );
}

export function Rij({ label, waarde }: { label: string; waarde: ReactNode }) {
  return (
    <IonItem>
      <IonLabel className="r360-detail-label">{label}</IonLabel>
      <IonNote slot="end" className="r360-detail-waarde">{waarde}</IonNote>
    </IonItem>
  );
}

export function Uitleg({ children, waarschuwing }: { children: ReactNode; waarschuwing?: boolean }) {
  return <IonItem><IonLabel className={`ion-text-wrap r360-small ${waarschuwing ? 'r360-waarschuwing' : 'r360-detail-label'}`}>{children}</IonLabel></IonItem>;
}

// Berekende waarde (alleen lezen), zoals RoofGravelReadOnlyCalculationRow
export function Berekend({ label, waarde }: { label: string; waarde: string | null }) {
  return (
    <IonItem>
      <div className="r360-veld">
        <div className="r360-veld__label">{label}</div>
        <div className="r360-veld__berekend">{waarde ?? '—'}</div>
      </div>
    </IonItem>
  );
}

// ---------------------------------------------------------------------
// Invoer
// ---------------------------------------------------------------------
export function Getal({ label, waarde, eenheid, onWijzig, geheel, nulMag }: {
  label: string; waarde: number | null; eenheid?: string; onWijzig: (n: number | null) => void; geheel?: boolean; nulMag?: boolean;
}) {
  const [tekst, setTekst] = useState(alsTekst(waarde));
  useEffect(() => {
    const huidig = leesTekstGetal(tekst, nulMag);
    if (!(huidig === waarde || (Number.isNaN(huidig as number) && Number.isNaN(waarde as number)))) setTekst(alsTekst(waarde));
  }, [waarde]);
  const fout = waarde != null && Number.isNaN(waarde);
  return (
    <IonItem>
      <div className="r360-veld">
        <div className="r360-veld__label">{label}</div>
        <div className="r360-veld__rij">
          <IonInput className={`r360-veld__invoer ${fout ? 'r360-veld__invoer--fout' : ''}`} aria-label={label} type="text"
            inputmode={geheel ? 'numeric' : 'decimal'} value={tekst}
            onIonInput={e => {
              const t = String(e.detail.value ?? ''); setTekst(t);
              let n = leesTekstGetal(t, nulMag);
              if (geheel && n != null && !Number.isNaN(n) && !Number.isInteger(n)) n = ONGELDIG;
              onWijzig(n);
            }} />
          {eenheid !== undefined && <span className="r360-veld__eenheid">{eenheid}</span>}
        </div>
        {fout && <div className="r360-veld__fout">{nulMag ? 'Vul een getal van 0 of meer in.' : 'Vul een getal groter dan 0 in.'}</div>}
      </div>
    </IonItem>
  );
}

// Lengte in mm of m¹ (iOS UnitAwareLinearMeasurementField). De waarde wordt altijd in de
// eenheid van het veld bewaard (basis), de opnemer kiest alleen hoe hij typt.
export function Lengte({ label, waarde, basis, onWijzig, standaard = 'mm', nulMag }: {
  label: string; waarde: number | null; basis: 'mm' | 'm'; onWijzig: (n: number | null) => void; standaard?: 'mm' | 'm'; nulMag?: boolean;
}) {
  const [eenheid, setEenheid] = useState<'mm' | 'm'>(standaard);
  const factor = (e: 'mm' | 'm') => (e === basis ? 1 : e === 'mm' ? 1 / 1000 : 1000); // invoer -> basis
  const toon = (w: number | null, e: 'mm' | 'm') => w == null || Number.isNaN(w) ? '' : alsTekst(w / factor(e), e === 'mm' ? 1 : 2);
  const [tekst, setTekst] = useState(toon(waarde, eenheid));
  useEffect(() => {
    const n = leesTekstGetal(tekst, nulMag);
    const huidig = n == null || Number.isNaN(n) ? n : n * factor(eenheid);
    if (!(huidig === waarde || (Number.isNaN(huidig as number) && Number.isNaN(waarde as number))
      || (huidig != null && waarde != null && Math.abs(huidig - waarde) < 1e-9))) setTekst(toon(waarde, eenheid));
  }, [waarde]);
  const fout = waarde != null && Number.isNaN(waarde);
  return (
    <IonItem>
      <div className="r360-veld">
        <div className="r360-veld__label">{label}</div>
        <div className="r360-veld__rij">
          <IonInput className={`r360-veld__invoer ${fout ? 'r360-veld__invoer--fout' : ''}`} aria-label={label} type="text" inputmode="decimal" value={tekst}
            onIonInput={e => {
              const t = String(e.detail.value ?? ''); setTekst(t);
              const n = leesTekstGetal(t, nulMag);
              onWijzig(n == null || Number.isNaN(n) ? n : n * factor(eenheid));
            }} />
          <IonSegment className="r360-veld__eenheden" value={eenheid}
            onIonChange={e => { const nieuw = e.detail.value as 'mm' | 'm'; setEenheid(nieuw); setTekst(toon(waarde, nieuw)); }}>
            <IonSegmentButton value="m">m¹</IonSegmentButton>
            <IonSegmentButton value="mm">mm</IonSegmentButton>
          </IonSegment>
        </div>
        {fout && <div className="r360-veld__fout">{nulMag ? 'Vul een getal van 0 of meer in.' : 'Vul een getal groter dan 0 in.'}</div>}
      </div>
    </IonItem>
  );
}

export function Aantal({ label = 'Aantal', waarde, onWijzig, min = 1, max = 999, eenheid = 'st.' }: {
  label?: string; waarde: number; onWijzig: (n: number) => void; min?: number; max?: number; eenheid?: string;
}) {
  const [tekst, setTekst] = useState(String(waarde));
  useEffect(() => { if (Number(tekst) !== waarde) setTekst(String(waarde)); }, [waarde]);
  return (
    <IonItem>
      <div className="r360-veld">
        <div className="r360-veld__label">{label}</div>
        <div className="r360-veld__rij">
          <IonInput className="r360-veld__invoer" aria-label={label} type="text" inputmode="numeric" value={tekst}
            onIonInput={e => {
              const t = String(e.detail.value ?? '').trim(); setTekst(t);
              const n = Number(t);
              if (t !== '' && Number.isInteger(n) && n >= min) onWijzig(Math.min(n, max));
            }}
            onIonBlur={() => setTekst(String(waarde))} />
          <span className="r360-veld__eenheid">{eenheid}</span>
          <div className="r360-stepper">
            <IonButton fill="clear" size="small" disabled={waarde <= min} onClick={() => onWijzig(Math.max(min, waarde - 1))} aria-label="Minder">−</IonButton>
            <IonButton fill="clear" size="small" disabled={waarde >= max} onClick={() => onWijzig(Math.min(max, waarde + 1))} aria-label="Meer">+</IonButton>
          </div>
        </div>
      </div>
    </IonItem>
  );
}

export function Tekst({ label, waarde, onWijzig, placeholder, boven = true }: {
  label: string; waarde: string; onWijzig: (t: string) => void; placeholder?: string; boven?: boolean;
}) {
  return (
    <IonItem>
      {boven ? (
        <div className="r360-veld">
          <div className="r360-veld__label">{label}</div>
          <IonInput className="r360-veld__invoer" aria-label={label} placeholder={placeholder ?? label} value={waarde}
            onIonInput={e => onWijzig(String(e.detail.value ?? ''))} />
        </div>
      ) : (
        <IonInput aria-label={label} placeholder={placeholder ?? label} value={waarde} onIonInput={e => onWijzig(String(e.detail.value ?? ''))} />
      )}
    </IonItem>
  );
}

export function Notitie({ label, waarde, onWijzig }: { label: string; waarde: string; onWijzig: (t: string) => void }) {
  return (
    <IonItem>
      <IonTextarea aria-label={label} placeholder={label} autoGrow rows={3} value={waarde} autocapitalize="sentences"
        onIonInput={e => onWijzig(String(e.detail.value ?? ''))} />
    </IonItem>
  );
}

export type Opties = readonly (readonly [string, string])[];
export function Keuze({ label, opties, waarde, onWijzig, kies }: {
  label: string; opties: Opties; waarde: string | null; onWijzig: (w: string) => void; kies?: string;
}) {
  return (
    <IonItem>
      <IonSelect label={label} interface="action-sheet" cancelText="Annuleren" value={waarde ?? ''}
        placeholder={kies} onIonChange={e => e.detail.value !== '' && onWijzig(String(e.detail.value))}>
        {opties.map(([w, l]) => <IonSelectOption key={w} value={w}>{l}</IonSelectOption>)}
      </IonSelect>
    </IonItem>
  );
}

// Ja / Nee / (Kies), voor een waarde die ook nog leeg kan zijn
export function JaNee({ label, waarde, onWijzig, kies = 'Kies' }: { label: string; waarde: boolean | null; onWijzig: (b: boolean) => void; kies?: string }) {
  return (
    <Keuze label={label} opties={[['ja', 'Ja'], ['nee', 'Nee']]} kies={kies}
      waarde={waarde === true ? 'ja' : waarde === false ? 'nee' : null} onWijzig={w => onWijzig(w === 'ja')} />
  );
}

export function Segment({ label, opties, waarde, onWijzig }: {
  label?: string; opties: Opties; waarde: string | null; onWijzig: (w: string) => void;
}) {
  return (
    <IonItem>
      <div className="r360-veld">
        {label && <div className="r360-veld__label">{label}</div>}
        <IonSegment value={waarde ?? ''} onIonChange={e => e.detail.value != null && e.detail.value !== '' && onWijzig(String(e.detail.value))}>
          {opties.map(([w, l]) => <IonSegmentButton key={w} value={w}>{l}</IonSegmentButton>)}
        </IonSegment>
      </div>
    </IonItem>
  );
}

export function Schakelaar({ label, aan, onWijzig }: { label: string; aan: boolean; onWijzig: (b: boolean) => void }) {
  return (
    <IonItem>
      <IonToggle checked={aan} onIonChange={e => onWijzig(e.detail.checked)}>{label}</IonToggle>
    </IonItem>
  );
}

// Menu met vaste namen en "Anders": dan typ je zelf een naam (iOS menuSelectionField).
// naam = wat er gekozen of getypt is; eigen = de opnemer typt zelf.
export function Menu({ label, namen, naam, eigen, onKies, placeholder, anders = 'Anders', leegTekst }: {
  label: string; namen: readonly string[]; naam: string; eigen: boolean;
  onKies: (naam: string, eigen: boolean) => void; placeholder: string; anders?: string; leegTekst?: string;
}) {
  const lijst = namen.includes(anders) ? namen : [...namen, anders];
  const gekozen = eigen ? anders : namen.includes(naam) ? naam : naam ? anders : leegTekst ? '' : anders;
  return (
    <>
      <IonItem>
        <IonSelect label={label} interface="action-sheet" cancelText="Annuleren" value={gekozen} placeholder={leegTekst}
          onIonChange={e => {
            const w = String(e.detail.value);
            if (w === gekozen && (w !== anders || eigen)) return;
            if (w === anders) onKies('', true); else onKies(w, false);
          }}>
          {lijst.map(n => <IonSelectOption key={n} value={n}>{n}</IonSelectOption>)}
        </IonSelect>
      </IonItem>
      {(eigen || (naam && !namen.includes(naam))) && (
        <IonItem>
          <IonInput aria-label={placeholder} placeholder={placeholder} value={naam} onIonInput={e => onKies(String(e.detail.value ?? ''), true)} />
        </IonItem>
      )}
    </>
  );
}
