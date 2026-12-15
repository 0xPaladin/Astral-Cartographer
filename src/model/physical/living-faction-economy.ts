// Upstream-backed faction income (economy alignment §5.1): trade margins, graft,
// retainers and tithes read off the last economy run rather than abstract cell yields.

import type { Expense } from "@/data/expenses";
import { getPfRoom, getPfTeam } from "@/data/pathfinder-downtime";
import { Corruption } from "@/model/economy/corruption";
import { Deals } from "@/model/economy/deals";
import { effectiveEconomyMode } from "@/model/economy/economy-mode";
import type { FactionEffect } from "@/model/economy/faction-effects";
import { Prosperity } from "@/model/economy/prosperity";
import { SystemEconomy } from "@/model/economy/system-economy";
import { Taxes } from "@/model/economy/taxes";
import { figureBias } from "@/model/physical/figure-bias";
import { defaultFactionScale } from "@/model/political/faction-scale";
import type { State } from "@/model/political/states-generator";
import type { EconomyMode } from "@/types/economy";
import type {
  Faction,
  FactionAllegiance,
  FactionBudget,
  FactionCategory,
  FactionEconomyBreakdown,
  FactionExpenseBucket,
  FactionExpenseLine,
  FactionHq,
  FactionLedger,
  FactionNodeKey,
  FactionNodeLedger,
  FactionOutpost,
  FactionOutputKind,
  FactionOutputMix,
  FactionPersonnel,
  FactionRevenueLine,
  FactionRevenueRates,
  FactionUpkeep
} from "@/types/factions";
import type { DowntimeCapitalType, DowntimeScale, PfTeamDef } from "@/types/pathfinder-downtime";
import { minmax, rn } from "@/utils/number-utils";

export const SEASON_DAYS = 90; // a season of upstream daily flows, as the state and burg ledgers count it

/** Calibration anchors for the faction capacity ledger. */
export const FACTION_OUTPUT_PER_HEAD = 0.00005; // capacity a day per effective crew member
export const FACTION_MAX_EMBEDDED_SHARE = 0.5; // an embedded faction cannot claim more than half its host's gross
export const FACTION_GUARD_UPKEEP = 0.00005; // capacity a day per guard
export const FACTION_ADMIN_UPKEEP = 0.000002; // capacity a day per staff member
export const FACTION_ADMIN_RATE = 0.04; // administration's share of distributable output
export const FACTION_SIZE_DRAG = 0.15; // extra admin per order of magnitude of nodes
export const FACTION_FRICTION_BASE = 0.05;
export const FACTION_REACH_RATE = 0.25;
export const FACTION_SECRECY_RATE = 0.15;
export const FACTION_HOSTILE_FRICTION = 0.1;
export const FACTION_MAX_FRICTION = 0.6;

const FACTION_PRODUCTIVITY: Record<FactionCategory, number> = {
  commercial: 1.2,
  underworld: 1,
  martial: 0.9,
  religious: 1,
  political: 1.1,
  adventuring: 0.8
};

const FACTION_COURT_RATE: Record<FactionCategory, number> = {
  commercial: 0.01,
  underworld: 0.01,
  martial: 0.02,
  religious: 0.05,
  political: 0.05,
  adventuring: 0.01
};

const FACTION_CLAIM_RATE: Record<FactionCategory, number> = {
  commercial: 0.35,
  underworld: 0.65,
  martial: 0.55,
  religious: 0.6,
  political: 0.55,
  adventuring: 0.55
};

const FACTION_HOSTILE_CLAIM = 0.2; // a hostile warband coerces more than a settled crew
const FACTION_LOCAL_SPEND_SHARE: Record<FactionCategory, number> = {
  commercial: 0.6,
  underworld: 0.3,
  martial: 0.5,
  religious: 0.55,
  political: 0.5,
  adventuring: 0.5
};

const HOST_EFFECT = {
  tradeCapacity: 0.12,
  goodsCapacity: 0.08,
  extractionCapacity: 0.2,
  extractionUnrest: 0.08,
  securityUnrest: 0.05,
  hostileUnrest: 0.2,
  influenceStability: 0.04,
  serviceStability: 0.03,
  influenceAccess: 0.03
};

export const FACTION_GUARD_OUTPUT_WEIGHT = 0.8; // guards produce security, not full economic output
const FACTION_BASE_OUTPUT_WEIGHT = 0.2; // the category's base mix, weighted against its crews

const FACTION_BUILDING_BASE_UPKEEP = 0.02;
const FACTION_ROOM_UPKEEP = 0.01;
const FACTION_BUILDING_BASE_YIELD = 0.02;
const FACTION_ROOM_YIELD = 0.03;

const FACTION_OUTPUT_KINDS: readonly FactionOutputKind[] = [
  "trade",
  "goods",
  "security",
  "influence",
  "admin",
  "extraction",
  "service",
  "knowledge"
];

/** How well each faction category uses a crew's earnings types. */
const FACTION_AFFINITY: Record<FactionCategory, Record<DowntimeCapitalType, number>> = {
  commercial: { gp: 1, goods: 0.8, labor: 0.5, influence: 0.6, magic: 0.2 },
  underworld: { gp: 1, goods: 0.7, labor: 0.4, influence: 0.8, magic: 0.2 },
  martial: { gp: 0.4, goods: 0.3, labor: 1, influence: 0.6, magic: 0.2 },
  religious: { gp: 0.4, goods: 0.3, labor: 0.4, influence: 1, magic: 1 },
  political: { gp: 0.6, goods: 0.3, labor: 0.5, influence: 1, magic: 0.3 },
  adventuring: { gp: 0.5, goods: 0.4, labor: 0.6, influence: 0.7, magic: 0.5 }
};

/** The output each category leans on before crews and assets shift it. */
const FACTION_BASE_MIX: Record<FactionCategory, Partial<FactionOutputMix>> = {
  commercial: { trade: 0.5, goods: 0.5 },
  underworld: { extraction: 0.7, service: 0.3 },
  martial: { security: 0.8, goods: 0.2 },
  religious: { influence: 0.8, service: 0.2 },
  political: { influence: 0.5, admin: 0.5 },
  adventuring: { service: 0.6, knowledge: 0.4 }
};

const EARNINGS_OUTPUT: Record<DowntimeCapitalType, FactionOutputKind> = {
  gp: "trade",
  goods: "goods",
  influence: "influence",
  labor: "service",
  magic: "knowledge"
};

/** Teams whose work is more specific than their generic earnings types suggest. */
const CREW_OUTPUT: Record<string, Partial<FactionOutputMix>> = {
  acolyte: { influence: 1 },
  priest: { influence: 1 },
  cult: { influence: 1, extraction: 0.3 },
  cabal: { knowledge: 0.7, influence: 0.3 },
  mage: { knowledge: 1 },
  apprentice: { knowledge: 1 },
  sage: { knowledge: 1 },
  bureaucrats: { admin: 1 },
  guards: { security: 1 },
  soldiers: { security: 1 },
  archers: { security: 1 },
  cavalry: { security: 1 },
  cavalry_archers: { security: 1 },
  elite_archers: { security: 1 },
  elite_guards: { security: 1 },
  elite_soldiers: { security: 1 },
  mercenary_company: { security: 1 },
  brute_squad: { security: 1 },
  fight_club: { security: 1 },
  robbers: { extraction: 1 },
  cutpurses: { extraction: 1 },
  scofflaws: { extraction: 1 },
  thieves_guild: { extraction: 1 },
  craftspeople: { goods: 1 },
  artisans_guild: { goods: 1 },
  laborers: { goods: 1 },
  sailors: { trade: 1 },
  driver: { trade: 1 },
  caravan_crew: { trade: 1 },
  ship_crew: { trade: 1 },
  bounty_hunters: { service: 1 },
  hunting_party: { service: 1 },
  theater_company: { influence: 1 },
  entourage: { influence: 1 },
  lackeys: { service: 1 },
  vagabonds: { service: 1 }
};

