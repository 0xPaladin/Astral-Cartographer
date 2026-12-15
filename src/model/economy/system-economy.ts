import { Corruption, type ProvinceCorruption } from "@/model/economy/corruption";
import { getNeedsCost } from "@/model/economy/demand";
import { effectiveEconomyMode } from "@/model/economy/economy-mode";
import { FactionEffects } from "@/model/economy/faction-effects";
import { Goods } from "@/model/economy/goods-generator";
import { accessFromParts } from "@/model/economy/prosperity";
import { StateOrders } from "@/model/economy/state-orders";
import { Pack } from "@/model/graph/pack-generator";
import { resolveSystemSocietyMeta, systemPeopleFor } from "@/model/physical/astral-naming";
import type { Burg } from "@/model/political/burgs-generator";
import type { State } from "@/model/political/states-generator";
import { Development } from "@/model/society/development-generator";
import type { EconomyMode } from "@/types/economy";
import { minmax } from "@/utils/number-utils";
import { polityProfileForState, polityProfileIdForState } from "./polity-profiles";

/** Calibration anchors for the people-scaled system ledger. */
export const CAPACITY_PER_MILLION = 1;
export const BASE_PRODUCTIVITY = 2;
export const SIZE_UPKEEP_DRAG = 0.08;
export const INFRASTRUCTURE_UPKEEP = 0.15;
export const REACH_RATE = 0.35;
export const CORRUPTION_RATE = 0.8;
export const MAX_FRICTION = 0.65;
export const UNREST_SCALE = 1;
export const SIZE_UNREST = 0.05;

export interface SystemUpkeep {
  population: number;
  infrastructure: number;
  garrison: number;
  station: number;
  total: number;
}

/** The per-system ledger; Phase B spends its local upkeep through SystemUpkeep. */
export interface SystemEconomyLedger {
  burgId: number;
  stateId: number;
  mode: EconomyMode;
  profileId: string;
  people: number;
  peopleMillions: number;
  productivity: number;
  gross: number;
  frictionRate: number;
  friction: number;
  distributable: number;
  upkeep: SystemUpkeep;
  upkeepPaid: number;
  shortage: number;
  net: number;
  stockpile: number;
  access: number;
  unrest: number;
  consumption?: Record<number, number>;
}

class SystemEconomyModule {
  private ledgers = new Map<number, SystemEconomyLedger>();
  private source: unknown[] = [];
  private version = 0;
  private packRef: unknown;

  get revision(): number {
    return this.version;
  }

  /** Recompute the people-scaled ledger after a physical economy run. */
  refresh(): void {
    const source = [
      Pack.revision,
      pack.deals,
      pack.burgs,
      pack.states,
      options.map?.goods,
      options.map?.astralEconomy,
      options.map?.astralEconomy ? JSON.stringify(options.map.astralEconomy.profiles) : "",
      options.generation?.setting,
      FactionEffects.revision
    ];
    if (source.every((value, index) => value === this.source[index])) return;
    this.source = source;
    this.packRef = pack;
    this.version++;
    this.ledgers.clear();

    const infrastructure = new Map<number, Map<number, number>>();
    for (const burg of pack.burgs ?? []) {
      if (!burg?.i || burg.removed) continue;
      const state = pack.states?.[burg.state ?? 0];
      if (!state?.i || state.removed || effectiveEconomyMode(state) === "market") continue;
      try {
        this.ledgers.set(burg.i, this.compute(burg, state, infrastructure));
      } catch {
        // a stripped map has no usable cells or goods; leave the system out of the shadow totals
      }
    }
  }

  get(burgId: number): SystemEconomyLedger | undefined {
    return this.isCurrent() ? this.ledgers.get(burgId) : undefined;
  }

  all(): SystemEconomyLedger[] {
    return this.isCurrent() ? [...this.ledgers.values()] : [];
  }

  summary(): { systems: number; gross: number; upkeep: number; net: number; shortage: number } {
    const ledgers = this.all();
    return {
      systems: ledgers.length,
      gross: ledgers.reduce((sum, ledger) => sum + ledger.gross, 0),
      upkeep: ledgers.reduce((sum, ledger) => sum + ledger.upkeep.total, 0),
      net: ledgers.reduce((sum, ledger) => sum + ledger.net, 0),
      shortage: ledgers.reduce((sum, ledger) => sum + ledger.shortage, 0)
    };
  }

  /** Mark the ledgers as changed after local upkeep updates net and shortage. */
  touch(): void {
    this.version++;
  }

  private isCurrent(): boolean {
    return this.packRef === pack;
  }

