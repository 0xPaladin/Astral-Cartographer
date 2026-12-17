// Pins the cosmic-supers hero-team calibration on a generated sector: docs/plans/cosmic-supers-teams.md P6-C.
import Alea from "alea";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { championUnitTypeId, championUnitTypes, POWER_TIERS, tierPower } from "@/data/character-powers";
import { DEFAULT_DENSITY, getPointsNumber } from "@/data/graph-density";
import type { UnitType } from "@/data/roster-content";
import { getSettingEras, getSettingPack } from "@/data/settings";
import { effectivePower } from "@/model/battle/battle";
import { Goods } from "@/model/economy/goods-generator";
import { Production } from "@/model/economy/production-generator";
import { GenerationPipeline } from "@/model/generation-pipeline";
import { Options } from "@/model/options/options-model";
import { AUTO_BURG_LIMIT } from "@/model/options/options-schema";
import { toBattleUnitsMen } from "@/model/physical/living-armies";
import { formationComponentIds } from "@/model/political/astral-forces";
import { Military } from "@/model/political/military-generator";
import { getAstralMilitaryUnits } from "@/model/political/military-units";

const living = <T extends { i: number; removed?: boolean }>(list: T[]): T[] => list.filter(e => e.i && !e.removed);
const SEED = "Cosmic-Teams-1";

function sectorOptions(): void {
  globalThis.options = Options.getDefaultOptions();
  options.map.seed = SEED;
  const g = options.generation;
  g.template = "oldWorld";
  g.geography = { mapSize: 33, latitude: 50, longitude: 50 };
  g.cultures.limit = 12;
  g.cultures.set = getSettingPack("cosmicSupers").cultureSet ?? "cosmicSupers";
  g.cultures.sizeVariety = 4;
  g.setting = "cosmicSupers";
  g.states.limit = 20;
  g.states.freeBurgs = 0;
  g.states.sizeVariety = 4;
  g.provinces.ratio = 20;
  g.religions.limit = 7;
  g.burgs.limit = AUTO_BURG_LIMIT;
  g.graph.width = 1280;
  g.graph.height = 800;
  g.graph.density = DEFAULT_DENSITY;
  options.map.extents = "tropical";
  options.map.units.distance.scale = 3;
  options.map.climate.precipitation = 100;
  options.map.graph.width = 1280;
  options.map.graph.height = 800;
  options.map.graph.points = getPointsNumber(DEFAULT_DENSITY);
  options.map.population = {
    skyBurgs: false,
    underdarkBurgs: false,
    underwaterBurgs: false,
    titanBurgs: false,
    hordeBurgs: false,
    wanderers: 2
  };
  options.map.eras = getSettingEras("cosmicSupers");
}

function unitTypes(): Record<string, UnitType> {
  const types = { ...Military.getUnitTypes() };
  for (const [id, type] of Object.entries(championUnitTypes())) types[id] = type;
  return types;
}

function groundPower(blocks: { type: string; hp: number; exp: number }[], types: Record<string, UnitType>): number {
  const units = toBattleUnitsMen(blocks, types);
  return effectivePower(units, units, 1, types, "balanced", "balanced", "ground", null, "medieval");
}

function championPower(tier: number, types: Record<string, UnitType>): number {
  return groundPower([{ type: championUnitTypeId(tier), hp: 1, exp: 0 }], types);
}

