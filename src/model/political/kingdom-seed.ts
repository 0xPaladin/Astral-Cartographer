// Derives Kingmaker kingdom suggestions from FMG map data; see docs/plans/kingdom-sheet.md section 2.2
// Read-only over `pack`: the sheet owns kingdom state, FMG data only seeds it.

import { isDangerMarkerType } from "@/data/danger-markers";
import {
  BRIDGE_MARKER_TYPES,
  CHARTERS,
  DEFAULT_INVESTED,
  FORM_TO_GOVERNMENT,
  GOVERNMENTS,
  HEARTLANDS,
  HOSTILE_MARKER_TYPES,
  LANDMARK_MARKER_TYPES,
  LEADERSHIP_ROLES,
  RAW_GOOD_COMMODITY,
  REFUGE_MARKER_TYPES,
  RUINS_MARKER_TYPES,
  STRUCTURE_MARKER_TYPES,
  settlementTypeByPopulation
} from "@/data/kingmaker";
import { Accounts } from "@/model/economy/accounts";
import { Corruption } from "@/model/economy/corruption";
import { Goods } from "@/model/economy/goods-generator";
import { Stability } from "@/model/political/stability";
import type { State } from "@/model/political/states-generator";
import { Development } from "@/model/society/development-generator";
import type { Marker } from "@/model/story/markers-generator";
import { getArea, getDistanceUnitRatio, getKmInDistanceUnit } from "@/model/units";
import type {
  CharterId,
  Commodity,
  GovernmentId,
  HeartlandId,
  HexCommodity,
  HexTerrain,
  KingdomAbility,
  KingdomHex,
  KingdomSheet,
  KingdomSkill,
  SettlementType
} from "@/types/kingdom";

const KM_PER_MI = 1.609344;
/** Generator heights at or above these count as hills / mountains (Stone spawns e40, Marble e60) */
const HILLS_H = 45;
const MOUNTAINS_H = 70;
const FOREST_BIOMES = new Set([5, 6, 7, 8, 9]); // tropical seasonal, temperate deciduous, tropical rain, temperate rain, taiga
const WETLAND_BIOME = 12;

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));

/** The area of one 12-mile hex in the map's real-world area unit (≈124.71 mi²) */
export function kingdomHexArea(): number {
  const kmInUnit = getKmInDistanceUnit();
  const widthInKm = 12 * KM_PER_MI;
  const widthInUnits = kmInUnit > 0 ? widthInKm / kmInUnit : widthInKm * getDistanceUnitRatio();
  return (Math.sqrt(3) / 2) * widthInUnits ** 2;
}

/** Kingdom Size: the state's computed area divided by the area of one 12-mile hex (min 1) */
export function kingdomSize(state: State): number {
  const area = getArea(state.area ?? 0);
  return Math.max(1, Math.floor(area / kingdomHexArea()));
}

function terrainOf(maxH: number, dominantBiome: number): HexTerrain {
  if (maxH >= MOUNTAINS_H) return "mountains";
  if (dominantBiome === WETLAND_BIOME) return "swamps";
  if (FOREST_BIOMES.has(dominantBiome)) return "forests";
  if (maxH >= HILLS_H) return "hills";
  return "plains";
}

function featurePriority(feature: string): number {
  const order = [
    "bridge",
    "ruins",
    "landmark",
    "refuge",
    "structure",
    "resource",
    "farmland",
    "workSite",
    "freehold",
    "settlement"
  ];
  return order.indexOf(feature);
}

function markerFeature(type: string): { feature: string; label: string } | null {
  if (BRIDGE_MARKER_TYPES.includes(type)) return { feature: "bridge", label: "Bridge" };
  if (RUINS_MARKER_TYPES.includes(type)) return { feature: "ruins", label: "Ruins" };
  if (LANDMARK_MARKER_TYPES.includes(type)) return { feature: "landmark", label: "Landmark" };
  if (REFUGE_MARKER_TYPES.includes(type)) return { feature: "refuge", label: "Refuge" };
  if (STRUCTURE_MARKER_TYPES.includes(type)) return { feature: "structure", label: "Structure" };
  return null;
}

function commodityOfGood(goodName: string, tags: string[]): HexCommodity | Commodity | null {
  const raw = RAW_GOOD_COMMODITY[goodName.toLowerCase()];
  if (raw) return raw;
  if (tags.includes("food")) return "food";
  if (tags.includes("luxury")) return "luxuries";
  return null;
}

