import { resolveAnchorNodeId } from "@/model/system/system-organizations";
import type { PackedGraph } from "@/types/packed-graph";
import { createRng } from "@/utils/rng";
import type { ChartOrientation } from "./system-chart-layout";
import {
  buildChartLayout,
  type ChartLayout,
  type ChartToggles,
  type ChartWorld,
  DEFAULT_CHART_TOGGLES,
  ringArc
} from "./system-chart-layout";
import { mixColor, shadeColor } from "./system-look";
import type { SystemModel } from "./system-model";

const SVG_NS = "http://www.w3.org/2000/svg";
const NEUTRAL_FILL = "#141d2e";

const LAYERS = [
  "cells",
  "ties",
  "lanes",
  "portals",
  "claims",
  "cultures",
  "moons",
  "worlds",
  "factions",
  "characters",
  "labels"
] as const;
type LayerId = (typeof LAYERS)[number];

export interface SystemChartStageOptions {
  container: HTMLElement;
  /** a click on a world: the shell selects it and opens its inspector card */
  onSelect?: (bodyId: string) => void;
  /** two world clicks in placement mode create a portal */
  onPortalCreate?: (fromBodyId: string, toBodyId: string) => void;
  /** a click on a portal chord opens its inspector row */
  onPortalClick?: (portalId: string) => void;
  /** a click on a faction HQ or outpost pin */
  onFactionClick?: (factionId: string) => void;
  /** a click on a character pin */
  onCharacterClick?: (characterId: string) => void;
  /** a click on empty chart space clears the selection */
  onBackground?: () => void;
}

/**
 * The 2D System Chart: an SVG sibling of the orrery that draws who holds which world. Presentation
 * only — it reads the system model and loaded real maps, and mutates nothing.
 */
export class SystemChartStage {
  private readonly container: HTMLElement;
  private readonly onSelect?: (bodyId: string) => void;
  private readonly onPortalCreate?: (fromBodyId: string, toBodyId: string) => void;
  private readonly onPortalClick?: (portalId: string) => void;
  private readonly onFactionClick?: (factionId: string) => void;
  private readonly onCharacterClick?: (characterId: string) => void;
  private readonly onBackground?: () => void;
  private readonly root: HTMLElement;
  private readonly svg: SVGSVGElement;
  private readonly defs: SVGDefsElement;
  private readonly viewport: SVGGElement;
  private readonly layers = new Map<LayerId, SVGGElement>();
  private readonly tip: HTMLDivElement;
  private layout: ChartLayout | null = null;
  private model: SystemModel | null = null;
  private packs: Map<string, PackedGraph> = new Map();
  /** painted real-map thumbnails keyed by bodyId; a mapped world wears its own map */
  private thumbnails: Map<string, string> = new Map();
  private orientation: ChartOrientation = "horizontal";
  private toggles: ChartToggles = { ...DEFAULT_CHART_TOGGLES };
  private selectedId: string | null = null;
  private selectedPortalId: string | null = null;
  private placing = false;
  private pendingFrom: string | null = null;
  private view = { x: 0, y: 0, k: 1 };
  private fitted = false;
  private dragFrom: { x: number; y: number; viewX: number; viewY: number } | null = null;

  constructor(options: SystemChartStageOptions) {
    this.container = options.container;
    this.onSelect = options.onSelect;
    this.onPortalCreate = options.onPortalCreate;
    this.onPortalClick = options.onPortalClick;
    this.onFactionClick = options.onFactionClick;
    this.onCharacterClick = options.onCharacterClick;
    this.onBackground = options.onBackground;

    this.root = document.createElement("div");
    this.root.className = "astral-chart";

    this.svg = document.createElementNS(SVG_NS, "svg");
    this.svg.classList.add("astral-chart__svg");
    this.defs = document.createElementNS(SVG_NS, "defs");
    this.svg.appendChild(this.defs);
    this.viewport = document.createElementNS(SVG_NS, "g");
    this.svg.appendChild(this.viewport);
    for (const layer of LAYERS) {
      const group = document.createElementNS(SVG_NS, "g");
      group.dataset.chartLayer = layer;
      this.viewport.appendChild(group);
      this.layers.set(layer, group);
    }

    this.tip = document.createElement("div");
    this.tip.className = "astral-chart__tip";
    this.tip.hidden = true;

    const fit = document.createElement("button");
    fit.type = "button";
    fit.className = "astral-btn astral-btn--ghost astral-chart__fit";
    fit.textContent = "Fit";
    fit.addEventListener("click", event => {
      event.stopPropagation();
      this.fit();
    });

    this.root.append(this.svg, this.tip, fit);
    this.container.appendChild(this.root);

    this.svg.addEventListener("wheel", event => this.onWheel(event), { passive: false });
    this.svg.addEventListener("pointerdown", event => this.onPointerDown(event));
    this.svg.addEventListener("click", event => {
      if (event.target === this.svg) this.onBackground?.();
    });
    window.addEventListener("pointermove", this.onPointerMove);
    window.addEventListener("pointerup", this.onPointerUp);
    window.addEventListener("resize", this.onResize);
    this.root.style.display = "none";
  }

  setModel(model: SystemModel, packs: Map<string, PackedGraph> = new Map(), thumbnails?: Map<string, string>): void {
    this.model = model;
    this.packs = packs;
    if (thumbnails) this.thumbnails = thumbnails;
    this.relayout();
  }

  /** Painted surface snapshots per bodyId: mapped worlds wear their real map inside the disc. */
  setThumbnails(thumbnails: Map<string, string>): void {
    const changed =
      thumbnails.size !== this.thumbnails.size ||
      [...thumbnails].some(([bodyId, url]) => this.thumbnails.get(bodyId) !== url);
    if (!changed) return;
    this.thumbnails = thumbnails;
    if (this.model) this.render();
  }

  /** Re-run the layout: cell shapes follow the viewport's size and aspect. */
  private relayout(): void {
    if (!this.model) return;
    this.orientation = this.detectOrientation();
    this.layout = buildChartLayout(
      this.model,
      this.packs,
      this.orientation,
      this.container.clientWidth || 1200,
      this.container.clientHeight || 700
    );
    this.render();
  }

  private detectOrientation(): ChartOrientation {
    const width = this.container.clientWidth || 0;
    const height = this.container.clientHeight || 0;
    if (!width || !height) return this.orientation;
    return width >= height ? "horizontal" : "vertical";
  }

  setToggles(toggles: ChartToggles): void {
    this.toggles = { ...this.toggles, ...toggles };
    this.render();
  }

  setSelection(bodyId: string | null): void {
    if (this.selectedId === bodyId) return;
    this.selectedId = bodyId;
    this.render();
  }

  setSelectedPortal(portalId: string | null): void {
    if (this.selectedPortalId === portalId) return;
    this.selectedPortalId = portalId;
    this.render();
  }

