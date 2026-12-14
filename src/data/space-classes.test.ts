import { describe, expect, it } from "vitest";
import { BUNDLED_DOCS } from "./bundled";
import type { UnitType } from "./roster-content";
import { validateAndResolve } from "./roster-content";
import {
  regimentFitsTheatre,
  SPACE_CLASSES,
  spaceStatsOf,
  supportsTheatre,
  theatreForForces,
  unitDomain
} from "./space-classes";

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

  it("separates ground, space and dual units", () => {
    expect(unitDomain(unit({ domain: "ground" }))).toBe("ground");
    expect(unitDomain(unit({ domain: "space" }))).toBe("space");
    expect(unitDomain(unit({ space: { class: "frigate" } }))).toBe("space");
    expect(unitDomain(unit())).toBe("dual");
    expect(supportsTheatre(unit({ domain: "ground" }), "space")).toBe(false);
    expect(supportsTheatre(unit({ domain: "dual" }), "space")).toBe(true);
    expect(supportsTheatre(unit({ space: { class: "frigate" } }), "ground")).toBe(false);
  });

  it("picks the theatre from the engaged forces", () => {
    expect(theatreForForces([{ n: 0 }, { n: 1 }])).toBe("space");
    expect(theatreForForces([{ n: 0 }, { n: 0 }])).toBe("ground");
  });

  it("only drafts a regiment into a matching theatre with a usable block", () => {
    const types = {
      frigate: unit({ domain: "space" }),
      marine: unit({ domain: "dual" }),
      guard: unit({ domain: "ground" })
    };
    expect(regimentFitsTheatre({ n: 1, units: [{ type: "frigate", hp: 1 }] }, types, "space")).toBe(true);
    expect(regimentFitsTheatre({ n: 0, units: [{ type: "frigate", hp: 1 }] }, types, "space")).toBe(false);
    expect(regimentFitsTheatre({ n: 1, units: [{ type: "frigate", hp: 1 }] }, types, "ground")).toBe(false);
    expect(regimentFitsTheatre({ n: 1, units: [{ type: "marine", hp: 1 }] }, types, "space")).toBe(true);
    expect(regimentFitsTheatre({ n: 0, units: [{ type: "guard", hp: 1 }] }, types, "ground")).toBe(true);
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
      expect(roster?.units[id]?.domain, `${cls} -> ${id} domain`).toBe("space");
    }
    expect(roster?.units.boarding_marines?.domain).toBe("dual");
    expect(roster?.units.tidal_guard?.domain).toBe("ground");
    expect(roster?.units.planetary_sec?.domain).toBe("ground");
  });
});
