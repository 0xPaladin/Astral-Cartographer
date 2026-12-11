// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { createDefaultVessel } from "@/model/astral/sector-vessels";
import type { StarSummary } from "@/model/physical/astral-system/stars";
import type { CelestialBody } from "@/model/system/solar-system";
import { generateSystemSociety } from "@/model/system/system-society";
import { createDefaultStructure } from "@/model/system/system-structures";
import { DEFAULT_CHART_TOGGLES } from "./system-chart-layout";
import { SystemChartStage } from "./system-chart-stage";
import type { SystemModel } from "./system-model";

const star = { primary: { mass: 1, luminosity: 1, spectral: "G", name: "Test Star" } } as unknown as StarSummary;

function planet(id: string, orbitAU: number, hi = 1): CelestialBody {
  return {
    id,
    name: id,
    kind: "planet",
    parentId: null,
    archetype: "terran",
    astro: { kind: "planet", HI: hi },
    orbit: { semiMajorAxisAU: orbitAU, eccentricity: 0.01, angleRad: 0, periodDays: 365.25 },
    colonizable: true,
    materialized: false
  } as unknown as CelestialBody;
}

function model(bodies: CelestialBody[]): SystemModel {
  const society = generateSystemSociety({
    systemSeed: "stage-test",
    bodies,
    homeworldId: bodies[0]!.id,
    regime: "nearFuture",
    coreWorlds: "one"
  });
  return {
    bodies: society.effectiveBodies,
    society,
    star,
    homeworldId: bodies[0]!.id,
    name: "T"
  } as unknown as SystemModel;
}

