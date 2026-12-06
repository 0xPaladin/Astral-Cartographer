import { describe, expect, it } from "vitest";
import { getSettingDevelopment } from "@/data/settings";
import type { CelestialBody } from "@/model/system/solar-system";
import { SolarSystem } from "@/model/system/solar-system";
import { applyHabitabilityBoost, generateSystemSociety, resolveSystemRegime } from "@/model/system/system-society";
import type { SystemOriginContext } from "@/types/planetary";

function fakeWorld(id: string, orbitAU: number, hi: number): CelestialBody {
  return {
    id,
    name: id,
    kind: "planet",
    parentId: null,
    archetype: "terran",
    astro: { kind: "planet", HI: hi },
    orbit: { semiMajorAxisAU: orbitAU, eccentricity: 0.01, angleRad: 0, periodDays: 365.25 * orbitAU ** 1.5 },
    colonizable: true,
    materialized: false
  } as unknown as CelestialBody;
}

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
    expect(mars.polities.some(p => p.originBodyId === "earth")).toBe(true);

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

  it("splits every world into polity shares with an unclaimed remainder", () => {
    SolarSystem.initFromPreset();
    const society = generateSystemSociety({
      systemSeed: "shares-1",
      bodies: SolarSystem.bodies,
      homeworldId: SolarSystem.homeworldId ?? "earth",
      regime: "nearFuture",
      isSolPreset: true
    });

    expect(society.cores).toEqual(["earth"]);
    const earth = society.bodies.earth!;
    const earthClaimed = earth.polities.reduce((sum, p) => sum + p.share, 0);
    expect(earthClaimed).toBeGreaterThan(0.55);
    expect(earthClaimed).toBeLessThan(0.95);
    expect(earth.polities[0]!.originBodyId).toBe("earth");
    expect(earth.cultures.reduce((sum, c) => sum + c.share, 0)).toBeCloseTo(1, 2);
    const offWorld = society.cultures.filter(c => c.homeBodyId !== "earth");
    expect(offWorld.length).toBeGreaterThan(0);
    expect(offWorld.every(c => c.coParentCultureId && c.coParentCultureId !== c.parentCultureId)).toBe(true);

    const mars = society.bodies.mars!;
    const marsClaimed = mars.polities.reduce((sum, p) => sum + p.share, 0);
    expect(marsClaimed).toBeGreaterThan(0.15);
    expect(marsClaimed).toBeLessThan(0.5);

    for (const body of Object.values(society.bodies)) {
      const claimed = body.polities.reduce((sum, p) => sum + p.share, 0);
      expect(claimed).toBeLessThanOrEqual(1.001);
      expect(body.polities.every(p => p.share > 0 && p.share <= 1)).toBe(true);
      if (body.cultures.length) {
        expect(body.cultures.reduce((sum, c) => sum + c.share, 0)).toBeCloseTo(1, 2);
      }
    }
  });

  it("lets supplied polity shares drive the split", () => {
    SolarSystem.initFromPreset();
    const society = generateSystemSociety({
      systemSeed: "shares-2",
      bodies: SolarSystem.bodies,
      homeworldId: "earth",
      regime: "nearFuture",
      isSolPreset: true,
      polityShares: { earth: { "sys-cult-0": 0.55 } }
    });
    const earth = society.bodies.earth!;
    expect(earth.polities[0]!.share).toBe(0.55);
    expect(earth.cultures.reduce((sum, c) => sum + c.share, 0)).toBeCloseTo(1, 2);
  });

  it("weights colony charters by each power's share of its own world", () => {
    const worlds = Array.from({ length: 8 }, (_, idx) => fakeWorld(`c${idx}`, 0.8 + idx * 0.7, 2));
    let dominant = 0;
    let minor = 0;
    for (let seed = 0; seed < 40; seed++) {
      const society = generateSystemSociety({
        systemSeed: `weights-${seed}`,
        bodies: worlds,
        homeworldId: "c0",
        regime: "nearFuture",
        polityShares: { c0: { "sys-cult-0": 0.7, "sys-cult-1": 0.05 } }
      });
      for (const body of Object.values(society.bodies)) {
        for (const polity of body.polities) {
          if (polity.kind !== "charter") continue;
          if (polity.cultureId === "sys-cult-0") dominant++;
          if (polity.cultureId === "sys-cult-1") minor++;
        }
      }
    }
    expect(dominant).toBeGreaterThan(minor * 2);
  });
});
