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
