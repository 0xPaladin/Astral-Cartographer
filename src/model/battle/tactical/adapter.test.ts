import { describe, expect, it } from "vitest";
import { DEFAULT_BATTLE_SETTINGS } from "@/data/battle-options";
import { finalizeBattle } from "@/model/battle/battle";
import { Battles } from "@/model/political/battle/battle";
import { Battlefields } from "@/model/political/battle/battlefield";
import { applyTacticalResult, runTacticalHeadless, tacticalResult, toTacticalSetup } from "./adapter";
import { makeSession, men } from "./test-fixtures";

const FAST = { ...DEFAULT_BATTLE_SETTINGS, planTicks: 60, maxRounds: 20, fortune: 0 };

const armies = () => ({
  attackers: [
    { type: "infantry", count: 900, exp: 0 },
    { type: "archers", count: 300, exp: 0 }
  ],
  defenders: [
    { type: "infantry", count: 800, exp: 0 },
    { type: "archers", count: 200, exp: 0 }
  ]
});

describe("tactical adapter", () => {
  it("builds the tactical setup from the fork's session", () => {
    const { attackers, defenders } = armies();
    const session = makeSession(attackers, defenders);
    session.attacker.name = "1st Army";
    const setup = toTacticalSetup(session, {
      field: Battlefields.createEmpty(),
      seed: 7,
      populationScale: 1000,
      settings: FAST
    });

    expect(setup.type).toBe("field");
    expect(setup.seed).toBe(7);
    expect(setup.populationScale).toBe(1000);
    expect(setup.attackers[0]!.name).toBe("1st Army");
    expect(setup.attackers[0]!.troops).toEqual({ infantry: 900, archers: 300 });
    expect(setup.defenders[0]!.troops).toEqual({ infantry: 800, archers: 200 });
    expect(setup.units.map(unit => unit.name).sort()).toEqual(["archers", "infantry"]);
    expect(setup.units.find(unit => unit.name === "archers")).toMatchObject({ type: "ranged", range: 140 });
  });

  it("uses a space field and doctrine for a sector-scale battle", () => {
    const { attackers, defenders } = armies();
    const session = makeSession(attackers, defenders, { walls: 2 });
    const setup = toTacticalSetup(session, { theatre: "space", doctrine: "line", seed: 3, settings: FAST });
    expect(setup.type).toBe("void");
    expect(setup.theatre).toBe("space");
    expect(setup.doctrine).toBe("line");
    expect(setup.field.open).toBe("space");
    expect(setup.field.seed).toBe(3);
    expect(setup.populationScale).toBe(10);
  });

  it("uses the missile doctrine's type and keeps ground battles unchanged", () => {
    const { attackers, defenders } = armies();
    const session = makeSession(attackers, defenders);
    expect(toTacticalSetup(session, { theatre: "space", doctrine: "missile" }).type).toBe("missile");
    expect(toTacticalSetup(session, { field: Battlefields.createEmpty() }).type).toBe("field");
  });

  it("resolves headlessly, writes losses back and finalizes with the tactical winner", () => {
    const { attackers, defenders } = armies();
    const session = makeSession(attackers, defenders);
    const setup = toTacticalSetup(session, { field: Battlefields.createEmpty(), seed: 7, settings: FAST });
    const initial = men(session.attackerUnits);
    const battle = runTacticalHeadless(setup);

    expect(battle.result).not.toBeNull();
    const tactical = tacticalResult(battle);
    const left = Battles.getTroops(battle, "attackers").left;

    applyTacticalResult(battle, session);
    expect(men(session.attackerUnits)).toBe(left);
    expect(men(session.attackerUnits)).toBeLessThanOrEqual(initial);
    expect(session.status).not.toBe("active");

    const outcome = finalizeBattle(session, () => 0.5, tactical);
    expect(outcome.winner).toBe(tactical.winner);
    expect(outcome.summary.rounds).toBe(battle.round);
    expect(outcome.attacker.report.survivors).toBe(left);
    expect(outcome.attacker.report.losses).toBe(initial - left);
  });

  it("is deterministic for a fixed seed", () => {
    const run = () => {
      const { attackers, defenders } = armies();
      const session = makeSession(attackers, defenders);
      const battle = runTacticalHeadless(
        toTacticalSetup(session, { field: Battlefields.createEmpty(), seed: 42, settings: FAST })
      );
      return {
        winner: tacticalResult(battle).winner,
        rounds: battle.round,
        attackers: Battles.getTroops(battle, "attackers"),
        defenders: Battles.getTroops(battle, "defenders")
      };
    };

    expect(run()).toEqual(run());
  });

  it("keeps the Lanchester error for an unknown unit type", () => {
    const { attackers, defenders } = armies();
    const session = makeSession(attackers, defenders);
    session.attackerUnits[0]!.type = "ghost";

    expect(() => toTacticalSetup(session, { field: Battlefields.createEmpty() })).toThrow(
      "battle: unknown unit type 'ghost' — content validation gap"
    );
  });
});
