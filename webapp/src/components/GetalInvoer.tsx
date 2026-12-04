// Getal invoeren met komma of punt (zoals je in Nederland typt). Houdt de getypte tekst zelf bij,
// zodat "12," niet verdwijnt terwijl je nog typt.
import { IonInput } from '@ionic/react';
import { useEffect, useState } from 'react';

// Leest "2,5", "2.5", "1/4", "1 1/2", "½" en "1½". Geeft null bij iets anders.
const breuken: Record<string, string> = { '¼': ' 1/4', '½': ' 1/2', '¾': ' 3/4', '⅓': ' 1/3', '⅔': ' 2/3' };
export const leesGetal = (t: string): number | null => {
  const s = t.trim().replace(/[¼½¾⅓⅔]/g, b => breuken[b]).replace(',', '.').trim();
  if (s === '') return null;
  const m = /^(?:(\d+(?:\.\d+)?)\s+)?(\d+)\s*\/\s*(\d+)$/.exec(s);
  if (m) {
    const n = Number(m[1] ?? 0) + Number(m[2]) / Number(m[3]);
    return Number(m[3]) > 0 && isFinite(n) ? n : null;
  }
  const n = Number(s.replace(/\s/g, ''));
  return isFinite(n) && n >= 0 ? n : null;
};

export function GetalInvoer({ label, waarde, onWijzig }: { label: string; waarde: number | null; onWijzig: (n: number | null) => void }) {
  const [tekst, setTekst] = useState(waarde == null ? '' : String(waarde).replace('.', ','));
  useEffect(() => {
    if (leesGetal(tekst) !== waarde) setTekst(waarde == null ? '' : String(waarde).replace('.', ','));
  }, [waarde]);
  return (
    <IonInput label={label} labelPlacement="stacked" type="text" inputmode="decimal" value={tekst}
      onIonInput={e => { const t = String(e.detail.value ?? ''); setTekst(t); onWijzig(leesGetal(t)); }} />
  );
}
