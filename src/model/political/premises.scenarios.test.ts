import { beforeAll, describe, expect, it } from "vitest";
import { PREMISE_PRESETS } from "@/data/premises";
import { isSurfaceBurg } from "@/model/political/burgs-generator";
import { States } from "@/model/political/states-generator";
import { generateMap, living } from "@/model/real-map.testing";
import { NameBases } from "@/model/society/names/name-bases";

beforeAll(async () => {
  await NameBases.loadAll();
});

const surfaceBurgsOf = (cultureId: number): number =>
  living(pack.burgs).filter(burg => burg.culture === cultureId && isSurfaceBurg(burg)).length;

/** The sector shell generates no realm burgs; the harness defaults would seat extra realm states */
function configureSector(): void {
  options.map.population.skyBurgs = false;
  options.map.population.underdarkBurgs = false;
  options.map.population.underwaterBurgs = false;
  options.map.population.titanBurgs = false;
  options.map.population.hordeBurgs = false;
}

describe("premise culture rules", () => {
  it("seats one empire per culture and keeps every empire to its own culture", { timeout: 120_000 }, async () => {
    configureSector();
    options.generation.cultures.set = "astralTrek";
    options.generation.cultures.limit = 10;
    options.generation.states.limit = 4; // fewer than the cultures: the rule seats one per culture anyway
    options.generation.premise = { oneCulturePerEmpire: true, oneEmpirePerCulture: true };
    await generateMap({ seed: "premise-empires", points: 1000 });

    const states = living(pack.states);
    const cultures = living(pack.cultures);
    for (const culture of cultures) {
      const seated = states.filter(state => state.culture === culture.i);
      expect(seated).toHaveLength(surfaceBurgsOf(culture.i) > 0 ? 1 : 0);
    }
    expect(states).toHaveLength(cultures.filter(culture => surfaceBurgsOf(culture.i) > 0).length);

    for (const cell of pack.cells.i) {
      if (pack.cells.h[cell] < 20 || !pack.cells.state[cell]) continue;
      expect(pack.cells.culture[cell]).toBe(pack.states[pack.cells.state[cell]].culture);
    }
  });

  it("keeps each empire to one culture even when a culture may seat several empires", {
    timeout: 120_000
  }, async () => {
    configureSector();
    options.generation.cultures.set = "astralTrek";
    options.generation.cultures.limit = 6;
    options.generation.states.limit = 16;
    options.generation.premise = { oneCulturePerEmpire: true };
    await generateMap({ seed: "premise-homogeneous", points: 1000 });

    const states = living(pack.states);
    expect(states.length).toBeGreaterThan(0);
    for (const state of states) {
      const cells = pack.cells.i.filter(cell => pack.cells.state[cell] === state.i && pack.cells.h[cell] >= 20);
      expect(cells.every(cell => pack.cells.culture[cell] === state.culture)).toBe(true);
    }
  });

  it("gives one empire a dominant share of the land", { timeout: 120_000 }, async () => {
    configureSector();
    options.generation.cultures.set = "astralTrek";
    options.generation.states.limit = 18;
    options.generation.premise = { dominantPower: { share: 0.35 } };
    await generateMap({ seed: "premise-dominant", points: 1000 });

    const land = pack.cells.i.filter(cell => pack.cells.h[cell] >= 20).length;
    const shares = living(pack.states).map(state => {
      const area = pack.cells.i.filter(cell => pack.cells.h[cell] >= 20 && pack.cells.state[cell] === state.i).length;
      return area / land;
    });
    const largest = Math.max(...shares);
    expect(largest).toBeGreaterThanOrEqual(0.3);
    expect(largest).toBeLessThanOrEqual(0.4);
  });

  it("puts exactly the asked share of empires at war", { timeout: 120_000 }, async () => {
    configureSector();
    options.generation.cultures.set = "astralTrek";
    options.generation.states.limit = 18;
    options.generation.premise = { atWar: { share: 2 / 3 } };
    await generateMap({ seed: "premise-war", points: 1000 });

    const states = living(pack.states);
    const openWars = (state: (typeof states)[number]) => state.campaigns?.filter(campaign => !campaign.end) ?? [];
    const belligerents = states.filter(state => openWars(state).length > 0);
    expect(belligerents).toHaveLength(Math.round((2 / 3) * states.length));

    for (const state of belligerents) {
      expect(state.diplomacy?.filter(relation => relation === "Enemy").length ?? 0).toBeGreaterThan(0);
      for (const campaign of openWars(state)) {
        expect(pack.states[campaign.attacker].diplomacy?.[campaign.defender]).toBe("Enemy");
        expect(pack.states[campaign.defender].diplomacy?.[campaign.attacker]).toBe("Enemy");
      }
    }
    for (const state of states.filter(state => !belligerents.includes(state))) {
      expect(state.diplomacy?.includes("Enemy") ?? false).toBe(false);
    }
  });

  it("starts no wars when the share is zero", { timeout: 120_000 }, async () => {
    configureSector();
    options.generation.cultures.set = "astralTrek";
    options.generation.states.limit = 12;
    options.generation.premise = { atWar: { share: 0 } };
    await generateMap({ seed: "premise-peace", points: 1000 });

    const states = living(pack.states);
    expect(states.some(state => state.campaigns?.some(campaign => !campaign.end))).toBe(false);
    expect(states.some(state => state.diplomacy?.includes("Enemy"))).toBe(false);
  });

  it("cuts an unclaimed neutral zone with border development and keeps it on recalculation", {
    timeout: 120_000
  }, async () => {
    configureSector();
    options.generation.cultures.set = "astralTrek";
    options.generation.states.limit = 18;
    options.generation.premise = {
      neutralZone: {
        between: "largest-borders",
        width: 2,
        systems: "independent",
        development: "border",
        name: "Test Zone"
      }
    };
    await generateMap({ seed: "premise-zone", points: 1000 });

    const zone = pack.zones.find(entry => entry.type === "Neutral Zone");
    expect(zone).toBeTruthy();
    expect(zone!.name).toBe("Test Zone");
    expect(zone!.cells.length).toBeGreaterThan(0);
    expect(zone!.cells.every(cell => pack.cells.state[cell] === 0)).toBe(true);

    const peopled = zone!.cells.filter(cell => pack.cells.burg[cell] || pack.cells.pop[cell]);
    expect(peopled.length).toBeGreaterThan(0);
    expect(peopled.every(cell => pack.cells.development[cell] >= 40)).toBe(true);

    States.recalculate();
    expect(zone!.cells.every(cell => pack.cells.state[cell] === 0)).toBe(true);
  });
});

