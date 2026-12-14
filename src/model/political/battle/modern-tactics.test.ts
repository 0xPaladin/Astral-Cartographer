import { describe, expect, it } from "vitest";
import type { BattleSupport } from "@/data/battle-options";
import { BATTLE_TYPE_LABELS } from "@/data/id-labels";
import { defineBattleType } from "@/model/battle/tactical/type";
import { type BattleRegiment, Battles } from "@/model/political/battle/battle";
import type { BattleUnit } from "@/model/political/battle/battle-unit";
import { Battlefields } from "@/model/political/battle/battlefield";
import { MEDIEVAL_TACTICS, MODERN_TACTICS, TACTICS } from "@/model/political/battle/formations";
import { Generals } from "@/model/political/battle/general";

const unit = (name: string, type: string, groundRole?: BattleUnit["groundRole"]): BattleUnit => ({
  name,
  type,
  crew: 1,
  attack: 10,
  defense: 10,
  speed: 4.3,
  range: type === "ranged" ? 500 : 0,
  morale: 1,
  ...(groundRole ? { groundRole } : {})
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

const battle = (era: "medieval" | "modern", type: "field" | "meeting" = "field") =>
  Battles.create({
    type,
    name: "Tactics test",
    place: null,
    x: 0,
    y: 0,
    cell: 0,
    axis: 0,
    era,
    field: Battlefields.createEmpty(),
    units: [
      unit("rifle", "ranged", "infantry"),
      unit("tank", "machinery", "armor"),
      unit("jet", "mounted", "aviation")
    ],
    populationScale: 1,
    attackers: [regiment(1, 1, "Red", { rifle: 600, tank: 300, jet: 100 })],
    defenders: [regiment(2, 1, "Blue", { rifle: 600, tank: 300, jet: 100 })]
  });

const support = (overrides: Partial<BattleSupport> = {}): BattleSupport => ({
  artillery: 0,
  air: 0,
  recon: 0,
  ew: 0,
  supply: 0.8,
  antiAir: 0,
  ...overrides
});

describe("phase 3: era-filtered tactics and modern battle types", () => {
  it("offers modern tactics in a modern ground battle", () => {
    const b = battle("modern", "meeting");
    const attacker = Generals.getTactics(b, "attackers");
    const defender = Generals.getTactics(b, "defenders");
    expect(attacker).toContain("fireAndManoeuvre");
    expect(attacker).toContain("mechanisedAssault");
    expect(attacker).toContain("airmobileAssault");
    expect(defender).toContain("dugIn");
    expect(defender).toContain("hastyDefence");
    for (const tactic of [...attacker, ...defender]) {
      expect(MODERN_TACTICS).toContain(tactic);
      expect(MEDIEVAL_TACTICS).not.toContain(tactic);
      expect(TACTICS[tactic]).toBeTruthy();
    }
  });

  it("keeps the medieval tactics in a medieval battle", () => {
    const b = battle("medieval", "field");
    const attacker = Generals.getTactics(b, "attackers");
    expect(attacker.length).toBeGreaterThan(0);
    for (const tactic of attacker) expect(MODERN_TACTICS).not.toContain(tactic);
  });

  it("chooses modern battle types from the approach", () => {
    const modifiers = {
      walls: 0,
      defenderEncamped: false,
      defenderAmbushed: false,
      attackerCrossedRiver: false,
      labels: []
    };
    expect(defineBattleType({ assault: false, modifiers }, { era: "modern" })).toBe("meeting");
    expect(
      defineBattleType({ assault: false, modifiers: { ...modifiers, defenderEncamped: true } }, { era: "modern" })
    ).toBe("hastyDefence");
    expect(
      defineBattleType({ assault: false, modifiers: { ...modifiers, defenderAmbushed: true } }, { era: "modern" })
    ).toBe("ambush");
    expect(defineBattleType({ assault: false, modifiers }, { era: "medieval" })).toBe("field");
    expect(BATTLE_TYPE_LABELS.meeting).toBeTruthy();
    expect(BATTLE_TYPE_LABELS.hastyDefence).toBeTruthy();
    expect(BATTLE_TYPE_LABELS.urban).toBeTruthy();
  });

  it("keeps modern tactics valid with support pools present", () => {
    const b = battle("modern", "meeting");
    b.support.attackers = support({ artillery: 2, air: 1, recon: 1 });
    b.support.defenders = support({ antiAir: 2 });
    expect(Generals.getTactics(b, "attackers").every(tactic => TACTICS[tactic])).toBe(true);
  });
});