/** The economy mode of the polity a faction lives in: its HQ's host state, else its patron. */
export function effectiveFactionMode(faction: Faction): EconomyMode {
  if (typeof pack === "undefined") return "market";
  const hostStateId = faction.hq?.burgId
    ? (pack.burgs?.[faction.hq.burgId]?.state ?? 0)
    : (pack.cells?.state?.[faction.hq?.cell ?? -1] ?? 0);
  const state = pack.states?.[hostStateId || faction.patronStateId || 0];
  return state?.i ? effectiveEconomyMode(state) : "market";
}

/** The economy mode of the polity hosting a single node. */
export function nodeEconomyMode(node: FactionHq | FactionOutpost): EconomyMode {
  if (typeof pack === "undefined") return "market";
  const hostStateId = node.burgId ? (pack.burgs?.[node.burgId]?.state ?? 0) : (pack.cells?.state?.[node.cell] ?? 0);
  const state = pack.states?.[hostStateId || 0];
  return state?.i ? effectiveEconomyMode(state) : "market";
}

/** A host state's daily allocation for a bucket: credits in market, capacity otherwise. */
function hostAllocation(state: State, bucket: Expense): number {
  if (effectiveEconomyMode(state) === "market") return Number(state.economy?.spent?.[bucket] ?? 0);
  return Number(state.economy?.command?.effective?.[bucket] ?? 0);
}

/** What officials divert from the host: pocketed cash in market, leaked allocation otherwise. */
function hostLeakage(state: State): number {
  if (effectiveEconomyMode(state) === "market") return Number(state.economy?.pocketed ?? 0);
  return Number(state.economy?.command?.leaked ?? 0);
}

/** What a faction node earns from the upstream economy in a season, before upkeep */
export interface FactionUpstreamIncome {
  mode: EconomyMode;
  gold: number;
  charterTithe: number; // the share paid to its patron state
  patronStateId: number; // 0 without a charter
  influence: number;
  /** Daily revenue lines at this node (gross, before charter tithe and expenses) */
  lines: FactionRevenueLine[];
  /** Host burg manufacturing product (for product-share reporting) */
  hostProduct: number;
}

const NONE: FactionUpstreamIncome = {
  mode: "market",
  gold: 0,
  charterTithe: 0,
  patronStateId: 0,
  influence: 0,
  lines: [],
  hostProduct: 0
};

const SMUGGLING_EMBARGO_BONUS = 1.5; // blocked trade pays smugglers best
const INFLUENCE_TOP = 3; // a season
const DEFAULT_CHARTER_RATE = 15; // % of upstream gold to the patron state

export function defaultFactionRevenueRates(
  category: FactionCategory,
  allegiance: FactionAllegiance = "autonomous"
): Required<FactionRevenueRates> {
  const charterTithe = allegiance === "chartered" || allegiance === "state_arm" ? DEFAULT_CHARTER_RATE : 0;
  switch (category) {
    case "commercial":
      return { primary: 20, secondary: 5, charterTithe };
    case "underworld":
      return { primary: 25, secondary: 50, charterTithe };
    case "martial":
      return { primary: 5, secondary: allegiance === "hostile" ? 5 : 0, charterTithe };
    case "religious":
      return { primary: 5, secondary: 0, charterTithe };
    case "political":
      return { primary: 5, secondary: 5, charterTithe };
    case "adventuring":
      return { primary: 3, secondary: 8, charterTithe };
    default:
      return { primary: 10, secondary: 5, charterTithe };
  }
}

export function factionRevenueRatesFor(faction: Faction): Required<FactionRevenueRates> {
  const defaults = defaultFactionRevenueRates(faction.category, faction.allegiance);
  const custom = faction.revenue;
  if (!custom) return defaults;
  const chartered = faction.allegiance === "chartered" || faction.allegiance === "state_arm";
  return {
    primary: Number.isFinite(custom.primary) ? minmax(Math.round(custom.primary), 0, 100) : defaults.primary,
    secondary: Number.isFinite(custom.secondary) ? minmax(Math.round(custom.secondary), 0, 100) : defaults.secondary,
    charterTithe: chartered
      ? custom.charterTithe !== undefined && Number.isFinite(custom.charterTithe)
        ? minmax(Math.round(custom.charterTithe), 0, 100)
        : defaults.charterTithe
      : 0
  };
}

/** Exaction rate delta above (+)/below (-) category default rates */
export function factionExtractionNetShift(faction: Faction): number {
  const defaults = defaultFactionRevenueRates(faction.category, faction.allegiance);
  const rates = factionRevenueRatesFor(faction);
  return rates.primary - defaults.primary + (rates.secondary - defaults.secondary);
}

/** Node influence multiplier applied to upstream yields (0.5x at 0%, 1.0x at 50%, 1.5x at 100%) */
function nodeInfluenceFactor(node: FactionHq | FactionOutpost): number {
  const influence = minmax(node.influence ?? 50, 0, 100);
  return 0.5 + influence / 100;
}

const HINTERLAND_RADIUS = { hq: 5, outpost: 2 }; // hops: outposts reach 2 + tier

const HINTERLAND_LABELS: Record<FactionCategory, string> = {
  commercial: "Hinterland dues",
  underworld: "Rural extortion",
  martial: "Forage & tribute",
  religious: "Rural tithes",
  political: "Rural levies",
  adventuring: "Patrol fees"
};

/** Rural earnings within a burg-less node's reach that no closer burg-less node claims */
function hinterlandEarned(node: FactionHq | FactionOutpost): number {
  const { cells, factions } = pack;
  if (node.burgId || node.pillaged || !cells?.c || !cells.pop || !factions?.length) return 0;

  const reach = (entry: FactionHq | FactionOutpost) =>
    "tier" in entry ? HINTERLAND_RADIUS.outpost + entry.tier : HINTERLAND_RADIUS.hq;
  const candidates: {
    node: FactionHq | FactionOutpost;
    cell: number;
    influence: number;
    factionId: number;
    radius: number;
  }[] = [];
  for (const faction of factions) {
    if (!faction?.i || faction.removed) continue;
    for (const entry of [faction.hq, ...(faction.outposts ?? [])]) {
      if (!entry || entry.burgId || entry.pillaged) continue;
      candidates.push({
        node: entry,
        cell: entry.cell,
        influence: entry.influence ?? 50,
        factionId: faction.i,
        radius: reach(entry)
      });
    }
  }
  const self = candidates.find(entry => entry.node === node);
  if (!self) return 0;

  const distance = (candidate: (typeof candidates)[number]) => {
    const hops: number[] = [];
    hops[candidate.cell] = 0;
    const queue = [candidate.cell];
    while (queue.length) {
      const cellId = queue.shift()!;
      if (hops[cellId] >= candidate.radius) continue;
      for (const neighbor of cells.c![cellId] ?? []) {
        if (hops[neighbor] !== undefined) continue;
        hops[neighbor] = hops[cellId] + 1;
        queue.push(neighbor);
      }
    }
    return hops;
  };
  const distances = new Map(candidates.map(candidate => [candidate, distance(candidate)]));

  const owns = (cellId: number): boolean => {
    const hops = distances.get(self)?.[cellId];
    if (hops === undefined) return false;
    for (const candidate of candidates) {
      if (candidate === self) continue;
      const other = distances.get(candidate)?.[cellId];
      if (other === undefined) continue;
      const beats =
        other < hops ||
        (other === hops && candidate.influence > self.influence) ||
        (other === hops && candidate.influence === self.influence && candidate.factionId < self.factionId);
      if (beats) return false;
    }
    return true;
  };

  let earned = 0;
  for (const cellId of cells.i ?? []) {
    if (!cells.pop[cellId] || cells.burg?.[cellId] || !owns(cellId)) continue;
    try {
      earned += Prosperity.getRuralCell(cellId)?.earned ?? 0;
    } catch {
      // minimal maps without the economy fall back to no dues
    }
  }
  return rn(earned, 2);
}