describe("premise presets", () => {
  const preset = (id: string) => PREMISE_PRESETS.find(entry => entry.id === id)!;
  const landArea = (stateId: number): number =>
    pack.cells.i.filter(cell => pack.cells.h[cell] >= 20 && pack.cells.state[cell] === stateId).length;
  const openWars = (state: (typeof pack.states)[number]): number =>
    state.campaigns?.filter(campaign => !campaign.end).length ?? 0;

  it("reads the Neutral Zone preset as one empire per people, no wars and a corridor", {
    timeout: 120_000
  }, async () => {
    configureSector();
    options.generation.cultures.set = "astralTrek";
    options.generation.cultures.limit = 10;
    options.generation.states.limit = 4; // the preset seats one empire per culture regardless
    options.generation.premise = preset("neutral-zone").rules;
    await generateMap({ seed: "preset-neutral-zone", points: 1000 });

    const states = living(pack.states);
    const cultures = living(pack.cultures);
    expect(states).toHaveLength(cultures.filter(culture => surfaceBurgsOf(culture.i) > 0).length);
    for (const culture of cultures) {
      expect(states.filter(state => state.culture === culture.i)).toHaveLength(surfaceBurgsOf(culture.i) > 0 ? 1 : 0);
    }

    expect(states.every(state => openWars(state) === 0)).toBe(true);
    expect(states.every(state => !state.diplomacy?.includes("Enemy"))).toBe(true);

    const zone = pack.zones.find(entry => entry.type === "Neutral Zone");
    expect(zone).toBeTruthy();
    expect(zone!.name).toBe("Neutral Zone");
    expect(zone!.cells.every(cell => pack.cells.state[cell] === 0)).toBe(true);

    // largest-borders: the largest empire is one of the sides the band separates
    const largest = [...states].sort((a, b) => landArea(b.i) - landArea(a.i) || a.i - b.i)[0]!;
    const borders = new Set<number>();
    for (const cell of zone!.cells) {
      for (const neighbour of pack.cells.c[cell]) {
        if (pack.cells.state[neighbour] === 0) continue;
        borders.add(pack.cells.culture[neighbour]);
      }
    }
    expect(borders.has(largest.culture)).toBe(true);

    const peopled = zone!.cells.filter(cell => pack.cells.burg[cell] || pack.cells.pop[cell]);
    expect(peopled.every(cell => pack.cells.development[cell] >= 40)).toBe(true);
  });

  it("reads the Besieged Sector preset as a dominant block and two thirds of empires at war", {
    timeout: 120_000
  }, async () => {
    configureSector();
    options.generation.cultures.set = "astralTrek";
    options.generation.cultures.limit = 10;
    options.generation.states.limit = 4;
    options.generation.premise = preset("besieged").rules;
    await generateMap({ seed: "premise-dominant", points: 1000 });

    const states = living(pack.states);
    const cultures = living(pack.cultures);
    expect(states).toHaveLength(cultures.filter(culture => surfaceBurgsOf(culture.i) > 0).length);
    for (const culture of cultures) {
      expect(states.filter(state => state.culture === culture.i)).toHaveLength(surfaceBurgsOf(culture.i) > 0 ? 1 : 0);
    }

    const ranked = [...states].sort((a, b) => landArea(b.i) - landArea(a.i) || a.i - b.i);
    const land = pack.cells.i.filter(cell => pack.cells.h[cell] >= 20).length;
    expect(landArea(ranked[0]!.i) / land).toBeGreaterThan(landArea(ranked.at(-1)!.i) / land);
    expect(landArea(ranked[0]!.i) / land).toBeGreaterThanOrEqual(0.3);

    const belligerents = states.filter(state => openWars(state) > 0);
    expect(belligerents).toHaveLength(Math.round(0.67 * states.length));
    for (const state of belligerents) {
      expect(state.diplomacy?.includes("Enemy")).toBe(true);
    }
    for (const state of states.filter(state => !belligerents.includes(state))) {
      expect(openWars(state)).toBe(0);
      expect(state.diplomacy?.includes("Enemy") ?? false).toBe(false);
    }
  });
});
