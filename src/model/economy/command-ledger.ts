import { EXPENSES, type Expense } from "@/data/expenses";
import { Accounts, type GroupLiving, type StateAccounts } from "@/model/economy/accounts";
import { ADMINISTRATION_NEED, Corruption } from "@/model/economy/corruption";
import { effectiveEconomyMode } from "@/model/economy/economy-mode";
import { Output } from "@/model/economy/output";
import { accessFromParts, POST_SCARCITY_ACCESS_FLOOR, POST_SCARCITY_NEEDS_FLOOR } from "@/model/economy/prosperity";
import { PROVISION_NEED } from "@/model/economy/state-orders";
import { Pack } from "@/model/graph/pack-generator";
import { Military } from "@/model/political/military-generator";
import type { State, StateCommandLedger } from "@/model/political/states-generator";
import { Development } from "@/model/society/development-generator";
import { getDecima } from "@/model/units";
import type { EconomyMode } from "@/types/economy";
import { minmax } from "@/utils/number-utils";
import { PolityEconomy, type PolityEconomyLedger } from "./polity-economy";
import { SystemEconomy } from "./system-economy";

export { POST_SCARCITY_ACCESS_FLOOR, POST_SCARCITY_NEEDS_FLOOR } from "@/model/economy/prosperity";

const DESPOTIC_FORM = /Despotate|Horde|Junta|Satrapy|Shogunate|Autocracy|Empire|Dominion|Imperium/i;

/** Post-scarcity drag stays small and extraction is high. */
export const POST_SCARCITY_DRAG = 0.4;
export const POST_SCARCITY_DRAG_MAX = 8;
export const POST_SCARCITY_STOCKPILE_DAYS = 30;

/** The share of capacity a non-market polity claims by default. */
export function defaultExtractionRate(state: State, mode: EconomyMode): number {
  if (mode === "post-scarcity") return 0.75;
  if (mode !== "command") return 0;
  if (DESPOTIC_FORM.test(state.form ?? "")) return 0.55;
  if (state.form === "Republic" || state.form === "Union") return 0.4;
  return 0.45;
}

let capacitySource: unknown[] = [];
let byState = new Map<number, number>();
let byProvince = new Map<number, number>();
let byBurg = new Map<number, number>();

/** A state's daily capacity index: base-value output weighted by development, reach and loyalty. */
export function capacityOfState(stateId: number): number {
  refreshCapacity();
  return byState.get(stateId) ?? 0;
}

export function capacityOfProvince(provinceId: number): number {
  refreshCapacity();
  return byProvince.get(provinceId) ?? 0;
}

/** A system's contribution to its polity's capacity, before extraction. */
export function capacityOfBurg(burgId: number): number {
  refreshCapacity();
  return byBurg.get(burgId) ?? 0;
}

const ledgerCache = new WeakMap<State, { source: unknown[]; ledger: StateCommandLedger }>();

/** The shadow command ledger for a state, computed from the last economy run and cached per run. */
export function commandLedgerOf(state: State): StateCommandLedger {
  const mode = effectiveEconomyMode(state);
  const budget = state.economy.budget;
  const budgetKey = `${budget.court},${budget.administration},${budget.infrastructure},${budget.military}:${budget.corruption}`;
  const source = [
    Pack.revision,
    SystemEconomy.revision,
    pack.deals,
    state.i,
    state.culture,
    state.economy.collected,
    budgetKey,
    state.economy.extractionRate,
    state.military,
    mode
  ];
  const cached = ledgerCache.get(state);
  if (cached?.source.every((value, index) => value === source[index])) return cached.ledger;

  const ledger = computeLedger(state, mode);
  if (state.economy.command?.consumed) ledger.consumed = state.economy.command.consumed;
  ledgerCache.set(state, { source, ledger });
  state.economy.command = ledger;
  return ledger;
}

