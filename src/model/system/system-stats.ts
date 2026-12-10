// The shared stat contract between the sector state, a star system, its worlds and its polities.
// Sector and world economies are different runs; a profile is the snapshot or aggregate that lets
// the two layers talk without overriding the economy's own derived prosperity and stability.

import { Accounts, type GroupLiving } from "@/model/economy/accounts";
import type { Living } from "@/model/economy/prosperity";
import { systemPeopleFor, systemPopulationScale } from "@/model/physical/astral-naming";
import { Stability, type StabilityPart } from "@/model/political/stability";
import type { StateBudget, StateFinance } from "@/model/political/states-generator";
import { Development } from "@/model/society/development-generator";
import type { BodySociety, SystemSociety } from "@/model/system/system-society";
import type { PackedGraph } from "@/types/packed-graph";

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
  /** the polity's treasury balance, when the layer tracks one */
  treasury?: number;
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

/** Effective, target and local values for one system or state. */
export interface StatView {
  profile: StatProfile;
  target?: StatProfile;
  local?: StatProfile;
}

type SystemStatResolver = (burgId: number) => StatView | undefined;
let systemStatResolver: SystemStatResolver | undefined;

/** The shell registers the active/parked system resolver; the model stays free of shell state. */
export function setSystemStatResolver(resolver: SystemStatResolver | undefined): void {
  systemStatResolver = resolver;
}

/** The effective profile for a sector star system, when it has one. */
export function forSystemBurg(burgId: number): StatView | undefined {
  return systemStatResolver?.(burgId);
}

/** The effective profile for a sector state, aggregated from its systems. */
export function forState(stateId: number): StatView | undefined {
  const burgs = (pack.burgs ?? []).filter(burg => burg?.i && !burg.removed && burg.state === stateId);
  const views = burgs.map(burg => forSystemBurg(burg.i!)).filter((view): view is StatView => Boolean(view));
  if (!views.length) {
    const profile = profileFromState(stateId, "sector");
    return profile ? { profile } : undefined;
  }
  const firstAuthority = views[0]!.profile.authority;
  const authority = views.every(view => view.profile.authority === firstAuthority) ? firstAuthority : "estimate";
  const target = views.some(view => view.target)
    ? aggregateProfiles(
        views.map(view => view.target!),
        { authority: "sector" }
      )
    : undefined;
  const local = views.some(view => view.local)
    ? aggregateProfiles(
        views.map(view => view.local!),
        { authority: "world" }
      )
    : undefined;
  return {
    profile: aggregateProfiles(
      views.map(view => view.profile),
      { authority }
    ),
    ...(target ? { target } : {}),
    ...(local ? { local } : {})
  };
}

const LIVING_FIELDS = ["needs", "comfort", "variety", "infrastructure", "prosperity"] as const;
const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));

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
    treasury: 0,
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

