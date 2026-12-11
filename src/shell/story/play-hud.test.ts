// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { parseChapter } from "@/model/story/if-parser";
import { LocalDB } from "@/services/local-db";
import { mountAstralShell } from "@/shell/shell-mount";
import { AstralShellController } from "@/shell/shell-state";
import type { StoryBundle } from "@/types/story";

function makeHudBundle(playOnly: boolean): StoryBundle {
  const ch1 = `=== intro ===
@title "Dockside Check"
@pov char:14
@stage sector target:burg:12 zoom:4
@speaker char:14 (alert)
Waiting beside [[burg:12]].
* [Enter @roam] -> @roam
* @check infiltrate dc:5 [Test sensors]
  @success -> @end "Cleared"
  @fail -> @end "Caught"

=== orbit ===
@title "System Lead"
@stage system system:12
@trigger click burg:12
Ready.
-> @end "Done"
`;
  return {
    schemaVersion: 1,
    meta: {
      id: "hud-test",
      title: "HUD Test Story",
      author: "Tester",
      version: "1.0.0",
      blurb: "HUD test cartridge.",
      entryScene: "ch1.intro",
      coverStage: { scale: "sector" },
      playOnly,
      compiledOnly: false,
      contentHash: "11223344"
    },
    clock: {
      unitSingular: "watch",
      unitPlural: "watches",
      startTick: 0,
      ticksPerCycle: 4,
      phases: ["Dawn", "Day", "Dusk", "Night"]
    },
    declarations: {
      vars: {},
      clocks: { suspicion: { label: "Suspicion", max: 4, initial: 2, visible: true } },
      cast: { playablePovIds: [14, 21], allowPlayerPovSwitch: true, perPovKnowledge: false },
      codex: { relay: { title: "Kessel Relay", body: "An old imperial beacon." } },
      spoilerPolicy: { hideRawEntityNotes: true, hiddenMarkers: [] }
    },
    chapters: [{ id: "ch1", source: ch1, ast: parseChapter("ch1", ch1) }]
  };
}

describe("play-hud & shell-mount integration", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
    vi.spyOn(LocalDB, "isSupported").mockReturnValue(false);
    vi.stubGlobal("pack", {
      burgs: Array.from({ length: 13 }, (_, i) => (i === 0 ? 0 : { i, name: `System ${i}`, x: 100, y: 100 })),
      states: [{ i: 0, diplomacy: [] }],
      markers: [],
      factions: [],
      history: {
        figures: [
          {
            i: 14,
            name: "Kael",
            culture: 1,
            birth: 980,
            roles: [],
            hero: {
              attributes: { might: 0, agility: 2, wits: 1, presence: 0 },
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
              xp: 5,
              inventory: ["Cipher"],
              condition: { resolve: 4, stamina: 3, maxResolve: 4, maxStamina: 4, injuries: [] }
            }
          },
          { i: 21, name: "Vance", culture: 1, birth: 970, roles: [] }
        ]
      }
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("hides Studio chrome in playOnly Cover Card, renders Story Dock/Clock/POV strip, and opens modals", async () => {
    const controller = new AstralShellController();
    const mounted = mountAstralShell(controller, { mountTarget: document.body, attachWebGL: false });

    await mounted.play.loadBundle(makeHudBundle(true));

    // Cover card shown, no Open in Studio button because playOnly=true, drawer hidden
    expect(mounted.root.querySelector("[data-cover-new]")).not.toBeNull();
    expect(mounted.root.querySelector("[data-exit-studio]")).toBeNull();
    expect(mounted.root.querySelector<HTMLElement>("#astral-drawer")!.hidden).toBe(true);

    // Start story -> hides Create/Editors tabs, shows HUD + Story Dock + POV chips + progress clock
    mounted.root.querySelector<HTMLButtonElement>("[data-cover-new]")!.click();
    expect(mounted.root.querySelector<HTMLElement>('[data-tab="create"]')!.hidden).toBe(true);
    expect(mounted.root.querySelector<HTMLElement>('[data-tab="editors"]')!.hidden).toBe(true);
    expect(mounted.root.querySelector<HTMLElement>("[data-scripting-tab]")!.hidden).toBe(true);
    expect(mounted.root.querySelector<HTMLElement>('[data-role="story-clock"]')!.textContent).toContain("Dawn");
    expect(mounted.root.querySelectorAll(".astral-story-clock-pip__dot--filled")).toHaveLength(2);
    expect(mounted.root.querySelectorAll("[data-switch-pov]")).toHaveLength(2);
    expect(mounted.root.querySelector('[data-scale="system"] .astral-scalebar__lead')?.textContent).toBe("1");

    // Open Cast modal
    mounted.root.querySelector<HTMLButtonElement>('[data-open-modal="cast"]')!.click();
    expect(mounted.root.querySelector('[data-role="play-modal"]')?.textContent).toContain("Cipher");
    mounted.root.querySelector<HTMLButtonElement>("[data-close-modal]")!.click();
    expect(mounted.root.querySelector('[data-role="play-modal"]')).toBeNull();

    // Choose @roam -> collapses dock to roam bar with cross-scale lead jump
    mounted.root.querySelector<HTMLButtonElement>('[data-choice-id="ch1.intro#0"]')!.click();
    expect(mounted.root.querySelector('[data-role="roam-bar"]')?.textContent).toContain("1 active lead");
    expect(mounted.root.querySelector('[data-lead-scale="system"]')?.textContent).toBe("System (1)");

    mounted.dispose();
  });
});
