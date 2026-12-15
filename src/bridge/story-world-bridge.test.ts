import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { editJournal } from "@/bridge/edit-journal";
import {
  createPackWorldLookup,
  createStoryWorldHost,
  syncStoryWorldDeltas,
  worldScopeKey
} from "@/bridge/story-world-bridge";
import { LEGACY_WORLD_EFFECTS, parseChapter } from "@/model/story/if-parser";
import { StoryRuntime } from "@/model/story/if-runtime";
import { Layers } from "@/renderers/layers";
import type { StoryBundle } from "@/types/story";

describe("story-world-bridge", () => {
  beforeEach(() => {
    editJournal.reset();
    editJournal.attach("Sector-1", { base: "recipe" });

    vi.stubGlobal("options", {
      map: { goods: [], units: { population: { rate: 1000 } }, population: { urbanization: 1 } }
    });
    vi.stubGlobal("pack", {
      cells: {
        h: [25, 25, 25],
        state: [0, 1, 2],
        province: [0, 0, 0],
        burg: [0, 1, 2],
        p: [
          [0, 0],
          [10, 10],
          [20, 20]
        ]
      },
      states: [
        { i: 0, name: "Neutrals", diplomacy: [] },
        { i: 1, name: "Aurelia", center: 1, diplomacy: ["x", "x", "Neutral"], provinces: [] },
        { i: 2, name: "Kessel", center: 2, diplomacy: ["x", "Neutral", "x"], provinces: [] }
      ],
      provinces: [],
      burgs: [
        0,
        { i: 1, name: "Old Haven", cell: 1, state: 1, x: 10, y: 10, population: 10 },
        { i: 2, name: "Outpost", cell: 2, state: 2, x: 20, y: 20, population: 5 }
      ],
      markers: [
        {
          i: 19,
          name: "Derelict",
          hidden: true,
          pointmap: {
            timeUnit: "hour",
            nodes: [{ i: 3, name: "Airlock", x: 10, y: 10, hidden: true }],
            routes: [{ i: 2, from: 3, to: 3, status: "locked" }]
          }
        }
      ],
      factions: [undefined, { i: 1, name: "Syndicate", influence: 40, removed: false }],
      history: {
        figures: [
          {
            i: 14,
            name: "Kael",
            culture: 1,
            birth: 980,
            roles: [],
            hero: {
              attributes: { might: 0, agility: 1, wits: 0, presence: 0 },
              actions: {
                strike: "d4",
                guard: "d4",
                maneuver: "d6",
                scout: "d6",
                infiltrate: "d8",
                survive: "d4",
                investigate: "d4",
                craft: "d4",
                treat: "d4",
                persuade: "d4",
                deceive: "d4",
                command: "d4"
              },
              xp: 0
            }
          }
        ]
      }
    });
    vi.spyOn(Layers, "has").mockImplementation(id => id === "borders");
    vi.spyOn(Layers, "show").mockImplementation(() => {});
    vi.spyOn(Layers, "hide").mockImplementation(() => {});
    vi.spyOn(Layers, "draw").mockImplementation(() => {});
  });

  afterEach(() => {
    editJournal.reset();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("validates entities and layers via createPackWorldLookup", () => {
    const lookup = createPackWorldLookup();
    expect(lookup.hasEntity({ kind: "burg", id: 1 })).toBe(true);
    expect(lookup.hasEntity({ kind: "burg", id: 99 })).toBe(false);
    expect(lookup.hasEntity({ kind: "faction", id: 1 })).toBe(true);
    expect(lookup.hasLayer?.("borders")).toBe(true);
    expect(lookup.hasLayer?.("missing")).toBe(false);
    expect(lookup.hasCapability?.("world.burg.rename")).toBe(true);
    expect(lookup.hasCapability?.("world.zone.add")).toBe(false);
  });

  it("keeps every story-era world effect replayable", () => {
    const effects = [
      `! world.burg.owner burg:1 state:2`,
      `! world.burg.rename burg:1 "New Haven"`,
      `! world.burg.pop burg:1 20`,
      `! world.burg.building burg:1 "walls" true`,
      `! world.state.diplomacy state:1 state:2 "Enemy"`,
      `! world.faction.influence faction:1 85`,
      `! world.regiment.move regiment:1-0 burg:2`
    ];
    expect(effects).toHaveLength(LEGACY_WORLD_EFFECTS.size);
    const source = `=== start ===\n@pov char:14\n${effects.join("\n").replace(/^/gm, "  ")}\n-> @roam\n`;
    const bundle: StoryBundle = {
      schemaVersion: 1,
      meta: {
        id: "bridge-legacy",
        title: "Bridge Legacy",
        version: "1.0.0",
        entryScene: "ch1.start",
        playOnly: false,
        compiledOnly: false,
        contentHash: "deadbeef"
      },
      clock: { unitSingular: "tick", unitPlural: "ticks", startTick: 0 },
      declarations: {
        vars: {},
        clocks: {},
        cast: { playablePovIds: [14], allowPlayerPovSwitch: false, perPovKnowledge: false },
        spoilerPolicy: { hideRawEntityNotes: true, hiddenMarkers: [] }
      },
      chapters: [{ id: "ch1", source, ast: parseChapter("ch1", source) }]
    };

    const rt = new StoryRuntime(bundle, createStoryWorldHost({ mapId: "m1", getScopeKey: () => "sector" }));
    rt.start();
    expect(rt.getWorldDeltas("sector")).toHaveLength(LEGACY_WORLD_EFFECTS.size);
  });

  it("reads live pack state, mutates world via runtime without polluting author editJournal, and replays per scope", () => {
    const source = `=== start ===
@pov char:14
? state:1.diplomacy.state:2 == "Neutral" & marker:19.revealed == false
  ! world.state.diplomacy state:1 state:2 "Enemy"
  ! world.burg.rename burg:1 "New Haven"
  ! world.faction.influence faction:1 85
  ! reveal marker:19 for all
  ! pointmap.node marker:19 node:3 reveal
  ! pointmap.node marker:19 node:3 visit
-> @roam
`;
    const bundle: StoryBundle = {
      schemaVersion: 1,
      meta: {
        id: "bridge-test",
        title: "Bridge Test",
        version: "1.0.0",
        entryScene: "ch1.start",
        playOnly: false,
        compiledOnly: false,
        contentHash: "deadbeef"
      },
      clock: { unitSingular: "tick", unitPlural: "ticks", startTick: 0 },
      declarations: {
        vars: {},
        clocks: {},
        cast: { playablePovIds: [14], allowPlayerPovSwitch: false, perPovKnowledge: false },
        spoilerPolicy: { hideRawEntityNotes: true, hiddenMarkers: [19] }
      },
      chapters: [{ id: "ch1", source, ast: parseChapter("ch1", source) }]
    };

    const scope = worldScopeKey("Sector-1/astral/system/12", "planet-2");
    const host = createStoryWorldHost({ mapId: "m1", getScopeKey: () => scope });
    const rt = new StoryRuntime(bundle, host);
    rt.start();

    // Live pack reflects all story effects
    expect(pack.states[1].diplomacy?.[2]).toBe("Enemy");
    expect(pack.burgs[1].name).toBe("New Haven");
    expect(pack.factions[1]!.influence).toBe(85);
    expect(pack.markers[0].hidden).toBeUndefined();
    expect(pack.markers[0].pointmap?.nodes[0].hidden).toBeUndefined();
    expect(pack.markers[0].pointmap?.nodes[0].visited).toBe(true);

    // Author's editJournal stayed completely clean
    expect(editJournal.revision("Sector-1")).toBe(0);
    expect(editJournal.snapshot("Sector-1")?.entries).toEqual([]);

    // Simulate world reload and replay via syncStoryWorldDeltas
    pack.states[1].diplomacy![2] = "Neutral";
    pack.burgs[1].name = "Old Haven";
    pack.factions[1]!.influence = 40;
    pack.markers[0].hidden = true;
    const appliedScopes = new Set<string>();

    syncStoryWorldDeltas(rt, scope, appliedScopes);
    expect(pack.states[1].diplomacy?.[2]).toBe("Enemy");
    expect(pack.burgs[1].name).toBe("New Haven");
    expect(pack.factions[1]!.influence).toBe(85);
    expect(pack.markers[0].hidden).toBeUndefined();

    // Second sync for same scope is idempotent/no-op
    pack.burgs[1].name = "Manual";
    syncStoryWorldDeltas(rt, scope, appliedScopes);
    expect(pack.burgs[1].name).toBe("Manual");
  });
});
