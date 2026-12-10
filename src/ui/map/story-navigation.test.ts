// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  clearStoryEntityPulse,
  drawStoryTriggers,
  pulseStoryEntity,
  removeStoryTriggerOverlay
} from "@/renderers/overlays/story-triggers";
import {
  handleStoryCanvasClick,
  isStoryPlayLocked,
  resolveMapElementEntity,
  setStoryClickInterceptor,
  setStoryPlayLock
} from "@/ui/map/story-navigation";

describe("story-navigation & trigger overlays", () => {
  afterEach(() => {
    setStoryClickInterceptor(null);
    setStoryPlayLock(false);
    removeStoryTriggerOverlay();
    clearStoryEntityPulse();
    document.body.innerHTML = "";
    vi.unstubAllGlobals();
  });

  it("resolves systems, burgs, markers, labels, and regiments from SVG map elements", () => {
    document.body.innerHTML = `
      <svg>
        <g id="systems"><g data-id="12"><circle class="star"/></g></g>
        <g id="burgIcons"><circle data-id="7"/></g>
        <g id="markers"><g id="marker19"><path/></g></g>
        <g id="labels"><text data-label-type="state" data-id="3">Empire</text></g>
        <g id="armies"><g id="regiment2-1"><rect/></g></g>
      </svg>
    `;

    expect(resolveMapElementEntity(document.querySelector(".star")!)).toEqual({ kind: "system", id: 12 });
    expect(resolveMapElementEntity(document.querySelector("#burgIcons circle")!)).toEqual({ kind: "burg", id: 7 });
    expect(resolveMapElementEntity(document.querySelector("#marker19 path")!)).toEqual({ kind: "marker", id: 19 });
    expect(resolveMapElementEntity(document.querySelector("#labels text")!)).toEqual({ kind: "state", id: 3 });
    expect(resolveMapElementEntity(document.querySelector("#regiment2-1 rect")!)).toEqual({
      kind: "regiment",
      id: "2-1"
    });
  });

  it("routes canvas clicks to registered @roam interceptor and tracks play lock", () => {
    document.body.innerHTML = `<svg><g id="burgIcons"><circle data-id="7"/></g></svg>`;
    const circle = document.querySelector("circle")!;

    expect(handleStoryCanvasClick(circle)).toBe(false);
    const handler = vi.fn().mockReturnValue(true);
    setStoryClickInterceptor(handler);
    expect(handleStoryCanvasClick(circle)).toBe(true);
    expect(handler).toHaveBeenCalledWith({ kind: "burg", id: 7 });

    setStoryPlayLock(true);
    expect(isStoryPlayLocked()).toBe(true);
  });

  it("draws and cleans up trigger rings and entity pulse overlays in #debug", () => {
    document.body.innerHTML = `<svg><g id="debug"></g></svg>`;
    vi.stubGlobal("pack", {
      burgs: [0, { i: 1, x: 120, y: 80 }],
      markers: [{ i: 19, x: 50, y: 60 }]
    });

    drawStoryTriggers([{ ref: { kind: "burg", id: 1 }, label: "Haven" }]);
    expect(document.querySelectorAll("#storyTriggersOverlay .story-trigger-pin")).toHaveLength(1);

    pulseStoryEntity({ kind: "marker", id: 19 });
    expect(document.querySelector("#storyEntityPulseOverlay circle")?.getAttribute("cx")).toBe("50");

    clearStoryEntityPulse();
    expect(document.querySelector("#storyEntityPulseOverlay")).toBeNull();

    removeStoryTriggerOverlay();
    expect(document.querySelector("#storyTriggersOverlay")).toBeNull();
  });
});
