import { describe, expect, it } from "vitest";
import type { Belt } from "@/model/physical/astral-system/system";
import { regionGood } from "@/model/system/region-goods";
import type { CelestialBody } from "@/model/system/solar-system";
import { generateSystemSociety } from "@/model/system/system-society";
import { createDefaultStructure, type StationStructure } from "@/model/system/system-structures";
import {
  beltOrbitAU,
  bodyOrbitAU,
  canShipGoodOffworld,
  canTradeOffworld,
  computeRegionCorruption,
  computeRegionProsperity,
  gravityCostForBody,
  gravityCostForStructure,
  type OffworldGateway,
  type OrbitCarrier,
  reconcileSystemOffworldEconomy,
  structureOrbitAU,
  transferCost
} from "@/model/system/wildland-economy";

const worldBody = (
  id: string,
  orbitAU: number,
  hi: number,
  archetype: CelestialBody["archetype"] = "terran"
): CelestialBody =>
  ({
    id,
    name: id,
    kind: "planet",
    parentId: null,
    archetype,
    astro: { kind: "planet", HI: hi, radius: archetype === "lunar" ? 1.737 : 6.371, hydrographics: hi <= 2 ? 60 : 5 },
    orbit: { semiMajorAxisAU: orbitAU, eccentricity: 0.01, angleRad: 0, periodDays: 365.25 * orbitAU ** 1.5 },
    colonizable: archetype !== "gas_giant",
    materialized: false
  }) as unknown as CelestialBody;

const gateway = (overrides: Partial<OffworldGateway> = {}): OffworldGateway => ({
  nodeId: "node-1",
  kind: "body",
  name: "Node",
  orbitAU: 1,
  gravityCost: 1,
  offworldCapable: true,
  gateReason: "settled world",
  gatewayRegionIds: ["r0"],
  exports: [],
  imports: [],
  measured: false,
  ...overrides
});

