// Knop "Probleem of idee melden" (testfase): gebruiker stuurt een melding naar eigenaar/beheerder.
// Opslag via de functies send_feedback / feedback_list / set_feedback_status (migratie 0037).
import { supabase } from './supabase';
import { verklein } from './details/media';

export type Soort = 'problem' | 'idea';
export type Terugmelding = {
  id: string; soort: Soort; tekst: string; pagina: string | null; info: Record<string, unknown>;
  foto: string | null; status: 'new' | 'done'; op: string; afgehandeld_op: string | null; van: string;
};

export const NIET_KLAAR = 'De meldknop staat nog niet klaar in Supabase. Plak eerst de SQL van de meldknop (migratie 0037).';
const nietKlaar = (m: string) => /send_feedback|feedback_list|set_feedback_status|function .* does not exist|Could not find the function/i.test(m);
const fout = (m: string) => new Error(nietKlaar(m) ? NIET_KLAAR
  : /too many messages/i.test(m) ? 'Je hebt vandaag al heel veel meldingen gestuurd. Probeer het morgen weer.'
  : m);

// Wat technische gegevens die helpen om een probleem na te bootsen.
export function techInfo(): Record<string, string> {
  const script = document.querySelector<HTMLScriptElement>('script[type="module"][src]')?.src ?? '';
  const versie = script.split('/').pop()?.replace(/^index-|\.js$/g, '') ?? '';
  const standalone = window.matchMedia?.('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone;
  return {
    versie,
    toestel: navigator.userAgent.slice(0, 300),
    scherm: `${window.innerWidth}x${window.innerHeight}`,
    app: standalone ? 'beginscherm' : 'browser',
    online: navigator.onLine ? 'ja' : 'nee',
    tijd: new Date().toLocaleString('nl-NL'),
  };
}

export async function stuurMelding(tenantId: string, userId: string, soort: Soort, tekst: string, pagina: string, foto: File | null) {
  let pad: string | null = null;
  if (foto) {
    let blob: Blob = foto;
    try { blob = (await verklein(foto, 1600, 0.8)).blob; } catch { /* dan het origineel */ }
    pad = `${tenantId}/feedback/${userId}/${Date.now()}.jpg`;
    const { error } = await supabase.storage.from('roof-media').upload(pad, blob, { contentType: 'image/jpeg', upsert: false });
    if (error) throw fout(/row-level security|policy/i.test(error.message) ? NIET_KLAAR : error.message);
  }
  const { error } = await supabase.rpc('send_feedback', {
    p_tenant_id: tenantId, p_kind: soort, p_message: tekst, p_page: pagina, p_info: techInfo(), p_photo_path: pad,
  });
  if (error) throw fout(error.message);
}

export async function haalTerugmeldingen(tenantId: string): Promise<Terugmelding[]> {
  const { data, error } = await supabase.rpc('feedback_list', { p_tenant_id: tenantId });
  if (error) throw fout(error.message);
  return (data ?? []) as Terugmelding[];
}

export async function zetStatus(tenantId: string, id: string, status: 'new' | 'done') {
  const { error } = await supabase.rpc('set_feedback_status', { p_tenant_id: tenantId, p_id: id, p_status: status });
  if (error) throw fout(error.message);
}
