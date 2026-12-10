import { describe, expect, it } from "vitest";
import { regionGood } from "@/model/system/region-goods";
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
  structureOrbitAU,
  transferCost
} from "@/model/system/wildland-economy";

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
});