/** Upstream accounts are readable only after a full economy run on a whole map */
export function canReadUpstreamEconomy(): boolean {
  return Boolean(pack?.deals?.length && pack.cells?.market && options.map.goods?.length);
}

/** A leader's knack for turning trade and graft into coin */
function leaderIncomeFactor(faction: Faction): number {
  const figure = pack.history?.figures?.find(entry => entry.i === faction.leaderId && !entry.removed);
  if (!figure || figure.death !== undefined) return 1;
  const bias = figureBias(figure, pack.cultures?.[faction.culture ?? 0]?.values);
  return 1 + 0.25 * bias.civic + 0.15 * bias.cruel;
}

/** Money a day changing hands at the node's market or through its burg */
function marketTurnover(marketId: number, burgId: number | undefined): number {
  if (!marketId && !burgId) return 0;
  let turnover = 0;
  for (const deal of pack.deals ?? []) {
    const [dealBurg, dealMarket] = deal;
    if (dealMarket !== marketId && dealBurg !== burgId) continue;
    turnover += Deals.getGoodsValue(deal);
  }
  return turnover;
}

/** The node's commercial cut of its host market and burg, decomposed into daily streams */
function commercialLines(
  faction: Faction,
  node: FactionHq | FactionOutpost,
  burgId: number | undefined,
  rates: Required<FactionRevenueRates>,
  infFactor: number
): FactionRevenueLine[] {
  const hostBurg = burgId ? pack.burgs?.[burgId] : undefined;
  const marketId = Number(pack.cells.market?.[node.cell] ?? 0);
  const commission = Math.min(1, rates.secondary / 100);
  const factor = leaderIncomeFactor(faction) * infFactor;
  const mfgDaily = (hostBurg?.product ?? 0) * (rates.primary / 100) * factor;
  const marketDaily = marketTurnover(marketId, burgId) * commission * factor;
  return [
    { key: "mfg_cut", label: "Guild dues", daily: mfgDaily, rateKey: "primary", rate: rates.primary },
    {
      key: "market_comm",
      label: "Market commissions",
      daily: marketDaily,
      rateKey: "secondary",
      rate: rates.secondary
    }
  ];
}

/** What the underworld takes of official graft, and of the trade tariffs it helps avoid */
function underworldLines(
  state: State,
  node: FactionHq | FactionOutpost,
  rates: Required<FactionRevenueRates>,
  infFactor: number
): FactionRevenueLine[] {
  const province = Corruption.ofCell(node.cell) ?? Corruption.ofCapital(state);
  const pocketed = hostLeakage(state) * (province?.share ?? 1);
  const tariffs = Taxes.getTaxesByState().tariffs[state.i] || 0;
  const embargo = (state.economy?.tariffs ?? []).some(rule => rule.rate === "embargo");
  const graft = pocketed * (rates.primary / 100) * infFactor;
  const smuggling = tariffs * (rates.secondary / 100) * (embargo ? SMUGGLING_EMBARGO_BONUS : 1) * infFactor;
  return [
    { key: "graft_siphon", label: "Graft siphon", daily: graft, rateKey: "primary", rate: rates.primary },
    { key: "smuggling", label: "Smuggling & tariffs", daily: smuggling, rateKey: "secondary", rate: rates.secondary }
  ];
}

/** A mercenary retainer from a patron that keeps the company, plus protection levy / tribute */
function martialLines(
  faction: Faction,
  state: State,
  burgId: number | undefined,
  rates: Required<FactionRevenueRates>,
  infFactor: number
): FactionRevenueLine[] {
  const relation = faction.stateRelations?.[state.i];
  const retainer =
    relation === "Ally" || relation === "Friendly"
      ? hostAllocation(state, "military") * (rates.primary / 100) * infFactor
      : 0;
  const hostBurg = burgId ? pack.burgs?.[burgId] : undefined;
  const tribute = (hostBurg?.product ?? 0) * (rates.secondary / 100) * infFactor;
  return [
    { key: "retainers", label: "Military retainers", daily: retainer, rateKey: "primary", rate: rates.primary },
    {
      key: "tribute",
      label: faction.allegiance === "hostile" ? "Raiding & tribute" : "Protection levy",
      daily: tribute,
      rateKey: "secondary",
      rate: rates.secondary
    }
  ];
}

/** What temples and chanceries draw from state court/admin spending and local offerings */
function courtLines(
  state: State,
  burgId: number | undefined,
  political: boolean,
  rates: Required<FactionRevenueRates>,
  infFactor: number
): FactionRevenueLine[] {
  const hostBurg = burgId ? pack.burgs?.[burgId] : undefined;
  const prosperity = burgId ? (Prosperity.getBurg(burgId)?.prosperity ?? 0.5) : 0.5;
  const scale = (0.5 + prosperity) * infFactor;
  const court = hostAllocation(state, "court") * (rates.primary / 100) * scale;
  const secondaryDaily = political
    ? hostAllocation(state, "administration") * (rates.secondary / 100) * scale
    : (hostBurg?.product ?? 0) * (rates.secondary / 100) * scale;
  return [
    {
      key: "court_patronage",
      label: political ? "Court patronage" : "Court & clergy tithe",
      daily: court,
      rateKey: "primary",
      rate: rates.primary
    },
    {
      key: political ? "admin_share" : "shrine_offerings",
      label: political ? "Admin appropriation" : "Shrine offerings",
      daily: secondaryDaily,
      rateKey: "secondary",
      rate: rates.secondary
    }
  ];
}

/** What adventuring guilds draw from charters and local frontier bounties */
function adventuringLines(
  state: State,
  burgId: number | undefined,
  rates: Required<FactionRevenueRates>,
  infFactor: number
): FactionRevenueLine[] {
  const hostBurg = burgId ? pack.burgs?.[burgId] : undefined;
  const prosperity = burgId ? (Prosperity.getBurg(burgId)?.prosperity ?? 0.5) : 0.5;
  const charter = hostAllocation(state, "administration") * (rates.primary / 100) * (0.5 + prosperity) * infFactor;
  const bounties = (hostBurg?.product ?? 0) * (rates.secondary / 100) * infFactor;
  return [
    { key: "guild_charters", label: "Guild charters", daily: charter, rateKey: "primary", rate: rates.primary },
    { key: "bounties", label: "Bounties & contracts", daily: bounties, rateKey: "secondary", rate: rates.secondary }
  ];
}

