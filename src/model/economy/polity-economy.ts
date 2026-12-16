import { EXPENSES, type Expense } from "@/data/expenses";
import { Accounts } from "@/model/economy/accounts";
import { effectiveEconomyMode } from "@/model/economy/economy-mode";
import { systemPopulationScale } from "@/model/physical/astral-naming";
import {
  establishmentOf,
  fleetFielded,
  fleetPremium,
  footingOf,
  rootBillions,
  UPKEEP_PER_HULL
} from "@/model/political/fleet-support";
import type { State } from "@/model/political/states-generator";
import type { EconomyMode } from "@/types/economy";
import { minmax } from "@/utils/number-utils";
import { polityProfileForState } from "./polity-profiles";
import { SystemEconomy } from "./system-economy";

export const STARBASE_CAP_BASE = 1;
export const STARBASE_CAP_PER_SYSTEM = 0.5;
export const STARBASE_OVERCAP_PENALTY = 1.5;
export const STARBASE_UPKEEP = 5;
export const COLONY_WEIGHT = 2;
export const DISTRICT_WEIGHT = 1;
export const POP_WEIGHT = 10;
export const STABILITY_OVERHEAD = 0.5;
export const ADMIN_THRESHOLD_BONUS = 0.5;
export const FULL_BUDGET_SHARE = 25;

export interface PolityEmpire {
  size: number;
  threshold: number;
  rate: number;
  overhead: number;
  costMultiplier: number;
  stabilityPenalty: number;
}

export interface PolityForces {
  /** standard hulls the polity's systems base, at the standard wartime footing */
  establishment: number;
  /** standard hulls it keeps: the establishment at its footing, or what the priority pays for */
  fielded: number;
  /** standard hulls the military priority pays for */
  affordable: number;
  footing: number;
  fleetUpkeepMultiplier: number;
  starbaseCap: number;
  starbaseUsed: number;
  starbaseOver: number;
  starbaseUpkeepMultiplier: number;
  starbaseUpkeep: number;
}

/** The pool and costs of one non-market polity, aggregated from its system ledgers. */
export interface PolityEconomyLedger {
  stateId: number;
  mode: EconomyMode;
  profileId: string;
  gross: number;
  friction: number;
  upkeep: number;
  net: number;
  pool: number;
  /** The pool as a share of gross. */
  extractionRate: number;
  available: number;
  allocated: Record<Expense, number>;
  effective: Record<Expense, number>;
  spent: number;
  reserve: number;
  shortage: number;
  access: number;
  unrest: number;
  supplySecurity: number;
  forces: PolityForces;
  empire: PolityEmpire;
}

