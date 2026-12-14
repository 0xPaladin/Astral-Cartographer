import { DEAL_KINDS } from "@/model/economy/deals";
import { DEMAND_PRIORITY, getDemandTargets } from "@/model/economy/demand";
import { effectiveEconomyMode } from "@/model/economy/economy-mode";
import { Trade } from "@/model/economy/trade";
import { resolveSystemSocietyMeta } from "@/model/physical/astral-naming";
import type { Burg } from "@/model/political/burgs-generator";
import { Development } from "@/model/society/development-generator";
import { worldTagsFor } from "@/model/story/world-tags";
import type { DealKind, Good, Market, Transaction } from "@/types/economy";
import { rn } from "@/utils/number-utils";

const FOOD_CRISIS_TAGS = new Set([
  "tomb-world",
  "radioactive-world",
  "terraform-failure",
  "hostile-biosphere",
  "doomed-world",
  "urbanized-surface",
  "bubble-cities",
  "quarantined-world",
  "refugees"
]);

const INDUSTRY_CRISIS_TAGS = new Set([
  "battleground",
  "civil-war",
  "feral-world",
  "societal-despair",
  "quarantined-world",
  "doomed-world"
]);

const CRISIS_FOOD_FACTOR = 0.35;
const CRISIS_INDUSTRY_FACTOR = 0.45;
const MIN_AUTARKY_FACTOR = 0.2;
const FEEDSTOCK_PER_WORKER = 2.5;

export interface SectorAutarkyDay {
  burg: Burg;
  market: Market;
  workers: number;
  inventory: number[];
  domesticReserve: number[];
  produced: number[];
  covered: number[];
  consumed: number[];
  log?: { push(entry: { goodId: number; market: number; kind: DealKind } & Transaction): number };
}

export interface SectorDemandCandidate {
  good: Good;
  goodId: number;
  coverageWeight: number;
}

/** Food and industrial self-sufficiency ratios (`0.2..1`), lowered by crises, pillage, or remnant collapse. */
export function sectorAutarkyFactors(burg: Burg): { food: number; industry: number } {
  const tags = worldTagsFor(burg.i)?.ids ?? [];
  const pillaged = Boolean(pack.history?.living?.cells?.[burg.cell]?.pillaged);
  const regime = resolveSystemSocietyMeta(burg.i)?.regime;

  let food = 1;
  if (tags.some(id => FOOD_CRISIS_TAGS.has(id))) food *= CRISIS_FOOD_FACTOR;
  if (pillaged) food *= CRISIS_FOOD_FACTOR;

  let industry = 1;
  if (tags.some(id => INDUSTRY_CRISIS_TAGS.has(id)) || regime === "shattered") industry *= CRISIS_INDUSTRY_FACTOR;
  if (pillaged) industry *= CRISIS_INDUSTRY_FACTOR;

  return {
    food: food < 1 ? Math.max(MIN_AUTARKY_FACTOR, food) : 1,
    industry: industry < 1 ? Math.max(MIN_AUTARKY_FACTOR, industry) : 1
  };
}

/** Strip `"domestic"` goods from decorative Voronoi rural output so space cells don't pool staples at hubs. */
export function stripDomesticRural(rural: Record<number, number>[]): void {
  const domesticIds = new Set(options.map.goods.filter(g => g.tags?.includes("domestic")).map(g => g.i));
  if (!domesticIds.size) return;
  for (const produced of rural) {
    for (const id of domesticIds) delete produced[id];
  }
}

/** Cover baseline local survival demand and seed non-sellable domestic feedstock per system. */
export function applySectorAutarky(
  days: readonly SectorAutarkyDay[],
  demandGoodsByCategory: readonly (readonly SectorDemandCandidate[])[],
  demandCoverageByGood: readonly (readonly number[])[],
  consumerOnlyFor: (burg: Burg) => boolean
): void {
  const domesticGoods = options.map.goods.filter(g => g.tags?.includes("domestic"));
  if (!domesticGoods.length) return;

  const recipeInputs = new Set<number>();
  for (const good of options.map.goods) {
    for (const recipe of good.recipes ?? []) {
      for (const id of Object.keys(recipe)) recipeInputs.add(+id);
    }
  }

  for (const day of days) {
    const { burg } = day;
    if (consumerOnlyFor(burg)) continue;
    const dev = Development.ofCell(burg.cell);
    const factors = sectorAutarkyFactors(burg);
    const demandTargets = getDemandTargets(burg.population || 0);
    const state = pack.states?.[burg.state ?? 0];
    const nonMarket = Boolean(state?.i && effectiveEconomyMode(state) !== "market");

    for (let cat = 0; cat < DEMAND_PRIORITY.length; cat++) {
      const category = DEMAND_PRIORITY[cat];
      if (category === "luxury") continue;
      const factor = category === "food" ? factors.food : factors.industry;
      const targetNeeded = demandTargets[cat] * factor;
      let shortage = Math.max(0, targetNeeded - day.covered[cat]);
      if (shortage <= 0.001) continue;

      for (const candidate of demandGoodsByCategory[cat]) {
        if (!candidate.good.tags?.includes("domestic")) continue;
        if (dev < (candidate.good.development ?? 0)) continue;

        const units = rn(shortage / candidate.coverageWeight, 2);
        if (units < 0.01) continue;

        if (nonMarket) {
          // Command and post-scarcity polities allocate from production; seed the goods, do not consume them here.
          day.produced[candidate.goodId] = (day.produced[candidate.goodId] || 0) + units;
          shortage = Math.max(0, shortage - units * candidate.coverageWeight);
          if (shortage <= 0.001) break;
          continue;
        }

        const price = candidate.good.value;
        Trade.recordDeal(burg.i!, day.market.i, candidate.goodId, DEAL_KINDS.kept, { units, price, tax: 0 });
        day.consumed[candidate.goodId] = (day.consumed[candidate.goodId] || 0) + units;
        day.produced[candidate.goodId] = (day.produced[candidate.goodId] || 0) + units;
        const coverage = demandCoverageByGood[candidate.goodId];
        for (let i = 0; i < DEMAND_PRIORITY.length; i++) day.covered[i] += units * (coverage[i] || 0);
        day.log?.push({
          goodId: candidate.goodId,
          market: day.market.i,
          kind: DEAL_KINDS.kept,
          units,
          price,
          tax: 0,
          tariff: 0,
          carriage: 0
        });

        shortage = Math.max(0, targetNeeded - day.covered[cat]);
        if (shortage <= 0.001) break;
      }
    }

    // Seed capped domestic feedstock for local factories; kept out of sellInventoryToMarket
    for (const good of domesticGoods) {
      if (!recipeInputs.has(good.i) || dev < (good.development ?? 0)) continue;
      const factor = good.tags?.includes("agricultural") ? factors.food : factors.industry;
      const reserve = rn(day.workers * FEEDSTOCK_PER_WORKER * factor, 2);
      if (reserve < 0.01) continue;
      day.inventory[good.i] = (day.inventory[good.i] || 0) + reserve;
      day.domesticReserve[good.i] = (day.domesticReserve[good.i] || 0) + reserve;
    }
  }
}
