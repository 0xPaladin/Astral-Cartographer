import { describe, expect, it } from "vitest";
import { computeStoryContentHash, parsePlaySave, parseStoryBundle } from "@/model/story/if-schema";
import type { PlaySave, StoryBundle } from "@/types/story";

function makeBundle(overrides: Partial<StoryBundle> = {}): StoryBundle {
  return {
    schemaVersion: 1,
    meta: {
      id: "kessel-drift",
      title: "The Kessel Drift",
      author: "Author",
      version: "1.0.0",
      entryScene: "01_intro.start",
      coverStage: { scale: "sector", target: { kind: "burg", id: 12 }, zoom: 4 },
      playOnly: false,
      compiledOnly: false,
      contentHash: "00000000"
    },
    clock: {
      unitSingular: "watch",
      unitPlural: "watches",
      startTick: 0,
      ticksPerCycle: 4,
      phases: ["Dawn", "Midday", "Dusk", "Night"],
      displayTemplate: "Day {cycle} · {phase}",
      travelCosts: { sectorJump: 0 }
    },
    declarations: {
      vars: {
        clearance: { type: "number", initial: 0 },
        kessel_warned: { type: "boolean", initial: false }
      },
      clocks: {
        alert: { label: "Imperial Alert", max: 6, initial: 0, visible: true }
      },
      cast: {
        playablePovIds: [14, 21],
        allowPlayerPovSwitch: true,
        perPovKnowledge: true,
        initialLocations: {
          14: { scale: "system", systemBurgId: 12, bodyId: "planet-2" },
          21: { scale: "pointmap", systemBurgId: 12, bodyId: "planet-2", markerId: 19, nodeId: 1 }
        }
      },
      spoilerPolicy: {
        hideRawEntityNotes: true,
        hiddenMarkers: [19],
        hiddenPointmapNodes: { 19: [3, 4] }
      }
    },
    chapters: [
      {
        id: "01_intro",
        title: "Prologue",
        defaultPov: 14,
        source: "=== start ===\nHello [[burg:7]].\n-> @roam\n"
      }
    ],
    ...overrides
  };
}

describe("if-schema", () => {
  it("parses and validates a complete StoryBundle", () => {
    const bundle = makeBundle();
    const parsed = parseStoryBundle(JSON.stringify(bundle));
    expect(parsed.meta.id).toBe("kessel-drift");
    expect(parsed.clock.phases).toEqual(["Dawn", "Midday", "Dusk", "Night"]);
    expect(parsed.declarations.cast.playablePovIds).toEqual([14, 21]);
  });

  it("rejects duplicate chapter IDs and compiledOnly bundles missing ASTs", () => {
    const dup = makeBundle({
      chapters: [
        { id: "ch1", source: "=== a ===\nHi\n" },
        { id: "ch1", source: "=== b ===\nHi\n" }
      ]
    });
    expect(() => parseStoryBundle(JSON.stringify(dup))).toThrow(/unique/);

    const missingAst = makeBundle({
      meta: { ...makeBundle().meta, compiledOnly: true },
      chapters: [{ id: "ch1", source: "=== a ===\nHi\n" }]
    });
    expect(() => parseStoryBundle(JSON.stringify(missingAst))).toThrow(/AST/i);
  });

  it("computes deterministic content hashes sensitive to story edits", () => {
    const a = makeBundle();
    const b = makeBundle();
    expect(computeStoryContentHash(a)).toBe(computeStoryContentHash(b));

    b.chapters[0]!.source = "=== start ===\nChanged.\n";
    expect(computeStoryContentHash(a)).not.toBe(computeStoryContentHash(b));
  });

  it("parses a .play.json savegame with POV overlays and per-world deltas", () => {
    const save: PlaySave = {
      schemaVersion: 1,
      savedAt: "2026-12-08T21:15:00.000Z",
      slotName: "Before Port Haven",
      storyMeta: {
        storyId: "kessel-drift",
        storyVersion: "1.0.0",
        contentHash: "8a4f2c19",
        mapId: "1733690000000"
      },
      cursor: {
        mode: "scene",
        currentScene: "01_intro.start",
        activePov: 14,
        activeStage: { scale: "globe3d", systemBurgId: 12, bodyId: "planet-2", target: { lat: 14, lon: -42 } }
      },
      state: {
        tick: 6,
        clocks: { alert: 2 },
        vars: { clearance: 2, kessel_warned: true },
        visitedScenes: { "01_intro.start": 1 },
        visitedChoices: ["01_intro.start#0"],
        unlockedCodex: ["kessel_relay"],
        revealedGlobal: {
          markers: [19],
          pointmapNodes: { 19: [1, 2] },
          pointmapRoutes: { 19: [1] },
          journeys: [1]
        }
      },
      povStates: {
        14: {
          location: { scale: "world2d", systemBurgId: 12, bodyId: "planet-2", target: { cell: 42 }, zoom: 5 },
          heroOverlay: { xp: 3, inventory: ["Imperial Cipher"], actions: { infiltrate: "d8" } },
          relationsOverlay: { factions: { 3: "Suspicion" } }
        }
      },
      worldDeltas: {
        sector: [{ kind: "journal", entry: { model: "States", method: "setRelation", args: [1, 4, "Enemy"] } }],
        "Sector-1/astral/system/12|planet-2": [
          { kind: "storyOp", domain: "Pointmap", method: "setRouteStatus", args: [19, 1, "open"] }
        ]
      },
      transcript: [{ sceneId: "01_intro.start", povId: 14, tick: 0, choiceLabel: "Burn for Kessel" }]
    };

    const parsed = parsePlaySave(JSON.stringify(save));
    expect(parsed.cursor.activePov).toBe(14);
    expect(parsed.worldDeltas.sector).toHaveLength(1);
    expect(parsed.povStates[14]?.heroOverlay?.actions?.infiltrate).toBe("d8");
  });
});