/** System-scale people for a state, without going through the shell's system resolver. */
function statePeople(stateId: number): number {
  const settingId = typeof options === "undefined" ? undefined : options?.generation?.setting;
  return (pack.burgs ?? []).reduce(
    (sum, burg) =>
      burg?.i && !burg.removed && burg.state === stateId ? sum + systemPeopleFor(burg.population ?? 0, settingId) : sum,
    0
  );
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
  const people = systemPopulationScale() ? statePeople(stateId) : populationOf(stateId, accounts?.people);
  const product = accounts?.product ?? 0;
  const policy = policyFromState(stateId);
  return {
    people,
    development,
    stability: stability?.stability ?? null,
    prosperity: accounts?.prosperity ?? null,
    product,
    productPerPerson: people > 0 ? product / people : (accounts?.wealth ?? 0),
    taxBurden: accounts && product > 0 ? (accounts.taxes ?? 0) / product : 0,
    corruption: policy?.corruption ?? 0,
    treasury: policy?.treasury ?? 0,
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

/** Which layer owns a stat: sector colonies take the sector policy, wildlands take the world. */
export function statOwnership(regime: StatRegime): StatOwnership {
  const layer: StatLayer = regime === "sectorColony" ? "sector" : "world";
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
    ...(list.some(profile => profile.treasury !== undefined)
      ? { treasury: list.reduce((sum, profile) => sum + (profile.treasury ?? 0), 0) }
      : {}),
    ...(stabilityParts ? { stabilityParts } : {}),
    living: { urban: aggregateLiving(list, "urban"), rural: aggregateLiving(list, "rural") },
    authority,
    measured: list.every(profile => profile.measured)
  };
}

/** Re-exported so consumers can type a profile's living without importing the economy module. */
export type { GroupLiving, Living };

/** Set the generated cultures' development from a top-down profile. */
export function seedCultureDevelopment(profile: StatProfile | undefined): void {
  if (!profile) return;
  for (const culture of pack.cultures ?? []) {
    if (culture.i && !culture.removed) culture.development = clamp(profile.development, 0, 100);
  }
}

/**
 * Copy the sector state's fiscal policy into the generated states before the economy runs.
 * Only top-down regimes call this; the final prosperity and stability still come from the run.
 */
export function applySectorPolicy(pack: PackedGraph, policy: PolityPolicy, profile?: StatProfile): void {
  const states = (pack.states ?? []).filter(state => state?.i && !state.removed);
  if (!states.length) return;
  const pointsOf = (state: (typeof states)[number]): number => (state.rural ?? 0) + (state.urban ?? 0);
  const totalPoints = states.reduce((sum, state) => sum + pointsOf(state), 0);
  const treasuryPerPoint = totalPoints > 0 ? policy.treasury / totalPoints : 0;
  const sectorLine =
    profile?.stability === null || profile?.stability === undefined
      ? null
      : Math.round((profile.stability - 0.5) * 100);

  for (const state of states) {
    if (!state.economy) continue;
    if (policy.form) state.form = policy.form;
    state.economy.salesTax = policy.salesTax;
    state.economy.pollTax = policy.pollTax;
    state.economy.marketFee = policy.marketFee;
    state.economy.budget = { ...policy.budget, corruption: policy.budget.corruption ?? policy.corruption };
    state.economy.tariffs = policy.tariffs.map(rule => ({
      ...rule,
      states: Array.isArray(rule.states) ? [...rule.states] : rule.states,
      goods: Array.isArray(rule.goods) ? [...rule.goods] : rule.goods
    }));
    state.economy.treasury = Math.round(pointsOf(state) * treasuryPerPoint);

    const kept = (state.economy.stabilityAdjustments ?? []).filter(line => line.name !== "Sector policy");
    state.economy.stabilityAdjustments =
      sectorLine && Math.abs(sectorLine) >= 1 ? [...kept, { name: "Sector policy", value: sectorLine }] : kept;

    const burgs = (pack.burgs ?? []).filter(burg => burg?.i && !burg.removed && burg.state === state.i);
    const burgPoints = burgs.reduce((sum, burg) => sum + (burg.population ?? 0), 0);
    for (const burg of burgs) {
      burg.treasury = burgPoints > 0 ? (state.economy.treasury * (burg.population ?? 0)) / burgPoints : 0;
    }
  }
}

/** An unmaterialized world: its people and culture development, with a baseline for the rest. */
export function estimateProfile(input: {
  people: number;
  development: number;
  baseline?: StatProfile;
  authority?: StatAuthority;
}): StatProfile {
  const baseline = input.baseline;
  const people = Math.max(0, input.people);
  const productPerPerson = baseline?.productPerPerson ?? 0;
  return {
    people,
    development: clamp(input.development, 0, 100),
    stability: baseline?.stability ?? null,
    prosperity: baseline?.prosperity ?? null,
    product: Math.round(people * productPerPerson),
    productPerPerson,
    taxBurden: baseline?.taxBurden ?? 0,
    corruption: baseline?.corruption ?? 0,
    treasury: baseline?.treasury ?? 0,
    living: baseline?.living ?? { urban: null, rural: null },
    authority: input.authority ?? "estimate",
    measured: false
  };
}

/**
 * Measure a materialized world after its economy run: the body gets the world profile and each
 * polity gets its state's profile. Called from the generation pipeline.
 */
export function measureBodyProfile(pack: PackedGraph, body: BodySociety): StatProfile | null {
  const measured = profileFromWorld("world");
  if (!measured.measured) return null;
  body.profile = { ...measured, authority: "world", measured: true };
  body.polities.forEach((polity, index) => {
    const state = pack.states?.[index + 1];
    if (!state || state.removed) return;
    const profile = profileFromState(state.i, "world");
    if (profile) polity.profile = { ...profile, authority: "world", measured: profile.measured };
  });
  return body.profile;
}

/**
 * Aggregate the system's worlds for bottom-up regimes. Measured worlds keep their run; the rest
 * get an estimate from their people, culture development and the current system baseline.
 */
export function aggregateSocietyProfile(society: SystemSociety): StatProfile {
  const baseline = society.profile;
  const developmentByCulture = new Map(society.cultures.map(culture => [culture.id, culture.development]));
  const profiles = Object.values(society.bodies).map(body => {
    if (body.profile?.measured && (body.profile.authority === "world" || body.profile.authority === "sector"))
      return body.profile;
    const development = body.cultures.length
      ? body.cultures.reduce(
          (sum, share) => sum + (developmentByCulture.get(share.cultureId) ?? baseline?.development ?? 0) * share.share,
          0
        )
      : (baseline?.development ?? 0);
    const estimate = estimateProfile({
      people: body.population ?? 0,
      development,
      baseline
    });
    body.profile = estimate;
    return estimate;
  });
  return aggregateProfiles(profiles, { authority: "world" });
}