  private compute(
    burg: Burg,
    state: State,
    infrastructureByState: Map<number, Map<number, number>>
  ): SystemEconomyLedger {
    const profile = polityProfileForState(state);
    const setting = resolveSystemSocietyMeta(burg.i);
    const people = systemPeopleFor(burg.population ?? 0, setting?.settingId, setting?.regime);
    const peopleMillions = people / 1_000_000;
    const development = safeDevelopment(burg.cell);
    const developmentFactor = 0.5 + development / 100;
    const productivity = BASE_PRODUCTIVITY * developmentFactor * specializationFactor(burg);
    const gross = peopleMillions * CAPACITY_PER_MILLION * productivity;

    const province = safeProvince(burg.cell);
    const corruption = safeCorruption(state, province) / 100;
    const frictionRate = minmax(
      REACH_RATE * (province?.remoteness ?? 0) + CORRUPTION_RATE * corruption + profile.adminFriction,
      0,
      MAX_FRICTION
    );
    const friction = gross * frictionRate;
    const factionCapacity = FactionEffects.capacityForBurg(burg.i!);
    const factionUnrest = FactionEffects.unrestForBurg(burg.i!);
    const factionAccess = FactionEffects.accessForBurg(burg.i!);
    const distributable = Math.max(0, gross - friction + factionCapacity);

    const needsCost = safeNeedsCost();
    const sizeFactor = 1 + SIZE_UPKEEP_DRAG * Math.log10(Math.max(1, peopleMillions));
    const population = peopleMillions * needsCost * sizeFactor;
    const infrastructure = peopleMillions * INFRASTRUCTURE_UPKEEP * developmentFactor;
    // Phase C adds local garrisons and stations to the upkeep.
    const garrison = 0;
    const station = 0;
    const upkeep: SystemUpkeep = {
      population,
      infrastructure,
      garrison,
      station,
      total: population + infrastructure + garrison + station
    };

    const upkeepPaid = Math.min(upkeep.total, distributable);
    const shortage = Math.max(0, upkeep.total - distributable);
    const net = Math.max(0, distributable - upkeep.total);
    const needsMet = upkeep.total > 0 ? Math.min(1, upkeepPaid / upkeep.total) : 1;
    const comfort = needsCost > 0 ? net / (peopleMillions * needsCost) : 0;
    const variety = 1 + Math.log1p(net);
    const served = infrastructureProvision(state, burg, infrastructureByState);
    const access = minmax(
      Math.max(profile.accessFloor, accessFromParts(needsMet, comfort, variety, served, profile.needsFloor)) +
        factionAccess,
      0,
      1
    );
    const unrest = minmax(
      ((1 - needsMet) * UNREST_SCALE + Math.max(0, Math.log10(Math.max(1, peopleMillions))) * SIZE_UNREST) *
        profile.unrestMultiplier +
        factionUnrest,
      0,
      1
    );

    return {
      burgId: burg.i!,
      stateId: state.i,
      mode: effectiveEconomyMode(state),
      profileId: polityProfileIdForState(state),
      people,
      peopleMillions,
      productivity,
      gross,
      frictionRate,
      friction,
      distributable,
      upkeep,
      upkeepPaid,
      shortage,
      net,
      stockpile: 0,
      access,
      unrest
    };
  }
}

function specializationFactor(burg: Burg): number {
  const output = burg.production ?? [];
  const values = output
    .map(([goodId, units]) => (Number(units) || 0) * (Goods.get(goodId)?.value ?? 0))
    .filter(value => value > 0);
  const total = values.reduce((sum, value) => sum + value, 0);
  if (total <= 0) return 1;
  const top = Math.max(...values);
  return 0.9 + 0.3 * (top / total);
}

function safeDevelopment(cell: number): number {
  try {
    return Development.ofCell(cell) ?? 0;
  } catch {
    return 0;
  }
}

function safeProvince(cell: number): ProvinceCorruption | undefined {
  try {
    return Corruption.ofCell(cell);
  } catch {
    return undefined;
  }
}

function safeCorruption(state: State, province: ProvinceCorruption | undefined): number {
  try {
    return province ? Corruption.getTendency(state, province) : safeBudgetCorruption(state);
  } catch {
    return safeBudgetCorruption(state);
  }
}

function safeBudgetCorruption(state: State): number {
  return Number(state.economy?.budget?.corruption ?? 0);
}

function safeNeedsCost(): number {
  try {
    return getNeedsCost(options.map?.goods ?? []) || 1;
  } catch {
    return 1;
  }
}

function infrastructureProvision(state: State, burg: Burg, cache: Map<number, Map<number, number>>): number {
  let served = cache.get(state.i);
  if (!served) {
    try {
      served = StateOrders.getInfrastructure(state);
    } catch {
      served = new Map();
    }
    cache.set(state.i, served);
  }
  const provinceId = pack.cells?.province?.[burg.cell] ?? 0;
  return served.get(provinceId) ?? 0.5;
}

export const SystemEconomy = new SystemEconomyModule();