describe("Cosmic Supers hero teams on a generated sector", () => {
  beforeAll(async () => {
    vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {}, removeItem: () => {} });
    sectorOptions();
    Object.assign(globalThis, { grid: undefined, pack: {} });
    Math.random = Alea(SEED);
    await GenerationPipeline.run({});
    options.map.astral = true;
    options.map.military.units = getAstralMilitaryUnits();
    Goods.switchToAstralGoods();
    Goods.generate();
    Production.regenerate();
    Goods.sync();
    Military.generate();
  }, 600000);

  it("scales champion block engine power with tier power at the measured ratio", () => {
    const types = unitTypes();
    const powers = POWER_TIERS.map(tier => championPower(tier.level, types));
    for (let tier = 1; tier < powers.length; tier++) {
      expect(powers[tier], `tier ${tier}`).toBeGreaterThan(powers[tier - 1]);
    }
    // Tier 0 is less than a line company (a generic ground block is about 10 engine power).
    expect(powers[0]).toBeLessThan(10);
    // Tiers 1-6 carry the P5 tier-power ladder at the sector's engine-per-power ratio (~0.39).
    for (let tier = 1; tier <= 6; tier++) {
      const ratio = powers[tier] / tierPower(tier, "cosmicSupers");
      expect(ratio, `tier ${tier} ratio`).toBeGreaterThan(0.36);
      expect(ratio, `tier ${tier} ratio`).toBeLessThan(0.42);
    }
  });

  it("reads the ladder against the sector's measured armies and fleets", () => {
    const types = unitTypes();
    const armies: number[] = [];
    const fleets: number[] = [];
    for (const state of living(pack.states)) {
      const formations = state.formations ?? [];
      const military = state.military ?? [];
      for (const formation of formations.filter(candidate => candidate.parent === undefined)) {
        const components = formationComponentIds(formation, formations)
          .map(id => military.find(regiment => regiment.i === id))
          .filter((regiment): regiment is NonNullable<typeof regiment> =>
            Boolean(regiment && regiment.a > 0 && (regiment.units?.length ?? 0) > 0)
          );
        let power = 0;
        for (const regiment of components) {
          const space = regiment.n === 1;
          const units = toBattleUnitsMen(regiment.units ?? [], types);
          power += effectivePower(
            units,
            units,
            1,
            types,
            "balanced",
            "balanced",
            space ? "space" : "ground",
            space ? "line" : null,
            "medieval"
          );
        }
        (formation.echelon === "fleet" ? fleets : armies).push(power);
      }
    }
    armies.sort((a, b) => a - b);
    fleets.sort((a, b) => a - b);
    const quantile = (list: number[], q: number) => list[Math.min(list.length - 1, Math.floor(list.length * q))];
    const armyMedian = quantile(armies, 0.5);
    const armyMax = armies[armies.length - 1];
    const fleetMin = fleets[0];
    const fleetMedian = quantile(fleets, 0.5);
    const fleetP90 = quantile(fleets, 0.9);

    // The calibrating sector: ground armies in the hundreds, fleets in the tens of thousands.
    expect(armyMedian).toBeGreaterThan(200);
    expect(armyMedian).toBeLessThan(500);
    expect(fleetMedian).toBeGreaterThan(15_000);
    expect(fleetMedian).toBeLessThan(60_000);

    const tier = (level: number) => championPower(level, types);
    // Tier 2 is a fraction of a median army; tier 3 is about a strike group — a couple of armies.
    expect(tier(2)).toBeGreaterThan(armyMedian * 0.2);
    expect(tier(2)).toBeLessThan(armyMedian * 0.5);
    expect(tier(3)).toBeGreaterThan(armyMedian * 1.2);
    expect(tier(3)).toBeLessThan(armyMedian * 2.5);
    expect(tier(3)).toBeLessThan(armyMax);
    expect(tier(4)).toBeGreaterThan(armyMax * 0.5);
    // Tier 5 is on the order of a median fleet; tier 6 stands above almost any single fleet.
    expect(tier(5)).toBeGreaterThan(fleetMedian * 0.5);
    expect(tier(5)).toBeLessThan(fleetP90);
    expect(tier(6)).toBeGreaterThan(fleetP90);
    expect(tier(6)).toBeLessThan(fleetMedian * 10);

    // A strike team — a tier-3 leader with three tier-1 escorts — outpowers a median army
    // but not the smallest fleet.
    const team = tier(3) + 3 * tier(1);
    expect(team).toBeGreaterThan(armyMedian * 1.5);
    expect(team).toBeLessThan(fleetMin);
  });
});
