import { describe, expect, it } from "vitest";
import { getSettingDevelopment } from "@/data/settings";
import { systemPeopleFor } from "@/model/physical/astral-naming";
import type { CelestialBody } from "@/model/system/solar-system";
import { SolarSystem } from "@/model/system/solar-system";
import {
  applyHabitabilityBoost,
  generateSystemSociety,
  resolveCoreWorlds,
  resolveSystemRegime,
  selectCradle
} from "@/model/system/system-society";
import { bodyClaimReadout, bodyLandAreaKm2, societyTotals } from "@/model/system/system-society-readout";
import type { PolityPolicy, StatProfile } from "@/model/system/system-stats";
import { createDefaultStructure } from "@/model/system/system-structures";
import type { OriginGoodRecord, SystemOriginContext } from "@/types/planetary";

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

function sizedWorld(id: string, orbitAU: number, hi: number, radius: number, hydro: number): CelestialBody {
  return {
    id,
    name: id,
    kind: "planet",
    parentId: null,
    archetype: "terran",
    astro: { kind: "planet", HI: hi, radius, hydrographics: hydro },
    orbit: { semiMajorAxisAU: orbitAU, eccentricity: 0.01, angleRad: 0, periodDays: 365.25 * orbitAU ** 1.5 },
    colonizable: true,
    materialized: false
  } as unknown as CelestialBody;
}

