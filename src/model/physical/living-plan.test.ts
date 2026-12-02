// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { noFinance } from "@/model/political/states-generator";
import { parseHistory, serializeHistory } from "@/services/io/epochs-format";
import type { StateAgenda } from "@/types/living";
import { Living } from "./living-generator";

/** The shared fixture shape of living-generator.test.ts, rebuilt per run for determinism checks. */
function buildWorld(): void {
  globalThis.options = {
    map: {
      seed: "test-living-seed",
      goods: [],
      population: { ruralFactor: 1, urbanization: 1 },
      lore: {
        name: "Test World",
        description: "",
        calendar: { year: 1000, era: "Age of Dawn", eraShort: "AD" },
        history: { span: 500, realms: 0, density: 1, echoes: false, renames: false, mode: "archaeologist" }
      }
    },
    generation: {
      cultures: { traits: true },
      states: { limit: 4, sizeVariety: 2, growthRate: 1 }
    }
  } as unknown as typeof options;

  globalThis.pack = {
    cells: {
      i: [0, 1, 2, 3, 4, 5],
      state: new Uint16Array([0, 1, 1, 2, 0, 0]),
      province: new Uint16Array([0, 1, 1, 2, 0, 0]),
      pop: [0, 120, 100, 90, 20, 15],
      culture: [0, 1, 1, 2, 1, 3],
      religion: [0, 1, 1, 2, 2, 3],
      h: [10, 30, 25, 35, 20, 18],
      biome: [1, 1, 1, 1, 1, 1],
      burg: [0, 1, 0, 2, 3, 0],
      c: [[1], [0, 2], [1, 3], [2, 4], [3, 5], [4]],
      p: [
        [0, 0],
        [10, 10],
        [20, 20],
        [30, 30],
        [40, 40],
        [50, 50]
      ],
      r: [0, 0, 0, 0, 0, 0]
    },
    cultures: [
      { i: 0, name: "Wildlands", base: 0, center: 0 },
      { i: 1, name: "Aeloran (Human)", base: 0, center: 1, alignment: "good" },
      { i: 2, name: "Kazad (Dwarven)", base: 0, center: 3, alignment: "lawful" },
      { i: 3, name: "Steppe (Nomadic)", base: 0, center: 5, alignment: "chaotic" }
    ],
    religions: [
      { i: 0, name: "No religion" },
      { i: 1, name: "Solar Church" },
      { i: 2, name: "Stone Ancestors" },
      { i: 3, name: "Sky Spirits" }
    ],
    burgs: [
      { i: 0 },
      {
        i: 1,
        name: "Aelor",
        cell: 1,
        x: 10,
        y: 10,
        state: 1,
        culture: 1,
        population: 18,
        capital: 1,
        walls: 1,
        plaza: 1,
        temple: 1,
        citadel: 1
      },
      {
        i: 2,
        name: "Khazad",
        cell: 3,
        x: 30,
        y: 30,
        state: 2,
        culture: 2,
        population: 6,
        capital: 1,
        walls: 1,
        plaza: 0,
        temple: 0,
        citadel: 0
      },
      {
        i: 3,
        name: "Kinborough",
        cell: 4,
        x: 40,
        y: 40,
        state: 0,
        culture: 1,
        population: 2.5,
        capital: 0,
        walls: 0,
        plaza: 1,
        temple: 0,
        citadel: 0
      },
      {
        i: 4,
        name: "Outcast Hold",
        cell: 5,
        x: 50,
        y: 50,
        state: 0,
        culture: 3,
        population: 3,
        capital: 0,
        walls: 1,
        plaza: 0,
        temple: 0,
        citadel: 0
      }
    ],
    states: [
      { i: 0, name: "Neutrals", economy: noFinance() },
      {
        i: 1,
        name: "Aeloria",
        economy: noFinance(),
        culture: 1,
        capital: 1,
        center: 1,
        military: [
          {
            i: 0,
            a: 300,
            cell: 1,
            x: 10,
            y: 10,
            bx: 10,
            by: 10,
            u: { spear: 300 },
            units: [
              { type: "spear", hp: 1, exp: 0 },
              { type: "spear", hp: 1, exp: 0 }
            ],
            n: 0,
            name: "1st Aeloria Regiment",
            state: 1,
            icon: "⚔️"
          }
        ]
      },
      { i: 2, name: "Khazadia", economy: noFinance(), culture: 2, capital: 2, center: 3, military: [] }
    ],
    provinces: [
      { i: 0 },
      { i: 1, name: "Nordmark", state: 1, burg: 1, center: 1 },
      { i: 2, name: "Sudmark", state: 2, burg: 2, center: 3 }
    ],
    history: {
      events: [],
      realms: [],
      eras: [{ name: "Age of Dawn", from: 500, to: 1000 }],
      figures: []
    }
  } as unknown as typeof pack;
}

