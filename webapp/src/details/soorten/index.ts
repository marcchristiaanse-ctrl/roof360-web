// Alle opname-onderdelen, in de Roof360-standaardvolgorde van de iOS-app (RoofSurveySectionType).
import type { Soort } from '../soort';
import { hwa } from './hwa';
import { noodoverloop } from './noodoverloop';
import { lichtkoepel } from './lichtkoepel';
import { grind } from './grind';
import { goot, dilatatie } from './goot';
import { tegels } from './tegels';
import { randwerkLood, randwerkGevel } from './randwerk';
import { lichtstraat } from './lichtstraat';
import { opstand } from './opstand';
import { rookgas } from './rookgas';
import { doorvoer } from './doorvoer';
import { overige } from './overige';
import { airco, bliksem, dakluik, dakveiligheid, kooiladder, pv } from './enkel';

export const NAMEN: Record<string, string> = {
  gravel: 'Grind', rainwater_outlet: 'Hemelwaterafvoeren', gutter: 'Gootbanen', emergency_overflow: 'Noodoverlopen',
  tiles: 'Tegels', flashing_under_lead: 'Randwerk onder lood', facade_edge_work: 'Randwerk gevel', light_dome: 'Lichtkoepels',
  roof_light: 'Lichtstraten', upstands: 'Opstanden', mechanical_ventilation: 'Mechanische ventilatie',
  upstand_mechanical_ventilation: 'Opstanden / mechanische ventilatie', flue_gas_outlet: 'Rookgasafvoeren',
  penetration: 'Doorvoeren', lightning_protection: 'Bliksembeveiliging', air_conditioning: 'Airco', roof_hatch: 'Dakluik',
  roof_safety: 'Dakveiligheid', guardrails: 'Hekwerken', koolader: 'Kooiladder', expansion_joint: 'Dilatatie',
  pv_panels: 'PV panelen', other_details: 'Overige details',
};
export const STANDAARD_VOLGORDE = ['gravel', 'rainwater_outlet', 'gutter', 'emergency_overflow', 'tiles', 'flashing_under_lead',
  'facade_edge_work', 'light_dome', 'roof_light', 'upstands', 'flue_gas_outlet', 'penetration', 'lightning_protection',
  'air_conditioning', 'roof_hatch', 'roof_safety', 'koolader', 'expansion_joint', 'pv_panels', 'other_details'];

const lijst: Soort[] = [hwa, noodoverloop, lichtkoepel, grind, goot, dilatatie, tegels, randwerkLood, randwerkGevel, lichtstraat, opstand, rookgas, doorvoer,
  bliksem, airco, dakluik, dakveiligheid, kooiladder, pv, overige];
export const SOORTEN: Record<string, Soort> = Object.fromEntries(lijst.map(s => [s.soort, s]));
