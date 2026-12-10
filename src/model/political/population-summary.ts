// Population readouts for states and provinces: a setting with a system scale counts its burgs,
// while fantasy keeps the map's rural/urban population units.
import { Pack } from "@/model/graph/pack-generator";
import {
  cultureSystemPeople,
  provinceSystemPeople,
  religionSystemPeople,
  stateSystemPeople,
  systemPeopleFor,
  systemPointsForPeople,
  systemPopulationScale
} from "@/model/physical/astral-naming";
import type { Culture } from "@/model/society/cultures-generator";
import type { Religion } from "@/model/society/religions-generator";
import type { Burg } from "./burgs-generator";
import type { Province } from "./provinces-generator";
import type { State } from "./states-generator";

export interface PopulationSummary {
  total: number;
  rural: number;
  urban: number;
  systems: number;
  /** whether the total comes from the setting's system scale */
  bySystems: boolean;
}

export function statePopulationSummary(state: Pick<State, "rural" | "urban"> & { i?: number }): PopulationSummary {
  const id = state.i ?? 0;
  const systems = pack.burgs?.filter(burg => burg?.i && !burg.removed && burg.state === id).length ?? 0;
  if (systemPopulationScale()) {
    const urban = stateSystemPeople(id);
    return { total: urban, rural: 0, urban, systems, bySystems: true };
  }
  const { scale, urbanization } = options.map.units.population;
  const rural = Math.round((state.rural || 0) * scale);
  const urban = Math.round((state.urban || 0) * scale * urbanization.rate);
  return { total: rural + urban, rural, urban, systems, bySystems: false };
}

export function provincePopulationSummary(
  province: Pick<Province, "rural" | "urban"> & { i?: number }
): PopulationSummary {
  const id = province.i ?? 0;
  const systems =
    pack.burgs?.filter(burg => burg?.i && !burg.removed && pack.cells?.province?.[burg.cell] === id).length ?? 0;
  if (systemPopulationScale()) {
    const urban = provinceSystemPeople(id);
    return { total: urban, rural: 0, urban, systems, bySystems: true };
  }
  const { scale, urbanization } = options.map.units.population;
  const rural = Math.round((province.rural || 0) * scale);
  const urban = Math.round((province.urban || 0) * scale * urbanization.rate);
  return { total: rural + urban, rural, urban, systems, bySystems: false };
}

export function culturePopulationSummary(
  culture: Pick<Culture, "rural" | "urban"> & { i?: number }
): PopulationSummary {
  const id = culture.i ?? 0;
  const systems = pack.burgs?.filter(burg => burg?.i && !burg.removed && burg.culture === id).length ?? 0;
  if (systemPopulationScale()) {
    const urban = cultureSystemPeople(id);
    return { total: urban, rural: 0, urban, systems, bySystems: true };
  }
  const { scale, urbanization } = options.map.units.population;
  const rural = Math.round((culture.rural || 0) * scale);
  const urban = Math.round((culture.urban || 0) * scale * urbanization.rate);
  return { total: rural + urban, rural, urban, systems, bySystems: false };
}

export function religionPopulationSummary(
  religion: Pick<Religion, "rural" | "urban"> & { i?: number }
): PopulationSummary {
  const id = religion.i ?? 0;
  const systems =
    pack.burgs?.filter(burg => burg?.i && !burg.removed && pack.cells?.religion?.[burg.cell] === id).length ?? 0;
  if (systemPopulationScale()) {
    const urban = religionSystemPeople(id);
    return { total: urban, rural: 0, urban, systems, bySystems: true };
  }
  const { scale, urbanization } = options.map.units.population;
  const rural = Math.round((religion.rural || 0) * scale);
  const urban = Math.round((religion.urban || 0) * scale * urbanization.rate);
  return { total: rural + urban, rural, urban, systems, bySystems: false };
}

/**
 * Scale a group of burgs so their combined system people equal `target`. With a system scale the
 * points grow by the inverse exponent; fantasy is linear.
 */
export function scaleBurgsToPeople(burgs: Burg[], target: number, settingId?: string): void {
  const living = burgs.filter(burg => burg?.i && !burg.removed);
  if (!living.length) return;

  const system = systemPopulationScale(settingId);
  const current = living.reduce((total, burg) => total + systemPeopleFor(burg.population ?? 0, settingId), 0);
  if (target <= 0) {
    for (const burg of living) burg.population = 0;
  } else if (current <= 0) {
    const each = systemPointsForPeople(target / living.length, settingId);
    for (const burg of living) burg.population = each;
  } else {
    const factor = (target / current) ** (1 / (system?.exponent ?? 1));
    for (const burg of living) burg.population = (burg.population ?? 0) * factor;
  }
  Pack.markChanged();
}
