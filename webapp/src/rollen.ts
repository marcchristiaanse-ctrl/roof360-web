// Wie wat mag zien, per rol. Gebruikt door het startscherm en de zijbalk op de computer.
import type { OnderdeelCode } from './onderdelen';

// Wie welke tegel ziet. Geen rol bekend (niet ingelogd) = alles tonen zoals voorheen.
export const BEHEER = ['owner', 'admin'];
export const KANTOOR = ['owner', 'admin', 'planner'];
export const OPNAME = ['owner', 'admin', 'planner', 'inspector', 'calculator'];
export const SERVICE = ['owner', 'admin', 'planner', 'inspector', 'service', 'worker'];
export const onderdeelRollen: Record<OnderdeelCode, string[]> = { measure: OPNAME, service: SERVICE, maintenance: KANTOOR, quote: KANTOOR };
export const mag = (rollen: string[] | undefined, rol: string | undefined) => !rol || !rollen || rollen.includes(rol);