interface ProvinceScan {
  biomes: Map<number, number>;
  maxH: number;
  hasRiver: boolean;
  hasLake: boolean;
  deposits: Map<HexCommodity | Commodity, { goods: Set<string>; cells: number }>;
  hostileMarkers: Marker[];
  markers: Marker[];
}

function scanProvinces(): Map<number, ProvinceScan> {
  const { cells, features, markers } = pack;
  const scans = new Map<number, ProvinceScan>();
  const scanOf = (provinceId: number): ProvinceScan => {
    let scan = scans.get(provinceId);
    if (!scan) {
      scan = {
        biomes: new Map(),
        maxH: 0,
        hasRiver: false,
        hasLake: false,
        deposits: new Map(),
        hostileMarkers: [],
        markers: []
      };
      scans.set(provinceId, scan);
    }
    return scan;
  };

  for (const cell of cells.i) {
    if (cells.h[cell] < 20) continue;
    const provinceId = cells.province[cell];
    if (!provinceId) continue;
    const scan = scanOf(provinceId);
    const biome = cells.biome[cell];
    scan.biomes.set(biome, (scan.biomes.get(biome) ?? 0) + 1);
    scan.maxH = Math.max(scan.maxH, cells.h[cell]);
    if (cells.r[cell] > 0) scan.hasRiver = true;
    const feature = features[cells.f[cell]];
    if (feature?.type === "lake") scan.hasLake = true;
    const goodId = cells.good[cell];
    if (goodId) {
      const good = Goods.get(goodId);
      if (good) {
        const commodity = commodityOfGood(good.name, good.tags);
        if (commodity) {
          const deposit = scan.deposits.get(commodity) ?? { goods: new Set<string>(), cells: 0 };
          deposit.goods.add(good.name);
          deposit.cells += 1;
          scan.deposits.set(commodity, deposit);
        }
      }
    }
  }

  for (const marker of markers) {
    if (marker.removed) continue;
    const provinceId = cells.province[marker.cell];
    if (!provinceId) continue;
    const scan = scanOf(provinceId);
    scan.markers.push(marker);
    if (isDangerMarkerType(marker.type) && HOSTILE_MARKER_TYPES.includes(marker.type)) scan.hostileMarkers.push(marker);
  }
  return scans;
}

function dominantBiome(scan: ProvinceScan): number {
  let best = 4;
  let count = -1;
  scan.biomes.forEach((size, biome) => {
    if (biome > 0 && size > count) {
      count = size;
      best = biome;
    }
  });
  return best;
}

/** The state's provinces as kingdom hexes, with derived terrain, features and deposits */
export function territoryOf(stateId: number): KingdomHex[] {
  const state = pack.states[stateId];
  if (!state || state.removed) return [];
  const scans = scanProvinces();
  const hexes: KingdomHex[] = [];
  for (const province of pack.provinces) {
    if (!province || province.removed || province.state !== stateId) continue;
    const scan = scans.get(province.i);
    const terrain = scan ? terrainOf(scan.maxH, dominantBiome(scan)) : "plains";
    const hasRiver = scan?.hasRiver ?? false;
    const hasLake = scan?.hasLake ?? false;

    let feature: KingdomHex["feature"];
    let featureLabel: string;
    let resourceCommodity: HexCommodity | undefined;
    for (const marker of scan?.markers ?? []) {
      const derived = markerFeature(marker.type);
      if (derived && (!feature || featurePriority(derived.feature) < featurePriority(feature))) {
        feature = derived.feature as KingdomHex["feature"];
        featureLabel = derived.label;
      }
    }
    const resource = scan?.deposits.get("lumber") ?? scan?.deposits.get("ore") ?? scan?.deposits.get("stone");
    if (resource && (!feature || featurePriority("resource") < featurePriority(feature))) {
      feature = "resource";
      featureLabel = `Resource (${[...resource.goods].join(", ")})`;
      resourceCommodity = (["lumber", "ore", "stone"] as const).find(kind => scan?.deposits.get(kind)) ?? "lumber";
    }

    hexes.push({
      id: `province:${province.i}`,
      name: province.name,
      claimed: true,
      cleared: (scan?.hostileMarkers.length ?? 0) === 0,
      terrain,
      hasRiver,
      hasLake,
      feature,
      featureLabel: featureLabel ?? undefined,
      resourceCommodity,
      improvements: scan?.deposits.has("food") ? ["farmlandCandidate"] : []
    });
  }
  return hexes;
}

