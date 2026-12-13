import { describe, expect, it } from "vitest";
import { BUNDLED_DOCS } from "./bundled";
import type { UnitType } from "./roster-content";
import { validateAndResolve } from "./roster-content";
import { SPACE_CLASSES, spaceStatsOf } from "./space-classes";

const unit = (overrides: Partial<UnitType> = {}): UnitType => ({
  id: "frigate",
  name: "Frigate",
  category: "artillery",
  quantity: 100,
  men: 100,
  blocks: 0.1,
  attack: 1,
  defense: 1,
  charge: 0,
  missile: 0,
  cost: 1,
  upkeep: 1,
  ...overrides
});

describe("ship classes", () => {
  it("reads hull, speed and range from the class, then the roster override", () => {
    const stats = spaceStatsOf(unit({ space: { class: "frigate" } }));
    expect(stats).toMatchObject({
      class: "frigate",
      role: "corvette",
      attack: 11,
      defense: 12,
      speed: 4.5,
      range: 160
    });
    expect(spaceStatsOf(unit({ space: { class: "frigate", attack: 20 } })).attack).toBe(20);
  });

  it("keeps a class for every role", () => {
    const roles = new Set(Object.values(SPACE_CLASSES).map(stats => stats.role));
    expect(roles).toEqual(new Set(["fighter", "corvette", "capital", "carrier", "support"]));
  });

  it("resolves the federation class ladder", () => {
    const { content, errors } = validateAndResolve(BUNDLED_DOCS);
    expect(errors).toEqual([]);
    const roster = content?.rosters.scifiFederationBase;
    expect(roster).toBeDefined();
    expect(roster?.spaceClasses).toMatchObject({
      fighter: "starflare_interceptors",
      corvette: "crimson_corvettes",
      frigate: "accord_frigates",
      destroyer: "concord_destroyers",
      cruiser: "explorer_cruisers",
      carrier: "concord_fleet_bastion",
      battleship: "federation_battleships",
      dreadnought: "federation_dreadnoughts",
      support: "khemari_psionic_web"
    });
    for (const [cls, id] of Object.entries(roster?.spaceClasses ?? {})) {
      expect(roster?.units[id]?.space?.class, `${cls} -> ${id}`).toBe(cls);
    }
  });
});