/** §5.1: a faction node's income from the upstream economy, net of the charter tithe it owes */
export function factionUpstreamIncome(faction: Faction, node: FactionHq | FactionOutpost): FactionUpstreamIncome {
  if (!canReadUpstreamEconomy() || !faction?.i) return NONE;

  const burgId = node.burgId;
  const hostStateId = burgId ? (pack.burgs?.[burgId]?.state ?? 0) : (pack.cells.state?.[node.cell] ?? 0);
  const state = pack.states?.[hostStateId];
  const rates = factionRevenueRatesFor(faction);
  const infFactor = nodeInfluenceFactor(node);

  let lines: FactionRevenueLine[] = [];
  let influence = 0;
  if (hostStateId && state?.i && !state.removed) {
    switch (faction.category) {
      case "commercial":
        lines = commercialLines(faction, node, burgId, rates, infFactor);
        break;
      case "underworld":
        lines = underworldLines(state, node, rates, infFactor);
        break;
      case "martial":
        lines = martialLines(faction, state, burgId, rates, infFactor);
        break;
      case "religious":
      case "political":
        lines = courtLines(state, burgId, faction.category === "political", rates, infFactor);
        influence = Math.min(
          INFLUENCE_TOP,
          (hostAllocation(state, "court") + hostAllocation(state, "administration")) / 20
        );
        break;
      case "adventuring":
        lines = adventuringLines(state, burgId, rates, infFactor);
        break;
      default:
        break;
    }
  }

  // burg-less nodes live off the land: dues from the rural earnings in their reach
  if (!burgId) {
    const reach = hinterlandEarned(node);
    if (reach > 0) {
      lines.push({
        key: "hinterland_dues",
        label: HINTERLAND_LABELS[faction.category] ?? "Hinterland dues",
        daily: reach * (rates.primary / 100) * infFactor,
        rateKey: "primary",
        rate: rates.primary
      });
    }
  }

  if (!lines.length && (!hostStateId || !state?.i || state.removed)) return NONE;

  const dailyGross = lines.reduce((sum, line) => sum + line.daily, 0);
  const gold = dailyGross * SEASON_DAYS;
  const chartered = faction.allegiance === "chartered" || faction.allegiance === "state_arm";
  const charterTithe = chartered && gold > 0 ? gold * (rates.charterTithe / 100) : 0;
  const hostProduct = burgId ? Number(pack.burgs?.[burgId]?.product ?? 0) : 0;

  return {
    mode: nodeEconomyMode(node),
    gold: rn(gold - charterTithe, 2),
    charterTithe: rn(charterTithe, 2),
    patronStateId: charterTithe > 0 ? (faction.patronStateId ?? hostStateId) : 0,
    influence: rn(influence, 2),
    lines,
    hostProduct
  };
}

export const FACTION_EXPENSE_PROFILES: Record<FactionCategory, FactionBudget> = {
  commercial: { court: 10, administration: 18, infrastructure: 22, military: 18 },
  underworld: { court: 8, administration: 24, infrastructure: 12, military: 22 },
  martial: { court: 6, administration: 12, infrastructure: 12, military: 42 },
  religious: { court: 26, administration: 18, infrastructure: 14, military: 14 },
  political: { court: 22, administration: 26, infrastructure: 12, military: 16 },
  adventuring: { court: 8, administration: 16, infrastructure: 20, military: 28 }
};

export function defaultFactionBudget(category: FactionCategory): FactionBudget {
  return { ...(FACTION_EXPENSE_PROFILES[category] ?? FACTION_EXPENSE_PROFILES.commercial) };
}

export function factionBudgetFor(faction: Faction): FactionBudget {
  const fallback = defaultFactionBudget(faction.category);
  const custom = faction.budget;
  if (!custom) return fallback;
  return {
    court: Number.isFinite(custom.court) ? minmax(Math.round(custom.court), 0, 100) : fallback.court,
    administration: Number.isFinite(custom.administration)
      ? minmax(Math.round(custom.administration), 0, 100)
      : fallback.administration,
    infrastructure: Number.isFinite(custom.infrastructure)
      ? minmax(Math.round(custom.infrastructure), 0, 100)
      : fallback.infrastructure,
    military: Number.isFinite(custom.military) ? minmax(Math.round(custom.military), 0, 100) : fallback.military
  };
}

export const FACTION_EXPENSE_LABELS: Record<FactionExpenseBucket, string> = {
  court: "Court and patronage",
  administration: "Administration",
  infrastructure: "Infrastructure",
  military: "Military"
};

const FACTION_CORRUPTION_BASE: Record<FactionCategory, number> = {
  commercial: 10,
  underworld: 16,
  martial: 10,
  religious: 8,
  political: 12,
  adventuring: 8
};

const FACTION_NEED = { administration: 0.06, court: 0.05, infrastructure: 0.03, guard: 0.05 }; // 🪙/head/day

const MARTIAL_TEAMS = new Set([
  "archers",
  "cavalry",
  "cavalry_archers",
  "elite_archers",
  "elite_guards",
  "elite_soldiers",
  "guards",
  "mercenary_company",
  "brute_squad",
  "fight_club",
  "robbers",
  "soldiers"
]);

export function isMartialCrew(teamId: string): boolean {
  return MARTIAL_TEAMS.has(teamId);
}

function emptyOutputMix(): FactionOutputMix {
  return {
    trade: 0,
    goods: 0,
    security: 0,
    influence: 0,
    admin: 0,
    extraction: 0,
    service: 0,
    knowledge: 0
  };
}

function addOutputMix(target: FactionOutputMix, source: Partial<FactionOutputMix>, weight = 1): void {
  for (const kind of FACTION_OUTPUT_KINDS) target[kind] += (source[kind] ?? 0) * weight;
}

function categoryOutputMix(category: FactionCategory): FactionOutputMix {
  const mix = emptyOutputMix();
  addOutputMix(mix, FACTION_BASE_MIX[category] ?? FACTION_BASE_MIX.commercial);
  return mix;
}

function normalizeOutputMix(mix: FactionOutputMix, fallback: FactionOutputMix): FactionOutputMix {
  const total = FACTION_OUTPUT_KINDS.reduce((sum, kind) => sum + mix[kind], 0);
  if (total <= 0) return { ...fallback };
  const normalized = emptyOutputMix();
  for (const kind of FACTION_OUTPUT_KINDS) normalized[kind] = mix[kind] / total;
  return normalized;
}

/** How much one crew member's output counts for a faction category. */
function crewWeightFor(category: FactionCategory, def: PfTeamDef): number {
  const types = def.earningsTypes ?? [];
  const affinity = types.length
    ? types.reduce((sum, type) => sum + (FACTION_AFFINITY[category]?.[type] ?? 0.5), 0) / types.length
    : 0.5;
  return (0.6 + 0.1 * (Number(def.earningsBonus) || 0)) * affinity;
}

/** A crew's output when its team has no specific override. */
function earningsOutputMix(def: PfTeamDef): Partial<FactionOutputMix> {
  const mix: Partial<FactionOutputMix> = {};
  for (const type of def.earningsTypes ?? []) {
    const kind = EARNINGS_OUTPUT[type];
    if (kind) mix[kind] = (mix[kind] ?? 0) + 1;
  }
  return mix;
}