export interface SettlementSummary {
  burgId: number;
  name: string;
  people: number;
  type: SettlementType;
  consumption: number;
  capital: boolean;
}

/** The state's burgs as Kingmaker settlements, typed by population */
export function settlementsOf(stateId: number): SettlementSummary[] {
  const state = pack.states[stateId];
  if (!state) return [];
  const { scale, urbanization } = options.map.units.population;
  return pack.burgs
    .filter(burg => burg.state === stateId && !burg.removed)
    .map(burg => {
      const people = Math.round((burg.population || 0) * scale * urbanization.rate);
      const type = settlementTypeByPopulation(people);
      return {
        burgId: burg.i,
        name: burg.name ?? `Burg ${burg.i}`,
        people,
        type,
        consumption: { village: 1, town: 2, city: 4, metropolis: 6 }[type],
        capital: state.capital === burg.i
      };
    })
    .sort((a, b) => Number(b.capital) - Number(a.capital) || b.people - a.people);
}

function relationsOf(state: State): { name: string; dc: number }[] {
  const relations: { name: string; dc: number }[] = [];
  for (const neighborId of state.neighbors ?? []) {
    const neighbor = pack.states[neighborId];
    if (!neighborId || !neighbor || neighbor.removed) continue;
    const attitude = state.diplomacy?.[neighborId];
    if (attitude !== "Ally" && attitude !== "Friendly" && attitude !== "Neutral") continue;
    const cells = neighbor.cells ?? 0;
    const dc = cells < 100 ? 12 : cells < 300 ? 18 : cells < 600 ? 24 : cells < 1200 ? 28 : 32;
    relations.push({ name: neighbor.name, dc });
  }
  return relations;
}

function charterHint(state: State): CharterId {
  const attitudes = (state.neighbors ?? []).map(neighbor => state.diplomacy?.[neighbor]).filter(Boolean);
  if (attitudes.includes("Vassal")) return "grant";
  if (attitudes.includes("Suzerain") || attitudes.includes("Ally")) return "expansion";
  return "open";
}

function heartlandHint(state: State, hexes: KingdomHex[]): HeartlandId {
  const capitalBurg = pack.burgs[state.capital];
  const capitalHex = capitalBurg
    ? hexes.find(hex => hex.id === `province:${pack.cells.province[capitalBurg.cell]}`)
    : undefined;
  if (capitalHex?.hasLake) return "lake";
  if (capitalHex?.hasRiver) return "river";
  if (capitalHex?.feature === "ruins") return "ruins";
  if (capitalHex?.terrain === "mountains") return "mountain";
  if (capitalHex?.terrain === "swamps") return "swamp";
  if (capitalHex?.terrain === "forests") return "forest";
  if (capitalHex?.terrain === "hills") return "hill";
  return "plain";
}

export function scoreFromSelections(
  charter: CharterId,
  government: GovernmentId,
  heartland: HeartlandId
): Record<KingdomAbility, number> {
  const boosts: Record<KingdomAbility, number> = { culture: 0, economy: 0, loyalty: 0, stability: 0 };
  const add = (ability: KingdomAbility): void => {
    boosts[ability] += 1;
  };
  const charterDef = CHARTERS[charter];
  charterDef.boosts.forEach(add);
  const governmentDef = GOVERNMENTS[government];
  governmentDef.boosts.forEach(add);
  add(HEARTLANDS[heartland].boost);
  // Kingmaker flaw
  if (charterDef.flaw) boosts[charterDef.flaw] -= 1;
  const abilities = { culture: 10, economy: 10, loyalty: 10, stability: 10 } as Record<KingdomAbility, number>;
  (Object.keys(abilities) as KingdomAbility[]).forEach(ability => {
    abilities[ability] = 10 + 2 * boosts[ability];
  });
  return abilities;
}

export function seededProficiencies(government: GovernmentId): Partial<Record<KingdomSkill, "trained">> {
  const proficiencies: Partial<Record<KingdomSkill, "trained">> = {};
  const train = (skill: KingdomSkill): void => {
    proficiencies[skill] = "trained";
  };
  GOVERNMENTS[government].skills.forEach(train);
  const trained = new Set(Object.keys(proficiencies) as KingdomSkill[]);
  for (const role of DEFAULT_INVESTED) {
    const pick = LEADERSHIP_ROLES[role].skillPick.find(skill => !trained.has(skill));
    if (pick) {
      train(pick);
      trained.add(pick);
    }
  }
  return proficiencies;
}

