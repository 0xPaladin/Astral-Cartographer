// The shared stat contract between the sector state, a star system, its worlds and its polities.
// Sector and world economies are different runs; a profile is the snapshot or aggregate that lets
// the two layers talk without overriding the economy's own derived prosperity and stability.

import { Accounts, type GroupLiving } from "@/model/economy/accounts";
import type { Living } from "@/model/economy/prosperity";
import { Stability, type StabilityPart } from "@/model/political/stability";
import type { StateBudget, StateFinance } from "@/model/political/states-generator";
import { Development } from "@/model/society/development-generator";

export type StatAuthority = "sector" | "system" | "world" | "estimate";
export type StatLayer = "sector" | "world";
export type StatRegime = "auto" | "nearFuture" | "swordAndPlanet" | "sectorColony" | "shattered";

/** How a top-down regime seeds a world's economy; copied from the parent sector state. */
export interface PolityPolicy {
  form?: string;
  salesTax: number;
  pollTax: number;
  marketFee: number;
  budget: StateBudget;
  corruption: number;
  stabilityAdjustments: { name: string; value: number }[];
  tariffs: StateFinance["tariffs"];
  treasury: number;
}

/** One layer's measured or estimated statistics. */
export interface StatProfile {
  people: number;
  development: number;
  stability: number | null;
  prosperity: number | null;
  product: number;
  productPerPerson: number;
  taxBurden: number;
  corruption: number;
  stabilityParts?: Record<StabilityPart, number>;
  living?: { urban: GroupLiving | null; rural: GroupLiving | null };
  authority: StatAuthority;
  measured: boolean;
}

export interface StatOwnership {
  development: StatLayer;
  stability: StatLayer;
  prosperity: StatLayer;
  product: StatLayer;
  treasury: StatLayer;
}

export interface AggregateOptions {
  authority?: StatAuthority;
}

const LIVING_FIELDS = ["needs", "comfort", "variety", "infrastructure", "prosperity"] as const;

function emptyProfile(authority: StatAuthority = "estimate"): StatProfile {
  return {
    people: 0,
    development: 0,
    stability: null,
    prosperity: null,
    product: 0,
    productPerPerson: 0,
    taxBurden: 0,
    corruption: 0,
    living: { urban: null, rural: null },
    authority,
    measured: false
  };
}

function populationOf(stateId: number, accountsPeople: number | undefined): number {
  const state = pack.states[stateId];
  if (accountsPeople !== undefined) return accountsPeople;
  return (state?.rural ?? 0) + (state?.urban ?? 0);
}

/**
 * Snapshot one state of the active pack. Before an economy run the outputs are null and
 * `measured` is false; the policy is still readable, so a top-down profile can exist early.
 */
export function profileFromState(stateId: number, authority: StatAuthority = "sector"): StatProfile | null {
  const state = pack.states?.[stateId];
  if (!state || state.removed) return null;
  const accounts = Accounts.ofState(stateId);
  const stability = Stability.get(stateId);
  const development =
    (pack.cells?.development && pack.cells.state ? Development.getAverages(pack.cells.state)[stateId] : undefined) ??
    (state.center !== undefined ? (pack.cells?.development?.[state.center] ?? 0) : 0);
  const people = populationOf(stateId, accounts?.people);
  const product = accounts?.product ?? 0;
  const policy = policyFromState(stateId);
  return {
    people,
    development,
    stability: stability?.stability ?? null,
    prosperity: accounts?.prosperity ?? null,
    product,
    productPerPerson: accounts?.wealth ?? (people > 0 ? product / people : 0),
    taxBurden: accounts && product > 0 ? accounts.taxes / product : 0,
    corruption: policy?.corruption ?? 0,
    ...(stability ? { stabilityParts: { ...stability.parts } } : {}),
    living: accounts?.living ?? { urban: null, rural: null },
    authority,
    measured: accounts !== null
  };
}

/** Snapshot every state of the active pack, as one world-level profile. */
export function profileFromWorld(authority: StatAuthority = "world"): StatProfile {
  const stateIds = (pack.states ?? []).filter(state => state.i > 0 && !state.removed).map(state => state.i);
  return aggregateProfiles(
    stateIds.map(stateId => profileFromState(stateId, authority)),
    { authority }
  );
}

