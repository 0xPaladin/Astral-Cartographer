import { describe, expect, it } from "vitest";
import { type StoryWorldLookup, validateStoryBundle } from "@/model/story/if-validator";
import type { StoryBundle } from "@/types/story";

function createTestBundle(chapters: StoryBundle["chapters"], entryScene = "ch1.intro"): StoryBundle {
  return {
    schemaVersion: 1,
    meta: {
      id: "test-story",
      title: "Test Story",
      version: "1.0.0",
      entryScene,
      playOnly: false,
      compiledOnly: false,
      contentHash: "12345678"
    },
    clock: { unitSingular: "tick", unitPlural: "ticks", startTick: 0 },
    declarations: {
      vars: { key: { type: "boolean", initial: false } },
      clocks: { alert: { label: "Alert", max: 4, initial: 0, visible: true } },
      cast: { playablePovIds: [14], allowPlayerPovSwitch: false, perPovKnowledge: false },
      spoilerPolicy: { hideRawEntityNotes: true, hiddenMarkers: [] }
    },
    chapters
  };
}

describe("if-validator", () => {
  it("resolves valid cross-chapter links with zero diagnostics", () => {
    const bundle = createTestBundle([
      {
        id: "ch1",
        source: `=== intro ===
@stage sector target:burg:12 zoom:4 layers:[systems]
Hello [[burg:12]].
* [Go] -> ch2.docking

=== ambush ===
@trigger tick >= 5
Surprise!
-> @end "Caught"
`
      },
      {
        id: "ch2",
        source: `=== docking ===
@pov char:14
! set var.key = true
-> @roam
`
      }
    ]);

    const lookup: StoryWorldLookup = {
      hasEntity: ref => (ref.kind === "burg" && ref.id === 12) || (ref.kind === "character" && ref.id === 14),
      hasLayer: layer => layer === "systems"
    };

    const result = validateStoryBundle(bundle, lookup);
    expect(result.diagnostics).toEqual([]);
    expect(result.index.byQualifiedId.has("ch2.docking")).toBe(true);
  });

  it("reports missing entities, undeclared vars/clocks/actions, dangling targets, and unpinned worlds", () => {
    const bundle = createTestBundle([
      {
        id: "ch1",
        source: `=== intro ===
@stage world2d system:12 body:"planet-2" target:burg:999 layers:[fake_layer]
? var.undeclared == true & pov.actions.fly >= d8
  ! clock.missing +1
  -> nowhere

=== intro ===
Duplicate scene.

=== orphan ===
Never reachable.
`
      }
    ]);

    const lookup: StoryWorldLookup = {
      hasEntity: ref => ref.kind === "system" || (ref.kind === "character" && ref.id === 14),
      hasLayer: layer => layer === "systems",
      isWorldStable: () => false
    };

    const codes = validateStoryBundle(bundle, lookup).diagnostics.map(d => d.code);
    expect(codes).toContain("DUPLICATE_SCENE_ID");
    expect(codes).toContain("MISSING_ENTITY");
    expect(codes).toContain("UNKNOWN_LAYER");
    expect(codes).toContain("UNPINNED_WORLD_DEPENDENCY");
    expect(codes).toContain("UNKNOWN_VAR");
    expect(codes).toContain("UNKNOWN_ACTION");
    expect(codes).toContain("UNKNOWN_CLOCK");
    expect(codes).toContain("MISSING_TARGET");
    expect(codes).toContain("UNREACHABLE_SCENE");
  });

  it("flags ambiguous unqualified cross-chapter jumps", () => {
    const bundle = createTestBundle([
      { id: "ch1", source: "=== intro ===\n-> shared\n" },
      { id: "ch2", source: "=== shared ===\n-> @roam\n" },
      { id: "ch3", source: "=== shared ===\n-> @roam\n" }
    ]);

    const diags = validateStoryBundle(bundle).diagnostics;
    expect(diags.some(d => d.code === "AMBIGUOUS_TARGET")).toBe(true);
  });
});
