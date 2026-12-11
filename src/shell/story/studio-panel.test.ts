// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LocalDB } from "@/services/local-db";
import { mountAstralShell } from "@/shell/shell-mount";
import { AstralShellController } from "@/shell/shell-state";
import { handleStoryCanvasClick } from "@/ui/map/story-navigation";

describe("Story Studio & Playtest Debug Strip", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
    vi.spyOn(LocalDB, "isSupported").mockReturnValue(false);
    vi.stubGlobal("pack", {
      burgs: [0, { i: 1, name: "Haven", x: 100, y: 120 }],
      states: [{ i: 0, diplomacy: [] }],
      markers: [],
      factions: [],
      history: { figures: [{ i: 14, name: "Kael", culture: 1, birth: 980, roles: [] }] }
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("opens from Scripting tab, supports chapter editing, autocomplete, Capture Stage, Pick on Map, and Play from Here + Debug Strip", async () => {
    const controller = new AstralShellController();
    const mounted = mountAstralShell(controller, { mountTarget: document.body, attachWebGL: false });

    // Open Story Studio through the Scripting tab -> Script Studio -> Story Studio
    mounted.root.querySelector<HTMLButtonElement>("[data-scripting-tab]")!.click();
    mounted.root.querySelector<HTMLButtonElement>("[data-script-open-story]")!.click();
    expect(mounted.studio.isOpen()).toBe(true);
    expect(mounted.root.querySelector<HTMLElement>(".astral-story-studio")!.hidden).toBe(false);
    expect(
      mounted.root.querySelector<HTMLElement>("[data-scripting-tab]")!.classList.contains("astral-tabs__tab--active")
    ).toBe(true);

    // Add a second chapter and verify autocomplete on "[["
    mounted.root.querySelector<HTMLButtonElement>("[data-add-chapter]")!.click();
    expect(controller.getState().storyBundle?.chapters).toHaveLength(2);

    const ta = mounted.root.querySelector<HTMLTextAreaElement>("[data-studio-source]")!;
    ta.value = "=== ch2 ===\nHello [[ha";
    ta.selectionStart = ta.selectionEnd = ta.value.length;
    ta.dispatchEvent(new Event("input", { bubbles: true }));

    const acItem = mounted.root.querySelector<HTMLButtonElement>("[data-ac-idx='0']");
    expect(acItem?.textContent).toContain("[[burg:1]]");
    acItem!.click();
    expect(controller.getState().storyBundle?.chapters[1]?.source).toContain("[[burg:1]]");

    // Capture Stage inserts @stage directive
    mounted.root.querySelector<HTMLButtonElement>("[data-studio-capture-stage]")!.click();
    expect(controller.getState().storyBundle?.chapters[1]?.source).toContain("@stage sector");

    // Pick on Map intercepts next entity click and inserts snippet
    mounted.root.querySelector<HTMLButtonElement>("[data-studio-pick-entity]")!.click();
    const fakeSvg = document.createElement("div");
    fakeSvg.innerHTML = `<svg><g id="burgIcons"><circle data-id="1"/></g></svg>`;
    expect(handleStoryCanvasClick(fakeSvg.querySelector("circle")!)).toBe(true);
    expect(controller.getState().storyBundle?.chapters[1]?.source).toContain("[[burg:1]]");

    // Setup tab: add a declared var
    mounted.root.querySelector<HTMLButtonElement>('[data-studio-tab="setup"]')!.click();
    mounted.root.querySelector<HTMLInputElement>("[data-new-var-name]")!.value = "warned";
    mounted.root.querySelector<HTMLButtonElement>("[data-add-var]")!.click();
    expect(controller.getState().storyBundle?.declarations.vars.warned?.type).toBe("boolean");

    // Play from Here launches playtest mode with Debug Strip
    mounted.root.querySelector<HTMLButtonElement>('[data-studio-tab="write"]')!.click();
    mounted.root.querySelector<HTMLButtonElement>("[data-studio-play-here]")!.click();
    await vi.waitFor(() => expect(mounted.play.getState().mode).toBe("playtest"));

    const debugStrip = mounted.root.querySelector<HTMLElement>('[data-role="playtest-debug"]');
    expect(debugStrip).not.toBeNull();
    mounted.root.querySelector<HTMLButtonElement>('[data-debug-tick="1"]')!.click();
    expect(mounted.play.getRuntime()?.getState().tick).toBe(1);

    // Back to Studio returns cleanly to Story Studio
    mounted.root.querySelector<HTMLButtonElement>('[data-role="playtest-debug"] [data-exit-studio]')!.click();
    expect(mounted.play.getState().mode).toBe("off");
    expect(mounted.studio.isOpen()).toBe(true);

    // Publish tab runs dependency audit
    mounted.root.querySelector<HTMLButtonElement>('[data-studio-tab="publish"]')!.click();
    expect(mounted.root.querySelector(".astral-story-studio")?.textContent).toContain("Export Dependency");

    mounted.dispose();
  });
});
