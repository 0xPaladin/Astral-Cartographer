import type { PackedGraph } from "@/types/packed-graph";
import type { ChartOrientation } from "./system-chart-layout";
import {
  axisPoint,
  buildChartLayout,
  CHART_AXIS_HALF,
  type ChartLayout,
  type ChartToggles,
  type ChartWorld,
  DEFAULT_CHART_TOGGLES,
  ringArc
} from "./system-chart-layout";
import type { SystemModel } from "./system-model";

const SVG_NS = "http://www.w3.org/2000/svg";
const LAYERS = [
  "zones",
  "orbits",
  "belts",
  "ties",
  "lanes",
  "portals",
  "claims",
  "cultures",
  "moons",
  "worlds",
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
  private readonly onBackground?: () => void;
  private readonly root: HTMLElement;
  private readonly svg: SVGSVGElement;
  private readonly viewport: SVGGElement;
  private readonly layers = new Map<LayerId, SVGGElement>();
  private readonly tip: HTMLDivElement;
  private readonly legend: HTMLDivElement;
  private layout: ChartLayout | null = null;
  private model: SystemModel | null = null;
  private packs: Map<string, PackedGraph> = new Map();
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
    this.onBackground = options.onBackground;

    this.root = document.createElement("div");
    this.root.className = "astral-chart";

    this.svg = document.createElementNS(SVG_NS, "svg");
    this.svg.classList.add("astral-chart__svg");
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

    this.legend = document.createElement("div");
    this.legend.className = "astral-chart__legend";

    const fit = document.createElement("button");
    fit.type = "button";
    fit.className = "astral-btn astral-btn--ghost astral-chart__fit";
    fit.textContent = "Fit";
    fit.addEventListener("click", event => {
      event.stopPropagation();
      this.fit();
    });

    this.root.append(this.svg, this.tip, this.legend, fit);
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

  setModel(model: SystemModel, packs: Map<string, PackedGraph> = new Map()): void {
    this.model = model;
    this.packs = packs;
    this.relayout();
  }

  /** Re-run the layout when the viewport's shape flips the axis between horizontal and vertical. */
  private relayout(): void {
    if (!this.model) return;
    this.orientation = this.detectOrientation();
    this.layout = buildChartLayout(this.model, this.packs, this.orientation);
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
    const width = this.container.clientWidth || 0;
    const height = this.container.clientHeight || 0;
    if (!width || !height) return;
    const maxD = this.layout?.maxD ?? 40;
    const sunR = this.layout?.star.radius ?? 2;
    if (this.orientation === "horizontal") {
      // the sun sits half off the left edge and the axis runs to the right
      const k = Math.min((width * 0.8) / (maxD + 6), (height * 0.42) / 12);
      this.view = { x: -k * sunR * 0.5, y: height / 2, k: k > 0 ? k : 1 };
    } else {
      // bottom-up: the sun sits half off the bottom edge and the axis climbs
      const k = Math.min((height * 0.8) / (maxD + 6), (width * 0.42) / 12);
      this.view = { x: width / 2, y: height + k * sunR * 0.5, k: k > 0 ? k : 1 };
    }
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

    const horizontal = layout.orientation === "horizontal";

    if (this.toggles.zones && layout.zones) {
      const band = this.axisBand(layout.zones.habitableStart, layout.zones.habitableEnd, "#38f8b0", 0.09);
      const snow = this.axisLine(layout.zones.snow, "#8fd3ff", 2, 0.3);
      this.layers.get("zones")?.append(band, snow);
    }

    if (this.toggles.orbits) {
      // the axis itself, each world's mark on it, and AU ruler ticks
      const axis = document.createElementNS(SVG_NS, "line");
      if (horizontal) {
        axis.setAttribute("x1", "0");
        axis.setAttribute("x2", layout.maxD.toFixed(2));
        axis.setAttribute("y1", "0");
        axis.setAttribute("y2", "0");
      } else {
        axis.setAttribute("y1", "0");
        axis.setAttribute("y2", (-layout.maxD).toFixed(2));
        axis.setAttribute("x1", "0");
        axis.setAttribute("x2", "0");
      }
      axis.setAttribute("stroke", "#2e3d5c");
      axis.setAttribute("stroke-width", "1.5");
      axis.setAttribute("vector-effect", "non-scaling-stroke");
      this.layers.get("orbits")?.append(axis);
      for (const world of layout.worlds) {
        this.layers.get("orbits")?.append(this.axisLine(world.along, "#3d4d6b", 1, 1, 1.8));
      }
      for (const tick of layout.auTicks) {
        this.layers.get("orbits")?.append(this.axisLine(tick.at, "#5b6d8f", 1, 1, 1.4));
        const labelAt = horizontal ? { x: tick.at, y: 5.4 } : { x: 5.4, y: -tick.at };
        this.layers.get("orbits")?.append(this.text(labelAt.x, labelAt.y, tick.label, "#8ea2c4", "middle"));
      }
    }

    for (const belt of layout.belts) {
      const group = document.createElementNS(SVG_NS, "g");
      group.dataset.chartBelt = belt.id;
      const band = this.axisBand(belt.start, belt.end, "#6b7d9e", 0.16);
      band.setAttribute("rx", "1.4");
      group.append(band);
      if (this.toggles.claims) {
        for (const claim of belt.claims) {
          const segment = this.axisBand(claim.from, claim.to, claim.color, 0.7);
          const title = document.createElementNS(SVG_NS, "title");
          title.textContent = `${belt.name} — ${claim.name} ${Math.round(claim.share * 100)}%`;
          segment.append(title);
          group.append(segment);
        }
      }
      const labelAt = horizontal
        ? { x: (belt.start + belt.end) / 2, y: -6.2 }
        : { x: -6.2, y: -(belt.start + belt.end) / 2 };
      group.append(this.text(labelAt.x, labelAt.y, belt.name, "#8ea2c4", "middle"));
      this.layers.get("belts")?.append(group);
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
      const size = 0.7;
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
          gate.setAttribute("width", "1.1");
          gate.setAttribute("height", "1.1");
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
      if (pending) {
        const ring = document.createElementNS(SVG_NS, "circle");
        ring.setAttribute("cx", pending.x.toFixed(2));
        ring.setAttribute("cy", pending.y.toFixed(2));
        ring.setAttribute("r", (pending.radius + 1.4).toFixed(2));
        ring.setAttribute("fill", "none");
        ring.setAttribute("stroke", "#f5c96b");
        ring.setAttribute("stroke-width", "1.6");
        ring.setAttribute("stroke-dasharray", "3 3");
        ring.setAttribute("vector-effect", "non-scaling-stroke");
        this.layers.get("portals")?.append(ring);
      }
    }

    const worlds = [...layout.worlds, ...layout.moons];
    for (const world of worlds) {
      const group = this.worldGroup(world, horizontal);
      this.layers.get("claims")?.append(group.claims);
      this.layers.get("cultures")?.append(group.cultures);
      this.layers.get("worlds")?.append(group.disc);
      this.layers.get("labels")?.append(group.label);
    }

    if (this.toggles.moons) {
      for (const world of layout.moons) {
        const parent = layout.worlds.find(entry => world.bodyId.startsWith(`${entry.bodyId}-moon-`));
        if (!parent) continue;
        const line = document.createElementNS(SVG_NS, "line");
        line.setAttribute("x1", parent.x.toFixed(2));
        line.setAttribute("y1", parent.y.toFixed(2));
        line.setAttribute("x2", world.x.toFixed(2));
        line.setAttribute("y2", world.y.toFixed(2));
        line.setAttribute("stroke", "#3d4d6b");
        line.setAttribute("vector-effect", "non-scaling-stroke");
        this.layers.get("moons")?.append(line);
      }
      for (const count of layout.moonCounts) {
        this.layers.get("moons")?.append(this.text(count.x, count.y, `+${count.count}`, "#8ea2c4", "middle"));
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
    const starLabel = axisPoint(layout.orientation, layout.star.radius + 1.4, layout.star.radius + 2.6, 1);
    this.layers
      .get("labels")
      ?.append(
        this.text(starLabel.x, starLabel.y, `${layout.star.name} · ${layout.star.spectral}`, "#f1f5f9", "middle")
      );

    this.renderLegend(layout);
    this.applyView();
  }

  private renderLegend(layout: ChartLayout): void {
    if (!this.toggles.claims || !layout.legend.length) {
      this.legend.hidden = true;
      return;
    }
    this.legend.hidden = false;
    this.legend.innerHTML = layout.legend
      .map(entry => {
        const holdings = entry.holdings
          .slice(0, 4)
          .map(holding => `${escapeHtml(holding.name)} ${Math.round(holding.share * 100)}%`)
          .join(", ");
        const extra = entry.holdings.length > 4 ? ` +${entry.holdings.length - 4}` : "";
        const holdingText = entry.holdings.length ? ` · ${holdings}${extra}` : "";
        return `<div class="astral-chart__legend-row"><span class="astral-chart__legend-swatch" style="background:${escapeHtml(entry.color)}"></span><span><strong>${escapeHtml(entry.name)}</strong> — ${escapeHtml(entry.seat)} ${Math.round(entry.seatShare * 100)}%${holdingText}</span></div>`;
      })
      .join("");
  }

  private worldGroup(
    world: ChartWorld,
    horizontal: boolean
  ): {
    claims: SVGGElement;
    cultures: SVGGElement;
    disc: SVGGElement;
    label: SVGTextElement;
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
        path.setAttribute("d", ringArc(world.x, world.y, world.radius + 0.55, angle, claim.share * Math.PI * 2));
        path.setAttribute("fill", "none");
        path.setAttribute("stroke", claim.color);
        path.setAttribute("stroke-width", "4.5");
        path.setAttribute("vector-effect", "non-scaling-stroke");
        path.dataset.chartClaim = claim.name;
        claims.append(path);
        angle += claim.share * Math.PI * 2;
      }
      const rest = 1 - claimShare;
      if (rest > 0.002) {
        // the unclaimed remainder closes the ring as a faint outline arc
        const path = document.createElementNS(SVG_NS, "path");
        path.setAttribute("d", ringArc(world.x, world.y, world.radius + 0.55, angle, rest * Math.PI * 2));
        path.setAttribute("fill", "none");
        path.setAttribute("stroke", "#3d4d6b");
        path.setAttribute("stroke-width", "4.5");
        path.setAttribute("opacity", "0.55");
        path.setAttribute("vector-effect", "non-scaling-stroke");
        claims.append(path);
      }
    }

    if (this.toggles.cultures && world.cultures.length) {
      let cultureAngle = -Math.PI / 2;
      for (const culture of world.cultures) {
        const path = document.createElementNS(SVG_NS, "path");
        path.setAttribute(
          "d",
          ringArc(world.x, world.y, world.radius + 0.18, cultureAngle, culture.share * Math.PI * 2)
        );
        path.setAttribute("fill", "none");
        path.setAttribute("stroke", culture.color);
        path.setAttribute("stroke-width", "2.5");
        path.setAttribute("opacity", "0.9");
        path.setAttribute("vector-effect", "non-scaling-stroke");
        cultures.append(path);
        cultureAngle += culture.share * Math.PI * 2;
      }
    }

    const circle = document.createElementNS(SVG_NS, "circle");
    circle.setAttribute("cx", world.x.toFixed(2));
    circle.setAttribute("cy", world.y.toFixed(2));
    circle.setAttribute("r", world.radius.toFixed(2));
    circle.setAttribute("fill", world.color);
    circle.setAttribute("stroke", "#10192b");
    circle.setAttribute("stroke-width", "1");
    circle.setAttribute("vector-effect", "non-scaling-stroke");
    circle.style.cursor = "pointer";
    disc.append(circle);
    if (this.selectedId === world.bodyId) {
      const outline = document.createElementNS(SVG_NS, "circle");
      outline.setAttribute("cx", world.x.toFixed(2));
      outline.setAttribute("cy", world.y.toFixed(2));
      outline.setAttribute("r", (world.radius + 0.95).toFixed(2));
      outline.setAttribute("fill", "none");
      outline.setAttribute("stroke", "#f8fafc");
      outline.setAttribute("stroke-width", "1.4");
      outline.setAttribute("vector-effect", "non-scaling-stroke");
      disc.append(outline);
    }
    if (world.mapped) {
      const tick = document.createElementNS(SVG_NS, "circle");
      tick.setAttribute("cx", (world.x - world.radius * 0.45).toFixed(2));
      tick.setAttribute("cy", (world.y - world.radius * 0.45).toFixed(2));
      tick.setAttribute("r", "0.14");
      tick.setAttribute("fill", "#facc15");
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

    const labelOffset = world.radius + (world.kind === "moon" ? 1 : 1.7);
    const labelAt = horizontal
      ? { x: world.x, y: world.y + world.side * labelOffset }
      : { x: world.x + world.side * labelOffset, y: world.y + world.side * 0.35 };
    const label = this.text(labelAt.x, labelAt.y, world.name, "#dbe4f3", "middle");
    return { claims, cultures, disc, label };
  }

  private axisBand(from: number, to: number, fill: string, opacity: number): SVGRectElement {
    const horizontal = this.layout?.orientation !== "vertical";
    const rect = document.createElementNS(SVG_NS, "rect");
    const half = CHART_AXIS_HALF;
    if (horizontal) {
      rect.setAttribute("x", Math.min(from, to).toFixed(2));
      rect.setAttribute("y", (-half).toFixed(2));
      rect.setAttribute("width", Math.max(0.6, Math.abs(to - from)).toFixed(2));
      rect.setAttribute("height", (half * 2).toFixed(2));
    } else {
      rect.setAttribute("x", (-half).toFixed(2));
      rect.setAttribute("y", (-Math.max(from, to)).toFixed(2));
      rect.setAttribute("width", (half * 2).toFixed(2));
      rect.setAttribute("height", Math.max(0.6, Math.abs(to - from)).toFixed(2));
    }
    rect.setAttribute("fill", fill);
    rect.setAttribute("opacity", opacity.toFixed(2));
    return rect;
  }

  private axisLine(
    at: number,
    stroke: string,
    strokeWidth: number,
    opacity: number,
    half = CHART_AXIS_HALF
  ): SVGLineElement {
    const horizontal = this.layout?.orientation !== "vertical";
    const line = document.createElementNS(SVG_NS, "line");
    if (horizontal) {
      line.setAttribute("x1", at.toFixed(2));
      line.setAttribute("x2", at.toFixed(2));
      line.setAttribute("y1", (-half).toFixed(2));
      line.setAttribute("y2", half.toFixed(2));
    } else {
      line.setAttribute("y1", (-at).toFixed(2));
      line.setAttribute("y2", (-at).toFixed(2));
      line.setAttribute("x1", (-half).toFixed(2));
      line.setAttribute("x2", half.toFixed(2));
    }
    line.setAttribute("stroke", stroke);
    line.setAttribute("stroke-width", strokeWidth.toFixed(2));
    line.setAttribute("opacity", opacity.toFixed(2));
    line.setAttribute("vector-effect", "non-scaling-stroke");
    return line;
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
    label.setAttribute("font-size", "1.1");
    label.setAttribute("text-anchor", anchor);
    label.setAttribute("paint-order", "stroke");
    label.setAttribute("stroke", "#0b1220");
    label.setAttribute("stroke-width", "0.28");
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
