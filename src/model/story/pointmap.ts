import { Pack } from "@/model/graph/pack-generator";
import { Icons } from "@/model/icons";
import type { Marker } from "@/model/story/markers-generator";
import type {
  Pointmap,
  PointmapDifficulty,
  PointmapNode,
  PointmapRoute,
  PointmapRouteStatus,
  PointmapTimeUnit
} from "@/types/pointmap";
import { rn } from "@/utils/number-utils";

export const POINTMAP_STATUSES: readonly PointmapRouteStatus[] = ["open", "hidden", "locked"];
export const POINTMAP_DIFFICULTIES: readonly PointmapDifficulty[] = ["trivial", "easy", "moderate", "hard", "extreme"];
export const POINTMAP_TIME_UNITS: readonly PointmapTimeUnit[] = ["min", "hour", "watch", "day"];

const UNIT_MINUTES: Record<PointmapTimeUnit, number> = {
  min: 1,
  hour: 60,
  watch: 240,
  day: 1440
};

const UNIT_SHORT: Record<PointmapTimeUnit, string> = {
  min: "m",
  hour: "h",
  watch: "w",
  day: "d"
};

const CURVE_STEP = 28;

function requireMarker(markerId: number): Marker {
  const marker = pack.markers.find(m => m.i === markerId);
  if (!marker) throw new Error(`Marker ${markerId} does not exist`);
  return marker;
}

function resolvePointmap(marker: Marker, path: readonly number[] = []): Pointmap | undefined {
  let current = marker.pointmap;
  for (const nodeId of path) {
    if (!current) return undefined;
    const node = current.nodes.find(entry => entry.i === nodeId);
    if (!node) return undefined;
    current = node.pointmap;
  }
  return current;
}

function requirePointmap(markerId: number, path: readonly number[] = []): Pointmap {
  const marker = requireMarker(markerId);
  const pointmap = resolvePointmap(marker, path);
  if (!pointmap) throw new Error(`Pointmap does not exist on marker ${markerId}`);
  return pointmap;
}

function nextId(items: readonly { i: number }[]): number {
  let max = 0;
  for (const item of items) if (item.i > max) max = item.i;
  return max + 1;
}

function samePair(aFrom: number, aTo: number, bFrom: number, bTo: number): boolean {
  return (aFrom === bFrom && aTo === bTo) || (aFrom === bTo && aTo === bFrom);
}

/** Pick an unused curve offset so parallel routes between the same pair stay readable */
function autoCurve(routes: readonly PointmapRoute[], from: number, to: number): number {
  const existing = routes.filter(route => samePair(route.from, route.to, from, to));
  if (!existing.length) return 0;

  const occupied = new Set(
    existing.map(route => {
      const c = route.curve ?? 0;
      return route.from === from ? c : -c;
    })
  );
  for (let step = 1; step <= existing.length + 1; step++) {
    for (const sign of [1, -1]) {
      const candidate = step * CURVE_STEP * sign;
      if (!occupied.has(candidate)) return candidate;
    }
  }
  return CURVE_STEP;
}

