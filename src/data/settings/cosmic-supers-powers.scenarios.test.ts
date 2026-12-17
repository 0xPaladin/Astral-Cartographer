// Pins the Cosmic Supers power-tier calibration on a generated sector: docs/plans/cosmic-supers-powers.md P5-C.
import Alea from "alea";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { rollPowerTier, rollRelicGrantTier, tierPower } from "@/data/character-powers";
import { DEFAULT_DENSITY, getPointsNumber } from "@/data/graph-density";
import { getSettingEras, getSettingPack } from "@/data/settings";
import { Goods } from "@/model/economy/goods-generator";
import { Production } from "@/model/economy/production-generator";
import { GenerationPipeline } from "@/model/generation-pipeline";
import { Options } from "@/model/options/options-model";
import { AUTO_BURG_LIMIT } from "@/model/options/options-schema";
import type { Formation } from "@/model/political/astral-forces";
import { sideBattleMultiplier, sideCharacterPower } from "@/model/political/battle-power";
import { Military, type Regiment } from "@/model/political/military-generator";
import { getAstralMilitaryUnits } from "@/model/political/military-units";
import { Characters } from "@/model/society/characters";

const living = <T extends { i: number; removed?: boolean }>(list: T[]): T[] => list.filter(e => e.i && !e.removed);
const SEED = "Cosmic-Powers-1";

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

describe("Cosmic Supers power tiers on a generated sector", () => {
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

  it("rolls tiers only into exceptional figures and keeps the top of the ladder rare", () => {
    const figures = living(Characters.all());
    const rolled = figures.filter(figure => figure.powerTier !== undefined);
    // On a raw sector the elected masterminds are the rolled population (heroes and
    // formation characters roll when the user creates them).
    expect(rolled.length).toBeGreaterThan(0);
    expect(rolled.length).toBeLessThan(figures.length / 4);
    const lowTier = rolled.filter(figure => (figure.powerTier ?? 0) <= 2).length;
    expect(lowTier).toBeGreaterThanOrEqual(Math.ceil(rolled.length * 0.6));
    const cosmic = figures.filter(figure => (figure.powerTier ?? 0) >= 5);
    expect(cosmic.length).toBeLessThanOrEqual(1);
  });

  it("keeps mastermind villains one band above their seeded roll", () => {
    const schemes = pack.history.schemes ?? [];
    expect(schemes.length).toBeGreaterThan(0);
    for (const scheme of schemes) {
      const villain = Characters.get(scheme.villainFigure)!;
      expect(villain.powerTier).toBeGreaterThanOrEqual(1);
      expect(villain.powerTier).toBeLessThanOrEqual(6);
      const seedKey = villain.seedKey ?? `character:${villain.i}`;
      const base = rollPowerTier(seedKey, "cosmicSupers")!;
      expect(villain.powerTier).toBe(Math.min(base + 1, 6));
    }
  });

  it("swings a formation battle by the documented multiplier when a cosmic champion is attached", () => {
    const state = living(pack.states).find(candidate => (candidate.military ?? []).some(r => r.a > 0));
    expect(state).toBeDefined();
    const sample = (state!.military ?? []).find(r => r.a > 0)!;
    const plain: Regiment = { ...sample, formationId: undefined, crew: [], formationReadiness: 1 };
    const base = sideBattleMultiplier([plain]);

    const cosmicFormation: Formation = {
      i: 987_654,
      state: state!.i,
      theater: 0,
      echelon: "fleet",
      role: "frontier",
      name: "Cosmic Test",
      icon: "x",
      homeSystem: 1,
      stationSystem: 1,
      regimentIds: [],
      childIds: [],
      readiness: 1,
      characterIds: []
    };
    state!.formations ??= [];
    state!.formations.push(cosmicFormation);

    const champion = Characters.add({
      name: "Calibration Champion",
      culture: 1,
      birth: 900,
      roles: [],
      powerTier: 5
    });
    cosmicFormation.characterIds = [champion.i];
    const withChampion = sideBattleMultiplier([{ ...plain, formationId: cosmicFormation.i }]);
    const expected = base * Math.min(1 + tierPower(5, "cosmicSupers") / sample.a, 3);
    expect(withChampion).toBeCloseTo(expected, 6);
    expect(withChampion).toBeGreaterThanOrEqual(base * 1.5);

    const breakdown = sideCharacterPower([{ ...plain, formationId: cosmicFormation.i }]);
    expect(breakdown.entries[0]).toMatchObject({ figureId: champion.i, tier: 5, label: "Cosmic" });

    cosmicFormation.characterIds = [];
    const baseline = sideBattleMultiplier([{ ...plain, formationId: cosmicFormation.i }]);
    expect(baseline).toBeCloseTo(base, 10);
    state!.formations = state!.formations.filter(formation => formation.i !== cosmicFormation.i);
  });

  it("rolls tier-granting relics and turns a held relic into battle power", () => {
    const relics = pack.history.relics ?? [];
    expect(relics.length).toBeGreaterThan(1);
    for (const relic of relics) expect(relic.grantsTier).toBe(rollRelicGrantTier(`relic:${relic.i}`));
    const granting = relics.find(relic => (relic.grantsTier ?? 0) > 0);
    expect(granting).toBeDefined();

    const state = living(pack.states).find(candidate => (candidate.military ?? []).some(r => r.a > 0))!;
    const sample = (state.military ?? []).find(r => r.a > 0)!;
    const plain: Regiment = { ...sample, formationId: undefined, crew: [], formationReadiness: 1 };
    const base = sideBattleMultiplier([plain]);

    const bearerFormation: Formation = {
      i: 987_655,
      state: state.i,
      theater: 0,
      echelon: "fleet",
      role: "frontier",
      name: "Relic Test",
      icon: "x",
      homeSystem: 1,
      stationSystem: 1,
      regimentIds: [],
      childIds: [],
      readiness: 1,
      characterIds: []
    };
    state.formations ??= [];
    state.formations.push(bearerFormation);
    const bearer = Characters.add({ name: "Relic Bearer", culture: 1, birth: 900, roles: [], powerTier: 0 });
    bearerFormation.characterIds = [bearer.i];
    expect(sideBattleMultiplier([{ ...plain, formationId: bearerFormation.i }])).toBeCloseTo(base, 10);

    granting!.holder = { kind: "figure", id: bearer.i };
    const swung = sideBattleMultiplier([{ ...plain, formationId: bearerFormation.i }]);
    const expected = base * Math.min(1 + tierPower(granting!.grantsTier!, "cosmicSupers") / sample.a, 3);
    expect(swung).toBeCloseTo(expected, 6);
    expect(swung).toBeGreaterThan(base);
    const breakdown = sideCharacterPower([{ ...plain, formationId: bearerFormation.i }]);
    expect(breakdown.entries[0]).toMatchObject({
      figureId: bearer.i,
      tier: granting!.grantsTier,
      fromRelic: true
    });

    granting!.holder = undefined;
    expect(sideBattleMultiplier([{ ...plain, formationId: bearerFormation.i }])).toBeCloseTo(base, 10);
    state.formations = state.formations.filter(formation => formation.i !== bearerFormation.i);
  });
});
