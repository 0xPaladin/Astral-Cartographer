import { beforeEach, describe, expect, it, vi } from "vitest";
import { editJournal, installEditJournal } from "@/bridge/edit-journal";
import { conflictsOf, type WorldTag } from "@/data/world-tags";
import { Burgs } from "@/model/political/burgs-generator";
import { eligibleWorldTags, nextWorldTags, worldTagsFor, worldTagsHtml } from "./world-tags";

function makeBurgs(count: number): { burgs: Array<{ i: number; removed: boolean; worldTags?: string[] }> } {
  return { burgs: Array.from({ length: count }, (_, i) => ({ i, removed: false })) };
}

function stubPack<P extends { burgs: unknown[] }>(pack: P): P {
  vi.stubGlobal("pack", pack);
  return pack;
}

beforeEach(() => {
  vi.stubGlobal("options", { map: { seed: "WorldTags-Seed" } });
  editJournal.reset();
});

interface ChartBurg {
  i: number;
  cell: number;
  x?: number;
  y?: number;
  capital?: number;
  port?: number;
  state?: number;
  culture?: number;
}

/** A pack whose cells carry the wiring the tag facts read: neighbors, owners, development, lanes */
function makeChart(
  burgs: ChartBurg[],
  wiring: {
    neighbors: number[][];
    states: number[];
    development: number[];
    routes: Array<Record<number, number>>;
  }
) {
  return {
    cells: {
      c: wiring.neighbors,
      state: wiring.states,
      development: wiring.development,
      routes: wiring.routes as never
    },
    cultures: [{ i: 0 }, { i: 1, development: 40 }, { i: 2, development: 80 }],
    states: [
      { i: 0 },
      { i: 1, culture: 1, alert: 1, kingdom: { unrest: 0 } },
      { i: 2, culture: 2, alert: 1, kingdom: { unrest: 0 } }
    ],
    markers: [] as Array<{ type: string; hidden: boolean; cell: number; x: number; y: number }>,
    burgs: [0, ...burgs] as never
  };
}

/** A rich core world: capital, shipyard, a lane junction, high tech, and an unstable throne */
function richChart() {
  const pack = makeChart([{ i: 1, cell: 0, x: 100, y: 100, capital: 1, port: 1, state: 1, culture: 2 }], {
    neighbors: [[1, 2], [], []],
    states: [1, 1, 1],
    development: [80, 80, 80],
    routes: [{ 1: 1, 2: 1, 3: 1 }, {}, {}]
  });
  (pack.states as Array<{ alert: number }>)[1].alert = 3;
  return pack;
}

/** A low-tech fringe system: one lane, a marker in reach, beside a bigger power */
function poorChart() {
  const pack = makeChart([{ i: 1, cell: 0, x: 100, y: 100, state: 0 }], {
    neighbors: [[1], []],
    states: [0, 1],
    development: [10, 40],
    routes: [{ 1: 1 }, {}]
  });
  (pack.markers as Array<{ type: string; hidden: boolean; cell: number; x: number; y: number }>).push({
    type: "dungeons",
    hidden: false,
    cell: 0,
    x: 100,
    y: 100
  });
  return pack;
}

const CORE_TAGS = ["regional-hegemon", "major-spaceyard", "trade-hub", "post-scarcity", "civil-war"];
const FRINGE_TAGS = ["outpost-world", "tomb-world", "battleground", "shackled-world", "hostile-space"];

