// Pins the fleet support calibration on a generated sector: docs/plans/astral-fleet-support.md §2, §5.
import Alea from "alea";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { isLandable } from "@/bridge/system/system-model";
import { DEFAULT_DENSITY, getPointsNumber } from "@/data/graph-density";
import { getSettingEras, getSettingPack } from "@/data/settings";
import { effectiveEconomyMode } from "@/model/economy/economy-mode";
import { Goods } from "@/model/economy/goods-generator";
import { PolityEconomy } from "@/model/economy/polity-economy";
import { Production } from "@/model/economy/production-generator";
import { GenerationPipeline } from "@/model/generation-pipeline";
import { Options } from "@/model/options/options-model";
import { AUTO_BURG_LIMIT } from "@/model/options/options-schema";
import { isCoreOrCapital, peopleOf, starClassFor } from "@/model/physical/astral-naming";
import { establishmentOf, fleetHulls, footingOf, rootBillions } from "@/model/political/fleet-support";
import { Military } from "@/model/political/military-generator";
import { getAstralMilitaryUnits } from "@/model/political/military-units";
import { SolarSystem } from "@/model/system/solar-system";

const living = <T extends { i: number; removed?: boolean }>(list: T[]): T[] => list.filter(e => e.i && !e.removed);

function sectorOptions(): void {
  globalThis.options = Options.getDefaultOptions();
  options.map.seed = "Sector-1";
  const g = options.generation;
  g.template = "oldWorld";
  g.geography = { mapSize: 33, latitude: 50, longitude: 50 };
  g.cultures.limit = 12;
  g.cultures.set = getSettingPack("astralTrek").cultureSet ?? "astralTrek";
  g.cultures.sizeVariety = 4;
  g.setting = "astralTrek";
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
  options.map.eras = getSettingEras("astralTrek");
}

describe("fleet support on a generated sector", () => {
  beforeAll(async () => {
    vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {}, removeItem: () => {} });
    sectorOptions();
    Object.assign(globalThis, { grid: undefined, pack: {} });
    Math.random = Alea("Sector-1");
    await GenerationPipeline.run({});
    options.map.astral = true;
    options.map.military.units = getAstralMilitaryUnits();
    Goods.switchToAstralGoods();
    Goods.generate();
    Production.regenerate();
    Goods.sync();
    Military.generate();
  }, 600000);

  it("puts an average habitable system near a billion and a capital near ten in Astral Trek", () => {
    const burgs = living(pack.burgs).filter(burg => (burg.state ?? 0) > 0);
    const habitable: number[] = [];
    for (const burg of burgs) {
      const force = isCoreOrCapital(burg);
      SolarSystem.initFromSeed(`Sector-1/astral/system/${burg.i}/astral/system`, {
        primaryType: force ? undefined : starClassFor(burg).class,
        systemName: burg.name,
        forceHabitable: force
      });
      if (SolarSystem.bodies.some(body => isLandable(body) && (body.astro.HI ?? 9) <= 2))
        habitable.push(peopleOf(burg));
    }
    const mean = (list: number[]) => list.reduce((total, value) => total + value, 0) / list.length;
    const capitals = living(pack.states)
      .map(state => pack.burgs[state.capital])
      .filter(Boolean);

    expect(habitable.length / burgs.length).toBeGreaterThan(0.6);
    expect(mean(habitable) / 1e9).toBeGreaterThan(0.7);
    expect(mean(habitable) / 1e9).toBeLessThan(1.3);
    expect(mean(capitals.map(burg => peopleOf(burg))) / 1e9).toBeGreaterThan(6);
    expect(mean(capitals.map(burg => peopleOf(burg))) / 1e9).toBeLessThan(18);
  });

  it("keeps the alert distribution in the range the standard wartime alert was set for", () => {
    const alerts = living(pack.states).map(state => state.alert ?? 1);
    const sorted = [...alerts].sort((a, b) => a - b);
    const median = sorted[Math.floor(sorted.length / 2)];
    expect(Math.min(...alerts)).toBeGreaterThanOrEqual(1);
    expect(Math.max(...alerts)).toBeLessThanOrEqual(20);
    expect(median).toBeGreaterThanOrEqual(2);
    expect(median).toBeLessThanOrEqual(8);
  });

  it("drafts a hundred-system polity 4,000–6,000 standard hulls at alert 4, funded and without sub-formations", () => {
    const states = living(pack.states).filter(state => {
      const burgs = living(pack.burgs).filter(burg => burg.state === state.i);
      return burgs.length >= 85 && burgs.length <= 110;
    });
    expect(states.length).toBeGreaterThan(0);
    const types = Military.getUnitTypes();
    for (const state of states) {
      const forces = PolityEconomy.ofState(state)!.forces;
      expect(forces.establishment).toBeGreaterThanOrEqual(4000);
      expect(forces.establishment).toBeLessThanOrEqual(6000);

      state.alert = 4; // the standard wartime footing
      Military.regenerate([state.i]);
      const { hulls } = fleetHulls(state.military ?? [], types);
      const ledger = PolityEconomy.ofState(state)!;
      expect(ledger.forces.fielded).toBeLessThanOrEqual(ledger.forces.establishment);
      expect(hulls).toBeCloseTo(ledger.forces.fielded, 0); // the draft carries the whole fielded hulls
      expect(Military.getUpkeep(state.i)).toBe(1); // fully funded
      for (const formation of state.formations ?? []) {
        expect(formation.childIds).toEqual([]);
        expect(["fleet", "army"]).toContain(formation.echelon);
      }
      for (const regiment of state.military ?? []) {
        if (!regiment.n) continue;
        expect((regiment.units ?? []).length).toBeGreaterThan(0);
      }
    }
  });

  it("sets every capacity polity's footing and establishment from its alert and its people", () => {
    const types = Military.getUnitTypes();
    for (const state of living(pack.states)) {
      if (effectiveEconomyMode(state) === "market") continue;
      const forces = PolityEconomy.ofState(state)!.forces;
      expect(forces.footing).toBeCloseTo(footingOf(state.alert), 6);
      expect(forces.fielded).toBeLessThanOrEqual(forces.affordable + 1e-6);
      // below the establishment capacity binds before the footing; above it the footing caps the fleet
      const bound = Math.max(forces.establishment * forces.footing, Math.min(forces.affordable, forces.establishment));
      expect(forces.fielded).toBeLessThanOrEqual(bound + 1e-6);
      const people = living(pack.burgs)
        .filter(burg => burg.state === state.i)
        .map(burg => peopleOf(burg));
      expect(forces.establishment).toBeCloseTo(establishmentOf(rootBillions(people)), 3);
      const { hulls } = fleetHulls(state.military ?? [], types);
      const draftedBound = Math.max(
        forces.establishment * forces.footing,
        Math.min(forces.affordable, forces.establishment)
      );
      expect(hulls).toBeLessThanOrEqual(draftedBound + 1);
    }
  });
});
