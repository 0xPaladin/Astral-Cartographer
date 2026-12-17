// Pins the Cosmic Supers calibration on a generated sector: docs/plans/cosmic-supers.md P4.
import Alea from "alea";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { isLandable } from "@/bridge/system/system-model";
import { DEFAULT_DENSITY, getPointsNumber } from "@/data/graph-density";
import { getSettingEras, getSettingPack } from "@/data/settings";
import { GenerationPipeline } from "@/model/generation-pipeline";
import { Options } from "@/model/options/options-model";
import { AUTO_BURG_LIMIT } from "@/model/options/options-schema";
import { isCoreOrCapital, peopleOf, starClassFor } from "@/model/physical/astral-naming";
import { SolarSystem } from "@/model/system/solar-system";

const living = <T extends { i: number; removed?: boolean }>(list: T[]): T[] => list.filter(e => e.i && !e.removed);

const SEED = "Cosmic-Sector-1";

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

describe("Cosmic Supers on a generated sector", () => {
  beforeAll(async () => {
    vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {}, removeItem: () => {} });
    sectorOptions();
    Object.assign(globalThis, { grid: undefined, pack: {} });
    Math.random = Alea(SEED);
    await GenerationPipeline.run({});
    options.map.astral = true;
  }, 600000);

  it("reads the population as a mid-weight galaxy: modest hubs, no monster capitals", () => {
    const burgs = living(pack.burgs).filter(burg => (burg.state ?? 0) > 0);
    const habitable: number[] = [];
    let cores = 0;
    for (const burg of burgs) {
      const force = isCoreOrCapital(burg);
      if (force) cores += 1;
      SolarSystem.initFromSeed(`${SEED}/astral/system/${burg.i}/astral/system`, {
        primaryType: force ? undefined : starClassFor(burg).class,
        systemName: burg.name,
        forceHabitable: force
      });
      if (SolarSystem.bodies.some(body => isLandable(body) && (body.astro.HI ?? 9) <= 2)) {
        habitable.push(peopleOf(burg));
      }
    }
    const mean = (list: number[]) => list.reduce((total, value) => total + value, 0) / list.length;
    const capitals = living(pack.states)
      .map(state => pack.burgs[state.capital])
      .filter(Boolean);

    expect(cores).toBeGreaterThan(0);
    expect(habitable.length / burgs.length).toBeGreaterThan(0.5);
    expect(mean(habitable) / 1e9).toBeGreaterThan(0.4);
    expect(mean(habitable) / 1e9).toBeLessThan(2);
    expect(mean(capitals.map(burg => peopleOf(burg))) / 1e9).toBeGreaterThan(2);
    expect(mean(capitals.map(burg => peopleOf(burg))) / 1e9).toBeLessThan(20);
  });

  it("spreads cultures across the 30-100 band on the cosmic era ladder", () => {
    const cultures = living(pack.cultures);
    const levels = cultures.map(culture => culture.development ?? 0);
    expect(Math.min(...levels)).toBeGreaterThanOrEqual(30);
    expect(Math.max(...levels)).toBeLessThanOrEqual(100);
    expect(Math.max(...levels) - Math.min(...levels)).toBeGreaterThanOrEqual(15);
    const cosmicNames = [
      "Terran Drift (Human)",
      "Velor Concord (Peacekeeper)",
      "Ashari Dominion (Warrior)",
      "Vanir Aeslings (Sky-God)",
      "Free Ravager Clans (Clan)",
      "Primevane (Hidden)",
      "Morphics (Shifter)",
      "Gifted Enclaves (Gifted)",
      "Mystic Circle (Sorcerer)",
      "Synthetics (Machine)"
    ];
    for (const culture of cultures) expect(cosmicNames, culture.name).toContain(culture.name);
    expect(options.map.eras.map(era => era.name)).toContain("Atomic Age of Capes (TL3)");
  });

  it("names patterned factions in the comic register", () => {
    const factions = living(pack.factions).filter(faction => faction.type);
    expect(factions.length).toBeGreaterThan(2);

    const patterned: Record<string, RegExp> = {
      adventurer_guild: /^(The .+|.+ League|Guardians of .+)$/,
      ranger_wardens: /.+ (Corps|Peacekeepers)$/,
      mercenary_company: /.+ Bounty Guild$|^Guild of .+$/,
      heretical_cult: /^(Church of .+|Order of the .+)$/,
      holy_order: /^(Church of the .+|.+ Crusade)$/,
      shadow_syndicate: /^(The .+ Syndicate|.+ Cartel)$/,
      dread_host: /^(Horde of .+|The .+ Devourer)$/
    };
    let patternedCount = 0;
    for (const faction of factions) {
      const pattern = patterned[faction.type!];
      if (!pattern) continue;
      patternedCount += 1;
      expect(faction.name, `${faction.type} named ${faction.name}`).toMatch(pattern);
    }
    expect(patternedCount).toBeGreaterThan(0);
  });
});
