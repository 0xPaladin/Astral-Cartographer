import { describe, expect, it } from "vitest";
import { createSupport } from "@/data/battle-options";
import { genericUnitTypes } from "@/data/generic-units";
import type { UnitCategory, UnitType } from "@/data/roster-content";
import { type BattleRegiment, Battles } from "@/model/political/battle/battle";
import type { BattleUnit } from "@/model/political/battle/battle-unit";
import { Battlefields } from "@/model/political/battle/battlefield";
import { Support, supportEffects, supportFromUnits } from "@/model/political/battle/support";
import { getAstralMilitaryUnits } from "@/model/political/military-units";
import type { ArmyUnit } from "@/types/battle";

const type = (id: string, category: UnitCategory, ground: UnitType["ground"], men = 100): UnitType =>
  ({
    id,
    name: id,
    category,
    men,
    quantity: men,
    blocks: 1,
    attack: 10,
    defense: 10,
    charge: 0,
    missile: 0,
    cost: 1,
    upkeep: 0.01,
    ground
  }) as UnitType;

const TYPES: Record<string, UnitType> = {
  gun: type("gun", "artillery", { class: "selfPropelledGun" }),
  jet: type("jet", "cavalry", { class: "fighterBomber" }),
  drone: type("drone", "ranged", { class: "drone" }),
  jammer: type("jammer", "ranged", { class: "ewTeam" }),
  trucks: type("trucks", "melee", { class: "supplyColumn" }),
  rifle: type("rifle", "ranged", { class: "rifleInfantry" })
};

const unit = (name: string, typeName: string, range = 0): BattleUnit => ({
  name,
  type: typeName,
  crew: 1,
  attack: 10,
  defense: 10,
  speed: 4.3,
  range,
  morale: 1,
  ammo: 10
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

const army = (typeName: string, count = 1): ArmyUnit[] =>
  Array.from({ length: count }, () => ({ type: typeName, count: TYPES[typeName]!.men, exp: 0 }));

const battleWith = (
  attackerSupport = createSupport(),
  defenderSupport = createSupport(),
  type: "field" | "ambush" = "field"
) =>
  Battles.create({
    type,
    name: "Support test",
    place: null,
    x: 0,
    y: 0,
    cell: 0,
    axis: 0,
    era: "modern",
    support: { attackers: attackerSupport, defenders: defenderSupport },
    field: Battlefields.createEmpty(),
    units: [
      { ...unit("rifle", "ranged", 500), groundClass: "rifleInfantry", groundRole: "infantry" },
      { ...unit("gun", "machinery", 2000), groundClass: "selfPropelledGun", groundRole: "artillery" }
    ],
    populationScale: 1,
    attackers: [regiment(1, 1, "Red", { rifle: 600, gun: 1200 })],
    defenders: [regiment(2, 1, "Blue", { rifle: 600, gun: 1200 })]
  });

describe("combined-arms support", () => {
  it("raises pools from the roles a side fields", () => {
    const support = supportFromUnits(
      [...army("gun", 2), ...army("jet"), ...army("drone"), ...army("jammer"), ...army("trucks")],
      TYPES
    );
    expect(support.artillery).toBeGreaterThan(0);
    expect(support.air).toBeGreaterThan(0);
    expect(support.recon).toBeGreaterThan(0);
    expect(support.ew).toBeGreaterThan(0);
    expect(support.supply).toBeGreaterThan(0.7);
  });

  it("raises support from the Astral branches", () => {
    const types = genericUnitTypes(getAstralMilitaryUnits(), 85);
    const units = ["artillery", "aviation", "survey", "logistics", "marines"].map(type => ({
      type,
      count: types[type]!.men,
      exp: 0
    }));
    const support = supportFromUnits(units, types);
    expect(support.artillery).toBeGreaterThan(0);
    expect(support.air).toBeGreaterThan(0);
    expect(support.supply).toBeGreaterThan(0.7);
  });

  it("lets SEAD open the air-defence envelope and air superiority add power", () => {
    const enemy = createSupport({ antiAir: 3, air: 1 });
    const blind = supportEffects(createSupport({ air: 4 }), enemy, "modern");
    const sead = supportEffects(createSupport({ air: 4, ew: 1 }), enemy, "modern");
    expect(sead.attack).toBeGreaterThan(blind.attack);

    const inferior = supportEffects(createSupport({ air: 2 }), createSupport({ air: 4 }), "modern");
    const superior = supportEffects(createSupport({ air: 4 }), createSupport({ air: 1 }), "modern");
    expect(superior.attack).toBeGreaterThan(inferior.attack);
    expect(superior.labels).toContain("air superiority");
  });

  it("degrades power by enemy EW and by low supply", () => {
    const base = supportEffects(createSupport({ artillery: 2, supply: 1 }), createSupport(), "modern");
    const jammed = supportEffects(createSupport({ artillery: 2, supply: 1 }), createSupport({ ew: 2 }), "modern");
    const starved = supportEffects(createSupport({ artillery: 2, supply: 0 }), createSupport(), "modern");
    expect(jammed.attack).toBeLessThan(base.attack);
    expect(starved.attack).toBeLessThan(base.attack);
  });

  it("spends a mission, lands it and suppresses the target", () => {
    const battle = battleWith(createSupport({ artillery: 2 }));
    const target = battle.battalions.find(battalion => battalion.side === "defenders")!;
    const before = target.troops;
    const mission = Support.requestMission(battle, "attackers", "artillery", target.id);
    expect(mission).not.toBeNull();
    expect(battle.support.attackers.artillery).toBe(1);

    battle.tick = mission!.due;
    Support.tick(battle);
    expect(target.troops).toBeLessThan(before);
    expect(target.suppression).toBeGreaterThan(0);
    expect(battle.supportMissions).toHaveLength(0);
  });

  it("lets recon mark a target and EW delay enemy missions", () => {
    const battle = battleWith(createSupport({ recon: 1, ew: 1 }), createSupport({ artillery: 1 }));
    const foe = battle.battalions.find(battalion => battalion.side === "defenders")!;
    const enemyMission = Support.requestMission(battle, "defenders", "artillery", battle.battalions[0]!.id)!;
    const recon = Support.requestMission(battle, "attackers", "recon", foe.id)!;
    battle.tick = recon.due;
    Support.tick(battle);
    expect(battle.supportRecon.attackers).toBe(foe.id);

    const before = enemyMission.due;
    const ew = Support.requestMission(battle, "attackers", "ew", foe.id)!;
    battle.tick = ew.due;
    Support.tick(battle);
    expect(enemyMission.due).toBe(before + 8);
  });

  it("lets counter-battery take a hostile artillery mission", () => {
    const battle = battleWith(createSupport({ artillery: 1 }), createSupport({ artillery: 2 }));
    const gun = battle.battalions.find(battalion => battalion.side === "defenders" && battalion.unit === "gun")!;
    const mission = Support.requestMission(battle, "attackers", "artillery", gun.id)!;
    battle.tick = mission.due;
    Support.tick(battle);
    expect(battle.support.defenders.artillery).toBe(1);
  });

  it("lets recon spot an ambush before it springs", () => {
    const battle = battleWith(createSupport({ recon: 1 }), createSupport(), "ambush");
    const foe = battle.battalions.find(battalion => battalion.side === "defenders")!;
    const mission = Support.requestMission(battle, "attackers", "recon", foe.id)!;
    battle.tick = mission.due;
    Support.tick(battle);
    expect(battle.engaged).toBe(mission.due);
  });
});
