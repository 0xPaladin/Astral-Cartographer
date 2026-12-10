// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { generateRegionMap } from "@/model/system/region-generator";
import type { StatProfile } from "@/model/system/system-stats";
import type { AstralShellController } from "@/shell/shell-state";
import { Dialog } from "@/ui/dialog/dialog";
import {
  mountRegionEconomyPanel,
  mountRegionGoodsPanel,
  mountRegionMarketsPanel,
  openRegionEconomy,
  openRegionGoods,
  openRegionMarkets
} from "./region-economy";

const PROFILE: StatProfile = {
  people: 120_000,
  development: 60,
  stability: 0.6,
  prosperity: 0.55,
  product: 100_000,
  productPerPerson: 0.83,
  taxBurden: 0.12,
  corruption: 4,
  treasury: 500,
  authority: "sector",
  measured: false
};

function controllerFor(bodyId: string): {
  controller: AstralShellController;
  emit: () => void;
  setBodyCorruption: (value: number) => void;
} {
  const regionMap = generateRegionMap({
    bodyId,
    seed: "economy-panel",
    hi: 1,
    archetype: "terran",
    landAreaKm2: 148_940_000,
    detail: "standard",
    hydrographics: 60,
    population: 120_000,
    burgs: 10,
    regime: "nearFuture",
    cultures: [{ id: "culture-0", base: "english" }],
    states: [{ id: "state-0", cultureId: "culture-0", share: 0.4 }]
  });
  const state = {
    system: {
      bodies: [{ id: bodyId, name: "Test World" }],
      society: {
        regime: "nearFuture",
        cultures: [{ id: "culture-0", name: "First", color: "#ff0000" }],
        offworld: {
          gateways: {
            [bodyId]: {
              nodeId: bodyId,
              kind: "body",
              name: "Test World",
              orbitAU: 1,
              gravityCost: 1,
              offworldCapable: true,
              gateReason: "settled world",
              gatewayRegionIds: [regionMap.regions.find(r => r.economyRole === "port")?.id ?? regionMap.regions[0]!.id],
              exports: ["electronics"],
              imports: ["medicineAdvanced"],
              measured: false
            }
          },
          routes: [{ fromId: "other-world", toId: bodyId, goodId: "medicineAdvanced", cost: 1.2 }]
        },
        bodies: {
          [bodyId]: {
            bodyId,
            profile: { ...PROFILE, corruption: 18 },
            polities: [
              { id: "state-0", name: "First State", color: "#0000ff", profile: { ...PROFILE, corruption: 18 } }
            ],
            regionMap
          }
        }
      }
    }
  };
  const listeners = new Set<(next: typeof state) => void>();
  const controller = {
    getState: () => state,
    subscribe: (listener: (next: typeof state) => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    }
  } as unknown as AstralShellController;
  return {
    controller,
    emit: () => {
      for (const listener of listeners) listener(state);
    },
    setBodyCorruption: (value: number) => {
      state.system.society.bodies[bodyId]!.profile.corruption = value;
      for (const region of regionMap.regions) region.corruption = value / 100;
    }
  };
}

