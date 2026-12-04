// Medewerkers van een bedrijf: wie er lid is, uitnodigen per e-mail, rol wijzigen, toegang stoppen.
// Alles loopt via de bestaande database-functies; alleen eigenaar en beheerder mogen dit.
import { supabase } from './supabase';

export type Rol = 'owner' | 'admin' | 'planner' | 'inspector' | 'calculator' | 'service' | 'worker' | 'viewer';
export const rolNamen: Record<Rol, string> = {
  owner: 'Eigenaar', admin: 'Beheerder', planner: 'Planner (kantoor)', inspector: 'Opnemer',
  calculator: 'Calculator', service: 'Servicemonteur', worker: 'Monteur', viewer: 'Meekijker',
};
/** Rollen die je kunt kiezen bij uitnodigen of wijzigen. Eigenaar alleen door een eigenaar. */
export const kiesbareRollen = (ikBenEigenaar: boolean): Rol[] =>
  ['worker', 'inspector', 'planner', 'admin', ...(ikBenEigenaar ? ['owner' as Rol] : [])];

export type Lid = {
  id: string; user_id: string; role: Rol; status: 'active' | 'suspended' | 'revoked';
  valid_until: string | null; created_at: string; naam: string | null; email: string | null;
};
export type Uitnodiging = { id: string; email: string; role: Rol; expires_at: string; created_at: string };

function fout(e: { message: string; code?: string } | null): never | void {
  if (!e) return;
  if (e.code === '23505' || /tenant_invitations_one_pending/.test(e.message)) throw new Error('Voor dit e-mailadres staat al een uitnodiging open.');
  if (/invalid email/i.test(e.message)) throw new Error('Dat is geen geldig e-mailadres.');
  if (/cannot change your own/i.test(e.message)) throw new Error('Je eigen rol of toegang kun je niet zelf wijzigen.');
  if (/last.*owner|owner.*last|laatste/i.test(e.message)) throw new Error('Het bedrijf moet minstens één eigenaar houden.');
  if (/insufficient privileges/i.test(e.message)) throw new Error('Alleen de eigenaar of beheerder kan medewerkers beheren.');
  throw new Error(e.message);
}

export async function haalLeden(tenantId: string): Promise<Lid[]> {
  const { data, error } = await supabase.from('tenant_memberships')
    .select('id, user_id, role, status, valid_until, created_at').eq('tenant_id', tenantId).order('created_at');
  fout(error);
  const leden = (data ?? []) as Omit<Lid, 'naam' | 'email'>[];
  const ids = leden.map(l => l.user_id);
  const profielen = new Map<string, { display_name: string | null; email_snapshot: string | null }>();
  if (ids.length) {
    const { data: p } = await supabase.from('profiles').select('id, display_name, email_snapshot').in('id', ids);
    for (const x of (p ?? []) as { id: string; display_name: string | null; email_snapshot: string | null }[]) profielen.set(x.id, x);
  }
  return leden.map(l => ({ ...l, naam: profielen.get(l.user_id)?.display_name ?? null, email: profielen.get(l.user_id)?.email_snapshot ?? null }));
}

export async function haalUitnodigingen(tenantId: string): Promise<Uitnodiging[]> {
  const { data, error } = await supabase.from('tenant_invitations')
    .select('id, email, role, expires_at, created_at').eq('tenant_id', tenantId).eq('status', 'pending')
    .gt('expires_at', new Date().toISOString()).order('created_at');
  fout(error);
  return (data ?? []) as Uitnodiging[];
}

export async function uitnodigen(tenantId: string, email: string, rol: Rol) {
  const { error } = await supabase.rpc('create_tenant_invitation', { p_tenant_id: tenantId, p_email: email.trim().toLowerCase(), p_role: rol });
  fout(error);
}
export async function uitnodigingIntrekken(id: string) {
  const { error } = await supabase.rpc('revoke_tenant_invitation', { p_invitation_id: id });
  fout(error);
}
export async function lidWijzigen(id: string, wijziging: { rol?: Rol; status?: Lid['status'] }) {
  const { error } = await supabase.rpc('update_membership', {
    p_membership_id: id, p_role: wijziging.rol ?? null, p_status: wijziging.status ?? null,
  });
  fout(error);
}

/** Link naar het accountscherm van de web-app, om naar een nieuwe medewerker te sturen. */
export const appLink = () => `${window.location.origin}${import.meta.env.BASE_URL}account`;
export const uitnodigingTekst = (bedrijf: string) =>
  `Je bent uitgenodigd voor ${bedrijf} in Roof360. Open ${appLink()} , kies "Account aanmaken" met dit e-mailadres en accepteer daarna de uitnodiging.`;

export const mailTekst = (bedrijf: string, email: string) =>
  `Hoi,\n\nJe bent uitgenodigd om met ${bedrijf} in Roof360 te werken. Zo kom je erin:\n\n`
  + `1. Open ${appLink()} op je telefoon.\n`
  + `2. Kies "Account aanmaken" en gebruik precies dit e-mailadres: ${email}\n`
  + `3. Bevestig de mail die je daarna van Roof360 krijgt.\n`
  + `4. Log in en tik onder Account bij Uitnodigingen op "Accepteren".\n`
  + `5. Tip: zet Roof360 op je beginscherm (deelknop, "Zet op beginscherm") en zet onder Account de meldingen aan, dan zie je meteen als er een werkbon voor je klaarstaat.\n\n`
  + `De uitnodiging is 14 dagen geldig.\n\nGroet,\n${bedrijf}`;

// Voor de uitgenodigde zelf (accountscherm).
export type MijnUitnodiging = { invitation_id: string; tenant_id: string; tenant_name: string; role: Rol; expires_at: string };
export async function mijnUitnodigingen(): Promise<MijnUitnodiging[]> {
  const { data, error } = await supabase.rpc('my_pending_invitations');
  fout(error);
  return (data ?? []) as MijnUitnodiging[];
}
export async function uitnodigingAccepteren(id: string) {
  const { error } = await supabase.rpc('accept_tenant_invitation', { p_invitation_id: id });
  fout(error);
}