function computeLedger(state: State, mode: EconomyMode): StateCommandLedger {
  if (mode !== "market") {
    const polity = PolityEconomy.ofState(state);
    if (polity) return computeFromPolity(state, polity);
  }

  const capacity = capacityOfState(state.i);
  const extractionRate = minmax(state.economy.extractionRate ?? defaultExtractionRate(state, mode), 0, 1);
  const extraction = capacity * extractionRate;
  const baseCorruption = extraction > 0 ? safeCorruption(state, extraction) : 0;
  const corruption =
    mode === "post-scarcity" ? minmax(baseCorruption * POST_SCARCITY_DRAG, 0, POST_SCARCITY_DRAG_MAX) : baseCorruption;
  const allocated = {} as Record<Expense, number>;
  const effective = {} as Record<Expense, number>;
  let leaked = 0;

  for (const expense of EXPENSES) {
    allocated[expense] = (extraction * (state.economy.budget[expense] ?? 0)) / 100;
    const leak = (allocated[expense] * corruption) / 100;
    leaked += leak;
    effective[expense] = allocated[expense] - leak;
  }

  const access = accessOf(state, mode);
  const trade = safeImports(state.i);
  const ownShare = capacity + trade > 0 ? capacity / (capacity + trade) : 1;
  const routeRisk = routeRiskOf(state);
  const blockadeRisk = blockadeRiskOf(state);
  const tradeFriction = state.economy.command?.tradeFriction ?? 0;
  const supplySecurity = minmax(ownShare * (1 - routeRisk) + (1 - ownShare) * (1 - blockadeRisk) - tradeFriction, 0, 1);
  const allocatedTotal = EXPENSES.reduce((total, expense) => total + effective[expense], 0);
  const surplus = extraction - allocatedTotal;
  const previousStockpile = state.economy.command?.stockpile;
  const stockpile = previousStockpile ?? (mode === "post-scarcity" ? allocatedTotal * POST_SCARCITY_STOCKPILE_DAYS : 0);
  const shortfall = state.economy.command?.shortfall ?? 0;
  const hardCurrencyFlow = state.economy.command?.hardCurrencyFlow ?? 0;
  const hardCurrencyTariff = state.economy.command?.hardCurrencyTariff ?? 0;
  const hardCurrencyShortfall = state.economy.command?.hardCurrencyShortfall ?? 0;
  const provision = {} as Record<Expense, number>;
  for (const expense of EXPENSES) provision[expense] = provisionOf(state, expense, effective[expense]);

  return {
    capacity,
    extractionRate,
    extraction,
    allocated,
    leaked,
    effective,
    provision,
    surplus,
    stockpile,
    shortfall,
    hardCurrencyFlow,
    hardCurrencyTariff,
    tradeFriction,
    hardCurrencyShortfall,
    supplySecurity,
    access
  };
}

function computeFromPolity(state: State, polity: PolityEconomyLedger): StateCommandLedger {
  const provision = {} as Record<Expense, number>;
  for (const expense of EXPENSES) provision[expense] = provisionOf(state, expense, polity.effective[expense]);
  return {
    capacity: polity.gross,
    extractionRate: polity.gross > 0 ? polity.extractionRate : 0,
    extraction: polity.pool,
    allocated: polity.allocated,
    leaked: polity.friction,
    effective: polity.effective,
    provision,
    surplus: polity.reserve,
    stockpile: state.economy.command?.stockpile ?? 0,
    shortfall: polity.shortage,
    hardCurrencyFlow: state.economy.command?.hardCurrencyFlow ?? 0,
    hardCurrencyTariff: state.economy.command?.hardCurrencyTariff ?? 0,
    tradeFriction: state.economy.command?.tradeFriction ?? 0,
    hardCurrencyShortfall: state.economy.command?.hardCurrencyShortfall ?? 0,
    empireSize: polity.empire.size,
    overhead: polity.empire.overhead,
    costMultiplier: polity.empire.costMultiplier,
    unrest: polity.unrest,
    supplySecurity: polity.supplySecurity,
    access: polity.access
  };
}

function provisionOf(state: State, expense: Expense, effective: number): number {
  const people = (state.urban ?? 0) + (state.rural ?? 0);
  const need =
    expense === "court"
      ? PROVISION_NEED.court * people
      : expense === "infrastructure"
        ? PROVISION_NEED.infrastructure * people
        : expense === "administration"
          ? ADMINISTRATION_NEED * people
          : safeUpkeepNeed(state);
  return need > 0 ? minmax(effective / need, 0, 1) : 1;
}

function safeUpkeepNeed(state: State): number {
  try {
    return Military.getUpkeepNeed(state.i);
  } catch {
    return 0;
  }
}

function refreshCapacity(): void {
  const source = [
    Pack.revision,
    pack.deals,
    pack.cells?.i,
    pack.cells?.pop,
    pack.cells?.state,
    pack.cells?.province,
    pack.cells?.burg,
    pack.burgs,
    options.map?.goods
  ];
  if (source.every((value, index) => value === capacitySource[index])) return;
  capacitySource = source;
  byState = new Map();
  byProvince = new Map();
  byBurg = new Map();

  const rural = safeRural();
  const burgCells = new Set<number>();

  for (const burg of pack.burgs ?? []) {
    if (!burg?.i || burg.removed) continue;
    burgCells.add(burg.cell);
    addCapacity(burg.cell, outputValue(burg.production), burg.state, burg.i);
  }
  for (const cell of pack.cells?.i ?? []) {
    if (burgCells.has(cell)) continue;
    addCapacity(cell, outputValue(rural[cell]), pack.cells?.state?.[cell] ?? 0);
  }
}