interface FactionCrewEntry {
  staff: number;
  guards: number;
  weight: number;
  output: Partial<FactionOutputMix>;
  private?: boolean;
}

/** Raw crew entries for one node, before category weights and output mix. */
function factionCrewEntries(
  node: FactionHq | FactionOutpost,
  scale: DowntimeScale,
  category: FactionCategory
): FactionCrewEntry[] {
  const entries: FactionCrewEntry[] = [];
  if (node.teams?.length) {
    for (const team of node.teams) {
      const def = getPfTeam(team.teamId);
      if (!def) continue;
      const headcount = def.sizePeople * scale * (team.count ?? 1);
      const guard = MARTIAL_TEAMS.has(def.id);
      entries.push({
        staff: guard ? 0 : headcount,
        guards: guard ? headcount : 0,
        weight: crewWeightFor(category, def),
        output: CREW_OUTPUT[def.id] ?? earningsOutputMix(def),
        private: Boolean(team.private)
      });
    }
  }
  // Legacy saves without teams still count their stored extras until migration.
  const extraStaff = node.personnel?.extraStaff ?? 0;
  const extraGuards = node.personnel?.extraGuards ?? 0;
  if (extraStaff || extraGuards) entries.push({ staff: extraStaff, guards: extraGuards, weight: 1, output: {} });
  return entries;
}

/** Effective staff and guards a single active node keeps. */
export function factionNodePersonnel(
  node: FactionHq | FactionOutpost,
  scale: DowntimeScale = defaultFactionScale()
): { staff: number; guards: number } {
  let staff = 0;
  let guards = 0;
  // Counts do not depend on category; the fallback only fills unused weight and mix fields.
  for (const entry of factionCrewEntries(node, scale, "commercial")) {
    staff += entry.staff;
    guards += entry.guards;
  }
  return { staff, guards };
}

function buildingRoomCount(node: FactionHq | FactionOutpost): number {
  return node.building?.rooms?.length ?? 0;
}

function buildingUpkeep(node: FactionHq | FactionOutpost): number {
  const rooms = buildingRoomCount(node);
  return rooms > 0 ? FACTION_BUILDING_BASE_UPKEEP + rooms * FACTION_ROOM_UPKEEP : 0;
}

function buildingYield(node: FactionHq | FactionOutpost): number {
  const rooms = buildingRoomCount(node);
  return rooms > 0 ? FACTION_BUILDING_BASE_YIELD + rooms * FACTION_ROOM_YIELD : 0;
}

/** What a node's building rooms actually produce. */
function buildingOutputMix(node: FactionHq | FactionOutpost): Partial<FactionOutputMix> {
  const mix: Partial<FactionOutputMix> = {};
  for (const room of node.building?.rooms ?? []) {
    const def = getPfRoom(room.roomId);
    if (!def) continue;
    const weight = 0.6 + 0.1 * (Number(def.earningsBonus) || 0);
    for (const type of def.earningsTypes ?? []) {
      const kind = EARNINGS_OUTPUT[type];
      if (kind) mix[kind] = (mix[kind] ?? 0) + weight;
    }
  }
  return mix;
}

export interface FactionNodeCrew {
  staff: number;
  guards: number;
  staffOutput: number;
  guardOutput: number;
  effectiveCrew: number;
  output: FactionOutputMix;
}

/** Weighted crew output and output mix for one active node. */
export function factionNodeCrew(faction: Faction, node: FactionHq | FactionOutpost): FactionNodeCrew {
  const scale = faction.scale ?? defaultFactionScale();
  const fallback = categoryOutputMix(faction.category);
  const mix = categoryOutputMix(faction.category);
  let staff = 0;
  let guards = 0;
  let staffOutput = 0;
  let guardOutput = 0;
  for (const entry of factionCrewEntries(node, scale, faction.category)) {
    staff += entry.staff;
    guards += entry.guards;
    if (entry.private) continue; // internal crews cost upkeep but do not produce
    const staffWeight = entry.staff * entry.weight;
    const guardWeight = entry.guards * entry.weight * FACTION_GUARD_OUTPUT_WEIGHT;
    staffOutput += staffWeight;
    guardOutput += guardWeight;
    addOutputMix(mix, entry.output, staffWeight + guardWeight);
  }
  addOutputMix(mix, buildingOutputMix(node));
  // the category's own character stays visible under large crews
  addOutputMix(mix, fallback, Math.max(1, (staffOutput + guardOutput) * FACTION_BASE_OUTPUT_WEIGHT));
  return {
    staff,
    guards,
    staffOutput,
    guardOutput,
    effectiveCrew: staffOutput + guardOutput,
    output: normalizeOutputMix(mix, fallback)
  };
}

/** Effective personnel across active nodes: Pathfinder teams scaled by 10x/100x plus any node extras */
export function factionPersonnel(faction: Faction): { staff: number; guards: number } {
  const scale = faction.scale ?? defaultFactionScale();
  let staff = 0;
  let guards = 0;
  for (const { node } of activeFactionNodes(faction)) {
    const personnel = factionNodePersonnel(node, scale);
    staff += personnel.staff;
    guards += personnel.guards;
  }
  return { staff, guards };
}

/** Personnel a node keeps beyond what its assets require, from its influence, tier and category */
export function factionPersonnelSeed(
  node: Pick<FactionHq, "influence" | "burgId"> & Partial<Pick<FactionOutpost, "tier">>,
  isHq: boolean,
  category: FactionCategory,
  type?: string
): FactionPersonnel {
  const influence = minmax(node.influence ?? (isHq ? 70 : 35), 0, 100) / 100;
  const guardMult = type === "dread_host" ? 2 : category === "martial" ? 1.5 : 1;
  if (isHq) {
    return {
      extraStaff: Math.round((16 + influence * 14) * (node.burgId ? 1 : 0.75)),
      extraGuards: Math.round((4 + influence * 8) * guardMult)
    };
  }
  return {
    extraStaff: 4 + (node.tier ?? 1) * 2 + Math.round(influence * 4),
    extraGuards: Math.round((2 + influence * 3) * guardMult)
  };
}

/** Fill a node's personnel extras and flat host adjustments when missing (new nodes and old saves) */
export function seedNodeFactionPersonnel(
  node: FactionHq | FactionOutpost,
  isHq: boolean,
  category: FactionCategory,
  type?: string
): void {
  node.personnel ??= factionPersonnelSeed(node, isHq, category, type);
  node.hostAdjustments ??= {};
}

export interface FactionNodePresenceImpact {
  goldDaily: number;
  stabilityDelta: number;
  presenceGoldDaily: number;
  presenceStabilityDelta: number;
}

