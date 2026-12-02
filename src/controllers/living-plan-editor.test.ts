// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { living, layers, zoomTo, notify, legendsOpen, state } = vi.hoisted(() => {
  const rows = [
    {
      id: "2:state:1",
      tick: 2,
      actor: { kind: "state", id: 1 },
      action: "conquer",
      label: "Attacking Khazad",
      cell: 1,
      score: 84.3,
      reason: "war agenda",
      origin: "director",
      notable: true
    },
    {
      id: "2:state_army:1:0",
      tick: 2,
      actor: { kind: "state_army", id: 1 },
      regiment: 0,
      action: "hold",
      label: "Holding (fortify)",
      cell: 1,
      score: 0,
      reason: "standing orders",
      origin: "director"
    },
    {
      id: "2:world:0",
      tick: 2,
      actor: { kind: "world", id: 0 },
      action: "diplomacy",
      label: "Diplomacy",
      score: 45,
      reason: "routine",
      origin: "standby",
      notable: true
    }
  ];
  const state = {
    living: {
      tick: 1,
      season: 0,
      beatBudget: 2,
      plan: rows,
      lastPlan: [],
      recentNews: [] as unknown[],
      states: {
        1: { agenda: { kind: "conquer", targetBurgId: 2, progress: 0, required: 1 }, claims: [], grudges: [] }
      },
      provinces: {},
      burgs: {}
    }
  };
  const living = {
    getState: vi.fn(() => state.living),
    ensurePlan: vi.fn(),
    formatSeasonDate: vi.fn(() => "Spring, 1001 AD"),
    beatBudget: vi.fn(() => state.living.beatBudget),
    getEschaton: vi.fn(() => 7),
    tick: vi.fn(),
    syncWorld: vi.fn(),
    actionOptions: vi.fn((actor: { kind: string }) =>
      actor.kind === "state"
        ? [
            { kind: "conquer", label: "Attack or claim" },
            { kind: "muster", label: "Muster troops" },
            { kind: "ascend", label: "Claim sovereignty" }
          ]
        : []
    ),
    actionTargets: vi.fn((actor: { kind: string }, kind: string) =>
      actor.kind === "state" && kind === "conquer"
        ? [{ label: "Khazad", burgId: 2, cell: 3 }]
        : actor.kind === "state" && kind === "muster"
          ? [{ label: "Aelor", burgId: 1, cell: 1 }]
          : []
    ),
    editAction: vi.fn(() => ({ ok: true })),
    addAction: vi.fn(() => ({ ok: true, id: "2:state:1:u" })),
    promoteStandby: vi.fn(() => ({ ok: true })),
    resetRow: vi.fn(() => ({ ok: true })),
    removeAction: vi.fn(() => true),
    resumeAction: vi.fn(() => true),
    forceSchemeStep: vi.fn(() => true),
    exposeScheme: vi.fn(() => true),
    abortScheme: vi.fn(() => true),
    rerollScheme: vi.fn(() => true)
  };
  return { living, layers: { draw: vi.fn() }, zoomTo: vi.fn(), notify: vi.fn(), legendsOpen: vi.fn(), state };
});

vi.mock("@/model/physical/living-generator", () => ({ Living: living }));
vi.mock("@/model/political/factions-generator", () => ({ Factions: { active: vi.fn(() => []) } }));
vi.mock("@/renderers/draw-living-overlay", () => ({
  drawLivingOverlay: vi.fn(),
  removeLivingOverlay: vi.fn(),
  clearLivingToasts: vi.fn()
}));
vi.mock("@/renderers/layers", () => ({ Layers: { draw: layers.draw, has: vi.fn(() => true) } }));
vi.mock("@/ui/map/zoom", () => ({ zoomTo }));
vi.mock("@/utils/notices", () => ({ notify }));
vi.mock("@/controllers", () => ({ Controllers: { LegendsOverview: { open: legendsOpen } } }));
vi.mock("@/model/story/journeys/journey-places", () => ({
  getCellPoint: (cell: number): [number, number] | undefined => {
    const p = globalThis.pack?.cells?.p?.[cell];
    return p ? [p[0], p[1]] : undefined;
  }
}));

import { Dialog } from "@/ui/dialog/dialog";
import { LivingPlanEditor } from "./living-plan-editor";

