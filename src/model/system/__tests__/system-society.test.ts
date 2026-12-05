import { describe, expect, it } from "vitest";
import { getSettingDevelopment } from "@/data/settings";
import { SolarSystem } from "@/model/system/solar-system";
import { applyHabitabilityBoost, generateSystemSociety, resolveSystemRegime } from "@/model/system/system-society";
import type { SystemOriginContext } from "@/types/planetary";

describe("SystemSociety generator (Phase 1)", () => {
  it("resolves auto regimes from preset, sector setting, and origin context", () => {
    expect(resolveSystemRegime("auto", { isSolPreset: true })).toBe("nearFuture");
    expect(
      resolveSystemRegime("auto", {
        sectorSetting: "astralTrek",
        originContext: { burgId: 1, burgName: "Altair", population: 120, isCapital: true, port: 1 }
      })
    ).toBe("sectorColony");
    expect(
      resolveSystemRegime("auto", {
        sectorSetting: "grimdark",
        originContext: { burgId: 2, burgName: "Khor", population: 8, isCapital: false, port: 1 }
      })
    ).toBe("swordAndPlanet");
    expect(
      resolveSystemRegime("auto", {
        sectorSetting: "grimdark",
        originContext: { burgId: 3, burgName: "Ashfall", population: 3, isCapital: false, port: 0 }
      })
    ).toBe("shattered");
    expect(resolveSystemRegime("swordAndPlanet", { isSolPreset: true })).toBe("swordAndPlanet");
  });

  it("generates near-future Earth nations, Martian charters, and synthesized off-world cultures on Sol", () => {
    SolarSystem.initFromPreset();
    const society = generateSystemSociety({
      systemSeed: "sol-near-future",
      bodies: SolarSystem.bodies,
      homeworldId: SolarSystem.homeworldId ?? "earth",
      regime: "auto",
      isSolPreset: true
    });

    expect(society.regime).toBe("nearFuture");
    expect(society.settingId).toBe("nearFuture");
    expect(society.cradleBodyId).toBe("earth");

    const earth = society.bodies.earth!;
    expect(earth.role).toBe("cradle");
    expect(earth.targetStates).toBeGreaterThanOrEqual(4);
    expect(earth.cultures.length).toBeGreaterThanOrEqual(4);

    const mars = society.bodies.mars!;
    expect(mars.role).toBe("charter");
    expect(mars.targetStates).toBeGreaterThanOrEqual(2);
    expect(mars.polities.some(p => p.patronBodyId === "earth")).toBe(true);

    const marsSynth = society.cultures.find(c => c.homeBodyId === "mars");
    expect(marsSynth).toBeTruthy();
    expect(marsSynth!.parentCultureId).toBeTruthy();
    expect(marsSynth!.type).toBe("Highland");

    const jupiter = society.bodies.jupiter!;
    expect(jupiter.targetStates).toBe(0);

    const band = getSettingDevelopment("nearFuture")!;
    for (const c of society.cultures) {
      expect(c.development).toBeGreaterThanOrEqual(band.min);
      expect(c.development).toBeLessThanOrEqual(band.max);
    }

    const names = society.cultures.map(c => c.name);
    expect(new Set(names).size).toBe(names.length);
  });

  it("uplifts rocky worlds under swordAndPlanet while keeping dry Mars worlds Barsoomian and gas giants untouched", () => {
    SolarSystem.initFromPreset();
    const boosted = applyHabitabilityBoost(SolarSystem.bodies, "barsoom-test", true);
    const marsAfter = boosted.find(b => b.id === "mars")!;
    const venusAfter = boosted.find(b => b.id === "venus")!;
    const saturnAfter = boosted.find(b => b.id === "saturn")!;

    expect(marsAfter.astro.HI).toBeLessThanOrEqual(2);
    expect(marsAfter.archetype).toBe("martian");
    expect(["Breathable", "Filterable"]).toContain(marsAfter.astro.atmosphere);
    expect(venusAfter.astro.HI).toBe(1);
    expect(venusAfter.archetype).toBe("terran");
    expect(saturnAfter.archetype).toBe("gas_giant");

    const society = generateSystemSociety({
      systemSeed: "barsoom-sol",
      bodies: SolarSystem.bodies,
      homeworldId: "mars",
      regime: "swordAndPlanet"
    });

    expect(society.habitabilityBoost).toBe(true);
    const marsSociety = society.bodies.mars!;
    expect(marsSociety.role).toBe("native_romantic");
    expect(marsSociety.targetStates).toBeGreaterThanOrEqual(3);

    const venusSociety = society.bodies.venus!;
    expect(venusSociety.role).toBe("native_romantic");
    expect(venusSociety.targetStates).toBeGreaterThanOrEqual(2);
    expect(venusSociety.polities.every(p => p.kind === "house")).toBe(true);
  });

  it("synthesizes sector colony branches and marks shattered systems as low-tech belowFloor overrides", () => {
    SolarSystem.initFromSeed("sector-sys-42/astral/system", { forceHabitable: true });
    const originContext: SystemOriginContext = {
      burgId: 7,
      burgName: "Vesper",
      population: 80,
      isCapital: false,
      port: 1,
      culture: { i: 1, name: "Altairian", base: "TRKTE", shield: "heater", color: "#38bdf8", type: "Generic" } as never,
      minorityCultures: [
        { i: 2, name: "Rigelian", base: "TRKCN", shield: "round", color: "#a855f7", type: "Naval" } as never
      ],
      state: { i: 1, name: "United Federation" } as never
    };

    const colony = generateSystemSociety({
      systemSeed: "sector-sys-42",
      bodies: SolarSystem.bodies,
      homeworldId: SolarSystem.homeworldId ?? SolarSystem.bodies[0]!.id,
      regime: "sectorColony",
      sectorSetting: "astralTrek",
      originContext
    });
    expect(colony.cultures[0]!.name).toBe("Altairian");
    expect(colony.cultures.some(c => c.parentCultureId === "sys-cult-0")).toBe(true);

    const shattered = generateSystemSociety({
      systemSeed: "sector-sys-42",
      bodies: SolarSystem.bodies,
      homeworldId: SolarSystem.homeworldId ?? SolarSystem.bodies[0]!.id,
      regime: "shattered",
      sectorSetting: "astralTrek",
      originContext
    });
    const band = getSettingDevelopment("astralTrek")!;
    expect(shattered.cultures.some(c => c.belowFloor === true && c.development < band.min)).toBe(true);
    expect(shattered).toEqual(
      generateSystemSociety({
        systemSeed: "sector-sys-42",
        bodies: SolarSystem.bodies,
        homeworldId: SolarSystem.homeworldId ?? SolarSystem.bodies[0]!.id,
        regime: "shattered",
        sectorSetting: "astralTrek",
        originContext
      })
    );
  });
});