  /** Two-click portal placement: the next two world clicks call onPortalCreate. */
  setPlacing(on: boolean): void {
    if (this.placing === on) return;
    this.placing = on;
    this.pendingFrom = null;
    this.svg.style.cursor = on ? "crosshair" : "";
    this.render();
  }

  private handlePlacementClick(bodyId: string): void {
    if (!this.pendingFrom) {
      this.pendingFrom = bodyId;
      this.render();
      return;
    }
    if (this.pendingFrom === bodyId) return;
    const from = this.pendingFrom;
    this.pendingFrom = null;
    this.onPortalCreate?.(from, bodyId);
  }

  setVisible(visible: boolean): void {
    this.root.style.display = visible ? "block" : "none";
    if (visible && !this.fitted) this.fit();
  }

  fit(): void {
    // the layout fills the viewport: reset to identity; zoom and pan stay available
    this.view = { x: 0, y: 0, k: 1 };
    this.fitted = true;
    this.applyView();
  }

  dispose(): void {
    window.removeEventListener("pointermove", this.onPointerMove);
    window.removeEventListener("pointerup", this.onPointerUp);
    window.removeEventListener("resize", this.onResize);
    this.root.remove();
  }

  // ── rendering ───────────────────────────────────────────────────────────────

  private render(): void {
    const layout = this.layout;
    if (!layout) return;
    for (const group of this.layers.values()) group.replaceChildren();
    this.defs.replaceChildren();

    const horizontal = layout.orientation === "horizontal";

    // the voronoi treemap: one tinted territory per world or belt, moon sub-cells nested inside
    for (const cell of layout.cells) {
      const path = document.createElementNS(SVG_NS, "path");
      const points = cell.polygon.map(point => `${point.x.toFixed(2)},${point.y.toFixed(2)}`).join(" ");
      path.setAttribute("d", `M ${points} Z`);
      const fillByClaim = this.toggles.claims;
      path.setAttribute("fill", fillByClaim ? cell.fill : NEUTRAL_FILL);
      path.setAttribute("fill-opacity", fillByClaim ? "0.42" : "0.6");
      path.setAttribute("stroke", "#2e3d5c");
      path.setAttribute("stroke-width", "1");
      path.setAttribute("vector-effect", "non-scaling-stroke");
      if (this.toggles.zones && cell.habitable) {
        path.setAttribute("stroke", "#38f8b0");
        path.setAttribute("stroke-width", "2.4");
        path.setAttribute("opacity", "0.85");
      }
      const title = document.createElementNS(SVG_NS, "title");
      const cellName = cell.world?.name ?? cell.belt?.name ?? cell.id;
      title.textContent = cell.habitable ? `${cellName} — habitable` : cellName;
      path.dataset.chartCell = cell.id;
      if (cell.kind === "belt") {
        path.dataset.chartBelt = cell.id;
        path.style.cursor = "pointer";
        if (this.selectedId === cell.id) {
          path.setAttribute("stroke", "#f8fafc");
          path.setAttribute("stroke-width", "2");
        }
        const selectBelt = (event: Event): void => {
          event.stopPropagation();
          if (this.placing) {
            this.handlePlacementClick(cell.id);
            return;
          }
          this.onSelect?.(cell.id);
        };
        path.addEventListener("click", selectBelt);
        path.append(title);
        this.layers.get("cells")?.append(path);
        for (const region of cell.belt?.regions ?? []) {
          const regPath = document.createElementNS(SVG_NS, "path");
          regPath.setAttribute(
            "d",
            `M ${region.polygon.map(point => `${point.x.toFixed(2)},${point.y.toFixed(2)}`).join(" ")} Z`
          );
          regPath.dataset.chartBeltRegion = region.id;
          regPath.setAttribute("fill", fillByClaim ? region.fill : NEUTRAL_FILL);
          regPath.setAttribute("fill-opacity", fillByClaim ? "0.26" : "0.18");
          regPath.setAttribute("stroke", "#3d4d6b");
          regPath.setAttribute("stroke-width", "1");
          regPath.setAttribute("stroke-dasharray", "4 3");
          regPath.setAttribute("vector-effect", "non-scaling-stroke");
          regPath.style.cursor = "pointer";
          regPath.addEventListener("click", selectBelt);
          this.layers.get("cells")?.append(regPath);

          for (const asteroid of region.asteroids) {
            const astPath = document.createElementNS(SVG_NS, "polygon");
            astPath.setAttribute(
              "points",
              asteroid.polygon.map(point => `${point.x.toFixed(2)},${point.y.toFixed(2)}`).join(" ")
            );
            astPath.dataset.chartAsteroid = asteroid.id;
            astPath.setAttribute("fill", asteroid.shade);
            astPath.setAttribute("stroke", "#1e293b");
            astPath.setAttribute("stroke-width", "1.1");
            astPath.setAttribute("vector-effect", "non-scaling-stroke");
            astPath.style.cursor = "pointer";
            astPath.addEventListener("click", selectBelt);
            const astTitle = document.createElementNS(SVG_NS, "title");
            astTitle.textContent = cellName;
            astPath.append(astTitle);
            this.layers.get("worlds")?.append(astPath);
          }
        }
        if (this.toggles.labels && cell.belt) {
          const label = this.text(cell.centroid.x, cell.centroid.y, cell.belt.name, "#94a3b8", "middle");
          label.style.pointerEvents = "none";
          this.layers.get("labels")?.append(label);
        }
      } else {
        path.append(title);
        this.layers.get("cells")?.append(path);
      }

      // claimed moon sub-territories
      if (this.toggles.moons) {
        for (const sub of cell.moonCells) {
          const subPath = document.createElementNS(SVG_NS, "path");
          subPath.setAttribute(
            "d",
            `M ${sub.polygon.map(point => `${point.x.toFixed(2)},${point.y.toFixed(2)}`).join(" ")} Z`
          );
          subPath.setAttribute("fill", sub.world.color);
          subPath.setAttribute("fill-opacity", "0.35");
          subPath.setAttribute("stroke", "#3d4d6b");
          subPath.setAttribute("stroke-width", "1");
          subPath.setAttribute("vector-effect", "non-scaling-stroke");
          const subTitle = document.createElementNS(SVG_NS, "title");
          subTitle.textContent = sub.world.name;
          subPath.append(subTitle);
          this.layers.get("cells")?.append(subPath);
        }
      }
    }

    for (const tie of layout.ties) {
      if (tie.kind === "patronage" && !this.toggles.patronage) continue;
      if (tie.kind === "lineage" && !this.toggles.lineage) continue;
      const path = document.createElementNS(SVG_NS, "path");
      path.setAttribute(
        "d",
        `M ${tie.from.x.toFixed(2)} ${tie.from.y.toFixed(2)} Q ${tie.ctrl.x.toFixed(2)} ${tie.ctrl.y.toFixed(2)} ${tie.to.x.toFixed(2)} ${tie.to.y.toFixed(2)}`
      );
      path.setAttribute("fill", "none");
      path.setAttribute("stroke", tie.color);
      path.setAttribute("stroke-width", tie.kind === "patronage" ? "1.6" : "1.3");
      path.setAttribute("stroke-dasharray", tie.kind === "patronage" ? "7 5" : "2 5");
      path.setAttribute("opacity", "0.6");
      path.setAttribute("vector-effect", "non-scaling-stroke");
      const title = document.createElementNS(SVG_NS, "title");
      title.textContent = tie.tip;
      // an arrowhead at the holding end, along the curve's arrival direction
      const arrival = Math.atan2(tie.to.y - tie.ctrl.y, tie.to.x - tie.ctrl.x);
      const size = 9;
      const head = document.createElementNS(SVG_NS, "polygon");
      head.setAttribute(
        "points",
        [
          [tie.to.x, tie.to.y],
          [tie.to.x - size * Math.cos(arrival - 0.45), tie.to.y - size * Math.sin(arrival - 0.45)],
          [tie.to.x - size * Math.cos(arrival + 0.45), tie.to.y - size * Math.sin(arrival + 0.45)]
        ]
          .map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`)
          .join(" ")
      );
      head.setAttribute("fill", tie.color);
      head.setAttribute("opacity", "0.75");
      const tieGroup = document.createElementNS(SVG_NS, "g");
      tieGroup.append(title, path, head);
      this.layers.get("ties")?.append(tieGroup);
    }

    for (const lane of layout.lanes) {
      if (!this.toggles.lanes) continue;
      const touchesSelected =
        this.selectedId && (lane.fromBodyId === this.selectedId || lane.toBodyId === this.selectedId);
      const path = document.createElementNS(SVG_NS, "path");
      path.setAttribute(
        "d",
        `M ${lane.from.x.toFixed(2)} ${lane.from.y.toFixed(2)} Q ${lane.ctrl.x.toFixed(2)} ${lane.ctrl.y.toFixed(2)} ${lane.to.x.toFixed(2)} ${lane.to.y.toFixed(2)}`
      );
      path.setAttribute("fill", "none");
      path.setAttribute("stroke", lane.kind === "trunk" ? "#c7d6ee" : "#9db4d8");
      path.setAttribute("stroke-width", lane.kind === "trunk" ? "2.6" : "1.6");
      path.setAttribute("opacity", this.selectedId ? (touchesSelected ? "0.95" : "0.28") : "0.6");
      path.setAttribute("vector-effect", "non-scaling-stroke");
      const title = document.createElementNS(SVG_NS, "title");
      title.textContent = `${lane.kind === "trunk" ? "Trunk lane" : "Feeder lane"} · Δv ${(lane.deltaVMs / 1000).toFixed(1)} km/s · transit ${lane.transferDays} d · window every ${lane.synodicDays} d`;
      path.append(title);
      this.layers.get("lanes")?.append(path);
    }

    if (this.toggles.portals) {
      for (const portal of layout.portals) {
        const selected = this.selectedPortalId === portal.id;
        const group = document.createElementNS(SVG_NS, "g");
        group.dataset.chartPortal = portal.id;
        const hit = document.createElementNS(SVG_NS, "line");
        hit.setAttribute("x1", portal.from.x.toFixed(2));
        hit.setAttribute("y1", portal.from.y.toFixed(2));
        hit.setAttribute("x2", portal.to.x.toFixed(2));
        hit.setAttribute("y2", portal.to.y.toFixed(2));
        hit.setAttribute("stroke", "transparent");
        hit.setAttribute("stroke-width", "10");
        const chord = document.createElementNS(SVG_NS, "line");
        chord.setAttribute("x1", portal.from.x.toFixed(2));
        chord.setAttribute("y1", portal.from.y.toFixed(2));
        chord.setAttribute("x2", portal.to.x.toFixed(2));
        chord.setAttribute("y2", portal.to.y.toFixed(2));
        chord.setAttribute("stroke", selected ? "#ffe08a" : "#f5c96b");
        chord.setAttribute("stroke-width", selected ? "3.2" : "2.2");
        chord.setAttribute("stroke-dasharray", "5 4");
        chord.setAttribute("opacity", selected ? "1" : "0.85");
        chord.setAttribute("vector-effect", "non-scaling-stroke");
        chord.style.pointerEvents = "none";
        const title = document.createElementNS(SVG_NS, "title");
        title.textContent = `Portal${portal.name ? `: ${portal.name}` : ""} — click to edit`;
        group.append(hit, chord, title);
        for (const end of [portal.from, portal.to]) {
          const gate = document.createElementNS(SVG_NS, "rect");
          gate.setAttribute("x", (end.x - 0.55).toFixed(2));
          gate.setAttribute("y", (end.y - 0.55).toFixed(2));
          gate.setAttribute("width", "10");
          gate.setAttribute("height", "10");
          gate.setAttribute("transform", `rotate(45 ${end.x.toFixed(2)} ${end.y.toFixed(2)})`);
          gate.setAttribute("fill", "#f5c96b");
          gate.setAttribute("stroke", "#10192b");
          gate.setAttribute("stroke-width", "1");
          gate.setAttribute("vector-effect", "non-scaling-stroke");
          gate.style.pointerEvents = "none";
          group.append(gate);
        }
        group.style.cursor = "pointer";
        group.addEventListener("click", event => {
          event.stopPropagation();
          this.onPortalClick?.(portal.id);
        });
        this.layers.get("portals")?.append(group);
      }
    }

    if (this.placing && this.pendingFrom) {
      const pending = [...layout.worlds, ...layout.moons].find(world => world.bodyId === this.pendingFrom);
      const pendingBelt = !pending
        ? layout.cells.find(cell => cell.kind === "belt" && cell.id === this.pendingFrom)
        : null;
      const pendingPos = pending
        ? { x: pending.x, y: pending.y, r: pending.radius + 19 }
        : pendingBelt
          ? { x: pendingBelt.centroid.x, y: pendingBelt.centroid.y, r: 24 }
          : null;
      if (pendingPos) {
        const ring = document.createElementNS(SVG_NS, "circle");
        ring.setAttribute("cx", pendingPos.x.toFixed(2));
        ring.setAttribute("cy", pendingPos.y.toFixed(2));
        ring.setAttribute("r", pendingPos.r.toFixed(2));
        ring.setAttribute("fill", "none");
        ring.setAttribute("stroke", "#f5c96b");
        ring.setAttribute("stroke-width", "2.5");
        ring.setAttribute("stroke-dasharray", "6 5");
        ring.setAttribute("vector-effect", "non-scaling-stroke");
        this.layers.get("portals")?.append(ring);
      }
    }

    const worlds = this.toggles.moons ? [...layout.worlds, ...layout.moons] : layout.worlds;
    for (const world of worlds) {
      const group = this.worldGroup(world, horizontal);
      this.layers.get("claims")?.append(group.claims);
      this.layers.get("cultures")?.append(group.cultures);
      this.layers.get("worlds")?.append(group.disc);
      if (this.toggles.labels) this.layers.get("labels")?.append(group.label);
      for (const sub of group.subLabels) {
        this.layers.get(sub.layer)?.append(sub.node);
      }
    }

    const star = document.createElementNS(SVG_NS, "circle");
    star.setAttribute("r", layout.star.radius.toFixed(2));
    star.setAttribute("fill", layout.star.color);
    const glow = document.createElementNS(SVG_NS, "circle");
    glow.setAttribute("r", (layout.star.radius * 2.1).toFixed(2));
    glow.setAttribute("fill", layout.star.color);
    glow.setAttribute("opacity", "0.16");
    this.layers.get("worlds")?.prepend(glow, star);
    const starLabel =
      layout.orientation === "horizontal"
        ? { x: layout.star.radius + 14, y: layout.star.radius + 26 }
        : { x: layout.star.radius + 26, y: -layout.star.radius - 14 };
    if (this.toggles.labels) {
      this.layers
        .get("labels")
        ?.append(
          this.text(starLabel.x, starLabel.y, `${layout.star.name} · ${layout.star.spectral}`, "#f1f5f9", "middle")
        );
    }

    this.renderSystemPins(layout, worlds);

    this.applyView();
  }

  private renderSystemPins(layout: ChartLayout, worlds: ChartWorld[]): void {
    const model = this.model;
    if (!model) return;
    const nodePos = new Map<string, { x: number; y: number; r: number }>();
    for (const world of worlds) {
      nodePos.set(world.bodyId, { x: world.x, y: world.y, r: world.radius });
    }
    for (const cell of layout.cells) {
      if (cell.kind === "belt" && !nodePos.has(cell.id)) {
        nodePos.set(cell.id, { x: cell.centroid.x, y: cell.centroid.y, r: 16 });
      }
    }

    if (this.toggles.factions && model.organizations?.organizations.length) {
      const counts = new Map<string, number>();
      const activeOrgs = model.organizations.organizations.filter(o => !o.removed);
      const bodyParent = new Map<string, string>();
      for (const b of model.bodies) {
        if (b.parentId) bodyParent.set(b.id, b.parentId);
      }
      for (const cell of layout.cells) {
        if (cell.world && !nodePos.has(cell.world.bodyId)) {
          nodePos.set(cell.world.bodyId, { x: cell.world.x, y: cell.world.y, r: cell.world.radius });
        }
        for (const m of cell.moonCells) {
          if (!nodePos.has(m.world.bodyId)) {
            nodePos.set(m.world.bodyId, { x: m.world.x, y: m.world.y, r: m.world.radius });
          }
        }
      }

      const pinCoords = new Map<string, { x: number; y: number }>();
      const pins: Array<{
        orgId: string;
        nodeId: string;
        parentOrgId?: string;
        isHq: boolean;
        color: string;
        label: string;
        tip: string;
      }> = [];

      for (const org of activeOrgs) {
        const rawNodeId = resolveAnchorNodeId(org.anchor);
        const nodeId = nodePos.has(rawNodeId) ? rawNodeId : (bodyParent.get(rawNodeId) ?? rawNodeId);
        const isHq = !org.parentOrgId;
        const facCount = org.buildingIds.length;
        pins.push({
          orgId: org.id,
          nodeId,
          parentOrgId: org.parentOrgId,
          isHq,
          color: org.color ?? "#38bdf8",
          label: isHq ? org.icon || "★" : "◆",
          tip: `${org.name} (${isHq ? "HQ" : "Branch"} · 10×)${facCount ? ` · ${facCount} facilities` : ""}`
        });
      }

      const layer = this.layers.get("factions");
      for (const pin of pins) {
        const pos = nodePos.get(pin.nodeId);
        if (!pos) continue;
        const idx = counts.get(pin.nodeId) ?? 0;
        counts.set(pin.nodeId, idx + 1);
        const angle = -Math.PI * 0.72 + idx * 0.42;
        const dist = pos.r + 22;
        pinCoords.set(pin.orgId, { x: pos.x + Math.cos(angle) * dist, y: pos.y + Math.sin(angle) * dist });
      }

      for (const pin of pins) {
        if (!pin.parentOrgId) continue;
        const from = pinCoords.get(pin.parentOrgId);
        const to = pinCoords.get(pin.orgId);
        if (!from || !to || (Math.abs(from.x - to.x) < 1 && Math.abs(from.y - to.y) < 1)) continue;
        const line = document.createElementNS(SVG_NS, "line");
        line.setAttribute("x1", from.x.toFixed(2));
        line.setAttribute("y1", from.y.toFixed(2));
        line.setAttribute("x2", to.x.toFixed(2));
        line.setAttribute("y2", to.y.toFixed(2));
        line.setAttribute("stroke", pin.color);
        line.setAttribute("stroke-width", "1.3");
        line.setAttribute("stroke-dasharray", "3 3");
        line.setAttribute("opacity", "0.75");
        layer?.append(line);
      }

      for (const pin of pins) {
        const c = pinCoords.get(pin.orgId);
        if (!c) continue;
        const g = document.createElementNS(SVG_NS, "g");
        g.dataset.chartFaction = pin.orgId;
        g.style.cursor = "pointer";
        const circle = document.createElementNS(SVG_NS, "circle");
        circle.setAttribute("cx", c.x.toFixed(2));
        circle.setAttribute("cy", c.y.toFixed(2));
        circle.setAttribute("r", pin.isHq ? "9" : "7");
        circle.setAttribute("fill", pin.color);
        circle.setAttribute("stroke", "#0f172a");
        circle.setAttribute("stroke-width", "1.6");
        const glyph = document.createElementNS(SVG_NS, "text");
        glyph.setAttribute("x", c.x.toFixed(2));
        glyph.setAttribute("y", (c.y + 0.5).toFixed(2));
        glyph.setAttribute("text-anchor", "middle");
        glyph.setAttribute("dominant-baseline", "central");
        glyph.setAttribute("font-size", pin.isHq ? "10" : "8.5");
        glyph.setAttribute("font-weight", "700");
        glyph.setAttribute("fill", "#f8fafc");
        glyph.textContent = pin.label;
        const title = document.createElementNS(SVG_NS, "title");
        title.textContent = pin.tip;
        g.append(circle, glyph, title);
        g.addEventListener("click", event => {
          event.stopPropagation();
          this.onFactionClick?.(pin.orgId);
        });
        layer?.append(g);
      }
    }

    if (this.toggles.characters && model.characters?.length) {
      const counts = new Map<string, number>();
      for (const c of model.characters) {
        if (c.removed || c.death !== undefined || !c.locationNodeId) continue;
        const pos = nodePos.get(c.locationNodeId);
        if (!pos) continue;
        const idx = counts.get(c.locationNodeId) ?? 0;
        counts.set(c.locationNodeId, idx + 1);
        const angle = Math.PI * 0.28 + idx * 0.36;
        const dist = pos.r + 22;
        const px = pos.x + Math.cos(angle) * dist;
        const py = pos.y + Math.sin(angle) * dist;

        const g = document.createElementNS(SVG_NS, "g");
        g.dataset.chartCharacter = c.id;
        g.style.cursor = "pointer";
        const circle = document.createElementNS(SVG_NS, "circle");
        circle.setAttribute("cx", px.toFixed(2));
        circle.setAttribute("cy", py.toFixed(2));
        circle.setAttribute("r", c.hero ? "8" : "6.5");
        circle.setAttribute("fill", c.hero ? "#f59e0b" : "#38bdf8");
        circle.setAttribute("stroke", "#0f172a");
        circle.setAttribute("stroke-width", "1.4");
        const glyph = document.createElementNS(SVG_NS, "text");
        glyph.setAttribute("x", px.toFixed(2));
        glyph.setAttribute("y", (py + 0.5).toFixed(2));
        glyph.setAttribute("text-anchor", "middle");
        glyph.setAttribute("dominant-baseline", "central");
        glyph.setAttribute("font-size", c.hero ? "9.5" : "8");
        glyph.setAttribute("font-weight", "700");
        glyph.setAttribute("fill", "#0f172a");
        glyph.textContent = c.hero ? "★" : "•";
        const title = document.createElementNS(SVG_NS, "title");
        title.textContent = `${c.name}${c.hero ? " (Hero)" : ""}`;
        g.append(circle, glyph, title);
        g.addEventListener("click", event => {
          event.stopPropagation();
          this.onCharacterClick?.(c.id);
        });
        this.layers.get("characters")?.append(g);
      }
    }
  }

  private worldGroup(
    world: ChartWorld,
    horizontal: boolean
  ): {
    claims: SVGGElement;
    cultures: SVGGElement;
    disc: SVGGElement;
    label: SVGTextElement;
    subLabels: Array<{ layer: "labels" | "moons"; node: SVGTextElement }>;
  } {
    const claims = document.createElementNS(SVG_NS, "g");
    const cultures = document.createElementNS(SVG_NS, "g");
    const disc = document.createElementNS(SVG_NS, "g");
    disc.dataset.chartWorld = world.bodyId;

    const claimShare = this.toggles.claims ? world.claims.reduce((sum, claim) => sum + claim.share, 0) : 0;
    let angle = -Math.PI / 2;
    if (this.toggles.claims) {
      for (const claim of world.claims) {
        const path = document.createElementNS(SVG_NS, "path");
        path.setAttribute("d", ringArc(world.x, world.y, world.radius + 12.5, angle, claim.share * Math.PI * 2));
        path.setAttribute("fill", "none");
        path.setAttribute("stroke", claim.color);
        path.setAttribute("stroke-width", "6.5");
        path.setAttribute("vector-effect", "non-scaling-stroke");
        path.dataset.chartClaim = claim.name;
        claims.append(path);
        angle += claim.share * Math.PI * 2;
      }
      const rest = 1 - claimShare;
      if (rest > 0.002) {
        // the unclaimed remainder closes the ring as a faint outline arc
        const path = document.createElementNS(SVG_NS, "path");
        path.setAttribute("d", ringArc(world.x, world.y, world.radius + 12.5, angle, rest * Math.PI * 2));
        path.setAttribute("fill", "none");
        path.setAttribute("stroke", "#3d4d6b");
        path.setAttribute("stroke-width", "6.5");
        path.setAttribute("opacity", "0.55");
        path.setAttribute("vector-effect", "non-scaling-stroke");
        claims.append(path);
      }
    }

    if (this.toggles.cultures && world.cultures.length) {
      let cultureAngle = -Math.PI / 2;
      for (const culture of world.cultures) {
        const path = document.createElementNS(SVG_NS, "path");
        path.setAttribute("d", ringArc(world.x, world.y, world.radius + 5, cultureAngle, culture.share * Math.PI * 2));
        path.setAttribute("fill", "none");
        path.setAttribute("stroke", culture.color);
        path.setAttribute("stroke-width", "4");
        path.setAttribute("opacity", "0.92");
        path.setAttribute("vector-effect", "non-scaling-stroke");
        cultures.append(path);
        cultureAngle += culture.share * Math.PI * 2;
      }
    }

    disc.style.cursor = "pointer";
    if (world.ringed) disc.append(this.ringHalf(world, true));
    disc.append(this.styledDisc(world));
    if (world.ringed) disc.append(this.ringHalf(world, false));
    if (this.selectedId === world.bodyId) {
      const outline = document.createElementNS(SVG_NS, "circle");
      outline.setAttribute("cx", world.x.toFixed(2));
      outline.setAttribute("cy", world.y.toFixed(2));
      outline.setAttribute("r", (world.radius + 18).toFixed(2));
      outline.setAttribute("fill", "none");
      outline.setAttribute("stroke", "#f8fafc");
      outline.setAttribute("stroke-width", "2");
      outline.setAttribute("vector-effect", "non-scaling-stroke");
      disc.append(outline);
    }
    if (world.mapped) {
      const tick = document.createElementNS(SVG_NS, "circle");
      tick.setAttribute("cx", (world.x - world.radius * 0.45).toFixed(2));
      tick.setAttribute("cy", (world.y - world.radius * 0.45).toFixed(2));
      tick.setAttribute("r", "4");
      tick.setAttribute("fill", "#facc15");
      tick.setAttribute("stroke", "#10192b");
      tick.setAttribute("stroke-width", "1.5");
      disc.append(tick);
    }
    disc.addEventListener("click", event => {
      event.stopPropagation();
      if (this.placing) {
        this.handlePlacementClick(world.bodyId);
        return;
      }
      this.onSelect?.(world.bodyId);
    });
    disc.addEventListener("pointerenter", event => this.showTip(world, event));
    disc.addEventListener("pointermove", event => this.showTip(world, event));
    disc.addEventListener("pointerleave", () => {
      this.tip.hidden = true;
    });

    const labelOffset = world.radius + (world.kind === "moon" ? 16 : 23);
    const labelAt = horizontal
      ? { x: world.x, y: world.y + labelOffset }
      : { x: world.x + labelOffset + 6, y: world.y };
    const label = this.text(labelAt.x, labelAt.y, world.name, "#dbe4f3", "middle");
    const subLabels: Array<{ layer: "labels" | "moons"; node: SVGTextElement }> = [];
    let subY = labelAt.y + (this.toggles.labels ? 13 : 0);
    if (
      this.toggles.orbits &&
      (world.kind === "planet" || (world.kind !== "moon" && this.layout?.worlds.includes(world)))
    ) {
      const auText = `${world.orbitAU < 10 ? world.orbitAU.toFixed(2) : world.orbitAU.toFixed(1)} AU`;
      subLabels.push({ layer: "labels", node: this.text(labelAt.x, subY, auText, "#94a3b8", "middle") });
      subY += 13;
    }
    if (this.toggles.moons && world.unclaimedMoons > 0) {
      subLabels.push({
        layer: "moons",
        node: this.text(labelAt.x, subY, `☽ ${world.unclaimedMoons}`, "#8ea2c4", "middle")
      });
    }
    return { claims, cultures, disc, label, subLabels };
  }

  /** Unit vector pointing from the star to a world: the disc's highlight faces it. */
  private lightDirection(world: ChartWorld): { x: number; y: number } {
    const star = this.layout?.star;
    const dx = star ? star.x - world.x : -1;
    const dy = star ? star.y - world.y : 1;
    const len = Math.hypot(dx, dy) || 1;
    return { x: dx / len, y: dy / len };
  }

  /** The disc: a lit-sphere gradient, a real-map thumbnail, or a vector structure glyph. */
  private styledDisc(world: ChartWorld): SVGGElement {
    const g = document.createElementNS(SVG_NS, "g");
    g.dataset.chartDisc = world.bodyId;
    if (world.kind !== "planet" && world.kind !== "moon") {
      g.dataset.chartStructure = world.kind;
      return this.structureGlyph(g, world);
    }
    const r = world.radius;
    const light = this.lightDirection(world);

    const clipId = `chart-clip-${world.bodyId}`;
    this.defs.append(this.circleClip(clipId, world));

    const litId = `chart-lit-${world.bodyId}`;
    const lit = document.createElementNS(SVG_NS, "radialGradient");
    lit.id = litId;
    lit.setAttribute("gradientUnits", "userSpaceOnUse");
    lit.setAttribute("cx", world.x.toFixed(2));
    lit.setAttribute("cy", world.y.toFixed(2));
    lit.setAttribute("r", r.toFixed(2));
    lit.setAttribute("fx", (world.x + light.x * r * 0.45).toFixed(2));
    lit.setAttribute("fy", (world.y + light.y * r * 0.45).toFixed(2));
    lit.append(
      this.gradientStop("0", shadeColor(world.color, 0.38)),
      this.gradientStop("0.6", world.color),
      this.gradientStop("1", shadeColor(world.color, -0.5))
    );
    this.defs.append(lit);

    const base = document.createElementNS(SVG_NS, "circle");
    base.setAttribute("cx", world.x.toFixed(2));
    base.setAttribute("cy", world.y.toFixed(2));
    base.setAttribute("r", r.toFixed(2));
    base.setAttribute("fill", `url(#${litId})`);
    base.setAttribute("stroke", "#10192b");
    base.setAttribute("stroke-width", "1");
    base.setAttribute("vector-effect", "non-scaling-stroke");
    g.append(base);

    const thumbnail = this.thumbnails.get(world.bodyId);
    if (thumbnail) {
      // a mapped world wears its real map, still shaded as a sphere
      const image = document.createElementNS(SVG_NS, "image");
      image.setAttribute("href", thumbnail);
      image.setAttribute("x", (world.x - r).toFixed(2));
      image.setAttribute("y", (world.y - r).toFixed(2));
      image.setAttribute("width", (2 * r).toFixed(2));
      image.setAttribute("height", (2 * r).toFixed(2));
      image.setAttribute("clip-path", `url(#${clipId})`);
      image.setAttribute("preserveAspectRatio", "xMidYMid slice");
      g.append(image);
      g.append(this.sphereShade(world, clipId));
    } else {
      g.append(this.archetypeArt(world, clipId));
    }
    return g;
  }

  /** Crisp geometric vector glyphs for artificial non-planetoid structures. */
  private structureGlyph(g: SVGGElement, world: ChartWorld): SVGGElement {
    const { x, y, radius: r, color, kind } = world;
    const svgEl = <K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string>) => {
      const node = document.createElementNS(SVG_NS, tag);
      for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
      node.setAttribute("vector-effect", "non-scaling-stroke");
      return node;
    };

    // Hit/backing disc so hover & click work cleanly across open ring glyphs.
    g.append(
      svgEl("circle", { cx: x.toFixed(2), cy: y.toFixed(2), r: r.toFixed(2), fill: "#0f172a", opacity: "0.75" })
    );

    if (kind === "station") {
      const pts = [
        [x, y - r * 0.92],
        [x + r * 0.92, y],
        [x, y + r * 0.92],
        [x - r * 0.92, y]
      ]
        .map(([px, py]) => `${px!.toFixed(2)},${py!.toFixed(2)}`)
        .join(" ");
      g.append(
        svgEl("polygon", { points: pts, fill: shadeColor(color, -0.35), stroke: color, "stroke-width": "2" }),
        svgEl("circle", { cx: x.toFixed(2), cy: y.toFixed(2), r: (r * 0.34).toFixed(2), fill: color })
      );
    } else if (kind === "orbital") {
      g.append(
        svgEl("circle", {
          cx: x.toFixed(2),
          cy: y.toFixed(2),
          r: (r * 0.86).toFixed(2),
          fill: "none",
          stroke: color,
          "stroke-width": "3.2"
        }),
        svgEl("circle", {
          cx: x.toFixed(2),
          cy: y.toFixed(2),
          r: (r * 0.56).toFixed(2),
          fill: "none",
          stroke: "#86efac",
          "stroke-width": "1.6"
        })
      );
    } else if (kind === "ringworld") {
      g.append(
        svgEl("circle", {
          cx: x.toFixed(2),
          cy: y.toFixed(2),
          r: (r * 0.84).toFixed(2),
          fill: "none",
          stroke: color,
          "stroke-width": "4.5",
          "stroke-dasharray": "10 3"
        }),
        svgEl("circle", { cx: x.toFixed(2), cy: y.toFixed(2), r: (r * 0.28).toFixed(2), fill: "#fef08a" })
      );
    } else if (kind === "megaship") {
      const pts = [
        [x + r * 0.92, y],
        [x - r * 0.68, y - r * 0.56],
        [x - r * 0.36, y],
        [x - r * 0.68, y + r * 0.56]
      ]
        .map(([px, py]) => `${px!.toFixed(2)},${py!.toFixed(2)}`)
        .join(" ");
      g.append(
        svgEl("polygon", { points: pts, fill: shadeColor(color, -0.35), stroke: color, "stroke-width": "2" }),
        svgEl("circle", { cx: (x - r * 0.1).toFixed(2), cy: y.toFixed(2), r: (r * 0.24).toFixed(2), fill: color })
      );
    } else {
      // dyson swarm / shell
      const hex = Array.from({ length: 6 }, (_, i) => {
        const a = (i * Math.PI) / 3;
        return `${(x + Math.cos(a) * r * 0.88).toFixed(2)},${(y + Math.sin(a) * r * 0.88).toFixed(2)}`;
      }).join(" ");
      g.append(
        svgEl("polygon", {
          points: hex,
          fill: "none",
          stroke: color,
          "stroke-width": "2",
          "stroke-dasharray": "5 3"
        }),
        svgEl("circle", { cx: x.toFixed(2), cy: y.toFixed(2), r: (r * 0.35).toFixed(2), fill: "#fde047" })
      );
    }
    return g;
  }

  /** A transparent-to-dark limb shadow overlay that keeps a thumbnail reading as a sphere. */
  private sphereShade(world: ChartWorld, clipId: string): SVGGElement {
    const r = world.radius;
    const light = this.lightDirection(world);
    const shadeId = `chart-shade-${world.bodyId}`;
    const shade = document.createElementNS(SVG_NS, "radialGradient");
    shade.id = shadeId;
    shade.setAttribute("gradientUnits", "userSpaceOnUse");
    shade.setAttribute("cx", world.x.toFixed(2));
    shade.setAttribute("cy", world.y.toFixed(2));
    shade.setAttribute("r", r.toFixed(2));
    shade.setAttribute("fx", (world.x + light.x * r * 0.35).toFixed(2));
    shade.setAttribute("fy", (world.y + light.y * r * 0.35).toFixed(2));
    shade.append(
      this.gradientStop("0", "#050912", 0),
      this.gradientStop("0.5", "#050912", 0),
      this.gradientStop("0.8", "#050912", 0.22),
      this.gradientStop("1", "#050912", 0.62)
    );
    this.defs.append(shade);
    const overlay = document.createElementNS(SVG_NS, "circle");
    overlay.setAttribute("cx", world.x.toFixed(2));
    overlay.setAttribute("cy", world.y.toFixed(2));
    overlay.setAttribute("r", r.toFixed(2));
    overlay.setAttribute("fill", `url(#${shadeId})`);
    overlay.setAttribute("clip-path", `url(#${clipId})`);
    overlay.style.pointerEvents = "none";
    return overlay;
  }

  /** Procedural surface art clipped to the disc, seeded so a world always draws the same face. */
  private archetypeArt(world: ChartWorld, clipId: string): SVGGElement {
    const g = document.createElementNS(SVG_NS, "g");
    g.dataset.chartArt = world.archetype;
    g.setAttribute("clip-path", `url(#${clipId})`);
    const rng = createRng(`chart-art:${world.bodyId}`);
    const r = world.radius;
    const { x, y } = world;
    const base = world.color;

    const blob = (cx: number, cy: number, radius: number, fill: string, opacity: number): void => {
      const steps = 10;
      const points: string[] = [];
      for (let i = 0; i < steps; i++) {
        const angle = (i / steps) * Math.PI * 2;
        const wobble = radius * (0.55 + rng.next() * 0.7);
        points.push(`${(cx + Math.cos(angle) * wobble).toFixed(2)},${(cy + Math.sin(angle) * wobble).toFixed(2)}`);
      }
      const polygon = document.createElementNS(SVG_NS, "polygon");
      polygon.setAttribute("points", points.join(" "));
      polygon.setAttribute("fill", fill);
      polygon.setAttribute("opacity", String(opacity));
      g.append(polygon);
    };

    const veins = (color: string, width: number): void => {
      const count = 3 + Math.floor(rng.next() * 3);
      for (let i = 0; i < count; i++) {
        const x1 = x + (rng.next() * 1.6 - 0.8) * r;
        const y1 = y + (rng.next() * 1.6 - 0.8) * r;
        const line = document.createElementNS(SVG_NS, "line");
        line.setAttribute("x1", x1.toFixed(2));
        line.setAttribute("y1", y1.toFixed(2));
        line.setAttribute("x2", (x1 + (rng.next() * 1.2 - 0.6) * r * 1.4).toFixed(2));
        line.setAttribute("y2", (y1 + (rng.next() * 1.2 - 0.6) * r * 1.4).toFixed(2));
        line.setAttribute("stroke", color);
        line.setAttribute("stroke-width", width.toFixed(2));
        line.setAttribute("stroke-linecap", "round");
        line.setAttribute("opacity", "0.7");
        g.append(line);
      }
    };

    switch (world.archetype) {
      case "gas_giant":
      case "ice_giant": {
        const bands = 4 + Math.floor(rng.next() * 3);
        for (let i = 0; i < bands; i++) {
          const bandHeight = (2 * r) / bands;
          const rect = document.createElementNS(SVG_NS, "rect");
          rect.setAttribute("x", (x - r).toFixed(2));
          rect.setAttribute("y", (y - r + i * bandHeight).toFixed(2));
          rect.setAttribute("width", (2 * r).toFixed(2));
          rect.setAttribute("height", (bandHeight + 0.5).toFixed(2));
          rect.setAttribute("fill", shadeColor(base, i % 2 === 0 ? 0.16 : -0.18));
          rect.setAttribute("opacity", (0.32 + rng.next() * 0.26).toFixed(2));
          g.append(rect);
        }
        const spot = document.createElementNS(SVG_NS, "ellipse");
        spot.setAttribute("cx", (x + (rng.next() * 1.4 - 0.7) * r).toFixed(2));
        spot.setAttribute("cy", (y + (rng.next() * 1.2 - 0.6) * r * 0.6).toFixed(2));
        spot.setAttribute("rx", (r * 0.3).toFixed(2));
        spot.setAttribute("ry", (r * 0.16).toFixed(2));
        spot.setAttribute("fill", shadeColor(base, -0.32));
        spot.setAttribute("opacity", "0.55");
        g.append(spot);
        break;
      }
      case "terran": {
        const land = mixColor(base, "#c9b27c", 0.65);
        const continents = 2 + Math.floor(rng.next() * 3);
        for (let i = 0; i < continents; i++) {
          const angle = rng.next() * Math.PI * 2;
          const distance = rng.next() * r * 0.55;
          blob(
            x + Math.cos(angle) * distance,
            y + Math.sin(angle) * distance,
            r * (0.3 + rng.next() * 0.3),
            land,
            0.85
          );
        }
        for (const sign of [-1, 1]) {
          const cap = document.createElementNS(SVG_NS, "ellipse");
          cap.setAttribute("cx", x.toFixed(2));
          cap.setAttribute("cy", (y + sign * r * 0.94).toFixed(2));
          cap.setAttribute("rx", (r * 0.72).toFixed(2));
          cap.setAttribute("ry", (r * 0.3).toFixed(2));
          cap.setAttribute("fill", "#eef4fb");
          cap.setAttribute("opacity", "0.8");
          g.append(cap);
        }
        break;
      }
      case "icy_moon":
        veins("#f2f8ff", Math.max(1, r * 0.07));
        break;
      case "volcanic":
        veins(mixColor(base, "#ff7a3c", 0.7), Math.max(1, r * 0.06));
        break;
      default: {
        // rocky worlds: craters, a dark bowl with a lit rim
        const craters = 3 + Math.floor(rng.next() * 4);
        for (let i = 0; i < craters; i++) {
          const angle = rng.next() * Math.PI * 2;
          const distance = rng.next() * r * 0.75;
          const craterRadius = r * (0.09 + rng.next() * 0.13);
          const crater = document.createElementNS(SVG_NS, "circle");
          crater.setAttribute("cx", (x + Math.cos(angle) * distance).toFixed(2));
          crater.setAttribute("cy", (y + Math.sin(angle) * distance).toFixed(2));
          crater.setAttribute("r", craterRadius.toFixed(2));
          crater.setAttribute("fill", shadeColor(base, -0.24));
          crater.setAttribute("stroke", shadeColor(base, 0.22));
          crater.setAttribute("stroke-width", Math.max(0.8, r * 0.04).toFixed(2));
          crater.setAttribute("opacity", "0.85");
          g.append(crater);
        }
      }
    }
    return g;
  }

  /** A planetary ring: the far half behind the disc, the near half over it. */
  private ringHalf(world: ChartWorld, back: boolean): SVGGElement {
    const r = world.radius;
    const rx = r * 1.85;
    const ry = r * 0.6;
    const clipId = `chart-ring-${world.bodyId}-${back ? "back" : "front"}`;
    const clip = document.createElementNS(SVG_NS, "clipPath");
    clip.id = clipId;
    const rect = document.createElementNS(SVG_NS, "rect");
    rect.setAttribute("x", (world.x - rx - r).toFixed(2));
    rect.setAttribute("y", back ? (world.y - ry - r).toFixed(2) : world.y.toFixed(2));
    rect.setAttribute("width", (2 * (rx + r)).toFixed(2));
    rect.setAttribute("height", (ry + r).toFixed(2));
    clip.append(rect);
    this.defs.append(clip);

    const g = document.createElementNS(SVG_NS, "g");
    g.dataset.chartRing = back ? "back" : "front";
    g.setAttribute("transform", `rotate(-18 ${world.x.toFixed(2)} ${world.y.toFixed(2)})`);
    const ellipse = document.createElementNS(SVG_NS, "ellipse");
    ellipse.setAttribute("cx", world.x.toFixed(2));
    ellipse.setAttribute("cy", world.y.toFixed(2));
    ellipse.setAttribute("rx", rx.toFixed(2));
    ellipse.setAttribute("ry", ry.toFixed(2));
    ellipse.setAttribute("fill", "none");
    ellipse.setAttribute("stroke", shadeColor(world.color, 0.3));
    ellipse.setAttribute("stroke-width", Math.max(1.5, r * 0.16).toFixed(2));
    ellipse.setAttribute("opacity", back ? "0.5" : "0.75");
    ellipse.setAttribute("clip-path", `url(#${clipId})`);
    g.append(ellipse);
    return g;
  }

  private circleClip(id: string, world: ChartWorld): SVGClipPathElement {
    const clip = document.createElementNS(SVG_NS, "clipPath");
    clip.id = id;
    const circle = document.createElementNS(SVG_NS, "circle");
    circle.setAttribute("cx", world.x.toFixed(2));
    circle.setAttribute("cy", world.y.toFixed(2));
    circle.setAttribute("r", world.radius.toFixed(2));
    clip.append(circle);
    return clip;
  }

  private gradientStop(offset: string, color: string, opacity?: number): SVGStopElement {
    const stop = document.createElementNS(SVG_NS, "stop");
    stop.setAttribute("offset", offset);
    stop.setAttribute("stop-color", color);
    if (opacity !== undefined) stop.setAttribute("stop-opacity", String(opacity));
    return stop;
  }

  private text(
    x: number,
    y: number,
    content: string,
    color: string,
    anchor: "start" | "end" | "middle"
  ): SVGTextElement {
    const label = document.createElementNS(SVG_NS, "text");
    label.setAttribute("x", x.toFixed(2));
    label.setAttribute("y", y.toFixed(2));
    label.setAttribute("fill", color);
    label.setAttribute("font-size", "13");
    label.setAttribute("text-anchor", anchor);
    label.setAttribute("paint-order", "stroke");
    label.setAttribute("stroke", "#0b1220");
    label.setAttribute("stroke-width", "3");
    label.textContent = content;
    return label;
  }

  private showTip(world: ChartWorld, event: PointerEvent): void {
    const rows = world.claims
      .slice(0, 5)
      .map(claim => `<div>${escapeHtml(claim.name)} — ${Math.round(claim.share * 100)}%</div>`)
      .join("");
    const mapped = world.mapped ? "<div><em>mapped</em></div>" : "";
    this.tip.innerHTML = `<strong>${escapeHtml(world.name)}</strong>${mapped}${rows}`;
    this.tip.hidden = false;
    const bounds = this.container.getBoundingClientRect();
    this.tip.style.left = `${event.clientX - bounds.left + 14}px`;
    this.tip.style.top = `${event.clientY - bounds.top + 10}px`;
  }

  // ── pan and zoom ────────────────────────────────────────────────────────────

  private onWheel(event: WheelEvent): void {
    event.preventDefault();
    event.stopImmediatePropagation();
    const factor = Math.exp(-event.deltaY * 0.0012);
    const next = Math.min(24, Math.max(0.6, this.view.k * factor));
    const bounds = this.svg.getBoundingClientRect();
    const px = event.clientX - bounds.left - this.view.x;
    const py = event.clientY - bounds.top - this.view.y;
    const scale = next / this.view.k;
    this.view = {
      k: next,
      x: event.clientX - bounds.left - px * scale,
      y: event.clientY - bounds.top - py * scale
    };
    this.applyView();
  }

  private onPointerDown(event: PointerEvent): void {
    this.dragFrom = { x: event.clientX, y: event.clientY, viewX: this.view.x, viewY: this.view.y };
  }

  private readonly onPointerMove = (event: PointerEvent): void => {
    if (!this.dragFrom) return;
    this.view.x = this.dragFrom.viewX + (event.clientX - this.dragFrom.x);
    this.view.y = this.dragFrom.viewY + (event.clientY - this.dragFrom.y);
    this.applyView();
  };

  private readonly onResize = (): void => {
    const orientation = this.detectOrientation();
    if (orientation !== this.orientation) this.relayout();
    this.fit();
  };

  private readonly onPointerUp = (): void => {
    this.dragFrom = null;
  };

  private applyView(): void {
    this.viewport.setAttribute(
      "transform",
      `translate(${this.view.x.toFixed(1)} ${this.view.y.toFixed(1)}) scale(${this.view.k.toFixed(3)})`
    );
  }
}

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, ch => `&#${ch.charCodeAt(0)};`);
}