/** Combined local host impact for one active faction node */
export function factionNodeHostPresence(
  faction: Faction,
  node: FactionHq | FactionOutpost,
  isHq: boolean,
  factionProsperity = 0.5
): FactionNodePresenceImpact {
  if (node.pillaged) {
    return {
      goldDaily: 0,
      stabilityDelta: 0,
      presenceGoldDaily: 0,
      presenceStabilityDelta: 0
    };
  }

  const defaultInf = isHq ? 70 : 35;
  const influence = minmax(node.influence ?? defaultInf, 0, 100);
  const weight = (influence / 100) * (isHq ? 1.35 : 1.0) * (0.5 + 0.5 * minmax(factionProsperity, 0, 1));

  const burg = node.burgId ? pack.burgs?.[node.burgId] : undefined;
  const hasBurg = Boolean(burg?.i && !burg.removed);
  const cell = hasBurg ? (burg!.cell ?? node.cell) : node.cell;
  const hostStateId = hasBurg ? (burg!.state ?? 0) : (pack.cells?.state?.[cell] ?? 0);
  const hasState = Boolean(hostStateId && pack.states?.[hostStateId] && !pack.states[hostStateId].removed);
  const relation = hostStateId ? faction.stateRelations?.[hostStateId] : undefined;

  let baseGold = 0;
  let baseStab = 0;
  if (hasState) {
    switch (faction.category) {
      case "commercial":
        baseGold = 2.5;
        baseStab =
          faction.allegiance === "chartered" || faction.allegiance === "state_arm" ? 3 : influence >= 70 ? -2 : 0;
        break;
      case "underworld":
        baseGold = -2.0;
        baseStab = -7;
        break;
      case "adventuring":
        baseGold = 1.0;
        baseStab = 5;
        break;
      case "religious":
        baseGold = -0.8;
        baseStab = faction.allegiance === "chartered" || faction.allegiance === "state_arm" ? 6 : -8;
        break;
      case "political":
        baseGold = -0.5;
        baseStab = relation === "Friendly" || relation === "Ally" ? 4 : -7;
        break;
      case "martial":
        baseGold = faction.allegiance === "hostile" ? -2.0 : 0;
        baseStab = relation === "Friendly" || relation === "Ally" ? 4 : faction.allegiance === "hostile" ? -9 : -4;
        break;
    }
  }

  const netShift = factionExtractionNetShift(faction);
  if (netShift !== 0) {
    if (hasBurg) baseGold -= 0.08 * netShift;
    if (hasState) baseStab -= 0.25 * netShift;
  }

  const presenceGoldDaily = hasBurg ? rn(baseGold * weight, 2) : 0;
  const presenceStabilityDelta = hasState ? rn(baseStab * weight, 1) : 0;

  // the node's flat host adjustments ride on top, unscaled by influence or prosperity
  const extraGoldDaily = hasBurg ? rn(node.hostAdjustments?.gold ?? 0, 2) : 0;
  const extraStabilityDelta = hasState ? rn(node.hostAdjustments?.stability ?? 0, 1) : 0;

  return {
    goldDaily: rn(presenceGoldDaily + extraGoldDaily, 2),
    stabilityDelta: rn(presenceStabilityDelta + extraStabilityDelta, 1),
    presenceGoldDaily,
    presenceStabilityDelta
  };
}

/** Compute the daily state-style Revenue & Expenses breakdown for a faction. */
export function computeFactionEconomy(
  faction: Faction,
  nodeIncomes: FactionUpstreamIncome[],
  blockUpkeepSeasonal: number
): FactionEconomyBreakdown {
  const byKey = new Map<string, FactionRevenueLine>();
  let totalHostProduct = 0;
  let charterTitheSeasonal = 0;

  for (const inc of nodeIncomes) {
    totalHostProduct += inc.hostProduct;
    if (inc.mode === "market") charterTitheSeasonal += inc.charterTithe; // capacity tithes are not credits
    for (const line of inc.lines) {
      const existing = byKey.get(line.key);
      if (existing) existing.daily += line.daily;
      else byKey.set(line.key, { ...line });
    }
  }

  const revenueLines = [...byKey.values()].map(line => ({ ...line, daily: rn(line.daily, 2) }));
  const streamDaily = revenueLines.reduce((sum, line) => sum + line.daily, 0);
  const adjustmentsDaily = rn(
    [...(faction.adjustments ?? []), ...(faction.simAdjustments ?? [])].reduce(
      (sum, line) => sum + (Number(line.value) || 0),
      0
    ),
    2
  );
  const collectedDaily = rn(streamDaily + adjustmentsDaily, 2);
  const revenueBase = Math.max(0, collectedDaily);
  const hostProductShare = totalHostProduct > 0 ? rn((collectedDaily / totalHostProduct) * 100, 1) : 0;

  const budget = factionBudgetFor(faction);
  const militaryBlockDaily = blockUpkeepSeasonal / SEASON_DAYS;

  const activeNodes: (FactionHq | FactionOutpost)[] = [];
  if (faction.hq && !faction.hq.pillaged) activeNodes.push(faction.hq);
  for (const op of faction.outposts ?? []) if (!op.pillaged) activeNodes.push(op);
  let hostProsperitySum = 0;
  let hostBurgCount = 0;
  const upstreamReadable = canReadUpstreamEconomy();
  for (const node of activeNodes) {
    if (upstreamReadable && node.burgId) {
      try {
        const burgProsperity = Prosperity.getBurg(node.burgId)?.prosperity;
        if (burgProsperity !== undefined && burgProsperity !== null) {
          hostProsperitySum += burgProsperity;
          hostBurgCount += 1;
        }
      } catch {
        // minimal maps without graph dimensions fall back to 0.5 host prosperity
      }
    }
  }
  const hostProsperity = hostBurgCount > 0 ? hostProsperitySum / hostBurgCount : 0.5;

  const { staff, guards } = factionPersonnel(faction);
  const requiredMap: Record<FactionExpenseBucket, number> = {
    administration: rn(FACTION_NEED.administration * staff, 2),
    court: rn(
      FACTION_NEED.court * staff * (faction.category === "religious" || faction.category === "political" ? 1.2 : 1),
      2
    ),
    infrastructure: rn(FACTION_NEED.infrastructure * staff, 2),
    military: rn(Math.max(FACTION_NEED.guard * guards, militaryBlockDaily), 2)
  };

  let baseCorruption = FACTION_CORRUPTION_BASE[faction.category] ?? 10;
  if (faction.alignment === "lawful") baseCorruption -= 3;
  else if (faction.alignment === "chaotic" || faction.alignment === "evil") baseCorruption += 4;
  baseCorruption = minmax(baseCorruption, 4, 30);

  const adminAllocatedDaily = (revenueBase * budget.administration) / 100;
  const adminProvision =
    requiredMap.administration > 0 ? minmax(adminAllocatedDaily / requiredMap.administration, 0, 1) : 1;
  const corruptionRate = rn(minmax(baseCorruption * (1 - 0.5 * adminProvision), 2, 30), 1);
  const corruptionDaily = rn((revenueBase * corruptionRate) / 100, 2);
  const charterTitheDaily = rn(charterTitheSeasonal / SEASON_DAYS, 2);

  const buckets: FactionExpenseBucket[] = ["court", "administration", "infrastructure", "military"];
  const expenses: FactionExpenseLine[] = buckets.map(bucket => {
    const targetShare = budget[bucket];
    const baseDaily = (revenueBase * targetShare) / 100;
    const daily = bucket === "military" ? Math.max(baseDaily, militaryBlockDaily) : baseDaily;
    const share = revenueBase > 0 ? Math.round((daily / revenueBase) * 100) : daily > 0 ? 100 : 0;
    const requiredDaily = requiredMap[bucket];
    const effectiveDaily = bucket === "administration" ? daily : daily * (1 - corruptionRate / 100);
    const provision = requiredDaily > 0 ? minmax(effectiveDaily / requiredDaily, 0, 1) : 1;
    return {
      bucket,
      label: FACTION_EXPENSE_LABELS[bucket],
      share,
      targetShare,
      daily: rn(daily, 2),
      requiredDaily,
      effectiveDaily: rn(effectiveDaily, 2),
      provision: rn(provision, 3)
    };
  });

  const byBucket = Object.fromEntries(expenses.map(e => [e.bucket, e])) as Record<
    FactionExpenseBucket,
    FactionExpenseLine
  >;
  const spentDaily = expenses.reduce((sum, e) => sum + e.daily, 0);
  const spentShare = expenses.reduce((sum, e) => sum + e.share, 0);
  const requiredTotalDaily = rn(
    requiredMap.court + requiredMap.administration + requiredMap.infrastructure + requiredMap.military,
    2
  );
  const dayBalance = rn(collectedDaily - spentDaily - corruptionDaily - charterTitheDaily, 2);
  const dayBalanceShare =
    collectedDaily > 0 ? Math.round((dayBalance / collectedDaily) * 100) : dayBalance < 0 ? -100 : 0;

  const netShift = factionExtractionNetShift(faction);
  const burdenPenalty = rn(Math.min(0.25, Math.max(0, netShift) * 0.004), 3);
  const charterTitheRate = factionRevenueRatesFor(faction).charterTithe;

  const prosperity = rn(
    minmax(
      0.2 +
        0.35 * byBucket.infrastructure.provision +
        0.25 * byBucket.administration.provision +
        0.2 * hostProsperity -
        0.2 * (corruptionRate / 30),
      0,
      1
    ),
    3
  );
  const solvency = dayBalance >= 0 ? 1 : -1;
  const stability = rn(
    minmax(
      0.3 +
        0.3 * byBucket.court.provision +
        0.15 * byBucket.administration.provision +
        0.15 * (2 * byBucket.military.provision - 1) +
        0.1 * solvency -
        0.2 * (corruptionRate / 30) -
        burdenPenalty,
      0,
      1
    ),
    3
  );

  return {
    revenueLines,
    collectedDaily,
    adjustmentsDaily,
    hostProductShare,
    expenses,
    spentShare,
    personnel: { staff, guards },
    requiredTotalDaily,
    corruptionRate,
    corruptionDaily,
    charterTitheRate,
    charterTitheDaily,
    burdenPenalty,
    dayBalance,
    dayBalanceShare,
    prosperity,
    stability
  };
}

