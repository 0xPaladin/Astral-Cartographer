import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Pack } from "@/model/graph/pack-generator";
import type { Marker } from "@/model/story/markers-generator";
import { Pointmaps } from "@/model/story/pointmap";

describe("Pointmaps", () => {
  let markChangedSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    markChangedSpy = vi.spyOn(Pack, "markChanged").mockImplementation(() => {});
    vi.stubGlobal("pack", {
      markers: [
        { i: 1, type: "dungeons", icon: "🗝️", name: "Sunken Vault", cell: 10, x: 50, y: 60 },
        { i: 2, type: "inns", icon: "🍺", name: "Crossroads Inn", cell: 12, x: 80, y: 90 }
      ] satisfies Marker[]
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("initializes a pointmap on ensure and locks the marker", () => {
    const pointmap = Pointmaps.ensure(1);
    expect(pointmap).toEqual({ title: "Sunken Vault", timeUnit: "hour", nodes: [], routes: [] });
    expect(pack.markers[0].lock).toBe(true);
    expect(markChangedSpy).toHaveBeenCalledTimes(1);

    // Calling ensure again is idempotent
    expect(Pointmaps.ensure(1)).toBe(pointmap);
    expect(markChangedSpy).toHaveBeenCalledTimes(1);
  });

  it("adds, updates, moves, and removes nodes with cascade route deletion", () => {
    const a = Pointmaps.addNode(1, { name: "Gatehouse", x: 10.24, y: 20.86, tags: ["entrance"] });
    const b = Pointmaps.addNode(1, { name: "Crypt", x: 100, y: 50, hidden: true });
    const c = Pointmaps.addNode(1, { x: 200, y: 50 });

    expect(a).toEqual({ i: 1, name: "Gatehouse", x: 10.2, y: 20.9, tags: ["entrance"] });
    expect(b.hidden).toBe(true);
    expect(c.name).toBe("Point 3");

    Pointmaps.addRoute(1, { from: a.i, to: b.i, status: "open", time: 2 });
    Pointmaps.addRoute(1, { from: b.i, to: c.i, status: "locked" });
    Pointmaps.moveNode(1, a.i, 30.56, 40.11);
    Pointmaps.updateNode(1, a.i, { visited: true, note: "Guard post", tags: [] });

    expect(a.x).toBe(30.6);
    expect(a.y).toBe(40.1);
    expect(a.visited).toBe(true);
    expect(a.note).toBe("Guard post");
    expect(a.tags).toBeUndefined();

    // Deleting b cascades to both incident routes
    Pointmaps.removeNode(1, b.i);
    expect(Pointmaps.get(1)?.nodes.map(n => n.i)).toEqual([a.i, c.i]);
    expect(Pointmaps.get(1)?.routes).toEqual([]);
  });

  it("handles parallel routes with automatic curve offsets, reverse, and validation", () => {
    const a = Pointmaps.addNode(1, { name: "A", x: 0, y: 0 });
    const b = Pointmaps.addNode(1, { name: "B", x: 100, y: 0 });

    const r1 = Pointmaps.addRoute(1, { from: a.i, to: b.i, status: "open" });
    const r2 = Pointmaps.addRoute(1, { from: a.i, to: b.i, status: "hidden", directed: true });
    const r3 = Pointmaps.addRoute(1, { from: b.i, to: a.i, status: "locked" });

    expect(r1.curve).toBeUndefined();
    expect(r2.curve).toBe(28);
    expect(r3.curve).toBe(28); // same visual side when reversed relative to a->b

    Pointmaps.reverseRoute(1, r2.i);
    expect(r2.from).toBe(b.i);
    expect(r2.to).toBe(a.i);
    expect(r2.curve).toBe(-28);

    expect(() => Pointmaps.addRoute(1, { from: a.i, to: a.i })).toThrow(/distinct/);
    expect(() => Pointmaps.addRoute(1, { from: a.i, to: 999 })).toThrow(/exist/);
  });

  it("computes shortest paths respecting status, hidden nodes, direction, and time units", () => {
    const a = Pointmaps.addNode(1, { name: "Start", x: 0, y: 0 });
    const b = Pointmaps.addNode(1, { name: "Bridge", x: 50, y: 0 });
    const c = Pointmaps.addNode(1, { name: "Secret Tunnel", x: 50, y: 60, hidden: true });
    const d = Pointmaps.addNode(1, { name: "Sanctum", x: 120, y: 0 });

    Pointmaps.addRoute(1, { from: a.i, to: b.i, status: "open", time: 30, timeUnit: "min" });
    Pointmaps.addRoute(1, { from: b.i, to: d.i, status: "locked", time: 1, timeUnit: "hour" });
    Pointmaps.addRoute(1, { from: a.i, to: c.i, status: "hidden", time: 10, timeUnit: "min" });
    Pointmaps.addRoute(1, { from: c.i, to: d.i, status: "open", directed: true, time: 20, timeUnit: "min" });

    const pm = Pointmaps.get(1)!;
    expect(Pointmaps.shortestPath(pm, a.i, d.i)).toBeNull();
    expect(Pointmaps.shortestPath(pm, a.i, d.i, { includeLocked: true })).toEqual({
      nodes: [a.i, b.i, d.i],
      routes: [1, 2],
      totalMinutes: 90
    });
    expect(Pointmaps.shortestPath(pm, a.i, d.i, { includeHidden: true })).toEqual({
      nodes: [a.i, c.i, d.i],
      routes: [3, 4],
      totalMinutes: 30
    });
    // One-way c -> d cannot be traversed backwards (and d -> b is locked)
    expect(Pointmaps.shortestPath(pm, d.i, c.i, { includeHidden: true })).toBeNull();
  });

  it("exports readable Markdown and preserves pointmaps across JSON round-trip", () => {
    const a = Pointmaps.addNode(1, { name: "Entry", x: 0, y: 0, visited: true, note: "Mossy arch" });
    const b = Pointmaps.addNode(1, { name: "Vault", x: 120, y: 40, tags: ["treasure"] });
    Pointmaps.addRoute(1, {
      from: a.i,
      to: b.i,
      directed: true,
      status: "locked",
      difficulty: "hard",
      difficultyNote: "DC 16 Thieves' Tools",
      time: 2,
      note: "Trapped floor"
    });

    const md = Pointmaps.toMarkdown(pack.markers[0]);
    expect(md).toContain("# Sunken Vault");
    expect(md).toContain("- **Entry** _(visited)_");
    expect(md).toContain("- **Entry → Vault** — locked | 2h · Hard | DC 16 Thieves' Tools");
    expect(md).toContain("Trapped floor");

    const serialized = JSON.stringify(pack.markers);
    const restored = JSON.parse(serialized) as Marker[];
    expect(restored[0].pointmap).toEqual(pack.markers[0].pointmap);
    expect(restored[1].pointmap).toBeUndefined();

    Pointmaps.remove(1);
    expect(Pointmaps.get(1)).toBeUndefined();
  });

  it("supports nested pointmaps on nodes with breadcrumbs, recursive markdown, and removal", () => {
    const outer = Pointmaps.addNode(1, { name: "Outer Keep", x: 10, y: 20 });
    const sub = Pointmaps.ensure(1, [outer.i]);
    expect(sub.title).toBe("Outer Keep");

    const hall = Pointmaps.addNode(1, { name: "Main Hall", x: 0, y: 0 }, [outer.i]);
    const crypt = Pointmaps.addNode(1, { name: "Crypt", x: 100, y: 0 }, [outer.i]);
    Pointmaps.addRoute(1, { from: hall.i, to: crypt.i, status: "hidden" }, [outer.i]);

    const deep = Pointmaps.addNode(1, { name: "Sarcophagus", x: 40, y: 40 }, [outer.i, crypt.i]);
    expect(Pointmaps.get(1, [outer.i, crypt.i])?.nodes).toHaveLength(1);
    expect(deep.name).toBe("Sarcophagus");

    expect(Pointmaps.breadcrumbs(1, [outer.i, crypt.i])).toEqual([
      { label: "Sunken Vault", path: [] },
      { label: "Outer Keep", path: [outer.i] },
      { label: "Crypt", path: [outer.i, crypt.i] }
    ]);

    const md = Pointmaps.toMarkdown(pack.markers[0]);
    expect(md).toContain("- **Outer Keep** _(has sub-pointmap)_");
    expect(md).toContain("## Sunken Vault › Outer Keep");
    expect(md).toContain("### Sunken Vault › Outer Keep › Crypt");
    expect(md).toContain("- **Sarcophagus**");

    // Removing the deep sub-pointmap leaves its parent pointmap intact
    Pointmaps.remove(1, [outer.i, crypt.i]);
    expect(Pointmaps.get(1, [outer.i, crypt.i])).toBeUndefined();
    expect(Pointmaps.get(1, [outer.i])?.nodes).toHaveLength(2);
  });
});