describe("SystemChartStage", () => {
  it("renders one world group per planet with its claim arcs", () => {
    const container = document.createElement("div");
    const stage = new SystemChartStage({ container });
    stage.setModel(model([planet("p0", 1), planet("p1", 3)]), new Map());

    const worlds = container.querySelectorAll<HTMLElement>("[data-chart-world]");
    expect([...worlds].map(node => node.dataset.chartWorld).sort()).toEqual(["p0", "p1"]);
    const claims = container.querySelectorAll("[data-chart-layer='claims'] path");
    expect(claims.length).toBeGreaterThanOrEqual(2);
    expect(container.querySelectorAll("[data-chart-layer='worlds'] circle").length).toBeGreaterThan(0);
    stage.dispose();
  });

  it("hides a layer when its toggle goes off and highlights the selection", () => {
    const container = document.createElement("div");
    const stage = new SystemChartStage({ container });
    stage.setModel(model([planet("p0", 1), planet("p1", 3)]), new Map());
    expect(container.querySelectorAll("[data-chart-layer='claims'] path").length).toBeGreaterThan(0);

    stage.setToggles({ ...DEFAULT_CHART_TOGGLES, claims: false });
    expect(container.querySelectorAll("[data-chart-layer='claims'] path").length).toBe(0);

    stage.setSelection("p0");
    const selected = container.querySelector<HTMLElement>("[data-chart-world='p0']")!;
    expect(selected.querySelectorAll("circle").length).toBeGreaterThan(1);
    stage.dispose();
  });

  it("renders belts as slot bands with claim segments when claims are on", () => {
    const container = document.createElement("div");
    const stage = new SystemChartStage({ container });
    const bodies = [planet("p0", 1), planet("p1", 5.2)];
    const society = generateSystemSociety({
      systemSeed: "stage-belts",
      bodies,
      homeworldId: "p0",
      regime: "nearFuture",
      coreWorlds: "one",
      belts: [{ id: "belt-0", name: "Test Belt", innerAU: 2.2, outerAU: 3.4 }]
    });
    const model = {
      bodies: society.effectiveBodies,
      society,
      star,
      homeworldId: "p0",
      belts: [{ id: "belt-0", name: "Test Belt", innerAU: 2.2, outerAU: 3.4 }]
    } as unknown as SystemModel;
    stage.setModel(model, new Map());

    const slotBand = container.querySelector<SVGPathElement>("[data-chart-belt='belt-0']");
    expect(slotBand).toBeTruthy(); // the belt's tinted cell territory

    const regions = container.querySelectorAll<SVGPathElement>("[data-chart-belt-region^='belt-0-reg-']");
    expect(regions.length).toBeGreaterThanOrEqual(2);
    expect(regions.length).toBeLessThanOrEqual(5);
    regions.forEach(reg => {
      const regId = reg.dataset.chartBeltRegion!;
      const asteroids = container.querySelectorAll<SVGPolygonElement>(`[data-chart-asteroid^='${regId}-ast-']`);
      expect(asteroids.length).toBeGreaterThanOrEqual(2);
      expect(asteroids.length).toBeLessThanOrEqual(5);
      asteroids.forEach(ast => {
        const pts = (ast.getAttribute("points") ?? "")
          .trim()
          .split(/\s+/)
          .map(pair => pair.split(",").map(Number) as [number, number]);
        expect(pts.length).toBeGreaterThanOrEqual(5);
        // Verify convexity: all cross products of consecutive edges share the same sign.
        let sign = 0;
        for (let i = 0; i < pts.length; i++) {
          const a = pts[i]!;
          const b = pts[(i + 1) % pts.length]!;
          const c = pts[(i + 2) % pts.length]!;
          const cross = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
          if (Math.abs(cross) > 1e-6) {
            const s = Math.sign(cross);
            if (sign === 0) sign = s;
            else expect(s).toBe(sign);
          }
        }
      });
    });

    stage.setToggles({ ...DEFAULT_CHART_TOGGLES, claims: false });
    expect(container.querySelector<SVGPathElement>("[data-chart-belt='belt-0']")!.getAttribute("fill")).toBe("#141d2e"); // neutral when claims are off
    stage.setToggles({ ...DEFAULT_CHART_TOGGLES, claims: true });
    expect(container.querySelector<SVGPathElement>("[data-chart-belt='belt-0']")!.getAttribute("fill")).toBe("#232e44"); // the belt's own grey
    stage.dispose();
  });

  it("reports clicks through onSelect", () => {
    const onSelect = vi.fn();
    const container = document.createElement("div");
    const stage = new SystemChartStage({ container, onSelect });
    stage.setModel(model([planet("p0", 1), planet("p1", 3)]), new Map());

    const world = container.querySelector<SVGGElement>("[data-chart-world='p1']")!;
    world.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    expect(onSelect).toHaveBeenCalledWith("p1");
    stage.dispose();
  });

  it("draws lit-sphere discs with archetype art, and rings on ringed planets", () => {
    const container = document.createElement("div");
    const stage = new SystemChartStage({ container });
    const bodies = [planet("planet-0", 1), planet("planet-1", 3)];
    (bodies[1] as unknown as Record<string, unknown>).archetype = "gas_giant";
    stage.setModel(model(bodies), new Map());

    // every world wears a lit gradient and a seeded art group
    const discs = container.querySelectorAll("[data-chart-disc]");
    expect(discs.length).toBe(2);
    const litGradients = container.querySelectorAll("radialGradient[id^='chart-lit-']");
    expect(litGradients.length).toBe(2);

    const gasArt = container.querySelector("[data-chart-art='gas_giant']");
    expect(gasArt).not.toBeNull();
    expect(gasArt!.querySelectorAll("rect").length).toBeGreaterThanOrEqual(4); // cloud bands
    const terranArt = container.querySelector("[data-chart-art='terran']");
    expect(terranArt!.querySelectorAll("polygon").length).toBeGreaterThanOrEqual(2); // continents

    // odd-indexed planets wear rings: a far half behind the disc, a near half over it
    const ringEllipses = container.querySelectorAll("[data-chart-ring] ellipse");
    expect(ringEllipses.length).toBe(2);
    stage.dispose();
  });

  it("paints a mapped world's real map inside its disc from a thumbnail", () => {
    const container = document.createElement("div");
    const stage = new SystemChartStage({ container });
    stage.setModel(model([planet("p0", 1)]), new Map());
    stage.setThumbnails(new Map([["p0", "data:image/png;base64,AAA"]]));

    const image = container.querySelector<SVGImageElement>("[data-chart-disc='p0'] image");
    expect(image).not.toBeNull();
    expect(image!.getAttribute("href")).toBe("data:image/png;base64,AAA");
    expect(image!.getAttribute("clip-path")).toContain("chart-clip-p0");
    // the light overlay keeps the map reading as a sphere
    expect(container.querySelector("[data-chart-disc='p0'] circle[fill^='url(#chart-shade-p0']")).not.toBeNull();
    stage.dispose();
  });

  it("renders hand-placed portals with chords, and reports placement and clicks", () => {
    const onPortalCreate = vi.fn();
    const onPortalClick = vi.fn();
    const onBackground = vi.fn();
    const container = document.createElement("div");
    const stage = new SystemChartStage({ container, onPortalCreate, onPortalClick, onBackground });
    const society = generateSystemSociety({
      systemSeed: "stage-portals",
      bodies: [planet("p0", 1), planet("p1", 3)],
      homeworldId: "p0",
      regime: "nearFuture",
      coreWorlds: "one"
    });
    const model = {
      bodies: society.effectiveBodies,
      society,
      star,
      homeworldId: "p0",
      portals: [{ id: "portal-1", fromBodyId: "p0", toBodyId: "p1", name: "Shortcut" }]
    } as unknown as SystemModel;
    stage.setModel(model, new Map());

    const group = container.querySelector<SVGGElement>("[data-chart-portal='portal-1']");
    expect(group).toBeTruthy();
    expect(group!.querySelectorAll("rect").length).toBe(2); // a gate diamond at each end

    group!.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    expect(onPortalClick).toHaveBeenCalledWith("portal-1");

    // two world clicks in placement mode create a portal
    stage.setPlacing(true);
    container
      .querySelector<SVGGElement>("[data-chart-world='p0']")!
      .dispatchEvent(new MouseEvent("click", { bubbles: true }));
    expect(onPortalCreate).not.toHaveBeenCalled();
    container
      .querySelector<SVGGElement>("[data-chart-world='p1']")!
      .dispatchEvent(new MouseEvent("click", { bubbles: true }));
    expect(onPortalCreate).toHaveBeenCalledWith("p0", "p1");

    // a click on empty chart space clears the selection
    container
      .querySelector<SVGSVGElement>(".astral-chart__svg")!
      .dispatchEvent(new MouseEvent("click", { bubbles: false }));
    expect(onBackground).toHaveBeenCalled();
    stage.dispose();
  });

  it("toggles labels, orbits (AU), and uninhabited moons (☽ count) on the chart", () => {
    const container = document.createElement("div");
    const stage = new SystemChartStage({ container });
    const moon = {
      id: "m0",
      parentId: "p0",
      name: "Luna",
      kind: "moon" as const,
      colonizable: true,
      archetype: "lunar" as const,
      orbit: { semiMajorAxisAU: 1, periodDays: 27 },
      astro: { i: 0, HI: 6 }
    };
    const host = { ...planet("p0", 1.25), name: "Solis" };
    stage.setModel({ bodies: [host, moon], star, homeworldId: "p0", portals: [] } as unknown as SystemModel, new Map());

    const texts = () => [...container.querySelectorAll("text")].map(el => el.textContent ?? "");
    expect(texts()).toContain("Solis");
    expect(texts()).toContain("1.25 AU");
    expect(texts()).toContain("☽ 1");

    stage.setToggles({ ...DEFAULT_CHART_TOGGLES, labels: false, orbits: false, moons: false });
    expect(texts()).not.toContain("Solis");
    expect(texts()).not.toContain("1.25 AU");
    expect(texts()).not.toContain("☽ 1");

    stage.dispose();
  });

  it("renders structure glyphs and lets belts and structures be selected and linked with portals", () => {
    const container = document.createElement("div");
    const onSelect = vi.fn();
    const onPortalCreate = vi.fn();
    const stage = new SystemChartStage({ container, onSelect, onPortalCreate });
    const bodies = [planet("p0", 1), planet("p1", 4.5)];
    const belts = [{ id: "belt-0", name: "Main Belt", innerAU: 2.2, outerAU: 3.1 }];
    const structures = [
      createDefaultStructure("orbital", {
        id: "orb-1",
        name: "Vavatch",
        anchor: { type: "star", orbitAU: 1.2 }
      }),
      createDefaultStructure("station", {
        id: "st-1",
        name: "Highport",
        anchor: { type: "body", parentId: "p0", zone: "high" }
      })
    ];
    const society = generateSystemSociety({
      systemSeed: "stage-structs",
      bodies,
      homeworldId: "p0",
      regime: "nearFuture",
      belts,
      structures
    });
    stage.setModel(
      {
        systemSeed: "stage-structs",
        bodies,
        belts,
        structures,
        society,
        star,
        homeworldId: "p0",
        portals: []
      } as unknown as SystemModel,
      new Map()
    );

    expect(container.querySelector("[data-chart-structure='orbital']")).toBeTruthy();
    expect(container.querySelector("[data-chart-structure='station']")).toBeTruthy();

    container
      .querySelector<SVGPathElement>("[data-chart-belt='belt-0']")!
      .dispatchEvent(new MouseEvent("click", { bubbles: true }));
    expect(onSelect).toHaveBeenCalledWith("belt-0");

    onSelect.mockClear();
    container
      .querySelector<SVGPathElement>("[data-chart-belt-region]")!
      .dispatchEvent(new MouseEvent("click", { bubbles: true }));
    expect(onSelect).toHaveBeenCalledWith("belt-0");

    onSelect.mockClear();
    container
      .querySelector<SVGPolygonElement>("[data-chart-asteroid]")!
      .dispatchEvent(new MouseEvent("click", { bubbles: true }));
    expect(onSelect).toHaveBeenCalledWith("belt-0");

    stage.setPlacing(true);
    container
      .querySelector<SVGPathElement>("[data-chart-belt='belt-0']")!
      .dispatchEvent(new MouseEvent("click", { bubbles: true }));
    container
      .querySelector<SVGGElement>("[data-chart-world='orb-1']")!
      .dispatchEvent(new MouseEvent("click", { bubbles: true }));
    expect(onPortalCreate).toHaveBeenCalledWith("belt-0", "orb-1");
    stage.setPlacing(false);
    onSelect.mockClear();

    const vessel = createDefaultVessel("worldship", {
      id: "vessel-chart-1",
      name: "Meridian Hull",
      location: { kind: "system", burgId: 1, anchor: { type: "star", orbitAU: 1.5 } }
    });
    stage.setModel(
      {
        systemSeed: "stage-structs",
        bodies,
        belts,
        structures,
        dockedVessels: [vessel],
        society,
        star,
        homeworldId: "p0",
        portals: []
      } as unknown as SystemModel,
      new Map()
    );
    const megashipGlyph = container.querySelector<SVGGElement>("[data-chart-structure='megaship']");
    expect(megashipGlyph).toBeTruthy();
    megashipGlyph!.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    expect(onSelect).toHaveBeenCalledWith("vessel-chart-1");

    stage.dispose();
  });

  it("renders clickable 10x organization (regions + non-planetoids) and character pins on the 2D system chart", () => {
    const container = document.createElement("div");
    const onFactionClick = vi.fn();
    const onCharacterClick = vi.fn();
    const stage = new SystemChartStage({ container, onFactionClick, onCharacterClick });
    const bodies = [planet("p0", 1), planet("p1", 2)];
    const society = generateSystemSociety({ systemSeed: "stage-pins", bodies, homeworldId: "p0" });
    stage.setModel(
      {
        systemSeed: "stage-pins",
        bodies,
        belts: [{ id: "belt-0", name: "Main Belt", innerAU: 2.5, outerAU: 3.1, mass: 0.1, composition: "metallic" }],
        structures: [],
        society,
        star,
        homeworldId: "p0",
        portals: [],
        organizations: {
          organizations: [
            {
              id: "org-1",
              name: "Orbital Combine",
              templateId: "artisans_guild",
              scale: 10,
              anchor: { kind: "node", nodeId: "p0" },
              color: "#38bdf8",
              icon: "★",
              teams: [],
              buildingIds: []
            },
            {
              id: "org-2",
              name: "Belt Refinery Branch",
              templateId: "caravan_crew",
              scale: 10,
              anchor: { kind: "node", nodeId: "belt-0" },
              parentOrgId: "org-1",
              color: "#38bdf8",
              teams: [],
              buildingIds: []
            }
          ],
          buildings: []
        },
        characters: [
          {
            id: "c-1",
            name: "Kaelen Vance",
            birth: 970,
            locationNodeId: "p0",
            roles: [],
            factionIds: ["org-1"]
          }
        ]
      } as unknown as SystemModel,
      new Map()
    );

    const orgPin = container.querySelector<SVGGElement>("[data-chart-faction='org-1']")!;
    const branchPin = container.querySelector<SVGGElement>("[data-chart-faction='org-2']")!;
    const charPin = container.querySelector<SVGGElement>("[data-chart-character='c-1']")!;
    expect(orgPin).toBeTruthy();
    expect(branchPin).toBeTruthy();
    expect(charPin).toBeTruthy();

    orgPin.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    branchPin.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    charPin.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    expect(onFactionClick).toHaveBeenCalledWith("org-1");
    expect(onFactionClick).toHaveBeenCalledWith("org-2");
    expect(onCharacterClick).toHaveBeenCalledWith("c-1");

    stage.setToggles({ ...DEFAULT_CHART_TOGGLES, factions: false, characters: false });
    expect(container.querySelector("[data-chart-faction='org-1']")).toBeNull();
    expect(container.querySelector("[data-chart-character='c-1']")).toBeNull();
    stage.dispose();
  });
});