/** Active nodes in project-key order; pillaged nodes are out. */
export function activeFactionNodes(
  faction: Faction
): { node: FactionHq | FactionOutpost; isHq: boolean; nodeKey: FactionNodeKey }[] {
  const nodes: { node: FactionHq | FactionOutpost; isHq: boolean; nodeKey: FactionNodeKey }[] = [];
  if (faction.hq && !faction.hq.pillaged) nodes.push({ node: faction.hq, isHq: true, nodeKey: "hq" });
  (faction.outposts ?? []).forEach((node, index) => {
    if (node.pillaged) return;
    const nodeKey: FactionNodeKey = `outpost:${index}`;
    nodes.push({ node, isHq: false, nodeKey });
  });
  return nodes;
}

/** Embedded factions claim a slice of their host; martial and hostile factions bring their own economy. */
export function factionPosture(faction: Faction): FactionLedger["posture"] {
  return faction.category === "martial" || faction.allegiance === "hostile" ? "external" : "embedded";
}

function nodeHostGross(node: FactionHq | FactionOutpost): number {
  if (!node.burgId) return 0;
  try {
    return SystemEconomy.get(node.burgId)?.gross ?? 0;
  } catch {
    return 0;
  }
}

function nodeRemoteness(cell: number): number {
  try {
    return Corruption.ofCell(cell)?.remoteness ?? 0.35;
  } catch {
    return 0.35;
  }
}

function nodeFrictionRate(faction: Faction, node: FactionHq | FactionOutpost): number {
  const secrecy = minmax(node.secrecy ?? 0, 0, 100) / 100;
  const hostile = faction.allegiance === "hostile" ? 1 : 0;
  return minmax(
    FACTION_FRICTION_BASE +
      FACTION_REACH_RATE * nodeRemoteness(node.cell) +
      FACTION_SECRECY_RATE * secrecy +
      FACTION_HOSTILE_FRICTION * hostile,
    0,
    FACTION_MAX_FRICTION
  );
}

function factionCorruptionRate(faction: Faction): number {
  let rate = FACTION_CORRUPTION_BASE[faction.category] ?? 10;
  if (faction.alignment === "lawful") rate -= 3;
  else if (faction.alignment === "chaotic" || faction.alignment === "evil") rate += 4;
  return minmax(rate, 4, 30);
}

/** A faction's capacity ledger over its non-market nodes; null when every node is market. */
export function computeFactionLedger(faction: Faction): FactionLedger | null {
  const active = activeFactionNodes(faction);
  const nodes = active.filter(({ node }) => nodeEconomyMode(node) !== "market");
  if (!nodes.length) return null;

  const marketNodes = active.filter(({ node }) => nodeEconomyMode(node) === "market");
  const marketGross = marketNodes.reduce(
    (sum, { node }) => sum + factionUpstreamIncome(faction, node).gold / SEASON_DAYS,
    0
  );
  const mode = nodeEconomyMode(nodes[0].node);
  const posture = factionPosture(faction);
  const productivity = FACTION_PRODUCTIVITY[faction.category] ?? 1;

  const perHost = new Map<number, number>();
  for (const { node } of nodes) {
    const key = node.burgId ?? -1;
    perHost.set(key, (perHost.get(key) ?? 0) + 1);
  }

  const nodeLedgers: FactionNodeLedger[] = [];
  const output = emptyOutputMix();
  let effectiveCrew = 0;
  let gross = 0;
  let friction = 0;
  for (const { node, nodeKey } of nodes) {
    const crew = factionNodeCrew(faction, node);
    const people = crew.staff + crew.guards;
    const hostGross = nodeHostGross(node);
    const rawGross = crew.effectiveCrew * FACTION_OUTPUT_PER_HEAD * productivity + buildingYield(node);
    const hostNodes = perHost.get(node.burgId ?? -1) ?? 1;
    const cap =
      posture === "embedded" && hostGross > 0
        ? (hostGross * FACTION_MAX_EMBEDDED_SHARE) / hostNodes
        : Number.POSITIVE_INFINITY;
    const nodeGross = Math.min(rawGross, cap);
    const rate = nodeFrictionRate(faction, node);
    const nodeFriction = nodeGross * rate;
    const distributable = Math.max(0, nodeGross - nodeFriction);
    nodeLedgers.push({
      nodeKey,
      mode: nodeEconomyMode(node),
      burgId: node.burgId,
      people,
      effectiveCrew: rn(crew.effectiveCrew, 2),
      hostGross,
      gross: rn(nodeGross, 4),
      friction: rn(nodeFriction, 4),
      distributable: rn(distributable, 4),
      output: crew.output
    });
    effectiveCrew += crew.effectiveCrew;
    addOutputMix(output, crew.output, crew.effectiveCrew || 1);
    gross += nodeGross;
    friction += nodeFriction;
  }

  const factionOutput = normalizeOutputMix(output, categoryOutputMix(faction.category));
  const corruptionRate = factionCorruptionRate(faction);
  const corruption = gross * (corruptionRate / 100);
  const distributable = Math.max(0, gross - friction - corruption);
  const { staff, guards } = factionPersonnel(faction);
  const buildings = nodes.reduce((sum, { node }) => sum + buildingUpkeep(node), 0);
  const forces = guards * FACTION_GUARD_UPKEEP;
  const sizeFactor = 1 + FACTION_SIZE_DRAG * Math.log10(Math.max(1, nodes.length));
  const administration = (staff * FACTION_ADMIN_UPKEEP + distributable * FACTION_ADMIN_RATE) * sizeFactor;
  const court = distributable * (FACTION_COURT_RATE[faction.category] ?? 0.01);
  const upkeep: FactionUpkeep = {
    buildings: rn(buildings, 4),
    forces: rn(forces, 4),
    administration: rn(administration, 4),
    court: rn(court, 4),
    total: rn(buildings + forces + administration + court, 4)
  };

  const upkeepPaid = Math.min(upkeep.total, distributable);
  const shortage = Math.max(0, upkeep.total - distributable);
  const net = Math.max(0, distributable - upkeep.total);
  const chartered = faction.allegiance === "chartered" || faction.allegiance === "state_arm";
  const titheRate = chartered ? factionRevenueRatesFor(faction).charterTithe : 0;
  const tithe = net * (titheRate / 100);
  const hqStateId = faction.hq?.burgId
    ? (pack.burgs?.[faction.hq.burgId]?.state ?? 0)
    : (pack.cells?.state?.[faction.hq?.cell ?? -1] ?? 0);
  const patronStateId = tithe > 0 ? (faction.patronStateId ?? hqStateId) : 0;
  const reserve = Math.max(0, Number(faction.capacityReserve ?? 0) || 0);
  const shortageShare = upkeep.total > 0 ? shortage / upkeep.total : 0;
  const secrecy =
    nodes.length > 0
      ? nodes.reduce((sum, { node }) => sum + minmax(node.secrecy ?? 0, 0, 100), 0) / nodes.length / 100
      : 0;
  const unrest = minmax(
    0.05 +
      0.6 * shortageShare +
      0.05 * Math.log10(Math.max(1, nodes.length)) +
      corruptionRate / 200 +
      secrecy * 0.1 +
      (faction.allegiance === "hostile" ? 0.1 : 0),
    0,
    1
  );

  return {
    mode,
    posture,
    mixed: marketNodes.length > 0,
    marketGross: rn(marketGross, 4),
    people: staff + guards,
    effectiveCrew: rn(effectiveCrew, 2),
    staff,
    guards,
    output: factionOutput,
    gross: rn(gross, 4),
    frictionRate: gross > 0 ? rn(friction / gross, 3) : 0,
    friction: rn(friction, 4),
    corruptionRate,
    corruption: rn(corruption, 4),
    distributable: rn(distributable, 4),
    upkeep,
    upkeepPaid: rn(upkeepPaid, 4),
    shortage: rn(shortage, 4),
    net: rn(net, 4),
    titheRate,
    tithe: rn(tithe, 4),
    patronStateId,
    reserve: rn(reserve, 2),
    reserveAfterSeason: rn(reserve + Math.max(0, net - tithe) * SEASON_DAYS, 2),
    unrest: rn(unrest, 3),
    nodes: nodeLedgers
  };
}