describe("world tags model", () => {
  it("reads the same seeded pair on every open", () => {
    stubPack(makeBurgs(2));
    const first = worldTagsFor(1);
    expect(first).toEqual(worldTagsFor(1));
    expect(first!.ids[0]).not.toBe(first!.ids[1]);
    expect(first!.tags[0].name).toBeTruthy();
  });

  it("rolls distinct, conflict-free pairs for every system", () => {
    stubPack(makeBurgs(41));
    for (let id = 1; id <= 40; id++) {
      const pair = worldTagsFor(id)!.ids;
      expect(pair[0], String(id)).not.toBe(pair[1]);
      expect(conflictsOf(pair[0]).has(pair[1]), `${id}: ${pair.join(", ")}`).toBe(false);
    }
  });

  it("admits a required tag only onto charts that have its fact", () => {
    stubPack(richChart());
    const eligible = eligibleWorldTags(1);
    for (const id of CORE_TAGS) expect(eligible, id).toContain(id);
    for (const id of FRINGE_TAGS) expect(eligible, id).not.toContain(id);
    const pair = worldTagsFor(1)!.ids;
    expect(eligible).toContain(pair[0]);
    expect(eligible).toContain(pair[1]);
  });

  it("rolls the fringe tags only where their facts hold", () => {
    stubPack(poorChart());
    const eligible = eligibleWorldTags(1);
    for (const id of FRINGE_TAGS) expect(eligible, id).toContain(id);
    for (const id of CORE_TAGS) expect(eligible, id).not.toContain(id);
  });

  it("rolls and re-rolls within the chart's pool", () => {
    stubPack(poorChart());
    const eligible = eligibleWorldTags(1);
    Burgs.rollWorldTags(1);
    const ids = worldTagsFor(1)!.ids;
    expect(eligible).toContain(ids[0]);
    expect(eligible).toContain(ids[1]);
    expect(nextWorldTags(1)!.every(id => eligible.includes(id))).toBe(true);
  });

  it("rolls a pair that differs from the current one, and stores it", () => {
    stubPack(makeBurgs(3));
    const before = worldTagsFor(1)!.ids;
    const otherBefore = worldTagsFor(2)!.ids;

    Burgs.rollWorldTags(1);
    const after = worldTagsFor(1)!.ids;
    expect(after).not.toEqual(before);
    expect(worldTagsFor(2)!.ids).toEqual(otherBefore); // a roll touches only its own system

    Burgs.rollWorldTags(1);
    expect(worldTagsFor(1)!.ids).not.toEqual(after);
    expect(nextWorldTags(1)).not.toEqual(worldTagsFor(1)!.ids);
  });

  it("reads the stored pair over the seeded roll", () => {
    const p = stubPack(makeBurgs(2));
    const seeded = worldTagsFor(1)!.ids;
    p.burgs[1]!.worldTags = ["trade-hub", "gold-rush"];

    const read = worldTagsFor(1)!;
    expect(read.ids).toEqual(["trade-hub", "gold-rush"]);
    expect(read.tags[0].name).toBe("Trade Hub");
    expect(read.ids).not.toEqual(seeded);
  });

  it("falls back to the seeded roll for stored junk", () => {
    const p = stubPack(makeBurgs(2));
    const seeded = worldTagsFor(1)!.ids;

    for (const junk of [["trade-hub", "no-such-tag"], ["trade-hub", "trade-hub"], [], "trade-hub", undefined]) {
      p.burgs[1]!.worldTags = junk as string[] | undefined;
      expect(worldTagsFor(1)!.ids, JSON.stringify(junk)).toEqual(seeded);
    }
  });

  it("still shows a stored pair the catalog later marks conflicting", () => {
    const p = stubPack(makeBurgs(2));
    p.burgs[1]!.worldTags = ["trade-hub", "out-of-contact"];
    expect(worldTagsFor(1)!.ids).toEqual(["trade-hub", "out-of-contact"]);
  });

  it("validates writes through the model", () => {
    const p = stubPack(makeBurgs(2));
    Burgs.setWorldTags(1, "trade-hub", "gold-rush");
    expect(p.burgs[1]!.worldTags).toEqual(["trade-hub", "gold-rush"]);

    expect(() => Burgs.setWorldTags(1, "no-such-tag", "gold-rush")).toThrow();
    expect(() => Burgs.setWorldTags(1, "trade-hub", "no-such-tag")).toThrow();
    expect(() => Burgs.setWorldTags(1, "trade-hub", "trade-hub")).toThrow();
    expect(() => Burgs.setWorldTags(1, "trade-hub", "out-of-contact")).toThrow();
    expect(() => Burgs.setWorldTags(9, "trade-hub", "gold-rush")).toThrow();
    expect(p.burgs[1]!.worldTags).toEqual(["trade-hub", "gold-rush"]);
  });

  it("returns nothing for a removed system", () => {
    const p = stubPack(makeBurgs(2));
    p.burgs[1]!.removed = true;
    expect(worldTagsFor(1)).toBeNull();
    expect(nextWorldTags(1)).toBeNull();
    expect(() => Burgs.rollWorldTags(1)).toThrow();
  });

  it("rides the journal for recipe rebuilds", () => {
    installEditJournal();
    stubPack(makeBurgs(2));
    editJournal.attach("world-tags-journal", { base: "recipe" });
    Burgs.setWorldTags(1, "trade-hub", "gold-rush");

    const entries = editJournal.snapshot("world-tags-journal")!.entries;
    expect(entries).toContainEqual({ model: "Burgs", method: "setWorldTags", args: [1, "trade-hub", "gold-rush"] });

    const fresh = makeBurgs(2);
    stubPack(fresh);
    editJournal.replay(entries);
    expect(fresh.burgs[1]!.worldTags).toEqual(["trade-hub", "gold-rush"]);
  });

  it("formats the one readout both surfaces render", () => {
    const crafted: WorldTag = {
      name: "<Curse>",
      group: "danger",
      description: "Doom <abounds>",
      enemies: ["A <thing>", "Another"],
      friends: ["A friend", "Another"],
      complications: ["A woe", "Another"],
      things: ["An item", "Another"],
      places: ["A site", "Another"]
    };
    const html = worldTagsHtml([crafted, worldTagsFor(1)!.tags[0]]);
    expect(html).not.toContain("<Curse>");
    expect(html).not.toContain("<abounds>");
    expect((html.match(/astral-tag__name/g) ?? []).length).toBe(2);
    for (const label of ["Enemies", "Friends", "Complications", "Things", "Places"])
      expect(html).toContain(`<strong>${label}:</strong>`);
  });
});
