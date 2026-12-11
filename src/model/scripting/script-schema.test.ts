import { describe, expect, it } from "vitest";
import {
  computeScriptContentHash,
  ScriptPackageSchema,
  ScriptWorkspaceBundleSchema,
  scriptPackageFromStory,
  sealScriptPackage,
  storyBundleFromScript
} from "@/model/scripting/script-schema";
import { parseChapter } from "@/model/story/if-parser";
import type { StoryBundle } from "@/types/story";

function sampleStory(): StoryBundle {
  const source = `=== start ===
@title "Start"
Hello.
-> @end
`;
  return {
    schemaVersion: 1,
    meta: {
      id: "story-sample",
      title: "Story Sample",
      author: "Writer",
      version: "1.2.0",
      blurb: "A test story",
      entryScene: "ch1.start",
      coverStage: { scale: "sector", zoom: 3 },
      playOnly: false,
      compiledOnly: false,
      contentHash: "cafebabe"
    },
    clock: { unitSingular: "watch", unitPlural: "watches", startTick: 0 },
    declarations: {
      vars: {},
      clocks: {},
      cast: { playablePovIds: [], allowPlayerPovSwitch: false, perPovKnowledge: false },
      spoilerPolicy: { hideRawEntityNotes: true, hiddenMarkers: [] }
    },
    chapters: [{ id: "ch1", title: "Act I", tags: ["act1"], source, ast: parseChapter("ch1", source) }]
  };
}

describe("script schema", () => {
  it("round-trips a StoryBundle without changing its payload or hash", () => {
    const story = sampleStory();
    const pkg = scriptPackageFromStory(story);

    expect(pkg.meta.kind).toBe("story");
    expect(pkg.meta.contentHash).toBe("cafebabe");
    expect(storyBundleFromScript(pkg)).toEqual(story);
  });

  it("seals a new package with a deterministic content hash", () => {
    const pkg = sealScriptPackage({
      meta: {
        id: "test/action",
        title: "Test",
        version: "1.0.0",
        kind: "action",
        scopes: ["world2d"],
        portable: true,
        tags: []
      },
      modules: [{ id: "main", program: { steps: [] } }]
    });

    expect(pkg.meta.contentHash).toMatch(/^[0-9a-f]{8}$/);
    expect(computeScriptContentHash(pkg)).toBe(pkg.meta.contentHash);
    expect(ScriptPackageSchema.parse(pkg)).toEqual(pkg);
  });

  it("rejects modules without a body and duplicate workspace ids", () => {
    expect(() =>
      ScriptPackageSchema.parse({
        schemaVersion: 1,
        meta: {
          id: "test/broken",
          title: "Broken",
          version: "1",
          kind: "action",
          scopes: ["world2d"],
          portable: true,
          tags: [],
          contentHash: "00000000"
        },
        modules: [{ id: "main" }]
      })
    ).toThrow("Every module needs source, ast or program");

    const pkg = sealScriptPackage({
      meta: {
        id: "test/one",
        title: "One",
        version: "1",
        kind: "action",
        scopes: ["world2d"],
        portable: true,
        tags: []
      },
      modules: [{ id: "main", program: { steps: [] } }]
    });

    expect(() => ScriptWorkspaceBundleSchema.parse({ schemaVersion: 1, packages: [pkg, pkg] })).toThrow(
      "Package ids must be unique"
    );
  });
});