describe("wildland economy primitives", () => {
  it("resolves heliocentric orbits for planets, moons, belts, and structures", () => {
    const earth: OrbitCarrier & { id: string } = {
      id: "planet-2",
      kind: "planet",
      parentId: null,
      orbit: { semiMajorAxisAU: 1 }
    };
    const luna: OrbitCarrier & { id: string } = {
      id: "planet-2-moon-0",
      kind: "moon",
      parentId: "planet-2",
      orbit: { semiMajorAxisAU: 60 }
    };
    const belt = { id: "belt-0", innerAU: 2.2, outerAU: 3.2 };
    const bodiesById = new Map<string, OrbitCarrier>([
      [earth.id, earth],
      [luna.id, luna]
    ]);
    const beltsById = new Map([[belt.id, belt]]);

    expect(bodyOrbitAU(earth, bodiesById)).toBe(1);
    expect(bodyOrbitAU(luna, bodiesById)).toBe(1);
    expect(beltOrbitAU(belt)).toBe(2.7);

    const starStation = createDefaultStructure("station", { id: "st-1", anchor: { type: "star", orbitAU: 1.5 } });
    const moonStation = createDefaultStructure("station", {
      id: "st-2",
      anchor: { type: "body", parentId: luna.id, zone: "low" }
    });
    const beltStation = createDefaultStructure("station", {
      id: "st-3",
      anchor: { type: "belt", beltId: belt.id }
    });

    expect(structureOrbitAU(starStation, bodiesById, beltsById)).toBe(1.5);
    expect(structureOrbitAU(moonStation, bodiesById, beltsById)).toBe(1);
    expect(structureOrbitAU(beltStation, bodiesById, beltsById)).toBe(2.7);
  });

  it("computes gravity launch costs and halves them with an orbital hub", () => {
    expect(gravityCostForBody("terran")).toBe(1);
    expect(gravityCostForBody("terran", 6.371, true)).toBe(0.5);
    expect(gravityCostForBody("lunar")).toBe(0.25);
    expect(gravityCostForBody("gas_giant")).toBe(Infinity);

    const zeroG = createDefaultStructure("station", { id: "s0" }) as StationStructure;
    zeroG.gravity = "zero_g";
    const artificial = createDefaultStructure("station", { id: "s1" }) as StationStructure;
    artificial.gravity = "artificial";
    const orbital = createDefaultStructure("orbital", { id: "o0" });

    expect(gravityCostForStructure(zeroG)).toBe(0);
    expect(gravityCostForStructure(artificial)).toBe(0.1);
    expect(gravityCostForStructure(orbital)).toBe(0.15);
  });

  it("gates bodies, belts, and structures by regime", () => {
    const rocky = { id: "p0", colonizable: true, archetype: "terran" as const, astro: { HI: 1 } };
    const barren = { id: "p1", colonizable: true, archetype: "lunar" as const, astro: { HI: 5 } };
    const giant = { id: "p2", colonizable: false, archetype: "gas_giant" as const, astro: { HI: 6 } };

    expect(canTradeOffworld({ kind: "body", regime: "nearFuture", body: rocky }).capable).toBe(true);
    expect(
      canTradeOffworld({
        kind: "body",
        regime: "nearFuture",
        body: barren,
        society: { role: "outpost", population: 500 }
      }).capable
    ).toBe(true);
    expect(canTradeOffworld({ kind: "body", regime: "nearFuture", body: giant }).capable).toBe(false);

    // Sword and Planet stays surface-bound unless an orbital/structure or high-tech/measured port unlocks it.
    expect(canTradeOffworld({ kind: "body", regime: "swordAndPlanet", body: rocky }).capable).toBe(false);
    expect(
      canTradeOffworld({ kind: "body", regime: "swordAndPlanet", body: rocky, hasActiveAnchor: true }).capable
    ).toBe(true);
    expect(canTradeOffworld({ kind: "body", regime: "swordAndPlanet", body: rocky, development: 65 }).capable).toBe(
      true
    );
    expect(
      canTradeOffworld({
        kind: "belt",
        regime: "swordAndPlanet",
        beltSociety: { polities: [{ id: "s1" } as never] }
      }).capable
    ).toBe(false);

    // Shattered requires sealed habitat, active relay, or developed core; ruins cannot import.
    expect(canTradeOffworld({ kind: "body", regime: "shattered", body: rocky }).capable).toBe(false);
    expect(
      canTradeOffworld({
        kind: "body",
        regime: "shattered",
        body: rocky,
        society: { role: "cradle", population: 1000 },
        development: 50
      }).capable
    ).toBe(true);
    expect(
      canTradeOffworld({
        kind: "body",
        regime: "shattered",
        body: barren,
        society: { role: "ruins", population: 0 },
        hasActiveAnchor: true
      }).capable
    ).toBe(false);
    expect(
      canTradeOffworld({
        kind: "body",
        regime: "shattered",
        body: barren,
        society: {
          role: "outpost",
          population: 200,
          regionMap: { burgs: [{ site: "sealed-habitat" }] } as never
        }
      }).capable
    ).toBe(true);

    const derelict = createDefaultStructure("station", { id: "st-derelict", status: "derelict" });
    const research = createDefaultStructure("station", { id: "st-research", status: "active" }) as StationStructure;
    research.role = "research";
    expect(canTradeOffworld({ kind: "structure", regime: "nearFuture", structure: derelict }).capable).toBe(false);
    expect(canTradeOffworld({ kind: "structure", regime: "shattered", structure: research }).capable).toBe(false);
    expect(canTradeOffworld({ kind: "structure", regime: "nearFuture", structure: research }).capable).toBe(true);
  });

  it("gates offworld goods by transfer cost and zero-g capability", () => {
    const earth = gateway({ nodeId: "earth", orbitAU: 1, gravityCost: 1 });
    const earthHub = gateway({ nodeId: "earth", orbitAU: 1, gravityCost: 0.5 });
    const mars = gateway({ nodeId: "mars", orbitAU: 1.52, gravityCost: 0.55 });
    const outerMoon = gateway({ nodeId: "europa", orbitAU: 5.2, gravityCost: 0.3 });
    const belt = gateway({ nodeId: "belt-0", kind: "belt", orbitAU: 2.7, gravityCost: 0 });
    const station = gateway({ nodeId: "st-0", kind: "structure", orbitAU: 2.7, gravityCost: 0 });
    const locked = gateway({ nodeId: "barsoom", offworldCapable: false });

    expect(transferCost(earth, mars)).toBe(1.81);
    expect(transferCost(belt, station)).toBe(0);

    const electronics = regionGood("electronics")!;
    const medicine = regionGood("medicineAdvanced")!;
    const grain = regionGood("grainEngineered")!;
    const metal = regionGood("metalCommon")!;
    const cloth = regionGood("cloth")!;

    expect(canShipGoodOffworld(electronics, earth, mars, "nearFuture")).toBe(true);
    expect(canShipGoodOffworld(medicine, earth, mars, "nearFuture")).toBe(true);
    expect(canShipGoodOffworld(grain, earth, mars, "nearFuture")).toBe(false);
    expect(canShipGoodOffworld(medicine, earth, outerMoon, "nearFuture")).toBe(false);
    expect(canShipGoodOffworld(cloth, earth, mars, "swordAndPlanet")).toBe(false);
    expect(canShipGoodOffworld(cloth, earthHub, mars, "swordAndPlanet")).toBe(true);
    expect(canShipGoodOffworld(electronics, earth, locked, "nearFuture")).toBe(false);

    // Zero-g belt <-> station in nearFuture allows bulky mineral transfers, not planetary launches or grain.
    expect(canShipGoodOffworld(metal, belt, station, "nearFuture")).toBe(true);
    expect(canShipGoodOffworld(metal, belt, earth, "nearFuture")).toBe(false);
    expect(canShipGoodOffworld(grain, belt, station, "nearFuture")).toBe(false);
  });

  it("scores regional prosperity and FMG-aligned corruption", () => {
    const highProsperity = computeRegionProsperity({
      localCoverage: 1,
      offworldCoverage: 1,
      access: 1,
      suitability: 80
    });
    const isolatedProsperity = computeRegionProsperity({
      localCoverage: 0.5,
      offworldCoverage: 0,
      access: 0.65,
      suitability: 30
    });
    expect(highProsperity).toBeGreaterThan(0.9);
    expect(isolatedProsperity).toBeLessThan(highProsperity);

    const capitalNation = computeRegionCorruption({
      regime: "nearFuture",
      polityKind: "nation",
      remoteness: 0,
      diverse: false,
      isPort: false,
      development: 70
    });
    const remoteCharterPort = computeRegionCorruption({
      regime: "shattered",
      polityKind: "charter",
      remoteness: 0.8,
      offworldOrigin: true,
      offworldGated: false,
      diverse: true,
      isPort: true,
      development: 35
    });
    expect(capitalNation).toBeGreaterThan(0);
    expect(capitalNation).toBeLessThan(0.25);
    expect(remoteCharterPort).toBeGreaterThan(capitalNation);
    expect(remoteCharterPort).toBeLessThanOrEqual(1);
  });

  it("reconciles nearFuture big-ticket routes across bodies, belts, and stations", () => {
    const earth = worldBody("earth", 1, 1, "terran");
    const luna = worldBody("luna", 1.05, 4, "lunar");
    const belt: Belt = { id: "belt-0", name: "Main Belt", innerAU: 2.2, outerAU: 3.0, composition: "metallic" };
    const station = createDefaultStructure("station", {
      id: "st-hub",
      name: "Belt Refinery",
      anchor: { type: "belt", beltId: belt.id },
      status: "active"
    }) as StationStructure;
    station.role = "shipyard";
    station.gravity = "zero_g";

    const society = generateSystemSociety({
      systemSeed: "nf-offworld-1",
      bodies: [earth, luna],
      homeworldId: "earth",
      regime: "nearFuture",
      systemPeople: 200_000,
      belts: [belt],
      structures: [station]
    });

    const offworld = society.offworld!;
    expect(offworld.gateways.earth?.offworldCapable).toBe(true);
    expect(offworld.gateways.luna?.offworldCapable).toBe(true);
    expect(offworld.gateways["st-hub"]?.offworldCapable).toBe(true);
    expect(offworld.routes.length).toBeGreaterThan(0);
    expect(offworld.routes.every(route => route.goodId !== "grainEngineered")).toBe(true);

    // Unpromoted port regions record partner links from active offworld routes.
    const port = society.bodies.earth!.regionMap!.regions.find(r => r.economyRole === "port");
    expect(port?.offworldLinks).toBeDefined();
    if (offworld.gateways["belt-0"]?.offworldCapable) {
      expect(
        offworld.routes.some(
          r => r.fromId === "belt-0" && r.toId === "st-hub" && (r.goodId === "metalCommon" || r.goodId === "partsBasic")
        )
      ).toBe(true);
    }
  });

  it("keeps swordAndPlanet surface-bound until an active structure unlocks offworld trade", () => {
    const jasoom = worldBody("jasoom", 1, 1, "terran");
    const barsoom = worldBody("barsoom", 1.2, 2, "martian");

    const closed = generateSystemSociety({
      systemSeed: "sp-gated-1",
      bodies: [jasoom, barsoom],
      homeworldId: "jasoom",
      regime: "swordAndPlanet",
      systemPeople: 150_000,
      coreWorlds: "several"
    });

    expect(closed.offworld?.gateways.jasoom?.offworldCapable).toBe(false);
    expect(closed.offworld?.gateways.barsoom?.offworldCapable).toBe(false);
    expect(closed.offworld?.routes).toEqual([]);

    // Force an unmet offworld need on barsoom's port to verify prosperity responds when the gate opens.
    for (const region of closed.bodies.barsoom!.regionMap!.regions) {
      region.produces = (region.produces ?? []).filter(id => id !== "tools");
    }
    const barsoomPort = closed.bodies.barsoom!.regionMap!.regions.find(r => r.economyRole === "port")!;
    barsoomPort.produces = ["grain"];
    barsoomPort.needs = ["tools"];
    const jasoomPort = closed.bodies.jasoom!.regionMap!.regions.find(r => r.economyRole === "port")!;
    jasoomPort.produces = ["tools"];
    reconcileSystemOffworldEconomy(closed, {});
    const closedProsperity = barsoomPort.prosperity!;
    expect(closed.offworld?.routes).toEqual([]);

    const skyHub = createDefaultStructure("orbital", {
      id: "orb-0",
      name: "Ether Dock",
      anchor: { type: "star", orbitAU: 1 },
      status: "active"
    });
    const opened = reconcileSystemOffworldEconomy(closed, { structures: [skyHub] });
    expect(opened.gateways.jasoom?.offworldCapable).toBe(true);
    expect(opened.gateways.barsoom?.offworldCapable).toBe(true);
    expect(opened.routes.some(r => r.fromId === "jasoom" && r.toId === "barsoom" && r.goodId === "tools")).toBe(true);
    expect(barsoomPort.prosperity!).toBeGreaterThan(closedProsperity);
    expect(barsoomPort.offworldLinks).toContain("jasoom");
  });

  it("allows shattered active stations to extract scrap from ruins while blocking ruins imports", () => {
    const cradle = worldBody("haven", 1, 2, "terran");
    const tomb = worldBody("tomb", 1.3, 5, "lunar");
    const scavenger = createDefaultStructure("station", {
      id: "st-scav",
      name: "Scavenger Relay",
      anchor: { type: "body", parentId: tomb.id, zone: "low" },
      status: "active"
    }) as StationStructure;
    scavenger.role = "mining";
    const research = createDefaultStructure("station", {
      id: "st-lab",
      name: "Dead Lab",
      anchor: { type: "star", orbitAU: 1.8 },
      status: "active"
    }) as StationStructure;
    research.role = "research";

    const society = generateSystemSociety({
      systemSeed: "shattered-scav-1",
      bodies: [cradle, tomb],
      homeworldId: "haven",
      regime: "shattered",
      systemPeople: 40_000,
      structures: [scavenger, research]
    });

    const offworld = society.offworld!;
    expect(offworld.gateways.tomb?.offworldCapable).toBe(false);
    expect(offworld.gateways.tomb?.gateReason).toContain("ruins");
    expect(offworld.gateways.tomb?.imports).toEqual([]);
    expect(offworld.gateways["st-scav"]?.offworldCapable).toBe(true);
    expect(offworld.gateways["st-lab"]?.offworldCapable).toBe(false);
    expect(offworld.routes.some(r => r.fromId === "tomb" && r.toId === "st-scav" && r.goodId === "scrap")).toBe(true);
  });

  it("preserves measured surface prosperity while propagating measured exports to unpromoted bodies", () => {
    const home = worldBody("home", 1, 1, "terran");
    const colony = worldBody("colony", 1.2, 4, "lunar");
    const society = generateSystemSociety({
      systemSeed: "measured-sync-1",
      bodies: [home, colony],
      homeworldId: "home",
      regime: "nearFuture",
      systemPeople: 120_000
    });

    const homeMap = society.bodies.home!.regionMap!;
    const homePort = homeMap.regions.find(r => r.economyRole === "port")!;
    homeMap.measured = true;
    homePort.prosperity = 0.42;
    homePort.produces = ["electronics"];
    homePort.exportGoods = ["electronics"];

    const colonyPort = society.bodies.colony!.regionMap!.regions.find(r => r.economyRole === "port")!;
    colonyPort.produces = ["fuelCells"];
    colonyPort.needs = ["electronics"];

    const offworld = reconcileSystemOffworldEconomy(society, {});
    expect(homePort.prosperity).toBe(0.42);
    expect(offworld.gateways.home?.measured).toBe(true);
    expect(offworld.routes.some(r => r.fromId === "home" && r.toId === "colony" && r.goodId === "electronics")).toBe(
      true
    );
    expect(colonyPort.offworldLinks).toContain("home");
  });

  it("integrates active docked port vessels into body gravity cost, belt gates, and vessel gateways", async () => {
    const { createDefaultVessel } = await import("@/model/astral/sector-vessels");
    const home = worldBody("home", 1, 1, "terran");
    const belts = [{ id: "belt-0", name: "Ore Ring", innerAU: 2.2, outerAU: 2.8, composition: "metallic" as const }];
    const society = generateSystemSociety({
      systemSeed: "vessel-econ-1",
      bodies: [home],
      homeworldId: "home",
      regime: "shattered",
      systemPeople: 40_000,
      belts
    });

    const baseline = reconcileSystemOffworldEconomy(society, { belts });
    const baseHomeGravity = baseline.gateways.home!.gravityCost;
    expect(baseline.gateways["belt-0"]?.offworldCapable).toBe(false);

    const portVessel = createDefaultVessel("worldship", {
      id: "vessel-dock",
      name: "Vanguard Hull",
      location: { kind: "system", burgId: 1, anchor: { type: "body", parentId: "home", zone: "high" } }
    });
    const dormantVessel = createDefaultVessel("foundry", {
      id: "vessel-dormant",
      name: "Dead Hulk",
      status: "derelict",
      location: { kind: "system", burgId: 1, anchor: { type: "belt", beltId: "belt-0" } }
    });

    const withDormant = reconcileSystemOffworldEconomy(society, {
      belts,
      vessels: [portVessel, dormantVessel]
    });

    expect(withDormant.gateways["vessel-dock"]).toMatchObject({
      nodeId: "vessel-dock",
      kind: "vessel",
      name: "Vanguard Hull",
      gravityCost: 0,
      offworldCapable: true
    });
    expect(withDormant.gateways["vessel-dormant"]?.offworldCapable).toBe(false);
    expect(withDormant.gateways.home?.gravityCost).toBeLessThan(baseHomeGravity);
    expect(withDormant.gateways["belt-0"]?.offworldCapable).toBe(false);

    const activeBeltVessel = { ...dormantVessel, id: "vessel-belt-active", status: "active" as const };
    const withActiveBelt = reconcileSystemOffworldEconomy(society, {
      belts,
      vessels: [portVessel, activeBeltVessel]
    });
    expect(withActiveBelt.gateways["belt-0"]?.offworldCapable).toBe(true);
  });
});
