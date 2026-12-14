import { beforeAll, describe, expect, it, vi } from "vitest";
import { DEFAULT_CONFIG } from "@/data/battle-config";
import { createSupport } from "@/data/battle-options";
import type { UnitType } from "@/data/roster-content";
import { finalizeBattle, initBattleSession, stepBattleRound } from "@/model/battle/battle";
import "@/model/globals";
import "@/model/options/options-defaults";
import { Options } from "@/model/options/options-model";
import { createRng } from "@/utils/rng";
import { fnv1aHex } from "./hash";
import { OrogenGenerationPipeline } from "./orogen-pipeline";
import { runOrogenGeneration } from "./orogen-runner";
import { createDefaultOrogenSpec } from "./orogen-spec";
import { worldFingerprint } from "./system/world-recipe";

/**
 * Determinism audit: a recipe (surface, civ seed, generation options) must reproduce the same
 * world. The default run regenerates the Orogen base and the whole FMG pipeline for each sample;
 * point AUDIT_SEED at another system seed to widen the audit.
 */
const SEED = process.env.AUDIT_SEED || "determinism-audit";
const SPEC = createDefaultOrogenSpec(SEED, {
  quality: "preview",
  plates: { count: 24, continents: 3, landCoverage: 0.35 }
});
const GRAPH = { width: 960, height: 480, points: 3000 };
const CIV_SEED = "determinism-civ";

interface GenerateOptions {
  civSeed?: string;
  tweak?: (options: typeof globalThis.options) => void;
  /** the recipe's generation snapshot, applied after the ambient tweak */
  recipeGeneration?: typeof globalThis.options.generation;
  /** the recipe's map-settings snapshot, applied after the ambient tweak */
  settingsSnapshot?: Record<string, unknown>;
  edit?: () => void;
}

function resetOptions(): void {
  globalThis.options = Options.getDefaultOptions();
  options.map.seed = SPEC.seed;
  options.map.graph = { ...options.map.graph, ...GRAPH };
}

async function generate({
  civSeed = CIV_SEED,
  tweak,
  recipeGeneration,
  settingsSnapshot,
  edit
}: GenerateOptions = {}): Promise<string> {
  resetOptions();
  tweak?.(options);
  if (settingsSnapshot) Object.assign(options.map, structuredClone(settingsSnapshot));
  if (recipeGeneration) Object.assign(options.generation, structuredClone(recipeGeneration));
  (globalThis as { grid?: unknown }).grid = undefined;
  globalThis.pack = {} as never;

  const world = await runOrogenGeneration(SPEC);
  await OrogenGenerationPipeline.run({ world, ...GRAPH, civSeed });
  edit?.();
  return worldFingerprint({ world, civSeed, grid, pack });
}

/** stable per-section digests, to say which part of a rebuild drifted */
function sections(): Record<string, string> {
  const digest = (value: unknown) => fnv1aHex(JSON.stringify(value));
  return {
    grid: digest([...grid.cells.h, ...grid.cells.prec, ...grid.cells.temp]),
    cells: digest([
      [...pack.cells.biome],
      [...pack.cells.culture],
      [...pack.cells.religion],
      [...pack.cells.state],
      [...pack.cells.province],
      [...pack.cells.fl],
      [...pack.cells.s],
      [...pack.cells.r]
    ]),
    entities: digest([
      pack.burgs.map(burg => [burg.i, burg.name, burg.population, burg.state, burg.culture, burg.cell, burg.x, burg.y]),
      pack.states.map(state => [state.i, state.name, state.color, state.form]),
      pack.cultures.map(culture => [culture.i, culture.name, culture.color]),
      pack.religions.map(religion => [religion.i, religion.name, religion.color])
    ]),
    markers: digest(pack.markers.map(marker => [marker.i, marker.name, marker.type ?? "", marker.cell])),
    routes: digest(pack.routes.map(route => [route.i, route.name, route.group, route.points])),
    population: digest([...pack.cells.pop]),
    names: digest([...pack.burgs.map(burg => burg.name), ...pack.states.map(state => state.name)])
  };
}