function conquerAgenda(): StateAgenda {
  return { kind: "conquer", label: "Attacking Khazad", targetBurgId: 2, targetStateId: 2, progress: 0, required: 1 };
}

describe("Living action plan (living-action-plan.md phase 1)", () => {
  beforeEach(() => {
    buildWorld();
  });

  afterEach(() => {
    delete (globalThis as { options?: unknown }).options;
    delete (globalThis as { pack?: unknown }).pack;
  });

  it("plans the next season after a tick: budget, army rows, unique ids, standby group", () => {
    const living = Living.init();
    Living.tick(1);

    expect(living.plan?.length).toBeGreaterThan(0);
    expect(living.plan?.every(entry => entry.tick === 2)).toBe(true);

    const ids = new Set(living.plan?.map(entry => entry.id));
    expect(ids.size).toBe(living.plan?.length);

    const notable = living.plan?.filter(entry => entry.notable && entry.origin === "director") ?? [];
    expect(notable.length).toBeGreaterThan(0);
    expect(notable.length).toBeLessThanOrEqual(Living.beatBudget(living));
    expect(living.plan?.some(entry => entry.origin === "standby")).toBe(true);

    // one army row per live combat regiment: state 1 fields a single regiment
    const armyRows = living.plan?.filter(entry => entry.actor.kind === "state_army") ?? [];
    const firstArmy = armyRows.find(entry => entry.actor.id === 1);
    expect(firstArmy).toBeDefined();
    expect(firstArmy).toMatchObject({ actor: { kind: "state_army", id: 1 }, regiment: 0, cell: 1 });
    expect(firstArmy?.notable).toBeUndefined();
    const agenda = living.states[1].agenda;
    const expected = agenda?.targetBurgId !== undefined ? "march" : "hold";
    expect(firstArmy?.action).toBe(expected); // the forecast mirrors the standing orders
    if (expected === "march") {
      expect(firstArmy?.targetCell).toBe(pack.burgs[agenda!.targetBurgId!]?.cell);
    }
  });

  it("keeps the world deterministic across two seeded runs", () => {
    const snapshot = (): { news: string[]; plan: string[]; agendas: (string | undefined)[] } => {
      const living = Living.getState();
      return {
        news: (living.recentNews ?? []).map(entry => entry.text),
        plan: (living.plan ?? []).map(entry => `${entry.id} ${entry.action} ${entry.label} ${entry.origin}`),
        agendas: Object.values(living.states).map(entry => entry.agenda?.label)
      };
    };

    buildWorld();
    Living.init();
    Living.tick(6);
    const first = snapshot();

    buildWorld();
    Living.init();
    Living.tick(6);
    const second = snapshot();

    expect(second).toEqual(first);
  });

  it("pauses a state's season: its beat and armies hold while its standing order survives", () => {
    const living = Living.init();
    Living.tick(1);
    const agenda = conquerAgenda();
    living.states[1].agenda = agenda;
    const frozen = JSON.stringify(agenda);

    const rowId = "2:state:1";
    expect(Living.pauseAction(rowId)).toBe(true);

    // the pause cascades to the owner's army rows
    const armyRow = living.plan?.find(entry => entry.id === "2:state_army:1:0");
    expect(armyRow?.paused).toBe(true);
    expect(armyRow?.pausedBy).toBe(rowId);

    Living.tick(1);

    expect(living.tick).toBe(2);
    expect(JSON.stringify(living.states[1].agenda)).toBe(frozen); // progress untouched, order stands
    const stateRow = living.lastPlan?.find(entry => entry.id === rowId);
    const pausedArmy = living.lastPlan?.find(entry => entry.id === "2:state_army:1:0");
    expect(stateRow?.status).toBe("skipped");
    expect(pausedArmy?.status).toBe("skipped");
    expect(pausedArmy?.paused).toBe(true);
    expect(pack.states[1].military?.[0]?.cell).toBe(1);
  });

  it("lets the director re-issue the march next season and resumes paused rows", () => {
    const living = Living.init();
    Living.tick(1);
    living.states[1].agenda = conquerAgenda();
    const rowId = "2:state:1";
    Living.pauseAction(rowId);
    Living.tick(1);
    expect(living.states[1].agenda?.progress).toBe(0);

    // next season's plan carries a fresh, unpaused row: the march may be re-issued
    const reissued = living.plan?.find(
      entry => entry.tick === 3 && entry.actor.kind === "state" && entry.actor.id === 1
    );
    expect(reissued?.paused).toBeUndefined();

    // resume this season's row instead, and the beat plus its army act
    Living.resumeAction(rowId);
    const armyRow = living.plan?.find(entry => entry.id === "2:state_army:1:0");
    expect(armyRow?.paused).toBeUndefined();
    expect(armyRow?.pausedBy).toBeUndefined();
    Living.tick(1);
    expect(living.states[1].agenda?.progress).toBe(1);
    expect(
      living.lastPlan?.find(entry => entry.tick === 3 && entry.actor.kind === "state" && entry.actor.id === 1)?.status
    ).toBe("done");
  });

  it("pausing a single army row holds only that regiment", () => {
    const living = Living.init();
    Living.tick(1);
    living.states[1].agenda = conquerAgenda();
    expect(Living.pauseAction("2:state_army:1:0")).toBe(true);
    expect(living.plan?.find(entry => entry.id === "2:state:1")?.paused).toBeUndefined();

    Living.tick(1);
    expect(living.states[1].agenda?.progress).toBe(1); // the beat ran
    expect(living.lastPlan?.find(entry => entry.id === "2:state_army:1:0")?.status).toBe("skipped");
  });

  it("carries player pauses across the step-time rebuild", () => {
    const living = Living.init();
    Living.tick(1);
    Living.pauseAction("2:state:1");
    Living.pauseAction("2:state_army:1:0");

    Living.ensurePlan(living);

    expect(living.plan?.find(entry => entry.id === "2:state:1")?.paused).toBe(true);
    expect(living.plan?.find(entry => entry.id === "2:state_army:1:0")?.paused).toBe(true);
    expect(living.plan?.every(entry => entry.tick === 2)).toBe(true);
  });

  it("honors a custom beat budget", () => {
    const living = Living.init();
    living.beatBudget = 1;
    Living.tick(1);

    const director = living.plan?.filter(entry => entry.notable && entry.origin === "director") ?? [];
    expect(director).toHaveLength(1);
  });

  it("plans no rows for removed states and none survive a rebuild", () => {
    const living = Living.init();
    pack.states[2].removed = true;
    Living.tick(1);

    expect(living.plan?.some(entry => entry.actor.kind === "state" && entry.actor.id === 2)).toBe(false);
    expect(living.plan?.some(entry => entry.actor.kind === "state" && entry.actor.id === 1)).toBe(true);

    // a state removed between ticks drops out of the rebuilt plan
    pack.states[1].removed = true;
    Living.ensurePlan(living);
    expect(living.plan?.some(entry => entry.actor.kind === "state" && entry.actor.id === 1)).toBe(false);
    expect(living.plan?.some(entry => entry.actor.kind === "state_army" && entry.actor.id === 1)).toBe(false);
  });

  it("freezes a rebellion ignition into the plan and pausing suppresses it", () => {
    const living = Living.init();
    pack.provinces[2].stabilityAdjustments = [{ name: "Famine", value: -40 }]; // 0.65 - 0.40 = 0.25
    Living.ensurePlan();

    const rebellionRow = living.plan?.find(entry => entry.event?.family === "rebellions" && !entry.regiment);
    expect(rebellionRow).toBeDefined();
    expect(rebellionRow?.event?.family).toBe("rebellions");
    const frozen = rebellionRow?.event?.family === "rebellions" ? rebellionRow.event.events : [];
    expect(frozen).toEqual([{ kind: "ignite", provinceId: 2, stateId: 2, name: "Sudmark Rising" }]);
    expect(rebellionRow?.label).toContain("Sudmark Rising erupts");

    // paused: the season passes without the rising
    expect(Living.pauseAction(rebellionRow!.id)).toBe(true);
    Living.tick(1);
    expect(living.provinces[2]?.rebellion ?? null).toBeNull();
    expect(living.recentNews.some(entry => entry.kind === "revolt")).toBe(false);
  });

  it("applies the frozen rebellion forecast verbatim when it resolves", () => {
    const living = Living.init();
    pack.provinces[2].stabilityAdjustments = [{ name: "Famine", value: -40 }];
    Living.tick(1);

    expect(living.provinces[2]?.rebellion).toEqual({ name: "Sudmark Rising", seasonsActive: 0 });
    expect(living.recentNews.some(entry => entry.text.includes("Sudmark Rising erupted"))).toBe(true);
    expect(living.lastPlan?.find(entry => entry.event?.family === "rebellions")?.status).toBe("done");
  });

  it("freezes peace suits into the diplomacy row and pausing keeps the war", () => {
    const living = Living.init();
    living.states[1].warExhaustion = 60; // >= 50: sues without a roll
    living.states[1].warTurns = { 2: 12 }; // past MIN_WAR_TURNS
    pack.states[1].diplomacy = [];
    pack.states[1].diplomacy[2] = "Enemy";
    pack.states[2].diplomacy = [];
    pack.states[2].diplomacy[1] = "Enemy";
    Living.ensurePlan();

    const diplomacyRow = living.plan?.find(entry => entry.action === "diplomacy");
    expect(diplomacyRow?.event?.family).toBe("diplomacy");
    expect(diplomacyRow?.event?.family === "diplomacy" ? diplomacyRow.event.peace : []).toEqual([
      { stateId: 1, otherId: 2 }
    ]);
    expect(diplomacyRow?.label).toContain("sues Khazadia for peace");

    expect(Living.pauseAction(diplomacyRow!.id)).toBe(true);
    Living.tick(1);
    expect(Living.isAtWar(1, 2)).toBe(true); // the frozen peace was suppressed
  });

  it("signs the frozen peace when the diplomacy row resolves", () => {
    const living = Living.init();
    living.states[1].warExhaustion = 60;
    living.states[1].warTurns = { 2: 12 };
    pack.states[1].diplomacy = [];
    pack.states[1].diplomacy[2] = "Enemy";
    pack.states[2].diplomacy = [];
    pack.states[2].diplomacy[1] = "Enemy";
    Living.tick(1);

    expect(Living.isAtWar(1, 2)).toBe(false);
    expect(living.lastPlan?.find(entry => entry.action === "diplomacy")?.status).toBe("done");
  });

  it("plans the spring conversion checks and fiscal turns as rows", () => {
    const living = Living.init();
    Living.tick(3); // winter ends; the coming season is spring

    expect(living.season).toBe(3);
    expect(living.plan?.some(entry => entry.action === "religion")).toBe(true);

    // a fiscal dispatch row is delete-only: paused, the spring drift still runs but stays silent
    living.plan?.push({
      id: "4:world:1:fiscal",
      tick: 4,
      actor: { kind: "world", id: 1 },
      action: "fiscal_dispatch",
      label: "Fiscal turn in Aeloria",
      score: 42,
      reason: "spring drift",
      origin: "user",
      notable: true,
      paused: true,
      event: { family: "fiscal", stateId: 1 }
    });
    Living.tick(1);
    expect(living.season).toBe(0);
    expect(living.lastPlan?.find(entry => entry.id === "4:world:1:fiscal")?.status).toBe("skipped");
  });

  it("freezes a villain scheme's push into its own row and pausing holds the design", () => {
    const living = Living.init();
    pack.states[1].economy.treasury = 200;
    pack.history.schemes = [
      {
        i: 9,
        goal: "undying",
        mastermind: { kind: "state", id: 1 },
        villainFigure: 0,
        template: "scribe_of_ages",
        secrecy: 40,
        steps: [
          {
            verb: "research_lore",
            targets: [],
            status: "active",
            progress: 2,
            duration: 2,
            cell: 1
          },
          { verb: "perform_ritual", targets: [], status: "pending" }
        ],
        status: "active",
        startedYear: 990
      }
    ] as never;
    pack.history.figures = [{ i: 0, name: "Nerath", culture: 1, birth: 900, roles: [] }] as never;
    Living.ensurePlan();

    const villainRow = living.plan?.find(entry => entry.actor.kind === "villain");
    expect(villainRow).toBeDefined();
    expect(villainRow).toMatchObject({
      id: `${living.tick + 1}:villain:9`,
      action: "research_lore",
      reason: "scheme step"
    });
    expect(villainRow?.label).toContain("Nerath pushes: Research lore");
    expect(villainRow?.notable).toBeUndefined(); // outside the beat budget, like the armies

    Living.tick(1);
    const scheme = (
      pack.history.schemes as unknown as { steps: { status: string; attempts?: number; progress?: number }[] }[]
    )[0];
    expect(scheme.steps[0].attempts).toBe(1); // the push ran
    expect(scheme.steps[0].progress).toBe(1);
  });

  it("pausing a villain row holds the push for a season", () => {
    const living = Living.init();
    pack.states[1].economy.treasury = 200;
    pack.history.schemes = [
      {
        i: 9,
        goal: "undying",
        mastermind: { kind: "state", id: 1 },
        villainFigure: 0,
        template: "scribe_of_ages",
        secrecy: 40,
        steps: [{ verb: "research_lore", targets: [], status: "active", progress: 2, duration: 2, cell: 1 }],
        status: "active",
        startedYear: 990
      }
    ] as never;
    Living.ensurePlan();

    const villainRow = living.plan?.find(entry => entry.actor.kind === "villain");
    expect(Living.pauseAction(villainRow!.id)).toBe(true);
    Living.tick(1);

    const scheme = (pack.history.schemes as unknown as { steps: { attempts?: number }[] }[])[0];
    expect(scheme.steps[0].attempts).toBeUndefined(); // the design sat this season out
    expect(living.lastPlan?.find(entry => entry.id === villainRow!.id)?.status).toBe("skipped");
  });

  it("round-trips the plan through the save format", () => {
    const living = Living.init();
    living.beatBudget = 3;
    Living.tick(1);

    const { json, snapshotRecords } = serializeHistory(pack.history, pack.cells.i.length);
    const restored = parseHistory(json, snapshotRecords, pack.cells.i.length);

    expect(restored.living?.beatBudget).toBe(3);
    expect(restored.living?.plan?.map(entry => entry.id)).toEqual(living.plan?.map(entry => entry.id));
    expect(restored.living?.plan?.[0]).toEqual(living.plan?.[0]);
  });

  it("edits a conquer target and the order drives the march", () => {
    const living = Living.init();
    Living.tick(1);

    const result = Living.editAction("2:state:1", { kind: "conquer", targetBurgId: 2 });
    expect(result.ok).toBe(true);
    expect(living.states[1].agenda).toMatchObject({ kind: "conquer", targetBurgId: 2, progress: 0 });
    expect(living.plan?.find(entry => entry.id === "2:state:1")).toMatchObject({
      origin: "user",
      action: "conquer",
      label: "Attacking Khazad"
    });

    Living.tick(1);
    expect(living.states[1].agenda?.progress).toBe(1); // the beat marched on the edited target
    const armyRow = living.plan?.find(
      entry => entry.tick === 3 && entry.actor.kind === "state_army" && entry.actor.id === 1
    );
    expect(armyRow?.action).toBe("march");
    expect(armyRow?.targetCell).toBe(pack.burgs[2].cell);
    expect(living.lastPlan?.find(entry => entry.id === "2:state:1")?.status).toBe("done");
  });

  it("refuses invalid edits with a reason", () => {
    const living = Living.init();
    Living.tick(1);
    const before = JSON.stringify(living.states[1].agenda);

    const foreign = Living.editAction("2:state:1", { kind: "pacify", targetProvinceId: 2 });
    expect(foreign.ok).toBe(false);
    expect(foreign.reason).toContain("not yours");

    const water = Living.editAction("2:state_army:1:0", { kind: "march", targetCell: 0 });
    expect(water.ok).toBe(false); // cell 0 is the sea in this fixture

    const readonly = Living.editAction("2:world:0", { kind: "muster" });
    expect(readonly.ok).toBe(false); // world rows are delete-only
    expect(JSON.stringify(living.states[1].agenda)).toBe(before); // nothing was written
  });

  it("adds a muster for an idle state and it musters", () => {
    const living = Living.init();
    Living.tick(1);
    Living.pauseAction("2:state:2"); // the paused row makes room for the new order

    const added = Living.addAction({ kind: "state", id: 2 }, { kind: "muster" });
    expect(added.ok).toBe(true);
    expect(added.id).toBe("2:state:2:u");
    expect(living.states[2].agenda).toMatchObject({ kind: "muster" });

    Living.tick(1);
    const musterNews = (living.recentNews ?? []).filter(entry => entry.tick === 2 && entry.kind === "muster");
    expect(musterNews.length).toBeGreaterThan(0);
    expect(living.lastPlan?.find(entry => entry.id === "2:state:2:u")?.status).toBe("done");
  });

  it("refuses to add a second order for an actor already planned", () => {
    Living.init();
    Living.tick(1);
    const added = Living.addAction({ kind: "state", id: 1 }, { kind: "conquer", targetBurgId: 2 });
    expect(added.ok).toBe(false);
    expect(added.reason).toContain("already planned");
  });

  it("resets an edited row back to the director's choice", () => {
    const living = Living.init();
    Living.tick(1);
    const before = JSON.stringify(living.states[1].agenda);

    expect(Living.editAction("2:state:1", { kind: "conquer", targetBurgId: 2 }).ok).toBe(true);
    expect(JSON.stringify(living.states[1].agenda)).not.toBe(before);
    expect(Living.resetRow("2:state:1").ok).toBe(true);

    expect(JSON.stringify(living.states[1].agenda)).toBe(before);
    const row = living.plan?.find(entry => entry.id === "2:state:1");
    expect(row?.origin).toBe("director");
    expect(row?.was).toBeUndefined();
    expect(row?.original).toBeUndefined();

    const unknown = Living.resetRow("2:world:0");
    expect(unknown.ok).toBe(false); // the director's own rows have nothing to revert
  });

  it("promotes a standby row and it acts this season", () => {
    const living = Living.init();
    living.beatBudget = 1;
    Living.tick(1);

    const standby = living.plan?.find(
      entry => entry.tick === 2 && entry.origin === "standby" && entry.actor.kind === "state"
    );
    expect(standby).toBeDefined();
    const stateId = standby!.actor.id;

    const promoted = Living.promoteStandby(standby!.id);
    expect(promoted.ok).toBe(true);
    expect(living.plan?.find(entry => entry.id === standby!.id)).toMatchObject({ origin: "user" });
    expect(living.states[stateId].agenda).not.toBeNull(); // promote committed an order

    // make the outcome deterministic: a concrete conquest attempt always advances
    expect(Living.editAction(standby!.id, { kind: "conquer", targetBurgId: 2 }).ok).toBe(true);
    Living.tick(1);
    expect(living.lastPlan?.find(entry => entry.id === standby!.id)?.status).toBe("done");
    expect(living.states[stateId].agenda?.progress).toBe(1);
  });

  it("carries player orders across the step-time rebuild and beyond the beat budget", () => {
    const living = Living.init();
    living.beatBudget = 1;
    Living.tick(1);

    const standby = living.plan?.find(
      entry => entry.tick === 2 && entry.origin === "standby" && entry.actor.kind === "state"
    );
    expect(standby?.actor.id).toBe(1); // Khazadia outscores Aeloria by a rotation hair
    expect(Living.editAction(standby!.id, { kind: "conquer", targetBurgId: 2 }).ok).toBe(true);

    Living.ensurePlan(living);
    const carried = living.plan?.find(entry => entry.id === standby!.id);
    expect(carried).toMatchObject({ origin: "user", action: "conquer" });

    Living.tick(1);
    const ran = living.lastPlan?.filter(entry => entry.tick === 2 && entry.notable && entry.status !== undefined) ?? [];
    expect(ran.length).toBeGreaterThanOrEqual(2); // the player order ran despite the budget of 1
    expect(ran.some(entry => entry.id === standby!.id && entry.origin === "user")).toBe(true);
  });

  it("marches an army on a player-set target", () => {
    const living = Living.init();
    Living.tick(1);
    living.states[1].agenda = null; // no derived target: only the player order can move the army
    Living.pauseAction("2:state:1"); // hold the state's beat so it cannot interfere
    Living.resumeAction("2:state_army:1:0"); // but let the army act

    const edited = Living.editAction("2:state_army:1:0", { kind: "march", targetCell: 4 });
    expect(edited.ok).toBe(true);
    expect(living.plan?.find(entry => entry.id === "2:state_army:1:0")).toMatchObject({
      origin: "user",
      action: "march",
      targetCell: 4,
      label: "Marching to Kinborough"
    });
    Living.tick(1);
    expect(pack.states[1].military?.[0]?.cell).toBe(2); // one step along 1 -> 2 -> 3 -> 4
    expect(living.lastPlan?.find(entry => entry.id === "2:state_army:1:0")?.status).toBe("done");
  });

  it("edits faction rows through validation", () => {
    const living = Living.init();
    Living.tick(1);
    pack.factions = [
      {
        i: 7,
        name: "Test Brotherhood",
        hq: { cell: 1, burgId: 1 },
        outposts: [],
        military: [],
        treasury: 50,
        agenda: null,
        allegiance: "clandestine",
        factionRelations: {},
        stateRelations: {},
        removed: false,
        influence: 10,
        seasonsActive: 3
      }
    ] as unknown as typeof pack.factions;
    living.plan?.push({
      id: "2:faction:7",
      tick: 2,
      actor: { kind: "faction", id: 7 },
      action: "beat",
      label: "Test Brotherhood acts",
      score: 60,
      reason: "agenda",
      origin: "standby",
      notable: true
    });

    expect(Living.editAction("2:faction:7", { kind: "subvert", targetProvinceId: 99 }).ok).toBe(false);
    const result = Living.editAction("2:faction:7", { kind: "subvert", targetProvinceId: 1 });
    expect(result.ok).toBe(true);
    expect(pack.factions[0].agenda).toMatchObject({ kind: "subvert", targetProvinceId: 1, progress: 0 });
    expect(living.plan?.find(entry => entry.id === "2:faction:7")).toMatchObject({
      origin: "user",
      label: "Subverting Nordmark"
    });

    expect(Living.resetRow("2:faction:7").ok).toBe(true);
    expect(pack.factions[0].agenda).toBeNull();
    expect(living.plan?.find(entry => entry.id === "2:faction:7")?.origin).toBe("standby");
  });

  it("lists valid actions and targets for the editor", () => {
    const living = Living.init();
    Living.tick(1);

    const stateActions = Living.actionOptions({ kind: "state", id: 1 }).map(entry => entry.kind);
    expect(stateActions).toEqual(["conquer", "pacify", "build_work", "muster", "suppress_faction"]);
    expect(Living.actionOptions({ kind: "world", id: 0 })).toEqual([]);

    const conquerTargets = Living.actionTargets({ kind: "state", id: 1 }, "conquer");
    expect(conquerTargets).toEqual(expect.arrayContaining([expect.objectContaining({ burgId: 2, label: "Khazad" })]));
    const pacifyTargets = Living.actionTargets({ kind: "state", id: 1 }, "pacify");
    expect(pacifyTargets).toEqual([expect.objectContaining({ provinceId: 1 })]);
    expect(Living.actionTargets({ kind: "state", id: 1 }, "muster")).toEqual([]);

    expect(Living.removeAction("2:state_army:1:0")).toBe(true);
    expect(living.plan?.find(entry => entry.id === "2:state_army:1:0")?.paused).toBe(true);
  });
});