/** Heuristic sources for the two remaining ability boosts, shown as hints during creation */
export interface SeedHints {
  culture: { label: string; fraction: number };
  economy: { label: string; fraction: number };
  loyalty: { label: string; fraction: number };
  stability: { label: string; fraction: number };
}

export function suggestKingdom(stateId: number): {
  sheet: Partial<KingdomSheet>;
  hints: SeedHints;
  hexes: KingdomHex[];
  settlements: SettlementSummary[];
} {
  const state = pack.states[stateId];
  if (!state || state.removed) throw new Error(`No state ${stateId}`);

  const hexes = territoryOf(stateId);
  const settlements = settlementsOf(stateId);
  const charter = charterHint(state);
  const government: GovernmentId = FORM_TO_GOVERNMENT[state.form ?? "Monarchy"] ?? "feudalism";
  const heartland = heartlandHint(state, hexes);

  const hostile = hexes.reduce((sum, hex) => sum + (hex.cleared ? 0 : 1), 0);
  const accounts = Accounts.ofState(stateId);
  const stability = Stability.get(stateId);
  const development = Development.getAverages(pack.cells.state)[stateId];
  const corruptionPct = Corruption.ofState(state, state.economy.collected);

  const prosperity = accounts?.prosperity ?? 0.5;
  const loyaltyFraction = stability?.stability ?? 0.5;
  const stabilityFraction = development != null ? clamp(development / 100, 0, 1) : 0.5;
  const rural = state.rural ?? 0;
  const urban = state.urban ?? 0;
  const cultureFraction = clamp((urban / Math.max(1, urban + rural)) * 2.5, 0, 1);

  const shantyBurgs = pack.burgs.filter(
    burg => burg.state === stateId && !burg.removed && (burg.shanty ?? 0) > 0
  ).length;
  const burgCount = Math.max(1, settlements.length);

  const levelHint = settlements.some(settlement => settlement.type === "metropolis")
    ? 15
    : settlements.some(settlement => settlement.type === "city")
      ? 9
      : settlements.some(settlement => settlement.type === "town")
        ? 3
        : 1;

  const ruins = {
    corruption: { points: clamp(Math.round((corruptionPct / 40) * 9), 0, 9), threshold: 10, penalty: 0 },
    crime: { points: clamp(Math.round((shantyBurgs / burgCount) * 9), 0, 9), threshold: 10, penalty: 0 },
    decay: { points: clamp(Math.round((1 - prosperity) * 9), 0, 9), threshold: 10, penalty: 0 },
    strife: { points: clamp(Math.round((1 - loyaltyFraction) * 9), 0, 9), threshold: 10, penalty: 0 }
  };

  const sheet: Partial<KingdomSheet> = {
    version: 1,
    name: state.name,
    level: clamp(levelHint, 1, 20),
    xp: 0,
    charter,
    government,
    heartland,
    abilities: scoreFromSelections(charter, government, heartland),
    proficiencies: seededProficiencies(government),
    feats: [GOVERNMENTS[government].feat],
    leaders: Object.fromEntries(
      (Object.keys(LEADERSHIP_ROLES) as (keyof typeof LEADERSHIP_ROLES)[]).map(role => [
        role,
        { name: "", isPc: false, invested: DEFAULT_INVESTED.includes(role) }
      ])
    ),
    fameInfamy: "fame",
    famePoints: 0,
    rp: 0,
    bonusDice: 0,
    penaltyDice: 0,
    commodities: { food: 0, lumber: 0, luxuries: 0, ore: 0, stone: 0 },
    unrest: clamp(Math.floor(hostile / 3) + (state.alert != null && state.alert >= 2 ? 1 : 0), 0, 15),
    ruins,
    hexes: Object.fromEntries(hexes.map(hex => [hex.id, hex])),
    relations: relationsOf(state),
    tradeAgreements: [],
    turn: 1,
    phase: "upkeep",
    turnFlags: {},
    modifiers: [],
    activeEvents: [],
    milestones: [],
    log: []
  };

  return {
    sheet,
    hints: {
      culture: { label: "urban share", fraction: cultureFraction },
      economy: { label: "prosperity", fraction: prosperity },
      loyalty: { label: "stability", fraction: loyaltyFraction },
      stability: { label: "development", fraction: stabilityFraction }
    },
    hexes,
    settlements
  };
}