/** The parent sector state's policy inputs, copied so an edit to the snapshot is independent. */
export function policyFromState(stateId: number): PolityPolicy | null {
  const state = pack.states?.[stateId];
  if (!state || state.removed) return null;
  const economy = state.economy;
  return {
    form: state.form,
    salesTax: economy?.salesTax ?? 0,
    pollTax: economy?.pollTax ?? 0,
    marketFee: economy?.marketFee ?? 0,
    budget: { ...(economy?.budget ?? { court: 0, administration: 0, infrastructure: 0, military: 0, corruption: 0 }) },
    corruption: economy?.budget?.corruption ?? 0,
    stabilityAdjustments: (economy?.stabilityAdjustments ?? []).map(line => ({ ...line })),
    tariffs: (economy?.tariffs ?? []).map(rule => ({ ...rule })),
    treasury: economy?.treasury ?? 0
  };
}

/** Which layer owns a stat: top-down regimes take the sector's policy, the rest take the world. */
export function statOwnership(regime: StatRegime): StatOwnership {
  const layer: StatLayer = regime === "sectorColony" || regime === "shattered" ? "sector" : "world";
  return {
    development: layer,
    stability: layer,
    prosperity: layer,
    product: layer,
    treasury: layer
  };
}

function weighted(
  profiles: readonly StatProfile[],
  value: (profile: StatProfile) => number | null,
  weight: (profile: StatProfile) => number
): number | null {
  let total = 0;
  let weights = 0;
  for (const profile of profiles) {
    const amount = value(profile);
    if (amount === null) continue;
    const share = weight(profile);
    total += amount * share;
    weights += share;
  }
  if (weights > 0) return total / weights;
  const defined = profiles.map(value).filter((amount): amount is number => amount !== null);
  return defined.length ? defined.reduce((sum, amount) => sum + amount, 0) / defined.length : null;
}

function aggregateLiving(profiles: readonly StatProfile[], group: "urban" | "rural"): GroupLiving | null {
  let people = 0;
  const sums = Object.fromEntries(LIVING_FIELDS.map(field => [field, 0])) as Record<
    (typeof LIVING_FIELDS)[number],
    number
  >;
  for (const profile of profiles) {
    const row = profile.living?.[group];
    if (!row?.people) continue;
    people += row.people;
    for (const field of LIVING_FIELDS) sums[field] += row[field] * row.people;
  }
  if (!people) return null;
  const average = Object.fromEntries(LIVING_FIELDS.map(field => [field, sums[field] / people])) as Record<
    (typeof LIVING_FIELDS)[number],
    number
  >;
  return { people, ...average } as GroupLiving;
}

/**
 * Population-weighted aggregate for rates and living, sums for stocks. A null rate means no
 * contributing profile measured it; `measured` is true only when every part was measured.
 */
export function aggregateProfiles(
  profiles: readonly (StatProfile | null | undefined)[],
  options: AggregateOptions = {}
): StatProfile {
  const list = profiles.filter((profile): profile is StatProfile => Boolean(profile));
  if (!list.length) return emptyProfile(options.authority ?? "estimate");
  const people = list.reduce((sum, profile) => sum + Math.max(0, profile.people), 0);
  const product = list.reduce((sum, profile) => sum + Math.max(0, profile.product), 0);
  const stabilityParts = list.some(profile => profile.stabilityParts)
    ? (Object.fromEntries(
        Object.keys(list.find(profile => profile.stabilityParts)!.stabilityParts!).map(part => [
          part,
          weighted(
            list,
            profile => profile.stabilityParts?.[part as StabilityPart] ?? null,
            profile => profile.people
          ) ?? 0
        ])
      ) as Record<StabilityPart, number>)
    : undefined;
  const firstAuthority = list[0]!.authority;
  const authority =
    options.authority ?? (list.every(profile => profile.authority === firstAuthority) ? firstAuthority : "estimate");
  return {
    people,
    development:
      weighted(
        list,
        profile => profile.development,
        profile => profile.people
      ) ?? 0,
    stability: weighted(
      list,
      profile => profile.stability,
      profile => profile.people
    ),
    prosperity: weighted(
      list,
      profile => profile.prosperity,
      profile => profile.people
    ),
    product,
    productPerPerson:
      people > 0
        ? product / people
        : (weighted(
            list,
            profile => profile.productPerPerson,
            () => 1
          ) ?? 0),
    taxBurden:
      weighted(
        list,
        profile => profile.taxBurden,
        profile => profile.product
      ) ?? 0,
    corruption:
      weighted(
        list,
        profile => profile.corruption,
        profile => profile.people
      ) ?? 0,
    ...(stabilityParts ? { stabilityParts } : {}),
    living: { urban: aggregateLiving(list, "urban"), rural: aggregateLiving(list, "rural") },
    authority,
    measured: list.every(profile => profile.measured)
  };
}

/** Re-exported so consumers can type a profile's living without importing the economy module. */
export type { GroupLiving, Living };
