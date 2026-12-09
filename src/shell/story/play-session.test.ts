// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { parseChapter } from "@/model/story/if-parser";
import { LocalDB } from "@/services/local-db";
import { AstralShellController } from "@/shell/shell-state";
import { StoryPlayController } from "@/shell/story/play-session";
import type { StoryBundle } from "@/types/story";
import { isStoryPlayLocked } from "@/ui/map/story-navigation";

function makeBundle(playOnly = false): StoryBundle {
  const ch1 = `=== intro ===
@title "Orbital Briefing"
@pov char:14
@stage sector target:burg:12 zoom:4
@speaker char:14 (calm)
Orders received for [[burg:12]].
* [Explore the sector] -> @roam
* [Finish briefing] -> @end "Orders Logged"

=== kessel_site ===
@title "Kessel Orbit"
@pov char:21
@stage system system:12 body:"planet-2"
@trigger click burg:12
Inspecting Kessel.
-> @end "Arrived"
`;
  return {
    schemaVersion: 1,
    meta: {
      id: "session-test",
      title: "Session Test",
      author: "Tester",
      version: "1.0.0",
      blurb: "A test cartridge.",
      entryScene: "ch1.intro",
      coverStage: { scale: "sector", zoom: 3 },
      playOnly,
      compiledOnly: false,
      contentHash: "feedface"
    },
    clock: { unitSingular: "tick", unitPlural: "ticks", startTick: 0 },
    declarations: {
      vars: {},
      clocks: { alert: { label: "Alert", max: 4, initial: 1, visible: true } },
      cast: { playablePovIds: [14, 21], allowPlayerPovSwitch: true, perPovKnowledge: false },
      spoilerPolicy: { hideRawEntityNotes: true, hiddenMarkers: [] }
    },
    chapters: [{ id: "ch1", source: ch1, ast: parseChapter("ch1", ch1) }]
  };
}

describe("StoryPlayController", () => {
  beforeEach(() => {
    vi.spyOn(LocalDB, "isSupported").mockReturnValue(false);
    vi.stubGlobal("pack", {
      burgs: Array.from({ length: 13 }, (_, i) => (i === 0 ? 0 : { i, name: `System ${i}`, x: 100, y: 100 })),
      states: [{ i: 0, diplomacy: [] }],
      markers: [],
      factions: [],
      history: {
        figures: [
          { i: 14, name: "Kael", culture: 1, birth: 980, roles: [] },
          { i: 21, name: "Vance", culture: 1, birth: 970, roles: [] }
        ]
      }
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("boots playOnly cartridges into cover mode, locks canvas, and prevents exitToStudio", async () => {
    const shell = new AstralShellController();
    const play = new StoryPlayController(shell);

    await play.loadBundle(makeBundle(true));
    expect(play.getState().mode).toBe("cover");
    expect(play.getState().playOnly).toBe(true);
    expect(isStoryPlayLocked()).toBe(true);

    play.exitToStudio();
    expect(play.getState().mode).toBe("cover");

    play.startNewStory();
    expect(play.getState().mode).toBe("play");
    expect(play.getState().scene?.qualifiedId).toBe("ch1.intro");
    expect(play.getState().crossScaleLeads.system).toBe(1);

    play.dispose();
  });

  it("allows exiting to Studio when playOnly is false and handles @roam clicks", async () => {
    const shell = new AstralShellController();
    vi.spyOn(shell, "enterSystemFromSector").mockResolvedValue(undefined);
    const play = new StoryPlayController(shell);

    await play.loadBundle(makeBundle(false), { mode: "playtest" });
    expect(play.getState().mode).toBe("playtest");

    play.choose("ch1.intro#0");
    expect(play.getState().scene?.mode).toBe("roam");

    expect(play.handleMapEntityClick({ kind: "burg", id: 12 })).toBe(true);
    expect(play.getState().scene?.qualifiedId).toBe("ch1.kessel_site");
    expect(play.getState().scene?.mode).toBe("ended");

    play.exitToStudio();
    expect(play.getState().mode).toBe("off");
    expect(isStoryPlayLocked()).toBe(false);
    play.dispose();
  });
});
