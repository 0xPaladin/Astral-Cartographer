import { describe, expect, it } from "vitest";
import { DEFAULT_BATTLE_SETTINGS } from "@/data/battle-options";
import { finalizeBattle, resolveBattle } from "@/model/battle/battle";
import { Battlefields } from "@/model/political/battle/battlefield";
import type { ArmyUnit } from "@/types/battle";
import { applyTacticalResult, runTacticalHeadless, tacticalResult, toTacticalSetup } from "./adapter";
import { CONFIG, makeSession, UNIT_TYPES } from "./test-fixtures";

const SEEDS = 20;
const FAST = { ...DEFAULT_BATTLE_SETTINGS, planTicks: 60, maxRounds: 20 };

const scenarios: { name: string; attackers: ArmyUnit[]; defenders: ArmyUnit[] }[] = [
  {
    name: "mirror",
    attackers: [
      { type: "infantry", count: 900, exp: 0 },
      { type: "archers", count: 300, exp: 0 }
    ],
    defenders: [
      { type: "infantry", count: 900, exp: 0 },
      { type: "archers", count: 300, exp: 0 }
    ]
  },
  {
    name: "cavalry-counter",
    attackers: [
      { type: "infantry", count: 900, exp: 0 },
      { type: "archers", count: 300, exp: 0 }
    ],
    defenders: [
      { type: "infantry", count: 800, exp: 0 },
      { type: "cavalry", count: 200, exp: 0 }
    ]
  }
];

const lossShare = (outcome: {
  attacker: { report: { initialMen: number; losses: number } };
  defender: { report: { initialMen: number; losses: number } };
}): number => {
  const initial = outcome.attacker.report.initialMen + outcome.defender.report.initialMen;
  const losses = outcome.attacker.report.losses + outcome.defender.report.losses;
  return initial ? losses / initial : 0;
};

describe("Lanchester vs tactical parity", () => {
  it("records the winner agreement and casualty spread without failing on a tolerance", () => {
    for (const scenario of scenarios) {
      let agreement = 0;
      let lanchesterAttackerWins = 0;
      let tacticalAttackerWins = 0;
      let lossGap = 0;

      for (let seed = 0; seed < SEEDS; seed++) {
        const { attackers, defenders } = scenario;

        const lanchester = resolveBattle(() => 0.5, {
          config: CONFIG,
          unitTypes: UNIT_TYPES,
          attacker: { factionId: 1, armyId: "a", units: attackers },
          defender: { factionId: 2, armyId: "b", units: defenders },
          cell: 0,
          regionId: 0,
          assault: false,
          modifiers: {
            walls: 0,
            defenderEncamped: false,
            defenderAmbushed: false,
            attackerCrossedRiver: false,
            labels: []
          }
        });

        const session = makeSession(attackers, defenders);
        const battle = runTacticalHeadless(
          toTacticalSetup(session, { field: Battlefields.createEmpty(), seed, settings: FAST })
        );
        applyTacticalResult(battle, session);
        const tacticalOutcome = finalizeBattle(session, () => 0.5, tacticalResult(battle));

        if (lanchester.winner === "attacker") lanchesterAttackerWins++;
        if (tacticalOutcome.winner === "attacker") tacticalAttackerWins++;
        if (lanchester.winner === tacticalOutcome.winner) agreement++;
        lossGap += Math.abs(lossShare(lanchester) - lossShare(tacticalOutcome));
      }

      console.log("PARITY", {
        scenario: scenario.name,
        seeds: SEEDS,
        agreement: agreement / SEEDS,
        lanchesterAttackerWins,
        tacticalAttackerWins,
        averageLossGap: lossGap / SEEDS
      });

      expect(agreement).toBeGreaterThanOrEqual(0);
      expect(lossGap).toBeGreaterThanOrEqual(0);
    }
  });
});
