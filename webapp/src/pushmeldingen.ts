// Pushmeldingen op deze telefoon of computer aan- en uitzetten (web push, zonder externe dienst).
// De melding zelf verstuurt de eigen Roof360-server; hier melden we alleen dit apparaat aan bij de database.
import { DAKHERKENNING_URL } from './dakherkenning';
import { supabase } from './supabase';

export type PushStatus = 'aan' | 'uit' | 'geblokkeerd' | 'beginscherm' | 'kan-niet';

const iPhone = () => /iPhone|iPad|iPod/.test(navigator.userAgent)
  || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const losseApp = () => window.matchMedia('(display-mode: standalone)').matches
  || (navigator as Navigator & { standalone?: boolean }).standalone === true;

async function registratie() {
  return navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`, { scope: import.meta.env.BASE_URL });
}

/** Wat is de stand op dit apparaat? */
export async function pushStatus(): Promise<PushStatus> {
  if (iPhone() && !losseApp()) return 'beginscherm'; // iPhone: alleen vanaf het beginscherm
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return 'kan-niet';
  if (Notification.permission === 'denied') return 'geblokkeerd';
  const reg = await navigator.serviceWorker.getRegistration(import.meta.env.BASE_URL);
  const abo = await reg?.pushManager.getSubscription();
  return abo && Notification.permission === 'granted' ? 'aan' : 'uit';
}

async function bewaar(abo: PushSubscription) {
  const j = abo.toJSON() as { endpoint?: string; keys?: { p256dh?: string; auth?: string } };
  const { error } = await supabase.rpc('save_push_subscription', {
    p_endpoint: j.endpoint, p_p256dh: j.keys?.p256dh, p_auth: j.keys?.auth,
  });
  if (error) {
    if (/save_push_subscription/.test(error.message)) throw new Error('Meldingen zijn nog niet klaar in de database (migratie 0020).');
    throw new Error(error.message);
  }
}

export async function pushAanzetten(): Promise<void> {
  const toestemming = await Notification.requestPermission();
  if (toestemming !== 'granted') throw new Error('Je hebt meldingen niet toegestaan. Zet ze aan bij de instellingen van je telefoon.');
  let sleutel: string;
  try {
    const r = await fetch(`${DAKHERKENNING_URL}/push/sleutel`);
    if (!r.ok) throw new Error();
    sleutel = ((await r.json()) as { publicKey: string }).publicKey;
  } catch {
    throw new Error('De Roof360-server is nu niet bereikbaar. Probeer het straks opnieuw.');
  }
  const reg = await registratie();
  await navigator.serviceWorker.ready;
  let abo = await reg.pushManager.getSubscription();
  // Sleutel van de server veranderd? Dan opnieuw aanmelden.
  const huidige = abo?.options.applicationServerKey;
  if (abo && huidige && btoa(String.fromCharCode(...new Uint8Array(huidige))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') !== sleutel) {
    await abo.unsubscribe(); abo = null;
  }
  try {
    abo ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: naarBytes(sleutel) });
  } catch (x) {
    console.error('push aanmelden', x);
    throw new Error('Deze browser kon meldingen niet aanzetten. Gebruik een recente versie van Chrome, Safari, Edge of Firefox (op een iPhone vanaf het beginscherm).');
  }
  await bewaar(abo);
}

export async function pushUitzetten(): Promise<void> {
  const reg = await navigator.serviceWorker.getRegistration(import.meta.env.BASE_URL);
  const abo = await reg?.pushManager.getSubscription();
  if (!abo) return;
  await supabase.rpc('delete_push_subscription', { p_endpoint: abo.endpoint });
  await abo.unsubscribe();
}

/** Bij openen van de app: staat dit apparaat aan, meld het dan (opnieuw) aan voor wie nu ingelogd is. */
export async function pushBijwerken(): Promise<void> {
  try {
    if ((await pushStatus()) !== 'aan') return;
    const reg = await navigator.serviceWorker.getRegistration(import.meta.env.BASE_URL);
    const abo = await reg?.pushManager.getSubscription();
    if (abo) await bewaar(abo);
  } catch { /* stil: de knop onder Account laat de echte stand zien */ }
}

function naarBytes(b64u: string) {
  const b64 = (b64u + '='.repeat((4 - (b64u.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/');
  return Uint8Array.from(atob(b64), c => c.charCodeAt(0));
}
