import { beforeAll, describe, expect, it } from "vitest";
import { generateMap } from "@/model/real-map.testing";
import { NameBases } from "@/model/society/names/name-bases";

beforeAll(async () => {
  await NameBases.loadAll();
});

/** Whether every cell of a state can be reached from its first cell without leaving the state */
function connected(stateId: number): boolean {
  const cells = pack.cells.i.filter(cell => pack.cells.h[cell] >= 20 && pack.cells.state[cell] === stateId);
  if (cells.length < 2) return true;
  const seen = new Set([cells[0]!]);
  const queue = [cells[0]!];
  while (queue.length) {
    const cell = queue.pop()!;
    for (const next of pack.cells.c[cell]) {
      if (pack.cells.state[next] !== stateId || seen.has(next)) continue;
      seen.add(next);
      queue.push(next);
    }
  }
  return seen.size === cells.length;
}

/** An unclaimed region enclosed by one state and not touching the map border is a hole */
function holes(): number {
  const unclaimed = new Set(pack.cells.i.filter(cell => pack.cells.h[cell] >= 20 && pack.cells.state[cell] === 0));
  const seen = new Set<number>();
  let holes = 0;
  for (const start of unclaimed) {
    if (seen.has(start)) continue;
    const queue = [start];
    seen.add(start);
    let touchesBorder = false;
    const borderStates = new Set<number>();
    while (queue.length) {
      const cell = queue.pop()!;
      if (pack.cells.b[cell]) touchesBorder = true;
      for (const next of pack.cells.c[cell]) {
        if (pack.cells.h[next] < 20) continue;
        if (pack.cells.state[next] === 0) {
          if (!seen.has(next)) {
            seen.add(next);
            queue.push(next);
          }
        } else borderStates.add(pack.cells.state[next]);
      }
    }
    if (!touchesBorder && borderStates.size === 1) holes += 1;
  }
  return holes;
}

describe("free burgs as unclaimed land", () => {
  it("leaves about half the land unclaimed while every state stays cohesive", { timeout: 120_000 }, async () => {
    options.generation.states.freeBurgs = 50;
    options.generation.states.growthRate = 1;
    await generateMap({ seed: "free-share", template: "continents", points: 1000 });

    const land = pack.cells.i.filter(cell => pack.cells.h[cell] >= 20);
    const claimed = land.filter(cell => pack.cells.state[cell] !== 0).length;
    const share = claimed / land.length;
    expect(share).toBeGreaterThan(0.35);
    expect(share).toBeLessThan(0.55);

    const states = pack.states.filter(state => state.i && !state.removed);
    expect(states.length).toBeGreaterThan(1);
    for (const state of states) expect(connected(state.i)).toBe(true);

    expect(holes()).toBe(0);

    const freeBurgs = pack.burgs.filter(burg => burg.i && !burg.removed && burg.state === 0);
    expect(freeBurgs.length).toBeGreaterThan(0);
    expect(freeBurgs.every(burg => pack.cells.state[burg.cell] === 0)).toBe(true);
  });

  it("keeps states to their capitals at 100", { timeout: 120_000 }, async () => {
    options.generation.states.freeBurgs = 100;
    options.generation.states.growthRate = 1;
    await generateMap({ seed: "free-all", template: "continents", points: 1000 });

    const states = pack.states.filter(state => state.i && !state.removed);
    expect(states.length).toBeGreaterThan(0);
    let seated = 0;
    for (const state of states) {
      const cells = pack.cells.i.filter(cell => pack.cells.h[cell] >= 20 && pack.cells.state[cell] === state.i);
      expect(cells.length).toBeLessThanOrEqual(1);
      if (cells.length === 1) seated += 1;
    }
    expect(seated).toBeGreaterThan(0);
  });
});
