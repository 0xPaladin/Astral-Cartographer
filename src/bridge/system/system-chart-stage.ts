import type { PackedGraph } from "@/types/packed-graph";
import {
  buildChartLayout,
  type ChartLayout,
  type ChartToggles,
  type ChartWorld,
  DEFAULT_CHART_TOGGLES,
  ringArc
} from "./system-chart-layout";
import type { SystemModel } from "./system-model";

const SVG_NS = "http://www.w3.org/2000/svg";
const LAYERS = ["zones", "orbits", "lanes", "claims", "cultures", "moons", "worlds", "labels"] as const;
type LayerId = (typeof LAYERS)[number];

export interface SystemChartStageOptions {
  container: HTMLElement;
  /** a click on a world: the shell selects it and opens its inspector card */
  onSelect?: (bodyId: string) => void;
}

/**
 * The 2D System Chart: an SVG sibling of the orrery that draws who holds which world. Presentation
 * only — it reads the system model and loaded real maps, and mutates nothing.
 */
export class SystemChartStage {
  private readonly container: HTMLElement;
  private readonly onSelect?: (bodyId: string) => void;
  private readonly root: HTMLElement;
  private readonly svg: SVGSVGElement;
  private readonly viewport: SVGGElement;
  private readonly layers = new Map<LayerId, SVGGElement>();
  private readonly tip: HTMLDivElement;
  private layout: ChartLayout | null = null;
  private toggles: ChartToggles = { ...DEFAULT_CHART_TOGGLES };
  private selectedId: string | null = null;
  private view = { x: 0, y: 0, k: 1 };
  private fitted = false;
  private dragFrom: { x: number; y: number; viewX: number; viewY: number } | null = null;

  constructor(options: SystemChartStageOptions) {
    this.container = options.container;
    this.onSelect = options.onSelect;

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
    window.addEventListener("pointermove", this.onPointerMove);
    window.addEventListener("pointerup", this.onPointerUp);
    this.root.style.display = "none";
  }

  setModel(model: SystemModel, packs: Map<string, PackedGraph> = new Map()): void {
    this.layout = buildChartLayout(model, packs);
    this.render();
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

  setVisible(visible: boolean): void {
    this.root.style.display = visible ? "block" : "none";
    if (visible && !this.fitted) this.fit();
  }

  fit(): void {
    const width = this.container.clientWidth || 0;
    const height = this.container.clientHeight || 0;
    const span = (this.layout?.maxRadius ?? 40) * 2.3;
    const k = width && height ? Math.min(width, height) / span : 1;
    this.view = { x: width / 2, y: height / 2, k: k > 0 ? k : 1 };
    this.fitted = true;
    this.applyView();
  }

  dispose(): void {
    window.removeEventListener("pointermove", this.onPointerMove);
    window.removeEventListener("pointerup", this.onPointerUp);
    this.root.remove();
  }

  // ── rendering ───────────────────────────────────────────────────────────────

  private render(): void {
    const layout = this.layout;
    if (!layout) return;
    for (const group of this.layers.values()) group.replaceChildren();

    if (this.toggles.zones && layout.zones) {
      const band = this.circle("zone", (layout.zones.inner + layout.zones.outer) / 2, {
        stroke: "#38f8b0",
        strokeWidth: layout.zones.outer - layout.zones.inner,
        opacity: 0.1
      });
      const snow = this.circle("zone", layout.zones.snow, { stroke: "#8fd3ff", strokeWidth: 0.25, opacity: 0.22 });
      this.layers.get("zones")?.append(band, snow);
    }

    if (this.toggles.orbits) {
      const seen = new Set<string>();
      for (const world of layout.worlds) {
        const radius = Math.hypot(world.x, world.y).toFixed(2);
        if (seen.has(radius)) continue;
        seen.add(radius);
        this.layers
          .get("orbits")
          ?.append(this.circle("orbit", Number(radius), { stroke: "#3d4d6b", strokeWidth: 1, opacity: 1 }));
      }
      for (const tick of layout.auTicks) {
        const line = document.createElementNS(SVG_NS, "line");
        line.setAttribute("x1", tick.at.toFixed(2));
        line.setAttribute("y1", "-1.2");
        line.setAttribute("x2", tick.at.toFixed(2));
        line.setAttribute("y2", "1.2");
        line.setAttribute("stroke", "#5b6d8f");
        line.setAttribute("vector-effect", "non-scaling-stroke");
        const label = this.text(tick.at + 0.4, 2.6, tick.label, "#8ea2c4", "start");
        this.layers.get("orbits")?.append(line, label);
      }
    }

    const worlds = [...layout.worlds, ...layout.moons];
    for (const world of worlds) {
      const group = this.worldGroup(world);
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
    this.layers
      .get("labels")
      ?.append(
        this.text(layout.star.radius + 1, 0.4, `${layout.star.name} · ${layout.star.spectral}`, "#f1f5f9", "start")
      );

    this.applyView();
  }

  private worldGroup(world: ChartWorld): {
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
      this.onSelect?.(world.bodyId);
    });
    disc.addEventListener("pointerenter", event => this.showTip(world, event));
    disc.addEventListener("pointermove", event => this.showTip(world, event));
    disc.addEventListener("pointerleave", () => {
      this.tip.hidden = true;
    });

    const outward = Math.atan2(world.y, world.x);
    const labelRadius = world.kind === "moon" ? world.radius + 0.9 : world.radius + 1.3;
    const label = this.text(
      world.x + labelRadius * Math.cos(outward),
      world.y + labelRadius * Math.sin(outward),
      world.name,
      "#dbe4f3",
      Math.cos(outward) >= 0 ? "start" : "end"
    );
    return { claims, cultures, disc, label };
  }

  private circle(
    layer: string,
    radius: number,
    attrs: { stroke: string; strokeWidth: number; opacity: number }
  ): SVGCircleElement {
    const circle = document.createElementNS(SVG_NS, "circle");
    circle.dataset.chartLayer = layer;
    circle.setAttribute("r", radius.toFixed(2));
    circle.setAttribute("fill", "none");
    circle.setAttribute("stroke", attrs.stroke);
    circle.setAttribute("stroke-width", attrs.strokeWidth.toFixed(2));
    circle.setAttribute("opacity", attrs.opacity.toFixed(2));
    return circle;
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