/** The local host lines a faction's active nodes write onto systems and provinces. */
export function factionHostEffects(faction: Faction, ledger: FactionLedger): FactionEffect[] {
  const nodes = new Map(activeFactionNodes(faction).map(entry => [entry.nodeKey, entry.node]));
  const totalGross = ledger.nodes.reduce((sum, node) => sum + node.gross, 0);
  const claimRate =
    (FACTION_CLAIM_RATE[faction.category] ?? 0.4) + (faction.allegiance === "hostile" ? FACTION_HOSTILE_CLAIM : 0);
  const localSpendShare = FACTION_LOCAL_SPEND_SHARE[faction.category] ?? 0.5;

  const effects: FactionEffect[] = ledger.nodes.flatMap(nodeLedger => {
    const node = nodes.get(nodeLedger.nodeKey);
    if (!node || nodeLedger.gross <= 0) return [];
    const mix = nodeLedger.output;
    const gross = nodeLedger.gross;
    const upkeepShare =
      totalGross > 0
        ? ledger.upkeepPaid * (gross / totalGross) // only what the node actually paid reaches the host
        : ledger.upkeepPaid / Math.max(1, ledger.nodes.length);
    const claim = gross * claimRate;
    const localSpend = upkeepShare * localSpendShare;
    const legacyCapacity = Number(node.hostAdjustments?.gold ?? 0) || 0;
    const legacyStability = Number(node.hostAdjustments?.stability ?? 0) || 0;
    const baseCapacity =
      localSpend -
      claim +
      gross *
        (mix.trade * HOST_EFFECT.tradeCapacity +
          mix.goods * HOST_EFFECT.goodsCapacity -
          mix.extraction * HOST_EFFECT.extractionCapacity);
    const capacity = baseCapacity + legacyCapacity;
    const unrest =
      gross * (mix.extraction * HOST_EFFECT.extractionUnrest - mix.security * HOST_EFFECT.securityUnrest) +
      (faction.allegiance === "hostile" ? gross * HOST_EFFECT.hostileUnrest : 0);
    const baseStability =
      gross * (mix.influence * HOST_EFFECT.influenceStability + mix.service * HOST_EFFECT.serviceStability);
    const stability = baseStability + legacyStability;
    const access = gross * mix.influence * HOST_EFFECT.influenceAccess;
    const cell = node.burgId ? (pack.burgs?.[node.burgId]?.cell ?? node.cell) : node.cell;
    const provinceId = pack.cells?.province?.[cell] ?? 0;
    const lines = [
      { kind: "capacity" as const, label: "Capacity", value: rn(baseCapacity, 2) },
      { kind: "unrest" as const, label: "Unrest", value: rn(unrest, 3) },
      { kind: "stability" as const, label: "Stability", value: rn(baseStability, 3) },
      { kind: "access" as const, label: "Access", value: rn(access, 3) }
    ].filter(line => Math.abs(line.value) >= 0.005);
    // the stored flat host adjustments become capacity/stability lines for non-market nodes
    if (Math.abs(legacyCapacity) >= 0.005)
      lines.push({ kind: "capacity", label: "Host adjustment", value: rn(legacyCapacity, 2) });
    if (Math.abs(legacyStability) >= 0.005)
      lines.push({ kind: "stability", label: "Host adjustment", value: rn(legacyStability, 2) });

    return [
      {
        factionId: faction.i,
        factionName: faction.name,
        nodeKey: nodeLedger.nodeKey,
        burgId: node.burgId,
        provinceId,
        cell,
        capacity: rn(capacity, 2),
        unrest: rn(unrest, 3),
        stability: rn(stability, 3),
        access: rn(access, 3),
        lines
      }
    ];
  });

  const capitalId = ledger.patronStateId ? (pack.states?.[ledger.patronStateId]?.capital ?? 0) : 0;
  const capital = capitalId ? pack.burgs?.[capitalId] : undefined;
  if (ledger.tithe > 0 && capital?.i && !capital.removed) {
    const cell = capital.cell;
    effects.push({
      factionId: faction.i,
      factionName: faction.name,
      nodeKey: "tithe",
      burgId: capital.i,
      provinceId: pack.cells?.province?.[cell] ?? 0,
      cell,
      capacity: rn(ledger.tithe, 2),
      unrest: 0,
      stability: 0,
      access: 0,
      lines: [{ kind: "capacity", label: "Charter tithe", value: rn(ledger.tithe, 2) }]
    });
  }

  return effects;
}