function addCapacity(cell: number, value: number, stateId = 0, burgId = 0): void {
  if (!(value > 0)) return;
  const development = 0.5 + safeDevelopment(cell) / 100;
  const province = safeProvince(cell);
  const reach = 1 - 0.5 * (province?.remoteness ?? 0);
  const loyalty = 1 - 0.5 * (province?.diversity ?? 0);
  const capacity = value * development * reach * loyalty;

  if (stateId) byState.set(stateId, (byState.get(stateId) ?? 0) + capacity);
  if (burgId) byBurg.set(burgId, (byBurg.get(burgId) ?? 0) + capacity);
  const provinceId = pack.cells?.province?.[cell] || province?.id || 0;
  if (provinceId) byProvince.set(provinceId, (byProvince.get(provinceId) ?? 0) + capacity);
}

function outputValue(output: Record<number, number> | [number, number][] | undefined): number {
  if (!output) return 0;
  let total = 0;
  if (Array.isArray(output)) {
    for (const [goodId, units] of output) total += (Number(units) || 0) * baseValue(goodId);
  } else {
    for (const [goodId, units] of Object.entries(output)) total += (Number(units) || 0) * baseValue(Number(goodId));
  }
  return total;
}

function baseValue(goodId: number): number {
  return options.map?.goods?.find(good => good.i === goodId)?.value ?? 0;
}

function routeRiskOf(state: State): number {
  const capital = pack.burgs?.[state.capital];
  if (!capital) return 0;
  const burgs = (pack.burgs ?? []).filter(burg => burg?.i && !burg.removed && burg.state === state.i);
  if (burgs.length < 2) return 0;
  const x = capital.x ?? 0;
  const y = capital.y ?? 0;
  const distances = burgs.map(burg => Math.hypot((burg.x ?? 0) - x, (burg.y ?? 0) - y));
  const average = distances.reduce((total, distance) => total + distance, 0) / distances.length;
  return minmax((average / (10 * Math.max(1, safeDecima()))) * 0.5, 0, 0.6);
}

function blockadeRiskOf(state: State): number {
  const rules = state.economy.tariffs ?? [];
  if (rules.some(rule => rule.rate === "embargo")) return 0.25;
  return rules.length ? 0.05 : 0;
}

function safeRural(): Record<number, number>[] {
  try {
    return Output.getRural();
  } catch {
    return [];
  }
}

function safeDevelopment(cell: number): number {
  try {
    return Development.ofCell(cell) ?? 0;
  } catch {
    return 0;
  }
}

function safeProvince(cell: number): ReturnType<typeof Corruption.ofCell> {
  try {
    return Corruption.ofCell(cell);
  } catch {
    return undefined;
  }
}

function safeDecima(): number {
  try {
    return getDecima();
  } catch {
    return 1;
  }
}

function safeCorruption(state: State, collected: number): number {
  try {
    return Corruption.ofState(state, collected);
  } catch {
    return state.economy.budget?.corruption ?? 0;
  }
}

function safeAccounts(stateId: number): StateAccounts | null {
  try {
    return Accounts.ofState(stateId);
  } catch {
    return null;
  }
}

function accessOf(state: State, mode: EconomyMode): number {
  const accounts = safeAccounts(state.i);
  if (!accounts) return 0;
  if (mode !== "post-scarcity") return accounts.prosperity ?? 0;

  const groups = [accounts.living.urban, accounts.living.rural].filter((group): group is GroupLiving => Boolean(group));
  if (!groups.length) return Math.max(POST_SCARCITY_ACCESS_FLOOR, accounts.prosperity ?? 0);

  const people = groups.reduce((total, group) => total + group.people, 0) || 1;
  const average = (key: "needs" | "comfort" | "variety" | "infrastructure") =>
    groups.reduce((total, group) => total + group[key] * group.people, 0) / people;
  const access = accessFromParts(
    average("needs"),
    average("comfort"),
    average("variety"),
    average("infrastructure"),
    POST_SCARCITY_NEEDS_FLOOR
  );
  return Math.max(POST_SCARCITY_ACCESS_FLOOR, access);
}

function safeImports(stateId: number): number {
  try {
    return Accounts.getTrade(stateId).imports;
  } catch {
    return 0;
  }
}