function cleanOptionalString(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

export type PointmapNodeInput = Partial<Omit<PointmapNode, "i">> & { x: number; y: number };
export type PointmapRouteInput = Omit<PointmapRoute, "i" | "status"> & { status?: PointmapRouteStatus };

export interface PointmapPathOptions {
  includeHidden?: boolean;
  includeLocked?: boolean;
}

export interface PointmapPathResult {
  nodes: number[];
  routes: number[];
  totalMinutes: number;
}

export interface PointmapBreadcrumb {
  label: string;
  path: number[];
}

class PointmapModule {
  get(markerId: number, path: readonly number[] = []): Pointmap | undefined {
    const marker = pack.markers.find(m => m.i === markerId);
    return marker ? resolvePointmap(marker, path) : undefined;
  }

  /** Lazily initialize a pointmap on a marker or nested node, and lock the marker against regeneration */
  ensure(markerId: number, path: readonly number[] = []): Pointmap {
    const marker = requireMarker(markerId);
    let changed = false;

    if (!marker.pointmap) {
      marker.pointmap = {
        ...(marker.name ? { title: marker.name } : {}),
        timeUnit: "hour",
        nodes: [],
        routes: []
      };
      marker.lock = true;
      changed = true;
    }

    let current = marker.pointmap;
    for (const nodeId of path) {
      const node = current.nodes.find(entry => entry.i === nodeId);
      if (!node) throw new Error(`Pointmap node ${nodeId} does not exist`);
      if (!node.pointmap) {
        node.pointmap = {
          ...(node.name ? { title: node.name } : {}),
          timeUnit: current.timeUnit,
          nodes: [],
          routes: []
        };
        changed = true;
      }
      current = node.pointmap;
    }

    if (changed) Pack.markChanged();
    return current;
  }

  remove(markerId: number, path: readonly number[] = []): void {
    const marker = requireMarker(markerId);
    if (!path.length) {
      if (!marker.pointmap) return;
      delete marker.pointmap;
      Pack.markChanged();
      return;
    }

    const parent = resolvePointmap(marker, path.slice(0, -1));
    const node = parent?.nodes.find(entry => entry.i === path[path.length - 1]);
    if (!node?.pointmap) return;
    delete node.pointmap;
    Pack.markChanged();
  }

  breadcrumbs(markerId: number, path: readonly number[] = []): PointmapBreadcrumb[] {
    const marker = pack.markers.find(m => m.i === markerId);
    if (!marker?.pointmap) return [];

    const trail: PointmapBreadcrumb[] = [{ label: marker.pointmap.title || marker.name || "Pointmap", path: [] }];
    let current: Pointmap | undefined = marker.pointmap;
    const prefix: number[] = [];

    for (const nodeId of path) {
      const node: PointmapNode | undefined = current?.nodes.find(entry => entry.i === nodeId);
      if (!node) break;
      prefix.push(nodeId);
      trail.push({ label: node.pointmap?.title || node.name, path: [...prefix] });
      current = node.pointmap;
    }
    return trail;
  }

  update(
    markerId: number,
    patch: Partial<Pick<Pointmap, "title" | "timeUnit">>,
    path: readonly number[] = []
  ): Pointmap {
    const pointmap = requirePointmap(markerId, path);
    if ("title" in patch) {
      const title = cleanOptionalString(patch.title);
      if (title) pointmap.title = title;
      else delete pointmap.title;
    }
    if (patch.timeUnit) pointmap.timeUnit = patch.timeUnit;
    Pack.markChanged();
    return pointmap;
  }

  addNode(markerId: number, input: PointmapNodeInput, path: readonly number[] = []): PointmapNode {
    const pointmap = this.ensure(markerId, path);
    const id = nextId(pointmap.nodes);
    const node: PointmapNode = {
      i: id,
      name: cleanOptionalString(input.name) ?? `Point ${id}`,
      x: rn(input.x, 1),
      y: rn(input.y, 1)
    };
    const icon = input.icon ? Icons.reference(input.icon) : undefined;
    if (icon) node.icon = icon;
    if (input.color) node.color = input.color;
    if (input.tags?.length) node.tags = [...input.tags];
    if (input.hidden) node.hidden = true;
    if (input.visited) node.visited = true;
    const note = cleanOptionalString(input.note);
    if (note) node.note = note;
    if (input.pointmap) node.pointmap = input.pointmap;

    pointmap.nodes.push(node);
    Pack.markChanged();
    return node;
  }

  updateNode(
    markerId: number,
    nodeId: number,
    patch: Partial<Omit<PointmapNode, "i">>,
    path: readonly number[] = []
  ): PointmapNode {
    const pointmap = requirePointmap(markerId, path);
    const node = pointmap.nodes.find(entry => entry.i === nodeId);
    if (!node) throw new Error(`Pointmap node ${nodeId} does not exist`);

    if ("name" in patch) node.name = cleanOptionalString(patch.name) ?? node.name;
    if (typeof patch.x === "number" && Number.isFinite(patch.x)) node.x = rn(patch.x, 1);
    if (typeof patch.y === "number" && Number.isFinite(patch.y)) node.y = rn(patch.y, 1);

    if ("icon" in patch) {
      const icon = patch.icon ? Icons.reference(patch.icon) : undefined;
      if (icon) node.icon = icon;
      else delete node.icon;
    }
    if ("color" in patch) {
      if (patch.color) node.color = patch.color;
      else delete node.color;
    }
    if ("tags" in patch) {
      const tags = (patch.tags ?? []).map(tag => tag.trim()).filter(Boolean);
      if (tags.length) node.tags = tags;
      else delete node.tags;
    }
    if ("hidden" in patch) {
      if (patch.hidden) node.hidden = true;
      else delete node.hidden;
    }
    if ("visited" in patch) {
      if (patch.visited) node.visited = true;
      else delete node.visited;
    }
    if ("note" in patch) {
      const note = cleanOptionalString(patch.note);
      if (note) node.note = note;
      else delete node.note;
    }
    if ("pointmap" in patch) {
      if (patch.pointmap) node.pointmap = patch.pointmap;
      else delete node.pointmap;
    }

    Pack.markChanged();
    return node;
  }

  moveNode(markerId: number, nodeId: number, x: number, y: number, path: readonly number[] = []): PointmapNode {
    return this.updateNode(markerId, nodeId, { x, y }, path);
  }

  removeNode(markerId: number, nodeId: number, path: readonly number[] = []): void {
    const pointmap = requirePointmap(markerId, path);
    const before = pointmap.nodes.length;
    pointmap.nodes = pointmap.nodes.filter(node => node.i !== nodeId);
    if (pointmap.nodes.length === before) return;
    pointmap.routes = pointmap.routes.filter(route => route.from !== nodeId && route.to !== nodeId);
    Pack.markChanged();
  }

  addRoute(markerId: number, input: PointmapRouteInput, path: readonly number[] = []): PointmapRoute {
    const pointmap = requirePointmap(markerId, path);
    if (input.from === input.to) throw new Error("Route endpoints must be distinct");
    const hasFrom = pointmap.nodes.some(node => node.i === input.from);
    const hasTo = pointmap.nodes.some(node => node.i === input.to);
    if (!hasFrom || !hasTo) throw new Error("Route endpoints must exist in pointmap");

    const curve = input.curve ?? autoCurve(pointmap.routes, input.from, input.to);
    const route: PointmapRoute = {
      i: nextId(pointmap.routes),
      from: input.from,
      to: input.to,
      status: input.status ?? "open"
    };
    if (input.directed) route.directed = true;
    if (input.difficulty) route.difficulty = input.difficulty;
    const difficultyNote = cleanOptionalString(input.difficultyNote);
    if (difficultyNote) route.difficultyNote = difficultyNote;
    if (typeof input.time === "number" && Number.isFinite(input.time) && input.time >= 0)
      route.time = rn(input.time, 2);
    if (input.timeUnit) route.timeUnit = input.timeUnit;
    if (curve) route.curve = rn(curve, 1);
    const name = cleanOptionalString(input.name);
    if (name) route.name = name;
    const note = cleanOptionalString(input.note);
    if (note) route.note = note;

    pointmap.routes.push(route);
    Pack.markChanged();
    return route;
  }

  updateRoute(
    markerId: number,
    routeId: number,
    patch: Partial<Omit<PointmapRoute, "i">>,
    path: readonly number[] = []
  ): PointmapRoute {
    const pointmap = requirePointmap(markerId, path);
    const route = pointmap.routes.find(entry => entry.i === routeId);
    if (!route) throw new Error(`Pointmap route ${routeId} does not exist`);

    const nextFrom = patch.from ?? route.from;
    const nextTo = patch.to ?? route.to;
    if (nextFrom === nextTo) throw new Error("Route endpoints must be distinct");
    if (!pointmap.nodes.some(n => n.i === nextFrom) || !pointmap.nodes.some(n => n.i === nextTo))
      throw new Error("Route endpoints must exist in pointmap");

    route.from = nextFrom;
    route.to = nextTo;
    if (patch.status) route.status = patch.status;
    if ("directed" in patch) {
      if (patch.directed) route.directed = true;
      else delete route.directed;
    }
    if ("difficulty" in patch) {
      if (patch.difficulty) route.difficulty = patch.difficulty;
      else delete route.difficulty;
    }
    if ("difficultyNote" in patch) {
      const value = cleanOptionalString(patch.difficultyNote);
      if (value) route.difficultyNote = value;
      else delete route.difficultyNote;
    }
    if ("time" in patch) {
      if (typeof patch.time === "number" && Number.isFinite(patch.time) && patch.time >= 0)
        route.time = rn(patch.time, 2);
      else delete route.time;
    }
    if ("timeUnit" in patch) {
      if (patch.timeUnit) route.timeUnit = patch.timeUnit;
      else delete route.timeUnit;
    }
    if ("curve" in patch) {
      if (typeof patch.curve === "number" && Number.isFinite(patch.curve) && patch.curve !== 0)
        route.curve = rn(patch.curve, 1);
      else delete route.curve;
    }
    if ("name" in patch) {
      const name = cleanOptionalString(patch.name);
      if (name) route.name = name;
      else delete route.name;
    }
    if ("note" in patch) {
      const note = cleanOptionalString(patch.note);
      if (note) route.note = note;
      else delete route.note;
    }

    Pack.markChanged();
    return route;
  }

  reverseRoute(markerId: number, routeId: number, path: readonly number[] = []): PointmapRoute {
    const pointmap = requirePointmap(markerId, path);
    const route = pointmap.routes.find(entry => entry.i === routeId);
    if (!route) throw new Error(`Pointmap route ${routeId} does not exist`);

    const [from, to] = [route.to, route.from];
    route.from = from;
    route.to = to;
    if (route.curve) route.curve = -route.curve;
    Pack.markChanged();
    return route;
  }

  removeRoute(markerId: number, routeId: number, path: readonly number[] = []): void {
    const pointmap = requirePointmap(markerId, path);
    const before = pointmap.routes.length;
    pointmap.routes = pointmap.routes.filter(route => route.i !== routeId);
    if (pointmap.routes.length !== before) Pack.markChanged();
  }

  routeMinutes(route: PointmapRoute, defaultUnit: PointmapTimeUnit): number {
    if (typeof route.time !== "number" || !Number.isFinite(route.time) || route.time < 0) return 0;
    return route.time * UNIT_MINUTES[route.timeUnit ?? defaultUnit];
  }

  formatRouteLabel(route: PointmapRoute, defaultUnit: PointmapTimeUnit): string {
    const parts: string[] = [];
    if (typeof route.time === "number" && Number.isFinite(route.time)) {
      const unit = route.timeUnit ?? defaultUnit;
      parts.push(`${route.time}${UNIT_SHORT[unit]}`);
    }
    if (route.difficulty) {
      parts.push(route.difficulty.charAt(0).toUpperCase() + route.difficulty.slice(1));
    }
    return parts.join(" · ");
  }

  /** Lowest-time (or fewest-hop) path between two nodes respecting status, visibility and direction */
  shortestPath(
    pointmap: Pointmap,
    fromId: number,
    toId: number,
    options: PointmapPathOptions = {}
  ): PointmapPathResult | null {
    const includeHidden = options.includeHidden ?? false;
    const includeLocked = options.includeLocked ?? false;

    const visibleNodes = new Set(pointmap.nodes.filter(node => includeHidden || !node.hidden).map(node => node.i));
    if (!visibleNodes.has(fromId) || !visibleNodes.has(toId)) return null;
    if (fromId === toId) return { nodes: [fromId], routes: [], totalMinutes: 0 };

    const adj = new Map<number, { next: number; routeId: number; cost: number; minutes: number }[]>();
    for (const route of pointmap.routes) {
      if (!includeHidden && route.status === "hidden") continue;
      if (!includeLocked && route.status === "locked") continue;
      if (!visibleNodes.has(route.from) || !visibleNodes.has(route.to)) continue;

      const minutes = this.routeMinutes(route, pointmap.timeUnit);
      const cost = minutes > 0 ? minutes : 1;
      const forward = adj.get(route.from) ?? [];
      forward.push({ next: route.to, routeId: route.i, cost, minutes });
      adj.set(route.from, forward);

      if (!route.directed) {
        const backward = adj.get(route.to) ?? [];
        backward.push({ next: route.from, routeId: route.i, cost, minutes });
        adj.set(route.to, backward);
      }
    }

    const dist = new Map<number, number>([[fromId, 0]]);
    const totalMinutes = new Map<number, number>([[fromId, 0]]);
    const prev = new Map<number, { nodeId: number; routeId: number }>();
    const queue = new Set<number>([fromId]);

    while (queue.size) {
      let current = -1;
      let bestCost = Infinity;
      for (const id of queue) {
        const cost = dist.get(id) ?? Infinity;
        if (cost < bestCost) {
          bestCost = cost;
          current = id;
        }
      }
      if (current === -1 || current === toId) break;
      queue.delete(current);

      for (const edge of adj.get(current) ?? []) {
        const nextCost = bestCost + edge.cost;
        if (nextCost < (dist.get(edge.next) ?? Infinity)) {
          dist.set(edge.next, nextCost);
          totalMinutes.set(edge.next, (totalMinutes.get(current) ?? 0) + edge.minutes);
          prev.set(edge.next, { nodeId: current, routeId: edge.routeId });
          queue.add(edge.next);
        }
      }
    }

    if (!prev.has(toId)) return null;
    const nodes: number[] = [toId];
    const routes: number[] = [];
    let cursor = toId;
    while (cursor !== fromId) {
      const step = prev.get(cursor)!;
      routes.push(step.routeId);
      nodes.push(step.nodeId);
      cursor = step.nodeId;
    }
    nodes.reverse();
    routes.reverse();
    return { nodes, routes, totalMinutes: rn(totalMinutes.get(toId) ?? 0, 2) };
  }

  private renderSectionMarkdown(pointmap: Pointmap, title: string, depth: number, lines: string[]): void {
    const h = "#".repeat(Math.min(depth, 5));
    const sub = "#".repeat(Math.min(depth + 1, 6));
    lines.push(`${h} ${title}`, "");
    const nodeById = new Map(pointmap.nodes.map(node => [node.i, node]));

    lines.push(`${sub} Points`, "");
    if (!pointmap.nodes.length) {
      lines.push("_No points yet._", "");
    } else {
      for (const node of pointmap.nodes) {
        const flags: string[] = [];
        if (node.hidden) flags.push("hidden");
        if (node.visited) flags.push("visited");
        if (node.pointmap) flags.push("has sub-pointmap");
        if (node.tags?.length) flags.push(node.tags.join(", "));
        const meta = flags.length ? ` _(${flags.join(" · ")})_` : "";
        lines.push(`- **${node.name}**${meta}`);
        if (node.note) lines.push(`  ${node.note.replace(/\r?\n+/g, "\n  ")}`);
      }
      lines.push("");
    }

    lines.push(`${sub} Routes`, "");
    if (!pointmap.routes.length) {
      lines.push("_No routes yet._", "");
    } else {
      for (const route of pointmap.routes) {
        const fromName = nodeById.get(route.from)?.name ?? `#${route.from}`;
        const toName = nodeById.get(route.to)?.name ?? `#${route.to}`;
        const arrow = route.directed ? "→" : "↔";
        const heading = route.name
          ? `**${route.name}** (${fromName} ${arrow} ${toName})`
          : `**${fromName} ${arrow} ${toName}**`;
        const details: string[] = [route.status];
        const summary = this.formatRouteLabel(route, pointmap.timeUnit);
        if (summary) details.push(summary);
        if (route.difficultyNote) details.push(route.difficultyNote);
        lines.push(`- ${heading} — ${details.join(" | ")}`);
        if (route.note) lines.push(`  ${route.note.replace(/\r?\n+/g, "\n  ")}`);
      }
      lines.push("");
    }

    for (const node of pointmap.nodes) {
      if (!node.pointmap) continue;
      const subTitle = `${title} › ${node.pointmap.title || node.name}`;
      this.renderSectionMarkdown(node.pointmap, subTitle, depth + 1, lines);
    }
  }

  toMarkdown(marker: Marker): string {
    const pointmap = marker.pointmap;
    if (!pointmap) return "";

    const title = pointmap.title || marker.name || "Pointmap";
    const lines: string[] = [];
    this.renderSectionMarkdown(pointmap, title, 1, lines);
    return lines.join("\n");
  }
}

export const Pointmaps = new PointmapModule();
