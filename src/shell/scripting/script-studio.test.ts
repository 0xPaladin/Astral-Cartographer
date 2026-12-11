// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Living } from "@/model/physical/living-generator";
import { LocalDB } from "@/services/local-db";
import { mountAstralShell } from "@/shell/shell-mount";
import { AstralShellController } from "@/shell/shell-state";

function sourceEditor(root: HTMLElement): HTMLTextAreaElement {
  return root.querySelector<HTMLTextAreaElement>("[data-script-source]")!;
}

function setSource(root: HTMLElement, source: string): void {
  const editor = sourceEditor(root);
  editor.value = source;
  editor.dispatchEvent(new Event("input", { bubbles: true }));
}

describe("Script Studio", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
    vi.spyOn(LocalDB, "isSupported").mockReturnValue(false);
    vi.stubGlobal("pack", {
      burgs: [0, { i: 1, name: "Haven", x: 100, y: 120, cell: 1, state: 1 }],
      states: [{ i: 0, diplomacy: [] }],
      markers: [],
      factions: [],
      history: { figures: [] }
    });
  });

  afterEach(() => {
    Living.resetPreset();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("opens from Story Studio, creates and runs an action, plans a simulation, pins and chains", async () => {
    const controller = new AstralShellController();
    const mounted = mountAstralShell(controller, { mountTarget: document.body, attachWebGL: false });

    mounted.root.querySelector<HTMLButtonElement>("[data-scripting-tab]")!.click();
    mounted.root.querySelector<HTMLButtonElement>("[data-open-script-studio]")!.click();
    expect(mounted.scripts.isOpen()).toBe(true);
    expect(mounted.root.querySelector<HTMLElement>(".astral-script-studio")!.hidden).toBe(false);
    expect(mounted.studio.isOpen()).toBe(false);

    mounted.root.querySelector<HTMLButtonElement>('[data-script-new="action"]')!.click();
    await vi.waitFor(() => expect(sourceEditor(mounted.root).value).toContain("@script"));

    setSource(
      mounted.root,
      `@script id:"user/test" kind:action scopes:[world2d]
@output hello: string = ""
@run
! set output.hello = "hi"
`
    );
    mounted.root.querySelector<HTMLButtonElement>("[data-script-run]")!.click();
    await vi.waitFor(() =>
      expect(mounted.root.querySelector<HTMLElement>("[data-script-result]")?.textContent).toContain("hello=hi")
    );

    mounted.root.querySelector<HTMLButtonElement>("[data-script-pin]")!.click();
    expect(controller.getState().scriptWorkspace?.packages).toHaveLength(1);

    mounted.root.querySelector<HTMLButtonElement>('[data-script-new="simulation"]')!.click();
    await vi.waitFor(() => expect(sourceEditor(mounted.root).value).toContain("@plan"));
    mounted.root.querySelector<HTMLButtonElement>("[data-script-plan]")!.click();
    await vi.waitFor(() =>
      expect(mounted.root.querySelector<HTMLElement>("[data-script-result]")?.textContent).toContain("Plan rows")
    );
    expect(mounted.root.querySelector("[data-script-resolve-plan]")).not.toBeNull();
    mounted.root.querySelector<HTMLButtonElement>("[data-script-resolve-plan]")!.click();
    await vi.waitFor(() =>
      expect(mounted.root.querySelector<HTMLElement>("[data-script-result]")?.textContent).toContain("resolved=1")
    );

    mounted.root.querySelector<HTMLButtonElement>('[data-script-new="pipeline"]')!.click();
    await vi.waitFor(() => expect(mounted.root.querySelector('[data-script-tab="chain"]')).not.toBeNull());
    mounted.root.querySelector<HTMLButtonElement>('[data-script-tab="chain"]')!.click();
    mounted.root.querySelector<HTMLButtonElement>("[data-chain-add]")!.click();
    expect(mounted.root.querySelector("[data-chain-index]")).not.toBeNull();

    mounted.root.querySelector<HTMLButtonElement>('[data-script-tab="share"]')!.click();
    expect(mounted.root.querySelector("[data-script-export]")).not.toBeNull();
    expect(mounted.root.querySelector("[data-script-import]")).not.toBeNull();

    mounted.root.querySelector<HTMLButtonElement>("[data-script-close]")!.click();
    expect(mounted.scripts.isOpen()).toBe(false);
    mounted.dispose();
  });

  it("applies a cloned/toggled Living World phase chain to the running preset", async () => {
    const controller = new AstralShellController();
    const mounted = mountAstralShell(controller, { mountTarget: document.body, attachWebGL: false });
    mounted.scripts.open();

    await vi.waitFor(() => expect(mounted.root.querySelector('[data-script-select="living/classic"]')).not.toBeNull());
    mounted.root.querySelector<HTMLButtonElement>('[data-script-select="living/classic"]')!.click();
    mounted.root.querySelector<HTMLButtonElement>('[data-script-tab="chain"]')!.click();

    const toggle = mounted.root.querySelector<HTMLInputElement>('[data-chain-phase="0"]')!;
    toggle.checked = false;
    toggle.dispatchEvent(new Event("change", { bubbles: true }));
    mounted.root.querySelector<HTMLButtonElement>("[data-script-apply-living]")!.click();

    expect(Living.getPreset().steps.find(step => step.id === "calendar")?.enabled).toBe(false);
    mounted.dispose();
  });
});