describe("region economy sheets", () => {
  it("renders the qualitative wildland region goods sheet", () => {
    const container = document.createElement("div");
    document.body.appendChild(container);
    const { controller } = controllerFor("panel-world");
    const panel = mountRegionGoodsPanel(controller, "panel-world", container);
    expect(container.querySelector("#regionGoodsBody")).not.toBeNull();
    expect(container.querySelector('[data-col="icon"]')).not.toBeNull();
    expect(container.querySelector('[data-col="name"]')).not.toBeNull();
    expect(container.querySelector('[data-col="scope"]')).not.toBeNull();
    expect(container.querySelector('[data-col="cleared"]')).not.toBeNull();
    expect(container.querySelector('[data-col="stock"]')).toBeNull();
    expect(container.querySelectorAll(".states").length).toBeGreaterThan(0);
    expect(container.querySelector("#regionGoodsCount")?.textContent).not.toBe("0");
    panel.destroy();
    container.remove();
  });

  it("renders the qualitative wildland region markets sheet with corruption and gateway role", () => {
    const container = document.createElement("div");
    document.body.appendChild(container);
    const { controller } = controllerFor("panel-world");
    const panel = mountRegionMarketsPanel(controller, "panel-world", container);
    expect(container.querySelector("#regionMarketsBody")).not.toBeNull();
    expect(container.querySelector('[data-col="region"]')).not.toBeNull();
    expect(container.querySelector('[data-col="role"]')).not.toBeNull();
    expect(container.querySelector('[data-col="prosperity"]')).not.toBeNull();
    expect(container.querySelector('[data-col="corruption"]')).not.toBeNull();
    expect(container.querySelectorAll(".states").length).toBeGreaterThan(0);
    expect(container.querySelector("#regionMarketsCount")?.textContent).not.toBe("0");
    panel.destroy();
    container.remove();
  });

  it("renders the wildland region economy sheet and refreshes dynamically on system updates", () => {
    const container = document.createElement("div");
    document.body.appendChild(container);
    const { controller, emit, setBodyCorruption } = controllerFor("panel-world");
    const panel = mountRegionEconomyPanel(controller, "panel-world", container);
    expect(container.querySelector("#regionEconomyBody")).not.toBeNull();
    expect(container.querySelector('[data-col="produces"]')).not.toBeNull();
    expect(container.querySelector('[data-col="needs"]')).not.toBeNull();
    expect(container.querySelector('[data-col="gate"]')).not.toBeNull();
    expect(container.querySelector('[data-col="corruption"]')).not.toBeNull();
    expect(container.querySelector('[data-col="product"]')).not.toBeNull();
    expect(container.querySelectorAll(".states").length).toBeGreaterThan(0);
    expect(container.querySelector("#regionEconomyPeople")?.textContent).not.toBe("0");
    expect(container.querySelector("#regionEconomyProduct")?.textContent).not.toBe("0");
    expect(container.querySelector("#regionEconomyTax")?.textContent).toContain("%");
    expect(container.querySelector("#regionEconomyCorruption")?.textContent).toBe("18%");

    setBodyCorruption(42);
    emit();
    expect(container.querySelector("#regionEconomyCorruption")?.textContent).toBe("42%");
    panel.destroy();
    container.remove();
  });

  it("filters goods by type", () => {
    const container = document.createElement("div");
    document.body.appendChild(container);
    const { controller } = controllerFor("panel-world");
    const panel = mountRegionGoodsPanel(controller, "panel-world", container);
    const kind = container.querySelector<HTMLSelectElement>("#regionGoodsKind")!;
    kind.value = "manufactured";
    kind.dispatchEvent(new Event("change", { bubbles: true }));
    const kinds = [...container.querySelectorAll('.states [data-col="kind"]')].map(cell => cell.textContent);
    expect(kinds.length).toBeGreaterThan(0);
    expect(kinds.every(value => value === "manufactured")).toBe(true);
    panel.destroy();
    container.remove();
  });

  it("opens each sheet in its own dialog", () => {
    document.body.insertAdjacentHTML("beforeend", '<svg id="svg"></svg><div id="dialogs"></div>');
    const { controller } = controllerFor("panel-world");
    openRegionGoods(controller, "panel-world");
    expect(document.getElementById("regionGoodsSheet")).not.toBeNull();
    Dialog.destroy("regionGoodsSheet");
    openRegionMarkets(controller, "panel-world");
    expect(document.getElementById("regionMarketsSheet")).not.toBeNull();
    Dialog.destroy("regionMarketsSheet");
    openRegionEconomy(controller, "panel-world");
    expect(document.getElementById("regionEconomySheet")).not.toBeNull();
    Dialog.destroy("regionEconomySheet");
  });
});
