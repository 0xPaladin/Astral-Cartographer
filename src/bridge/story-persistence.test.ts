import { afterEach, describe, expect, it } from "vitest";
import {
  auditStoryBundleDependencies,
  compileStoryBundleForExport,
  extractStoryBundleFromMapLines,
  notifyLoadedStoryBundle,
  registerStoryPersistenceProvider,
  STORY_RECORD_PREFIX,
  serializeCurrentStoryRecord,
  withStoryOverride
} from "@/bridge/story-persistence";
import { parseSectorFile } from "@/bridge/system/sector-file";
import { parseChapter } from "@/model/story/if-parser";
import type { StoryBundle } from "@/types/story";

function sampleBundle(playOnly = false): StoryBundle {
  const ch1 = `=== start ===
@stage system system:12 body:"planet-2"
Hello [[burg:7]].
-> @roam
`;
  return {
    schemaVersion: 1,
    meta: {
      id: "persist-test",
      title: "Persist Test",
      version: "1.0.0",
      entryScene: "ch1.start",
      coverStage: { scale: "sector", zoom: 3 },
      playOnly,
      compiledOnly: false,
      contentHash: "00000000"
    },
    clock: { unitSingular: "tick", unitPlural: "ticks", startTick: 0 },
    declarations: {
      vars: {},
      clocks: {},
      cast: { playablePovIds: [], allowPlayerPovSwitch: false, perPovKnowledge: false },
      spoilerPolicy: { hideRawEntityNotes: true, hiddenMarkers: [] }
    },
    chapters: [{ id: "ch1", source: ch1, ast: parseChapter("ch1", ch1) }]
  };
}

describe("story-persistence", () => {
  let unregister: (() => void) | null = null;

  afterEach(() => {
    unregister?.();
    unregister = null;
  });

  it("serializes, extracts, and notifies __ASTRAL_STORY_V1__ records cleanly", async () => {
    const bundle = sampleBundle(true);
    let loaded: StoryBundle | null = null;
    unregister = registerStoryPersistenceProvider({
      getStory: () => bundle,
      applyLoadedStory: b => {
        loaded = b;
      }
    });

    const line = serializeCurrentStoryRecord();
    expect(line?.startsWith(STORY_RECORD_PREFIX)).toBe(true);

    const lines = ["1|license|date|seed|1000|800|123", "{}", line!];
    const extracted = extractStoryBundleFromMapLines(lines);
    expect(extracted.cleanLines).toHaveLength(2);
    expect(extracted.story?.meta.id).toBe("persist-test");
    expect(extracted.story?.meta.playOnly).toBe(true);

    await notifyLoadedStoryBundle(extracted.story);
    expect(loaded).not.toBeNull();
    expect((loaded as unknown as StoryBundle).meta.id).toBe("persist-test");

    // withStoryOverride temporarily overrides serialized bundle
    const overridden = withStoryOverride(sampleBundle(false), () => serializeCurrentStoryRecord());
    expect(overridden).toContain('"playOnly":false');
  });

  it("compiles playOnly + compiledOnly bundles stripping chapter source", () => {
    const compiled = compileStoryBundleForExport(sampleBundle(false), { playOnly: true, compiledOnly: true });
    expect(compiled.meta.playOnly).toBe(true);
    expect(compiled.meta.compiledOnly).toBe(true);
    expect(compiled.chapters[0]?.source).toBeUndefined();
    expect(compiled.chapters[0]?.ast?.scenes).toHaveLength(1);
    expect(compiled.meta.contentHash).not.toBe("00000000");
  });

  it("validates SectorFileSchema v2 with optional story bundle", () => {
    const sectorJson = JSON.stringify({
      schemaVersion: 2,
      exportedAt: "2026-12-09T12:00:00.000Z",
      systems: [],
      worlds: [],
      story: sampleBundle(true)
    });
    const parsed = parseSectorFile(sectorJson);
    expect(parsed.story?.meta.id).toBe("persist-test");
  });

  it("audits sector dependencies for missing systems, missing bodies, and unpinned worlds", () => {
    const bundle = sampleBundle();
    const unpinnedIssues = auditStoryBundleDependencies(bundle, {
      hasSector: true,
      knownSystemBurgIds: new Set([12]),
      hasSystemBody: () => true,
      isWorldStable: () => false
    });
    expect(unpinnedIssues.some(i => i.code === "UNPINNED_WORLD_DEPENDENCY")).toBe(true);

    const missingIssues = auditStoryBundleDependencies(bundle, {
      hasSector: true,
      knownSystemBurgIds: new Set([99]),
      hasSystemBody: () => true,
      isWorldStable: () => true
    });
    expect(missingIssues.some(i => i.code === "MISSING_SECTOR_SYSTEM")).toBe(true);
  });
});