describe("LivingPlanEditor", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    document.body.innerHTML = `<div id="dialogs"></div>`;
    globalThis.options = { map: { lore: { calendar: { year: 1001 } } } } as unknown as typeof options;
    globalThis.pack = {
      cells: {
        i: [0, 1, 2, 3],
        p: [
          [0, 0],
          [10, 10],
          [20, 20],
          [30, 30]
        ],
        burg: [0, 1, 0, 2],
        province: [0, 1, 0, 2]
      },
      states: [{ i: 0 }, { i: 1, name: "Aeloria", form: "Monarchy", military: [{ i: 0, name: "1st Aeloria" }] }],
      burgs: [{ i: 0 }, { i: 1, name: "Aelor", cell: 1 }, { i: 2, name: "Khazad", cell: 3 }],
      provinces: [{ i: 0 }, { i: 1, name: "Nordmark" }],
      factions: []
    } as unknown as typeof pack;
  });

  afterEach(() => {
    if (document.getElementById("livingPlanEditor")) Dialog.close("livingPlanEditor");
    Dialog.destroy("livingPlanEditor");
  });

  it("renders the planned rows with their controls", () => {
    LivingPlanEditor.open();

    const dialog = document.getElementById("livingPlanEditor")!;
    expect(dialog).toBeDefined();
    // standby rows are hidden by default: the state row and the army row
    expect(dialog.querySelectorAll("#livingPlanBody [data-id]")).toHaveLength(2);
    expect(dialog.textContent).toContain("Aeloria");
    expect(dialog.textContent).toContain("Attack or claim");
    expect(dialog.textContent).toContain("Khazad");
    expect(dialog.textContent).toContain("Holding (fortify)");
    expect(dialog.querySelector('[data-id="2:state:1"] select[data-edit="kind"]')).toBeDefined();

    const standby = document.getElementById("livingPlanStandby") as HTMLInputElement;
    standby.checked = true;
    standby.dispatchEvent(new Event("change", { bubbles: true }));
    expect(dialog.querySelectorAll("#livingPlanBody [data-id]")).toHaveLength(3);
    expect(dialog.textContent).toContain("Diplomacy");
  });

  it("applies an action edit at once when it needs no target", () => {
    LivingPlanEditor.open();
    const select = document.querySelector<HTMLSelectElement>('[data-id="2:state:1"] select[data-edit="kind"]')!;
    select.value = "ascend";
    select.dispatchEvent(new Event("change", { bubbles: true }));

    expect(living.editAction).toHaveBeenCalledWith("2:state:1", { kind: "ascend" });
  });

  it("waits for a target pick when the action needs one, then applies both", () => {
    LivingPlanEditor.open();
    const kindSelect = document.querySelector<HTMLSelectElement>('[data-id="2:state:1"] select[data-edit="kind"]')!;
    const targetSelect = document.querySelector<HTMLSelectElement>('[data-id="2:state:1"] select[data-edit="target"]')!;
    expect(targetSelect.textContent).toContain("Khazad"); // the current target is selected

    kindSelect.value = "muster"; // a different action that needs a target: the editor waits
    kindSelect.dispatchEvent(new Event("change", { bubbles: true }));
    expect(living.editAction).not.toHaveBeenCalled();

    // the refresh replaced the cells; the waiting target select asks for a pick
    const freshTarget = document.querySelector<HTMLSelectElement>('[data-id="2:state:1"] select[data-edit="target"]')!;
    expect(freshTarget.options[0]?.text).toBe("Pick a target");
    freshTarget.value = "b1";
    freshTarget.dispatchEvent(new Event("change", { bubbles: true }));
    expect(living.editAction).toHaveBeenCalledWith("2:state:1", {
      kind: "muster",
      targetBurgId: 1,
      targetCell: 1
    });
  });

  it("pauses, promotes and reverts rows through the row buttons", () => {
    living.getState().plan[0]!.origin = "user";
    LivingPlanEditor.open();

    const armyPause = document.querySelector<HTMLElement>('[data-id="2:state_army:1:0"] [data-action="pause"]')!;
    armyPause.click();
    expect(living.removeAction).toHaveBeenCalledWith("2:state_army:1:0");

    const revert = document.querySelector<HTMLElement>('[data-id="2:state:1"] [data-action="revert"]')!;
    revert.click();
    expect(living.resetRow).toHaveBeenCalledWith("2:state:1");

    const standby = document.getElementById("livingPlanStandby") as HTMLInputElement;
    standby.checked = true;
    standby.dispatchEvent(new Event("change", { bubbles: true }));
    const promote = document.querySelector<HTMLElement>('[data-id="2:world:0"] [data-action="promote"]')!;
    promote.click();
    expect(living.promoteStandby).toHaveBeenCalledWith("2:world:0");
  });

  it("locates a row on the map", () => {
    LivingPlanEditor.open();
    const locate = document.querySelector<HTMLElement>('[data-id="2:state:1"] [data-action="locate"]')!;
    locate.click();
    expect(zoomTo).toHaveBeenCalledWith(10, 10, 8, 1000);
  });

  it("queues an order through the add form", () => {
    LivingPlanEditor.open();
    const actor = document.getElementById("livingPlanAddActor") as HTMLSelectElement;
    expect(actor.options.length).toBe(1); // Aeloria is the only state in the fixture

    const add = document.getElementById("livingPlanAdd") as HTMLButtonElement;
    add.click();
    expect(living.addAction).toHaveBeenCalledWith(
      { kind: "state", id: 1 },
      { kind: "conquer", targetBurgId: 2, targetCell: 3 }
    );
  });

  it("steps the seasons through the transport", () => {
    LivingPlanEditor.open();
    const stepButton = document.getElementById("livingPlanStep") as HTMLButtonElement;
    stepButton.click();
    expect(living.tick).toHaveBeenCalledWith(1);
    expect(living.syncWorld).toHaveBeenCalled();
    expect(layers.draw).toHaveBeenCalled();
  });

  it("closes cleanly", () => {
    LivingPlanEditor.open();
    expect(document.getElementById("livingPlanEditor")).toBeDefined();
    Dialog.close("livingPlanEditor");
    expect(document.getElementById("livingPlanEditor")).toBeNull();
  });

  it("renders the dispatches band with the eschaton clock", () => {
    state.living.recentNews = [
      { tick: 1, year: 1000, season: 0, kind: "war", text: "Aeloria marches", cell: 2 }
    ] as never;
    LivingPlanEditor.open();

    expect(document.getElementById("livingPlanEschaton")?.textContent).toContain("⏳ 7");
    expect(document.querySelectorAll("#livingPlanNews .livingNewsItem")).toHaveLength(1);
    expect(document.querySelector<HTMLElement>(".livingNewsItem")?.textContent).toContain("Aeloria marches");

    state.living.recentNews = [] as never;
    LivingPlanEditor.refresh();
    expect(document.getElementById("livingPlanNews")?.textContent).toContain("No dispatches yet");
  });

  it("zooms to a clicked dispatch and opens the Legends browser from the date", () => {
    state.living.recentNews = [
      { tick: 1, year: 1000, season: 0, kind: "war", text: "Aeloria marches", cell: 1 }
    ] as never;
    LivingPlanEditor.open();

    document.querySelector<HTMLElement>(".livingNewsItem")!.click();
    expect(zoomTo).toHaveBeenCalled();

    (document.getElementById("livingPlanDate") as HTMLButtonElement).click();
    expect(legendsOpen).toHaveBeenCalled();

    state.living.recentNews = [] as never;
  });

  it("inspects an entity into the docked inspector panel", () => {
    LivingPlanEditor.open();
    expect(document.getElementById("livingInspector")?.textContent).toContain("Click a state, burg, hero or landmark");

    LivingPlanEditor.inspect("state", 1);
    const panel = document.getElementById("livingInspector")!;
    expect(panel.textContent).toContain("Aeloria");
  });

  it("renders villain rows with the scheme god actions", () => {
    state.living.recentNews = [] as never;
    pack.history = { figures: [{ i: 5, name: "Nerath", culture: 1, birth: 900, roles: [] }] } as never;
    state.living.plan = [
      {
        id: "2:villain:9",
        tick: 2,
        actor: { kind: "villain", id: 9 },
        action: "research_lore",
        label: "Nerath pushes: Research lore (2 seasons left)",
        cell: 1,
        score: 0,
        reason: "scheme step",
        origin: "director"
      }
    ] as never;
    (pack.history as { schemes?: unknown[] }).schemes = [
      {
        i: 9,
        goal: "undying",
        mastermind: { kind: "state", id: 1 },
        villainFigure: 5,
        template: "scribe_of_ages",
        secrecy: 40,
        steps: [{ verb: "research_lore", targets: [], status: "active", progress: 2 }],
        status: "active",
        startedYear: 990
      }
    ];

    LivingPlanEditor.open();
    const row = document.querySelector<HTMLElement>('[data-id="2:villain:9"]')!;
    expect(row.textContent).toContain("Nerath");
    expect(row.textContent).toContain("Villain · Undying");
    expect(row.querySelector('[data-action="scheme"][data-op="force"]')).toBeTruthy();
    expect(row.querySelector('[data-action="scheme"][data-op="expose"]')).toBeTruthy();

    (row.querySelector('[data-action="scheme"][data-op="force"]') as HTMLElement).click();
    expect(living.forceSchemeStep).toHaveBeenCalledWith(9);
    expect(living.syncWorld).toHaveBeenCalled(); // the intervention resynced the world

    delete (pack.history as { schemes?: unknown[] }).schemes;
    state.living.plan = [
      {
        id: "2:state:1",
        tick: 2,
        actor: { kind: "state", id: 1 },
        action: "conquer",
        label: "Attacking Khazad",
        cell: 1,
        score: 84.3,
        reason: "war agenda",
        origin: "director",
        notable: true
      },
      {
        id: "2:state_army:1:0",
        tick: 2,
        actor: { kind: "state_army", id: 1 },
        regiment: 0,
        action: "hold",
        label: "Holding (fortify)",
        cell: 1,
        score: 0,
        reason: "standing orders",
        origin: "director"
      },
      {
        id: "2:world:0",
        tick: 2,
        actor: { kind: "world", id: 0 },
        action: "diplomacy",
        label: "Diplomacy",
        score: 45,
        reason: "routine",
        origin: "standby",
        notable: true
      }
    ] as never;
  });
});