function sizedMoon(id: string, parentId: string, hi: number, radius: number, hydro: number): CelestialBody {
  return {
    id,
    name: id,
    kind: "moon",
    parentId,
    archetype: "icy_moon",
    astro: { kind: "moon", HI: hi, radius, hydrographics: hydro },
    orbit: { semiMajorAxisAU: 0.01, eccentricity: 0.01, angleRad: 0, periodDays: 10 },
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
      coreWorlds: "one",
      isSolPreset: true,
      localCultures: true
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
    expect(venusSociety.polities.filter(p => p.originBodyId === "venus").every(p => p.kind === "house")).toBe(true);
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
      localCultures: true,
      originContext
    });
    expect(colony.cultures[0]!.name).toBe("Altairian");
    expect(colony.cultures.some(c => c.parentCultureId === "sys-cult-0")).toBe(true);

    const sectorOnly = generateSystemSociety({
      systemSeed: "sector-sys-42",
      bodies: SolarSystem.bodies,
      homeworldId: SolarSystem.homeworldId ?? SolarSystem.bodies[0]!.id,
      regime: "sectorColony",
      sectorSetting: "astralTrek",
      originContext
    });
    expect(sectorOnly.localCultures).toBe(false);
    expect(sectorOnly.cultures.every(c => !c.parentCultureId)).toBe(true);
    for (const c of sectorOnly.cultures) {
      const claims =
        Object.values(sectorOnly.bodies).reduce((n, b) => n + b.polities.filter(p => p.cultureId === c.id).length, 0) +
        Object.values(sectorOnly.belts).reduce((n, b) => n + b.polities.filter(p => p.cultureId === c.id).length, 0);
      expect(claims).toBeGreaterThanOrEqual(1);
    }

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
      coreWorlds: "one",
      isSolPreset: true,
      localCultures: true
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
        coreWorlds: "one",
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

  it("gives every belt a mining syndicate in auto systems and leaves some wild otherwise", () => {
    SolarSystem.initFromPreset();
    const belts = SolarSystem.belts;
    expect(belts.length).toBeGreaterThanOrEqual(2);

    for (let seed = 0; seed < 30; seed++) {
      const society = generateSystemSociety({
        systemSeed: `belts-${seed}`,
        bodies: SolarSystem.bodies,
        homeworldId: "earth",
        regime: "nearFuture",
        isSolPreset: true,
        belts
      });
      for (const belt of Object.values(society.belts)) {
        expect(belt.population).toBeGreaterThan(0);
        expect(belt.polities.length).toBeGreaterThanOrEqual(1);
        expect(belt.polities.length).toBeLessThanOrEqual(2);
        expect(belt.polities.every(p => p.kind === "syndicate")).toBe(true);
        expect(belt.polities.reduce((sum, p) => sum + p.share, 0)).toBeLessThanOrEqual(0.4);
        const presetBelt = belts.find(entry => entry.id === belt.beltId)!;
        for (const polity of belt.polities) {
          expect(polity.name.startsWith(presetBelt.name)).toBe(true);
          expect(society.cores).toContain(polity.originBodyId);
        }
      }
    }

    let empty = 0;
    for (let seed = 0; seed < 30; seed++) {
      const society = generateSystemSociety({
        systemSeed: `wild-belts-${seed}`,
        bodies: SolarSystem.bodies,
        homeworldId: "earth",
        regime: "nearFuture",
        coreWorlds: "one",
        isSolPreset: true,
        belts
      });
      for (const belt of Object.values(society.belts)) if (belt.polities.length === 0) empty++;
    }
    expect(empty).toBeGreaterThan(0);
  });

  it("resolves the Core Worlds choice from the regime, context, and habitable count", () => {
    const opts = { habitableCount: 3, hasOriginContext: false };
    expect(resolveCoreWorlds("several", "nearFuture", opts)).toBe("several");
    expect(resolveCoreWorlds("one", "nearFuture", opts)).toBe("one");
    expect(resolveCoreWorlds("auto", "nearFuture", opts)).toBe("several");
    expect(resolveCoreWorlds("auto", "nearFuture", { ...opts, habitableCount: 1 })).toBe("one");
    expect(resolveCoreWorlds("auto", "nearFuture", { ...opts, hasOriginContext: true })).toBe("one");
    expect(resolveCoreWorlds("auto", "sectorColony", opts)).toBe("one");
    expect(resolveCoreWorlds("auto", "nearFuture", { ...opts, isSolPreset: true })).toBe("one");
  });

  it("seats natives on several core worlds and holds foreign worlds from them", () => {
    const worlds = Array.from({ length: 8 }, (_, idx) => fakeWorld(`w${idx}`, 0.9 + idx * 0.6, 1));
    const society = generateSystemSociety({
      systemSeed: "multi-core-1",
      bodies: worlds,
      homeworldId: "w0",
      regime: "nearFuture",
      coreWorlds: "several"
    });

    expect(society.cores.length).toBeGreaterThanOrEqual(2);
    expect(society.cores[0]).toBe("w0");
    for (const core of society.cores) {
      const coreSociety = society.bodies[core]!;
      expect(coreSociety.role).toBe("cradle");
      const natives = society.cultures.filter(c => c.homeBodyId === core);
      expect(natives.length).toBeGreaterThan(0);
      const nativePolities = coreSociety.polities.filter(p => p.originBodyId === core);
      expect(nativePolities.length).toBeGreaterThan(0);
      expect(nativePolities.every(p => natives.some(c => c.id === p.cultureId))).toBe(true);
      for (const polity of coreSociety.polities) {
        if (polity.originBodyId !== core) {
          // a contested core: the foreign holding is a charter from another major world
          expect(polity.kind).toBe("charter");
          expect(society.cores).toContain(polity.originBodyId);
        }
      }
    }

    const colonies = Object.values(society.bodies).filter(body => !society.cores.includes(body.bodyId));
    const holdings = colonies.flatMap(body => body.polities);
    expect(holdings.length).toBeGreaterThan(0);
    for (const body of colonies) {
      for (const polity of body.polities) {
        expect(polity.originBodyId === body.bodyId || society.cores.includes(polity.originBodyId)).toBe(true);
      }
    }
  });

  it("produces possessions and contested cores across seeds", () => {
    const worlds = Array.from({ length: 7 }, (_, idx) => fakeWorld(`m${idx}`, 0.9 + idx * 0.6, 1));
    let possessions = 0;
    let contestedCores = 0;
    for (let seed = 0; seed < 30; seed++) {
      const society = generateSystemSociety({
        systemSeed: `contested-${seed}`,
        bodies: worlds,
        homeworldId: "m0",
        regime: "nearFuture",
        coreWorlds: "several"
      });
      for (const body of Object.values(society.bodies)) {
        for (const polity of body.polities) {
          if (polity.kind === "possession") possessions++;
          if (society.cores.includes(body.bodyId) && polity.originBodyId !== body.bodyId) contestedCores++;
        }
      }
    }
    expect(possessions).toBeGreaterThan(0);
    expect(contestedCores).toBeGreaterThan(0);
  });

  it("lets a strong home-world power win more contested colonies than a weak one", () => {
    const worlds = Array.from({ length: 8 }, (_, idx) => fakeWorld(`d${idx}`, 0.9 + idx * 0.6, 1));
    let strong = 0;
    let weak = 0;
    for (let seed = 0; seed < 40; seed++) {
      const society = generateSystemSociety({
        systemSeed: `cross-cores-${seed}`,
        bodies: worlds,
        homeworldId: "d0",
        regime: "nearFuture",
        coreWorlds: "several",
        polityShares: { d0: { "sys-cult-0": 0.7 }, d1: { "sys-cult-1": 0.05 } }
      });
      for (const body of Object.values(society.bodies)) {
        for (const polity of body.polities) {
          if (polity.kind === "possession" || polity.kind === "charter") {
            if (polity.cultureId === "sys-cult-0") strong++;
            if (polity.cultureId === "sys-cult-1") weak++;
          }
        }
      }
    }
    expect(strong).toBeGreaterThan(weak);
  }, 20_000);

  it("splits the system population budget across settled worlds and derives land area", () => {
    const worlds = [
      sizedWorld("earthlike", 1, 1, 6371, 70),
      sizedWorld("small", 1.6, 2, 2500, 20),
      sizedWorld("hostile", 2.2, 4, 1800, 5)
    ];
    const society = generateSystemSociety({
      systemSeed: "population-budget-1",
      bodies: worlds,
      homeworldId: "earthlike",
      regime: "nearFuture",
      coreWorlds: "one",
      systemPeople: 80_000_000
    });

    expect(society.systemPopulation).toBe(80_000_000);
    const settled = Object.values(society.bodies);
    const total = settled.reduce((sum, body) => sum + (body.population ?? 0), 0);
    expect(total).toBeCloseTo(80_000_000, -5);

    const earth = society.bodies.earthlike!;
    const planetLand = bodyLandAreaKm2(worlds[0]!);
    expect(earth.landAreaKm2).toBeCloseTo(planetLand, 0);
    expect(earth.population ?? 0).toBeGreaterThan(society.bodies.small!.population ?? 0);
    expect(society.bodies.hostile!.landAreaKm2).toBeGreaterThan(0);

    const claims = bodyClaimReadout(earth);
    expect(claims.polities.reduce((sum, row) => sum + row.people, 0)).toBeLessThanOrEqual(claims.people);
    expect(claims.unclaimedPeople).toBeGreaterThan(0);
    expect(claims.cultures.reduce((sum, row) => sum + row.people, 0)).toBeCloseTo(claims.people, -5);
  });

  it("settles every habitable planet/moon and only 2-4 hostile moons in auto systems", () => {
    const worlds = [
      sizedWorld("h1", 1, 1, 6371, 70),
      sizedWorld("h2", 1.3, 2, 5000, 30),
      sizedMoon("m2", "h2", 2, 2400, 40),
      sizedMoon("m3a", "h2", 3, 1800, 8),
      sizedMoon("m3b", "h2", 3, 1600, 6),
      sizedMoon("m4a", "h2", 4, 1400, 4),
      sizedMoon("m5", "h2", 5, 1200, 0)
    ];
    const society = generateSystemSociety({
      systemSeed: "auto-population-pool-1",
      bodies: worlds,
      homeworldId: "h1",
      regime: "nearFuture",
      systemPeople: 120_000_000
    });

    expect(society.bodies.h1!.population).toBeGreaterThan(0);
    expect(society.bodies.h2!.population).toBeGreaterThan(0);
    expect(society.bodies.m2!.population).toBeGreaterThan(0);
    expect(society.bodies.m5!.population).toBe(0);

    const hostile = ["m3a", "m3b", "m4a"].filter(id => (society.bodies[id]!.population ?? 0) > 0);
    expect(hostile.length).toBeGreaterThanOrEqual(2);
    expect(hostile.length).toBeLessThanOrEqual(3);

    // worlds outside the pool have no outposts, charters, cultures, states or region maps
    for (const id of ["m3a", "m3b", "m4a", "m5"]) {
      const body = society.bodies[id]!;
      if ((body.population ?? 0) > 0) continue;
      expect(body.polities).toHaveLength(0);
      expect(body.cultures).toHaveLength(0);
      expect(body.targetStates).toBe(0);
      expect(body.targetBurgs).toBe(0);
      expect(body.regionMap?.regions.every(region => region.population === 0)).toBe(true);
      expect(body.regionMap?.economy?.markets ?? []).toHaveLength(0);
    }

    const populated = Object.values(society.bodies).filter(body => (body.population ?? 0) > 0);
    expect(populated.reduce((sum, body) => sum + (body.population ?? 0), 0)).toBe(society.systemPopulation);
    for (const body of populated) {
      const regionPeople = body.regionMap!.regions.reduce((sum, region) => sum + region.population, 0);
      expect(regionPeople).toBe(body.population);
    }
  });

  it("derives the whole auto budget from the sector burg points", () => {
    const worlds = [
      sizedWorld("h1", 1, 1, 6371, 70),
      sizedWorld("h2", 1.3, 2, 5000, 30),
      sizedWorld("h3", 1.6, 3, 4000, 10)
    ];
    const society = generateSystemSociety({
      systemSeed: "auto-budget-points-1",
      bodies: worlds,
      homeworldId: "h1",
      regime: "nearFuture",
      systemPoints: 12
    });

    const expected = systemPeopleFor(12, society.settingId, society.regime);
    expect(society.systemPopulation).toBe(expected);
    expect(Object.values(society.bodies).reduce((sum, body) => sum + (body.population ?? 0), 0)).toBe(expected);
  });

  it("shares the system budget across worlds and authored megastructures", () => {
    const worlds = [sizedWorld("w0", 1, 1, 6371, 70)];
    const structures = [
      createDefaultStructure("station", { id: "st-1", name: "Highport" }),
      createDefaultStructure("orbital", { id: "orb-1", name: "Masaq" })
    ];
    const society = generateSystemSociety({
      systemSeed: "population-structures-1",
      bodies: worlds,
      homeworldId: "w0",
      regime: "nearFuture",
      systemPeople: 10_000_000,
      structures
    });

    expect(society.systemPopulation).toBe(10_000_000);
    const population =
      (society.bodies.w0!.population ?? 0) +
      (society.structures["st-1"]!.population ?? 0) +
      (society.structures["orb-1"]!.population ?? 0);
    expect(population).toBe(10_000_000);
    const shares = [
      society.bodies.w0!.populationShare ?? 0,
      society.structures["st-1"]!.populationShare ?? 0,
      society.structures["orb-1"]!.populationShare ?? 0
    ];
    expect(shares.reduce((sum, share) => sum + share, 0)).toBeCloseTo(1, 6);
    expect(society.structures["st-1"]!.population).toBeGreaterThan(0);
    expect(society.structures["orb-1"]!.population ?? 0).toBeGreaterThan(society.structures["st-1"]!.population ?? 0);
    expect(societyTotals(society).people).toBe(10_000_000);
  });

  it("favors the most habitable world for the cradle and seats a nation on every several core", () => {
    const worlds = [
      sizedWorld("marslike", 1.5, 3, 3390, 2),
      sizedWorld("garden", 1, 1, 6371, 70),
      sizedWorld("ocean", 1.2, 1, 7000, 60)
    ];
    expect(selectCradle(worlds, "marslike")?.id).toBe("garden");

    const originContext = {
      burgId: 1,
      burgName: "Test",
      population: 50,
      isCapital: true,
      port: 1,
      culture: { i: 1, name: "Testers", base: "ENGLI", shield: "round", color: "#38bdf8", type: "Generic" } as never
    };
    const society = generateSystemSociety({
      systemSeed: "several-cores-natives-1",
      bodies: worlds,
      homeworldId: "marslike",
      regime: "sectorColony",
      coreWorlds: "several",
      originContext
    });

    expect(society.cores.length).toBeGreaterThanOrEqual(2);
    for (const core of society.cores) {
      const natives = society.cultures.filter(culture => culture.homeBodyId === core);
      expect(natives.length).toBeGreaterThan(0);
      const nations = society.bodies[core]!.polities.filter(
        polity => polity.originBodyId === core && polity.kind === "nation"
      );
      expect(nations.length).toBeGreaterThan(0);
    }
  });

  it("carries the sector profile and policy into the system society", () => {
    const profile: StatProfile = {
      people: 1000,
      development: 60,
      stability: 0.7,
      prosperity: 0.6,
      product: 10_000,
      productPerPerson: 10,
      taxBurden: 0.1,
      corruption: 5,
      authority: "sector",
      measured: true
    };
    const policy: PolityPolicy = {
      form: "Republic",
      salesTax: 0.1,
      pollTax: 2,
      marketFee: 5,
      budget: { court: 10, administration: 20, infrastructure: 30, military: 40, corruption: 5 },
      corruption: 5,
      stabilityAdjustments: [{ name: "Festival", value: 5 }],
      tariffs: [],
      treasury: 500
    };
    const society = generateSystemSociety({
      systemSeed: "sector-profile-1",
      bodies: [fakeWorld("w0", 1, 1)],
      homeworldId: "w0",
      regime: "sectorColony",
      systemPeople: 1000,
      sectorProfile: profile,
      sectorPolicy: policy
    });

    expect(society.profile).toEqual(profile);
    expect(society.policy).toEqual(policy);
    expect(society.profile).not.toBe(profile);
    expect(society.policy).not.toBe(policy);
    expect(society.bodies.w0!.profile).toMatchObject({
      people: 1000,
      development: 60,
      product: 10_000,
      productPerPerson: 10,
      authority: "sector",
      measured: false
    });
    expect(society.bodies.w0!.policy).toEqual(policy);
    expect(society.bodies.w0!.profile).not.toBe(profile);
    expect(society.bodies.w0!.policy).not.toBe(policy);
  });

  it("splits an auto system's product across its polities and regions from the body budget", () => {
    const society = generateSystemSociety({
      systemSeed: "auto-product-1",
      bodies: [fakeWorld("w0", 1, 1)],
      homeworldId: "w0",
      regime: "auto",
      systemPeople: 1000,
      originContext: { burgId: 1, burgName: "Auto", population: 100, isCapital: true, port: 1, product: 1000 }
    });
    const body = society.bodies.w0!;
    expect(society.regime).toBe("sectorColony");
    expect(body.profile?.product).toBe(1000);
    const products = body.polities.map(polity => polity.profile?.product ?? 0);
    expect(products.reduce((sum, product) => sum + product, 0)).toBe(1000);
    expect(products.some(product => product > 0)).toBe(true);
    const regions = body.regionMap!.regions;
    expect(regions.reduce((sum, region) => sum + (region.product ?? 0), 0)).toBe(1000);
    expect(regions.some(region => (region.product ?? 0) > 0)).toBe(true);
  });

  it("distributes the snapshotted burg economy over an auto system", () => {
    const grain: OriginGoodRecord = {
      key: "grain",
      name: "Grain",
      unit: "ton",
      kind: "raw",
      tags: ["food"],
      value: 2,
      icon: "goods-grain",
      color: "#aa8844",
      flow: "LOCAL",
      produced: 60,
      bought: 0,
      sold: 0,
      deposits: 3,
      depositBiomes: { 4: 3 }
    };
    const society = generateSystemSociety({
      systemSeed: "auto-economy-1",
      bodies: [fakeWorld("w0", 1, 1)],
      homeworldId: "w0",
      regime: "auto",
      systemPeople: 1000,
      originContext: {
        burgId: 1,
        burgName: "Auto",
        population: 100,
        isCapital: true,
        port: 1,
        product: 1000,
        economy: { burgId: 1, burgName: "Auto", goods: [grain] }
      }
    });
    const body = society.bodies.w0!;
    const regions = body.regionMap!.regions;
    expect(regions.reduce((sum, region) => sum + (region.production?.grain ?? 0), 0)).toBe(60);
    expect(regions.reduce((sum, region) => sum + (region.deposits?.grain ?? 0), 0)).toBe(3);
    expect(regions.every(region => Boolean(region.economyRole))).toBe(true);
    expect(regions.some(region => region.economyRole === "port")).toBe(true);
    const producer = regions.find(region => (region.production?.grain ?? 0) > 0)!;
    expect(["port", "local"]).toContain(producer.economyRole);
    expect(body.regionMap!.economy?.source).toBe("system");
    expect(regions.every(region => region.marketId === undefined)).toBe(true);
    expect(regions.every(region => region.demand === undefined)).toBe(true);
  });

  it("flows auto region prosperity up to the polities and world, not the sector", () => {
    const profile: StatProfile = {
      people: 1000,
      development: 60,
      stability: 0.7,
      prosperity: 0.6,
      product: 1000,
      productPerPerson: 1,
      taxBurden: 0,
      corruption: 5,
      authority: "sector",
      measured: true
    };
    const grain: OriginGoodRecord = {
      key: "grain",
      name: "Grain",
      unit: "ton",
      kind: "raw",
      tags: ["food"],
      value: 2,
      icon: "goods-grain",
      color: "#aa8844",
      flow: "LOCAL",
      produced: 60,
      bought: 0,
      sold: 0
    };
    const tools: OriginGoodRecord = {
      key: "tools",
      name: "Tools",
      unit: "crate",
      kind: "manufactured",
      tags: ["tool"],
      value: 5,
      icon: "goods-tools",
      color: "#445566",
      flow: "MFG",
      produced: 20,
      bought: 0,
      sold: 0
    };
    const salt: OriginGoodRecord = {
      key: "salt",
      name: "Salt",
      unit: "bag",
      kind: "raw",
      tags: ["mineral"],
      value: 1,
      icon: "goods-salt",
      color: "#ccddee",
      flow: "BUY",
      produced: 0,
      bought: 10,
      sold: 0
    };
    const society = generateSystemSociety({
      systemSeed: "auto-prosperity-1",
      bodies: [fakeWorld("w0", 1, 1)],
      homeworldId: "w0",
      regime: "auto",
      systemPeople: 1000,
      sectorProfile: profile,
      originContext: {
        burgId: 1,
        burgName: "Auto",
        population: 100,
        isCapital: true,
        port: 1,
        product: 1000,
        economy: { burgId: 1, burgName: "Auto", goods: [grain, tools, salt] }
      }
    });
    const body = society.bodies.w0!;
    const regions = body.regionMap!.regions;
    expect(regions.every(region => region.prosperity !== undefined)).toBe(true);
    expect(regions.every(region => (region.prosperity ?? 0) >= 0.5 && (region.prosperity ?? 0) <= 0.7)).toBe(true);
    expect(body.profile?.prosperity).toBeGreaterThanOrEqual(0.5);
    expect(body.profile?.prosperity).toBeLessThanOrEqual(0.7);
    expect(body.profile?.product).toBe(1000);
    expect(body.polities.reduce((sum, polity) => sum + (polity.profile?.product ?? 0), 0)).toBe(1000);
    expect(society.profile?.prosperity).toBe(0.6); // the sector snapshot is untouched
  });

  it("applies sector taxes to Auto and leaves wildlands untaxed", () => {
    const profile: StatProfile = {
      people: 1000,
      development: 60,
      stability: 0.7,
      prosperity: 0.6,
      product: 1000,
      productPerPerson: 1,
      taxBurden: 0,
      corruption: 5,
      authority: "sector",
      measured: true
    };
    const policy: PolityPolicy = {
      salesTax: 0.1,
      pollTax: 2,
      marketFee: 5,
      budget: { court: 10, administration: 20, infrastructure: 30, military: 40, corruption: 5 },
      corruption: 5,
      stabilityAdjustments: [],
      tariffs: [],
      treasury: 500
    };
    const originContext: SystemOriginContext = {
      burgId: 1,
      burgName: "Taxed",
      population: 100,
      isCapital: true,
      port: 1,
      product: 1000
    };
    const make = (regime: "auto" | "nearFuture", sectorPolicy = policy) =>
      generateSystemSociety({
        systemSeed: `tax-${regime}`,
        bodies: [fakeWorld("w0", 1, 1)],
        homeworldId: "w0",
        regime,
        systemPeople: 1000,
        originContext,
        sectorProfile: profile,
        sectorPolicy
      });

    const auto = make("auto").bodies.w0!;
    expect(auto.policy).toMatchObject({ salesTax: 0.1, corruption: 5 });
    expect(auto.profile?.taxBurden).toBeGreaterThan(0);
    expect(auto.profile?.corruption).toBe(5);
    expect(auto.profile?.treasury).toBeCloseTo(500, 0);
    expect(auto.profile?.product).toBe(1000);
    expect(auto.polities.reduce((sum, polity) => sum + (polity.profile?.product ?? 0), 0)).toBe(1000);
    expect(auto.regionMap!.regions.reduce((sum, region) => sum + (region.product ?? 0), 0)).toBe(1000);
    expect(auto.regionMap!.regions.some(region => (region.product ?? 0) > 0)).toBe(true);

    const wild = make("nearFuture").bodies.w0!;
    const wildHighSectorGraft = make("nearFuture", { ...policy, corruption: 80 }).bodies.w0!;
    expect(wild.policy).toBeUndefined();
    expect(wild.profile?.taxBurden).toBe(0);
    expect(wild.profile?.treasury).toBe(0);
    expect(wild.profile?.corruption).toBeGreaterThan(0);
    expect(wild.profile?.corruption).toBeLessThan(100);
    expect(wild.profile?.corruption).toBe(wildHighSectorGraft.profile?.corruption);
  });

  it("attaches a detail-aware region map and reports requested vs produced counts", () => {
    const worlds = [sizedWorld("earthlike", 1, 1, 6371, 70), sizedWorld("hostile", 2, 4, 1800, 5)];
    const society = generateSystemSociety({
      systemSeed: "region-society-1",
      bodies: worlds,
      homeworldId: "earthlike",
      regime: "nearFuture",
      systemPeople: 1_000_000,
      localCultures: true
    });
    const earth = society.bodies.earthlike!;

    expect(earth.detail).toBe("standard");
    expect(earth.requestedBurgs).toBe(earth.targetBurgs);
    expect(earth.producedBurgs).toBe(earth.regionMap!.burgs.length);
    expect(earth.producedBurgs).toBeLessThanOrEqual(earth.requestedBurgs!);
    expect(earth.requestedStates).toBe(earth.targetStates);
    expect(earth.producedStates).toBeGreaterThan(0);
    expect(earth.producedStates).toBeLessThanOrEqual(earth.requestedStates!);
    expect(earth.regionMap!.regions.length).toBeGreaterThan(0);
    expect(earth.regionMap!.regions.reduce((sum, region) => sum + region.population, 0)).toBe(earth.population);
    expect(earth.regionMap!.cultures).toEqual(earth.cultures.map(share => share.cultureId));
    expect(earth.regionMap!.states.every(id => earth.polities.some(polity => polity.id === id))).toBe(true);
    expect(earth.polities.every(polity => Boolean(polity.profile))).toBe(true);
    expect(earth.polities.every(polity => polity.profile!.people >= 0)).toBe(true);
    expect(earth.profile).toMatchObject({ people: earth.population, authority: "estimate", measured: false });
    expect(earth.policy).toBeUndefined();

    const sector = generateSystemSociety({
      systemSeed: "region-society-2",
      bodies: [sizedWorld("outpost", 1, 3, 1800, 5)],
      homeworldId: "outpost",
      regime: "sectorColony",
      systemPeople: 10_000
    });
    expect(sector.bodies.outpost!.detail).toBe("sector");

    const authored = generateSystemSociety({
      systemSeed: "region-society-3",
      bodies: [sizedWorld("authored", 1, 1, 6371, 70)],
      homeworldId: "authored",
      regime: "nearFuture",
      regionDetail: "authored",
      systemPeople: 1_000_000
    });
    expect(authored.bodies.authored!.detail).toBe("authored");
  });

  it("initializes manual-first structures as unclaimed holdings", () => {
    const worlds = [fakeWorld("w0", 1, 1)];
    const structures = [
      createDefaultStructure("station", { id: "st-1", name: "Highport" }),
      createDefaultStructure("orbital", { id: "orb-1", name: "Masaq" })
    ];
    const society = generateSystemSociety({
      systemSeed: "struct-soc-1",
      bodies: worlds,
      homeworldId: "w0",
      regime: "nearFuture",
      structures
    });
    expect(society.structures["st-1"]).toMatchObject({
      structureId: "st-1",
      role: "outpost",
      cultures: [],
      polities: [],
      summary: "outpost · Unclaimed"
    });
    expect(society.structures["st-1"]?.population).toBeGreaterThan(0);
    expect(society.structures["orb-1"]?.population).toBeGreaterThan(0);
    expect(society.structures["orb-1"]?.areaKm2).toBeGreaterThan(0);
    expect(society.structures["orb-1"]?.role).toBe("charter");
    expect(society.structures["orb-1"]?.polities).toEqual([]);
  });
});
