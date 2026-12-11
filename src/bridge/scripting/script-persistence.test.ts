import { afterEach, describe, expect, it } from "vitest";
import {
  extractScriptWorkspaceFromMapLines,
  notifyLoadedScriptWorkspace,
  parseScriptRecord,
  registerScriptPersistenceProvider,
  SCRIPT_RECORD_PREFIX,
  scriptWorkspaceFromStory,
  serializeCurrentScriptRecord,
  serializeScriptRecord,
  withScriptsOverride
} from "@/bridge/scripting/script-persistence";
import { parseSectorFile } from "@/bridge/system/sector-file";
import { sealScriptPackage } from "@/model/scripting/script-schema";
import type { ScriptWorkspaceBundle } from "@/types/scripting";
import type { StoryBundle } from "@/types/story";

function actionPackage() {
  return sealScriptPackage({
    meta: {
      id: "user/persist",
      title: "Persist",
      version: "1.0.0",
      kind: "action",
      scopes: ["world2d"],
      portable: true,
      tags: []
    },
    modules: [{ id: "main", program: { steps: [] } }]
  });
}

function workspace(): ScriptWorkspaceBundle {
  return { schemaVersion: 1, packages: [actionPackage()], activePackageId: "user/persist" };
}

function sampleStory(): StoryBundle {
  return {
    schemaVersion: 1,
    meta: {
      id: "story-one",
      title: "Story One",
      version: "1.0.0",
      entryScene: "ch1.start",
      playOnly: true,
      compiledOnly: false,
      contentHash: "deadbeef"
    },
    clock: { unitSingular: "tick", unitPlural: "ticks", startTick: 0 },
    declarations: {
      vars: {},
      clocks: {},
      cast: { playablePovIds: [], allowPlayerPovSwitch: false, perPovKnowledge: false },
      spoilerPolicy: { hideRawEntityNotes: true, hiddenMarkers: [] }
    },
    chapters: [{ id: "ch1", source: "=== start ===\nHi.\n-> @end\n" }]
  };
}

describe("script persistence", () => {
  let unregister: (() => void) | null = null;

  afterEach(() => {
    unregister?.();
    unregister = null;
  });

  it("serializes, extracts and applies __ASTRAL_SCRIPTS_V1__ records", async () => {
    const ws = workspace();
    let loaded: ScriptWorkspaceBundle | null = null;
    unregister = registerScriptPersistenceProvider({
      getWorkspace: () => ws,
      applyLoadedWorkspace: value => {
        loaded = value;
      }
    });

    const line = serializeCurrentScriptRecord();
    expect(line?.startsWith(SCRIPT_RECORD_PREFIX)).toBe(true);
    expect(parseScriptRecord(line!)?.packages[0]?.meta.id).toBe("user/persist");

    const extracted = extractScriptWorkspaceFromMapLines(["1|meta", "{}", line!]);
    expect(extracted.cleanLines).toHaveLength(2);
    expect(extracted.scripts?.activePackageId).toBe("user/persist");

    await notifyLoadedScriptWorkspace(extracted.scripts);
    expect(loaded).not.toBeNull();
    expect((loaded as unknown as ScriptWorkspaceBundle).packages[0]?.meta.id).toBe("user/persist");

    const overridden = withScriptsOverride(null, () => serializeCurrentScriptRecord());
    expect(overridden).toBeNull();
  });

  it("ignores malformed records and tolerates a missing workspace", () => {
    expect(parseScriptRecord(`${SCRIPT_RECORD_PREFIX}{bad json`)).toBeNull();
    expect(extractScriptWorkspaceFromMapLines([`${SCRIPT_RECORD_PREFIX}{bad json`, "keep"]).cleanLines).toEqual([
      "keep"
    ]);
    expect(serializeScriptRecord({ schemaVersion: 1, packages: [] }).startsWith(SCRIPT_RECORD_PREFIX)).toBe(true);
  });

  it("accepts scripts in a sector file", () => {
    const sector = parseSectorFile(
      JSON.stringify({
        schemaVersion: 2,
        exportedAt: "2026-12-11T00:00:00.000Z",
        systems: [],
        worlds: [],
        scripts: workspace()
      })
    );
    expect(sector.scripts?.packages[0]?.meta.id).toBe("user/persist");
  });

  it("wraps a legacy story bundle as a workspace", () => {
    const ws = scriptWorkspaceFromStory(sampleStory());
    expect(ws.packages).toHaveLength(1);
    expect(ws.packages[0]?.meta.kind).toBe("story");
    expect(ws.packages[0]?.meta.contentHash).toBe("deadbeef");
    expect(ws.activePackageId).toBe("story-one");
  });
});
