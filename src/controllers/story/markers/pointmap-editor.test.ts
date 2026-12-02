// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/model/icons", () => ({
  Icons: {
    href: (id: string) => `#${id}`,
    reference: (id: string) => id,
    paintAttributes: () => "",
    html: (id: string) => `<span>${id}</span>`
  }
}));
vi.mock("@/ui/tooltips", () => ({ tip: vi.fn(), clearMainTip: vi.fn() }));
vi.mock("@/ui/dialog/dialog-helpers", () => ({ refreshEditors: vi.fn() }));
vi.mock("@/controllers", () => ({
  Controllers: {
    IconPicker: { open: vi.fn() }
  }
}));

import { Pack } from "@/model/graph/pack-generator";
import type { Marker } from "@/model/story/markers-generator";
import { Pointmaps } from "@/model/story/pointmap";
import { Dialog } from "@/ui/dialog/dialog";
import { PointmapEditor } from "./pointmap-editor";

describe("PointmapEditor", () => {
  beforeEach(() => {
    vi.spyOn(Pack, "markChanged").mockImplementation(() => {});
    document.body.innerHTML = '<div id="dialogs"></div><svg></svg>';
    options.app.mode = null;
    vi.stubGlobal("pack", {
      markers: [{ i: 11, type: "ruins", icon: "🏛️", name: "Old Keep", cell: 3, x: 10, y: 20 }] satisfies Marker[]
    });
  });

  afterEach(() => {
    Dialog.closeAll();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("opens, creates points and routes, edits metadata, and hides hidden elements in Player View", () => {
    PointmapEditor.open(11);
    expect(pack.markers[0].lock).toBe(true);
    expect(pack.markers[0].pointmap).toBeDefined();

    // Switch to Add Point mode and place two points
    document.getElementById("pmModeAdd")!.click();
    const canvas = document.getElementById("pointmapCanvas")!;
    canvas.dispatchEvent(new MouseEvent("click", { bubbles: true, clientX: 40, clientY: 50 }));
    canvas.dispatchEvent(new MouseEvent("click", { bubbles: true, clientX: 160, clientY: 90 }));

    const pm = pack.markers[0].pointmap!;
    expect(pm.nodes).toHaveLength(2);
    expect(document.querySelectorAll(".pointmap-node")).toHaveLength(2);

    // Edit second node (currently selected) as hidden
    const nameInput = document.getElementById("pmNodeName") as HTMLInputElement;
    nameInput.value = "Secret Vault";
    nameInput.dispatchEvent(new Event("input"));
    const hiddenCheck = document.getElementById("pmNodeHidden") as HTMLInputElement;
    hiddenCheck.checked = true;
    hiddenCheck.dispatchEvent(new Event("change"));

    expect(pm.nodes[1].name).toBe("Secret Vault");
    expect(pm.nodes[1].hidden).toBe(true);

    // Connect node 1 to node 2 (re-query after first click since renderCanvas updates SVG DOM)
    document.getElementById("pmModeConnect")!.click();
    document
      .querySelectorAll<SVGGElement>(".pointmap-node")[0]
      .dispatchEvent(new MouseEvent("click", { bubbles: true }));
    document
      .querySelectorAll<SVGGElement>(".pointmap-node")[1]
      .dispatchEvent(new MouseEvent("click", { bubbles: true }));

    expect(pm.routes).toHaveLength(1);
    expect(document.querySelectorAll(".pointmap-route")).toHaveLength(1);

    // Edit route status, difficulty, and time
    const statusSelect = document.getElementById("pmRouteStatus") as HTMLSelectElement;
    statusSelect.value = "locked";
    statusSelect.dispatchEvent(new Event("change"));

    const diffSelect = document.getElementById("pmRouteDifficulty") as HTMLSelectElement;
    diffSelect.value = "hard";
    diffSelect.dispatchEvent(new Event("change"));

    const timeInput = document.getElementById("pmRouteTime") as HTMLInputElement;
    timeInput.value = "3";
    timeInput.dispatchEvent(new Event("input"));

    expect(pm.routes[0].status).toBe("locked");
    expect(pm.routes[0].difficulty).toBe("hard");
    expect(pm.routes[0].time).toBe(3);
    expect(document.querySelector(".pointmap-route-badge text")?.textContent).toBe("3h · Hard");

    // Player View omits the hidden node and its attached route
    document.getElementById("pmTogglePlayer")!.click();
    expect(document.querySelectorAll(".pointmap-node")).toHaveLength(1);
    expect(document.querySelectorAll(".pointmap-route")).toHaveLength(0);

    // Toggle Player View back off so subsequent tests start cleanly
    document.getElementById("pmTogglePlayer")!.click();
    expect(document.querySelectorAll(".pointmap-node")).toHaveLength(2);
  });

  it("removes a selected point with Delete and cleans up DOM on close", () => {
    Pointmaps.addNode(11, { name: "Gate", x: 20, y: 20 });
    PointmapEditor.open(11);

    document.querySelector<SVGGElement>(".pointmap-node")!.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    document
      .getElementById("pointmapEditor")!
      .dispatchEvent(new KeyboardEvent("keydown", { key: "Delete", bubbles: true }));

    expect(pack.markers[0].pointmap?.nodes).toHaveLength(0);

    Dialog.close("pointmapEditor");
    expect(document.getElementById("pointmapEditor")).toBeNull();
    expect(document.getElementById("pointmapEditorStyle")).toBeNull();
  });

  it("stretches editor rows to fill resized dialog width while keeping inspector fixed", () => {
    PointmapEditor.open(11);
    const styleText = document.getElementById("pointmapEditorStyle")?.textContent ?? "";
    expect(styleText).toContain("#pointmapEditor > div");
    expect(styleText).toContain("width: 100%");
    expect(styleText).toContain("flex: 0 0 240px");
  });

  it("drills into nested sub-pointmaps via inspector button, double-click, and breadcrumbs", () => {
    const outer = Pointmaps.addNode(11, { name: "Crater Rim", x: 50, y: 50 });
    PointmapEditor.open(11);

    // Select Crater Rim and create a sub-pointmap from its inspector button
    document.querySelector<SVGGElement>(".pointmap-node")!.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    document.getElementById("pmNodePointmap")!.click();

    expect(document.getElementById("pointmapBreadcrumbs")!.style.display).toBe("flex");
    expect(document.getElementById("pointmapBreadcrumbs")!.textContent).toContain("Crater Rim");

    // Add a nested node inside Crater Rim
    document.getElementById("pmModeAdd")!.click();
    document
      .getElementById("pointmapCanvas")!
      .dispatchEvent(new MouseEvent("click", { bubbles: true, clientX: 80, clientY: 80 }));
    expect(outer.pointmap?.nodes).toHaveLength(1);

    // Navigate back up via breadcrumb button
    document.getElementById("pmBreadcrumbUp")!.click();
    expect(document.getElementById("pointmapBreadcrumbs")!.style.display).toBe("none");
    expect(document.querySelector(".pointmap-node .pointmap-submap-badge")).not.toBeNull();

    // Double-clicking the mapped node drills back into it
    document.querySelector<SVGGElement>(".pointmap-node")!.dispatchEvent(new MouseEvent("dblclick", { bubbles: true }));
    expect(document.getElementById("pointmapBreadcrumbs")!.style.display).toBe("flex");
    expect(document.querySelectorAll(".pointmap-node")).toHaveLength(1);
  });
});