describe("modern battle determinism", () => {
  const types = {
    rifle: {
      id: "rifle",
      name: "rifle",
      category: "ranged",
      men: 100,
      quantity: 100,
      blocks: 1,
      attack: 9,
      defense: 7,
      charge: 0,
      missile: 12,
      cost: 1,
      upkeep: 0.01,
      ground: { class: "rifleInfantry" }
    },
    tank: {
      id: "tank",
      name: "tank",
      category: "artillery",
      men: 20,
      quantity: 20,
      blocks: 1,
      attack: 22,
      defense: 18,
      charge: 0,
      missile: 16,
      cost: 1,
      upkeep: 0.01,
      ground: { class: "mainBattleTank" }
    }
  } as unknown as Record<string, UnitType>;

  const modifiers = {
    walls: 0,
    defenderEncamped: false,
    defenderAmbushed: false,
    attackerCrossedRiver: false,
    labels: []
  };

  const run = () => {
    const session = initBattleSession({
      config: DEFAULT_CONFIG,
      unitTypes: types,
      attacker: { factionId: 1, armyId: "a", units: [{ type: "rifle", count: 600, exp: 1 }] },
      defender: { factionId: 2, armyId: "b", units: [{ type: "tank", count: 120, exp: 2 }] },
      cell: 0,
      regionId: 0,
      assault: false,
      modifiers,
      era: "modern",
      support: { attackers: createSupport({ artillery: 1 }), defenders: createSupport({ antiAir: 1 }) }
    });
    const rng = createRng("modern-battle");
    while (session.status === "active" && session.round < 12) stepBattleRound(session, rng.next);
    const outcome = finalizeBattle(session, rng.next);
    return {
      status: session.status,
      history: session.history,
      attacker: outcome.attacker.units.map(unit => unit.count),
      defender: outcome.defender.units.map(unit => unit.count)
    };
  };

  it("replays the same modern ground battle from the same seed", () => {
    expect(run()).toEqual(run());
  });
});

describe("determinism audit", () => {
  beforeAll(() => {
    vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {}, removeItem: () => {} });
  });

  it("reproduces the same world twice from the same recipe", { timeout: 180000 }, async () => {
    const first = await generate();
    const firstSections = sections();
    const second = await generate();
    const secondSections = sections();

    if (first !== second) console.log("recipe drift", first, second, firstSections, secondSections);
    expect(second).toBe(first);
    expect(secondSections).toEqual(firstSections);
  });

  it("keeps the physical world when only the civ seed changes", { timeout: 180000 }, async () => {
    const base = await generate();
    const baseSections = sections();
    const other = await generate({ civSeed: "determinism-civ-2" });
    const otherSections = sections();

    // The physical world is the recipe's surface; the civ seed must not move it.
    expect(otherSections.grid).toBe(baseSections.grid);
    expect(other).not.toBe(base);
  });

  it("reproduces the same world after the same journal edit", { timeout: 180000 }, async () => {
    const edit = () => {
      globalThis.pack.biomes[1]!.name = "Determinism Jungle";
    };
    const first = await generate({ edit });
    const second = await generate({ edit });
    expect(second).toBe(first);
  });

  it("rebuilds the same world from a recipe despite a different generation panel", { timeout: 180000 }, async () => {
    const base = await generate();
    const recipeGeneration = structuredClone(options.generation);
    const changed = await generate({
      tweak: candidate => {
        candidate.generation.states.growthRate = 2;
        candidate.generation.cultures.growthRate = 2;
      },
      recipeGeneration
    });
    expect(changed).toBe(base);
  });

  it("rebuilds the same world despite different map units", { timeout: 180000 }, async () => {
    const base = await generate();
    const settingsSnapshot = { units: structuredClone(options.map.units) };
    const changed = await generate({
      tweak: candidate => {
        candidate.map.units.population.scale = 2000;
      },
      settingsSnapshot
    });
    expect(changed).toBe(base);
  });
});
