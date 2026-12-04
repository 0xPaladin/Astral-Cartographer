// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";

const stage = vi.hoisted(() => ({ setVisible: vi.fn(), dispose: vi.fn() }));

vi.mock("./globe-stage", () => ({
  GlobeStage: class {
    setVisible = stage.setVisible;
    dispose = stage.dispose;
  }
}));

import { ViewportModeBridge } from "./viewport-mode-bridge";

describe("ViewportModeBridge", () => {
  it("starts on the 2D chart with the 3D stage hidden", () => {
    const map = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    map.id = "map";
    document.body.append(map);

    const bridge = new ViewportModeBridge({ globeContainer: document.body });

    expect(bridge.getMode()).toBe("map2d");
    expect(stage.setVisible).toHaveBeenLastCalledWith(false);
    expect(map.style.visibility).toBe("visible");

    bridge.dispose();
    map.remove();
  });
});
