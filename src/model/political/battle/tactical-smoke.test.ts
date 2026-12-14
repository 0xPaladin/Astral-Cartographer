import { describe, expect, it } from "vitest";
import { type BattleRegiment, Battles } from "@/model/political/battle/battle";
import type { BattleUnit } from "@/model/political/battle/battle-unit";
import { Battlefields } from "@/model/political/battle/battlefield";

const unit = (name: string, type: string, range = 0): BattleUnit => ({
  name,
  type,
  crew: 1,
  attack: 1,
  defense: 1,
  speed: 4.3,
  range,
  morale: 1
});

const regiment = (state: number, i: number, name: string, troops: Record<string, number>): BattleRegiment => ({
  state,
  i,
  name,
  icon: "",
  troops,
  upkeep: 1,
  stability: 0.5,
  distance: 0
});

describe("tactical battle smoke", () => {
  it("carries ground classes into a modern battle and suppresses the foe", () => {
    const rifle: BattleUnit = {
      ...unit("rifle", "ranged", 500),
      groundClass: "rifleInfantry",
      groundRole: "infantry",
      armor: 0,
      penetration: 8,
      suppression: 0.5,
      indirectRange: 0
    };
    const battle = Battles.create({
      type: "field",
      name: "Modern smoke",
      place: null,
      x: 0,
      y: 0,
      cell: 0,
      axis: 0,
      era: "modern",
      field: Battlefields.createEmpty(),
      units: [rifle],
      populationScale: 1,
      attackers: [regiment(1, 1, "Red", { rifle: 600 })],
      defenders: [regiment(2, 1, "Blue", { rifle: 600 })]
    });
    battle.rehearsal = true;
    expect(battle.era).toBe("modern");
    expect(battle.battalions.every(battalion => battalion.groundClass === "rifleInfantry")).toBe(true);

    let peak = 0;
    for (let tick = 0; tick < 80; tick++) {
      Battles.tick(battle);
      peak = Math.max(peak, ...battle.battalions.map(battalion => battalion.suppression));
    }
    expect(peak).toBeGreaterThan(0);
  });

  it("builds battalions and advances a tick", () => {
    const battle = Battles.create({
      type: "field",
      name: "Smoke test",
      place: null,
      x: 0,
      y: 0,
      cell: 0,
      axis: 0,
      field: Battlefields.createEmpty(),
      units: [unit("infantry", "melee"), unit("archers", "ranged", 160)],
      populationScale: 1,
      attackers: [regiment(1, 1, "Red", { infantry: 600, archers: 200 })],
      defenders: [regiment(2, 1, "Blue", { infantry: 500, archers: 300 })]
    });
    battle.rehearsal = true;

    expect(battle.battalions.length).toBeGreaterThan(0);
    expect(battle.field.width).toBeGreaterThan(0);

    Battles.tick(battle);

    expect(battle.tick).toBe(1);
  });
});