class PolityEconomyModule {
  /** `context.armyNeed` is met from the military priority before the fleet: pass it where the caller knows it */
  ofState(state: State, context?: { armyNeed?: number }): PolityEconomyLedger | null {
    if (!state?.i || state.removed) return null;
    const mode = effectiveEconomyMode(state);
    if (mode === "market") return null;
    const systems = SystemEconomy.all().filter(system => system.stateId === state.i);
    if (!systems.length) return null;

    const profile = polityProfileForState(state);
    const people = systems.reduce((sum, system) => sum + system.people, 0);
    const gross = sum(systems, system => system.gross);
    const friction = sum(systems, system => system.friction);
    const upkeep = sum(systems, system => system.upkeep.total);
    const net = sum(systems, system => system.net);
    const access = people > 0 ? systems.reduce((sum, system) => sum + system.access * system.people, 0) / people : 0;
    const unrest = people > 0 ? systems.reduce((sum, system) => sum + system.unrest * system.people, 0) / people : 0;
    const pool = Math.max(0, net);

    const starbaseUsed = (pack.burgs ?? []).filter(
      burg => burg?.i && !burg.removed && burg.state === state.i && burg.port
    ).length;
    const starbaseCap = STARBASE_CAP_BASE + systems.length * STARBASE_CAP_PER_SYSTEM;
    const starbaseOver = Math.max(0, starbaseUsed / Math.max(1, starbaseCap) - 1);
    const starbaseUpkeepMultiplier = 1 + STARBASE_OVERCAP_PENALTY * starbaseOver ** 2;
    const starbaseUpkeep = starbaseUsed * STARBASE_UPKEEP * starbaseUpkeepMultiplier;
    const available = Math.max(0, pool - starbaseUpkeep);

    const budget = state.economy.budget;
    const raw = {} as Record<Expense, number>;
    let rawTotal = 0;
    for (const expense of EXPENSES) {
      raw[expense] = (available * (budget[expense] ?? 0)) / 100;
      rawTotal += raw[expense];
    }
    const scale = rawTotal > available && rawTotal > 0 ? available / rawTotal : 1;
    const allocated = {} as Record<Expense, number>;
    const effective = {} as Record<Expense, number>;
    for (const expense of EXPENSES) {
      allocated[expense] = raw[expense];
      effective[expense] = raw[expense] * scale;
    }
    const spent = sum(EXPENSES, expense => effective[expense]);

    const popUnit = systemPopulationScale()?.peopleAtOne ?? 1_000_000;
    const districts = (state.provinces ?? []).filter(id => !pack.provinces?.[id]?.removed).length;
    const empireSize =
      systems.length +
      Math.max(0, systems.length - 1) * COLONY_WEIGHT +
      districts * DISTRICT_WEIGHT +
      POP_WEIGHT * Math.log10(1 + people / popUnit);
    const adminFactor = available > 0 ? minmax((budget.administration ?? 0) / FULL_BUDGET_SHARE, 0, 1) * scale : 0;
    const threshold = profile.empireSizeThreshold * (1 + ADMIN_THRESHOLD_BONUS * adminFactor);
    const overhead = Math.max(0, empireSize - threshold) * profile.empireSizeRate;
    const empire: PolityEmpire = {
      size: empireSize,
      threshold,
      rate: profile.empireSizeRate,
      overhead,
      costMultiplier: 1 + overhead,
      stabilityPenalty: overhead * STABILITY_OVERHEAD
    };

    const armyNeed = context?.armyNeed ?? 0;
    const establishment = establishmentOf(rootBillions(systems.map(system => system.people)));
    const footing = footingOf(state.alert);
    const fielded = fleetFielded({
      establishment,
      footing,
      militaryCapacity: effective.military,
      armyNeed
    });
    const forces: PolityForces = {
      establishment,
      footing,
      fielded,
      affordable: Math.max(0, effective.military - armyNeed) / UPKEEP_PER_HULL,
      fleetUpkeepMultiplier: fleetPremium(fielded, establishment),
      starbaseCap,
      starbaseUsed,
      starbaseOver,
      starbaseUpkeepMultiplier,
      starbaseUpkeep
    };

    return {
      stateId: state.i,
      mode,
      profileId: systems[0].profileId,
      gross,
      friction,
      upkeep,
      net,
      pool,
      extractionRate: gross > 0 ? pool / gross : 0,
      available,
      allocated,
      effective,
      spent,
      reserve: Math.max(0, available - spent),
      shortage: sum(systems, system => system.shortage),
      access,
      unrest,
      supplySecurity: supplySecurityOf(state, gross),
      forces,
      empire
    };
  }
}

function supplySecurityOf(state: State, gross: number): number {
  let imports = 0;
  try {
    imports = Accounts.getTrade(state.i).imports;
  } catch {
    imports = 0;
  }
  const ownShare = gross + imports > 0 ? gross / (gross + imports) : 1;
  const embargo = (state.economy.tariffs ?? []).some(rule => rule.rate === "embargo");
  const blockadeRisk = embargo ? 0.25 : (state.economy.tariffs ?? []).length ? 0.05 : 0;
  return minmax(ownShare + (1 - ownShare) * (1 - blockadeRisk), 0, 1);
}

function sum<T>(items: readonly T[], value: (item: T) => number): number {
  return items.reduce((total, item) => total + value(item), 0);
}

export const PolityEconomy = new PolityEconomyModule();
