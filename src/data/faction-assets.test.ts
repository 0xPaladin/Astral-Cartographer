import { describe, expect, it } from "vitest";
import type { FactionAssetDef } from "@/types/factions";
import {
  factionAssetCapacityCost,
  factionAssetCapacityImpact,
  factionAssetCapacityUpkeep,
  factionAssetCapacityYield,
  getAllFactionAssets,
  getFactionAsset,
  getFactionAssetsByTrack
} from "./faction-assets";

describe("FACTION_ASSETS_CATALOG", () => {
  it("contains at least 20 defined assets across multiple tracks", () => {
    const assets = getAllFactionAssets();
    expect(assets.length).toBeGreaterThanOrEqual(20);
  });

  it("assigns valid tiers and costs to each asset", () => {
    for (const asset of getAllFactionAssets()) {
      expect([1, 2, 3]).toContain(asset.tier);
      expect(asset.cost).toBeGreaterThan(0);
      expect(asset.name).toBeTruthy();
      expect(asset.description).toBeTruthy();
    }
  });

  it("looks up assets by ID and track correctly", () => {
    const tradeDepot = getFactionAsset("trade_depot");
    expect(tradeDepot).toBeDefined();
    expect(tradeDepot?.track).toBe("commercial");
    expect(tradeDepot?.tier).toBe(1);

    const commercialAssets = getFactionAssetsByTrack("commercial");
    expect(commercialAssets.length).toBeGreaterThanOrEqual(3);
    expect(commercialAssets.map(a => a.id)).toContain("grand_exchange");
  });

  it("prices non-market works in capacity", () => {
    const depot = getFactionAsset("trade_depot")!;
    expect(factionAssetCapacityCost(depot)).toBe(0.5);
    expect(factionAssetCapacityUpkeep(depot)).toBe(0.02);
    expect(factionAssetCapacityYield(depot)).toBe(0.04);
    expect(factionAssetCapacityImpact(depot).capacity).toBe(0.02);
  });

  it("falls back to tier defaults for assets without authored capacity values", () => {
    const fallback = { tier: 2, yields: {} } as unknown as FactionAssetDef;
    expect(factionAssetCapacityCost(fallback)).toBe(1.2);
    expect(factionAssetCapacityUpkeep(fallback)).toBe(0.05);
    expect(factionAssetCapacityYield(fallback)).toBe(0.06);
  });

  it("gives every catalog asset a positive capacity cost and upkeep", () => {
    for (const asset of getAllFactionAssets()) {
      expect(factionAssetCapacityCost(asset)).toBeGreaterThan(0);
      expect(factionAssetCapacityUpkeep(asset)).toBeGreaterThan(0);
    }
  });
});
