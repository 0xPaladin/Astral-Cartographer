import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PREMISE_PRESETS } from "@/data/premises";
import { Options } from "@/model/options/options-model";
import { isSurfaceBurg } from "@/model/political/burgs-generator";
import { States } from "@/model/political/states-generator";
import { generateMap, living } from "@/model/real-map.testing";
import { NameBases } from "@/model/society/names/name-bases";

beforeAll(async () => {
  await NameBases.loadAll();
});

beforeEach(() => {
  globalThis.options = Options.getDefaultOptions();
});

const SETS = ["astralTrek", "verse", "grimdark", "cosmicSupers"] as const;
const SHAPES = ["lowIsland", "pangea", "isthmus", "oldWorld", "fractious", "verdant", "galaxy"] as const;

function configureSector(set: string, currents: boolean, cultures = 8, states = 12): void {
  globalThis.options = Options.getDefaultOptions();
  options.generation.cultures.set = set;
  options.generation.cultures.limit = cultures;
  options.generation.states.limit = states;
  options.generation.states.growthRate = 1;
  options.generation.religions.limit = 0;
  options.generation.burgs.limit = 120;
  options.map.population.skyBurgs = false;
  options.map.population.underdarkBurgs = false;
  options.map.population.underwaterBurgs = false;
  options.map.population.titanBurgs = false;
  options.map.population.hordeBurgs = false;
  options.map.politicalModel = "sector";
  options.map.sectorCurrents = currents;
}

describe("sector calibration", () => {
  it("keeps sector counts, culture coverage, sizes and expansionism ordering across sets and shapes", async () => {
    const highExpansionismShares: number[] = [];
    const lowExpansionismShares: number[] = [];

    for (const set of SETS) {
      for (const shape of SHAPES) {
        configureSector(set, false);
        await generateMap({ seed: `cal-${set}-${shape}`, template: shape, points: 700 });

        const land = pack.cells.i.filter(cell => pack.cells.h[cell] >= 20);
        const states = living(pack.states);

        expect(living(pack.cultures)).toHaveLength(8);
        expect(states).toHaveLength(12);
        expect(states.every(state => (state.cells ?? 0) > 0)).toBe(true);

        const claimed = land.filter(cell => pack.cells.state[cell]).length;
        expect(claimed / land.length).toBeGreaterThan(0.9);
        const largestShare = Math.max(...states.map(state => (state.cells ?? 0) / land.length));
        expect(largestShare).toBeLessThan(0.85);

        for (const cell of land) {
          if (pack.cells.pop[cell] > 0) expect(pack.cells.culture[cell]).toBeGreaterThan(0);
        }
        for (const cell of pack.cells.i) if (pack.cells.h[cell] < 20) expect(pack.cells.culture[cell]).toBe(0);

        const cultureCenters = living(pack.cultures).map(culture => culture.center);
        expect(new Set(cultureCenters).size).toBe(8);
        expect(cultureCenters.every(center => pack.cells.h[center!] >= 20)).toBe(true);

        const ordered = [...states].sort((a, b) => a.expansionism - b.expansionism || a.i - b.i);
        const middle = Math.floor(ordered.length / 2);
        for (const state of ordered.slice(0, middle)) lowExpansionismShares.push((state.cells ?? 0) / land.length);
        for (const state of ordered.slice(middle)) highExpansionismShares.push((state.cells ?? 0) / land.length);
      }
    }

    const mean = (values: number[]) => values.reduce((total, value) => total + value, 0) / values.length;
    expect(mean(highExpansionismShares)).toBeGreaterThan(mean(lowExpansionismShares));
  });

  it("compares currents off and on without changing sector counts", async () => {
    for (const set of SETS) {
      configureSector(set, false);
      await generateMap({ seed: `cal-${set}-lowIsland`, template: "lowIsland", points: 700 });
      const offStates = Array.from(pack.cells.state);
      const offCultures = Array.from(pack.cells.culture);
      const offCounts = [living(pack.cultures).length, living(pack.states).length];
      const rivers = pack.cells.i.filter(cell => pack.cells.r?.[cell]);

      configureSector(set, true);
      await generateMap({ seed: `cal-${set}-lowIsland`, template: "lowIsland", points: 700 });
      const onStates = Array.from(pack.cells.state);
      const onCultures = Array.from(pack.cells.culture);
      const onCounts = [living(pack.cultures).length, living(pack.states).length];

      expect(rivers.length).toBeGreaterThan(0);
      expect(onCounts).toEqual(offCounts);
      expect(onStates).not.toEqual(offStates);
      expect(onCultures).not.toEqual(offCultures);
      for (const cell of pack.cells.i) {
        if (pack.cells.h[cell] < 20) expect(pack.cells.state[cell]).toBe(0);
      }
    }
  });

  it("composes the premise presets with the sector model", { timeout: 120_000 }, async () => {
    const preset = (id: string) => PREMISE_PRESETS.find(entry => entry.id === id)!;
    const surfaceBurgsOf = (cultureId: number) =>
      living(pack.burgs).filter(burg => burg.culture === cultureId && isSurfaceBurg(burg)).length;
    const landArea = (stateId: number) =>
      pack.cells.i.filter(cell => pack.cells.h[cell] >= 20 && pack.cells.state[cell] === stateId).length;

    configureSector("astralTrek", false, 10, 4);
    options.generation.premise = preset("neutral-zone").rules;
    await generateMap({ seed: "cal-premise-neutral-zone", template: "oldWorld", points: 1000 });

    const neutralStates = living(pack.states);
    const neutralCultures = living(pack.cultures);
    for (const culture of neutralCultures) {
      expect(neutralStates.filter(state => state.culture === culture.i)).toHaveLength(
        surfaceBurgsOf(culture.i) > 0 ? 1 : 0
      );
    }
    expect(neutralStates.every(state => !state.campaigns?.some(campaign => !campaign.end))).toBe(true);
    expect(neutralStates.every(state => !state.diplomacy?.includes("Enemy"))).toBe(true);
    const zone = pack.zones.find(entry => entry.type === "Neutral Zone");
    expect(zone).toBeTruthy();
    expect(zone!.cells.every(cell => pack.cells.state[cell] === 0)).toBe(true);
    States.recalculate();
    expect(zone!.cells.every(cell => pack.cells.state[cell] === 0)).toBe(true);

    configureSector("astralTrek", false, 10, 4);
    options.generation.premise = preset("besieged").rules;
    await generateMap({ seed: "cal-premise-besieged", template: "oldWorld", points: 1000 });

    const besiegedStates = living(pack.states);
    const besiegedCultures = living(pack.cultures);
    for (const culture of besiegedCultures) {
      expect(besiegedStates.filter(state => state.culture === culture.i)).toHaveLength(
        surfaceBurgsOf(culture.i) > 0 ? 1 : 0
      );
    }
    const land = pack.cells.i.filter(cell => pack.cells.h[cell] >= 20).length;
    const largest = Math.max(...besiegedStates.map(state => landArea(state.i) / land));
    expect(largest).toBeGreaterThanOrEqual(0.3);
    expect(largest).toBeLessThanOrEqual(0.4);
    const belligerents = besiegedStates.filter(state => state.campaigns?.some(campaign => !campaign.end));
    expect(belligerents).toHaveLength(Math.round(0.67 * besiegedStates.length));
  });
});
