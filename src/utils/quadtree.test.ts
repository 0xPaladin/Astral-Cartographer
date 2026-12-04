import { quadtree } from "d3";
import { describe, expect, it } from "vitest";
import { findAllInQuadtree, findFirstInQuadtree } from "./quadtree";

describe("quadtree helpers", () => {
  it("findFirstInQuadtree matches the first element returned by findAllInQuadtree in traversal order", () => {
    const pts = [
      { id: 1, x: 10, y: 10, ok: false },
      { id: 2, x: 12, y: 11, ok: false },
      { id: 3, x: 18, y: 14, ok: true },
      { id: 4, x: 25, y: 20, ok: true },
      { id: 5, x: 120, y: 120, ok: true }
    ];
    const tree = quadtree(
      pts,
      d => d.x,
      d => d.y
    );

    const all = findAllInQuadtree(10, 10, 40, tree);
    expect(findFirstInQuadtree(10, 10, 40, tree, p => p.ok)).toBe(all.find(p => p.ok));
    expect(findFirstInQuadtree(10, 10, 5, tree, p => p.ok)).toBeUndefined();
  });
});
