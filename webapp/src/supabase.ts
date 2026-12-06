// Verbinding met Supabase (project roof360-dev).
//
// Dit is de OPENBARE sleutel (anon key, rol "anon"). Die is bedoeld om in apps te staan;
// de iOS-app heeft dezelfde. De beveiliging zit in Supabase zelf (inloggen + RLS-regels).
// Zet hier NOOIT de service_role-sleutel of een andere geheime sleutel: deze repo is openbaar.
// Akkoord van Marc voor deze openbare sleutel: 14-11-2026.
import { createClient } from '@supabase/supabase-js';
import { t } from './taal';

export const SUPABASE_URL = 'https://ppfrmpdmjixpuhewfihd.supabase.co';
export const SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InBwZnJtcGRtaml4cHVoZXdmaWhkIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTE0ODA1ODQsImV4cCI6MjEwNzA1NjU4NH0.p7-CR-8XUo1Cy8Yl2d-cXf8B7inuyOLroygRXV0jKTE';

// Geen automatische herhalingen bij geen bereik: dan toont de app meteen wat op de telefoon bewaard is
// (zie offline.ts) in plaats van eerst 7 seconden te wachten.
export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { db: { retry: false } });

// Wachtwoord vergeten: de link uit de mail komt terug met type=recovery. Dat onthouden we even, zodat
// het accountscherm meteen om een nieuw wachtwoord vraagt (ook als Supabase de link al verwerkt heeft).
const HERSTEL = 'roof360:wachtwoord-herstel';
try { if (/type=recovery/.test(window.location.hash)) sessionStorage.setItem(HERSTEL, '1'); } catch { /* geen opslag */ }
supabase.auth.onAuthStateChange(g => { if (g === 'PASSWORD_RECOVERY') { try { sessionStorage.setItem(HERSTEL, '1'); } catch { /* */ } } });
export const wachtwoordHerstelBezig = () => { try { return sessionStorage.getItem(HERSTEL) === '1'; } catch { return false; } };
export const wachtwoordHerstelKlaar = () => { try { sessionStorage.removeItem(HERSTEL); } catch { /* */ } };

// Lidmaatschap, zoals de iOS-app het ophaalt met de functie my_memberships.
export type Lidmaatschap = {
  membership_id: string;
  tenant_id: string;
  tenant_name: string;
  role: string;
  is_effective: boolean;
};

// Foutmeldingen in gewoon Nederlands.
export function foutInHetNederlands(fout: unknown): string {
  const tekst = fout instanceof Error ? fout.message
    : fout && typeof fout === 'object' && 'message' in fout ? String((fout as { message: unknown }).message) : String(fout ?? '');
  if (/invalid login credentials/i.test(tekst)) return t('error.login.invalid');
  if (/email not confirmed/i.test(tekst)) return t('error.login.notConfirmed');
  if (/failed to fetch|load failed|network/i.test(tekst)) return t('error.network');
  if (/rate limit|too many/i.test(tekst)) return t('error.rateLimit');
  return t('error.generic', { tekst });
}
