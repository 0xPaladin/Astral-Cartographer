import { beforeEach, describe, expect, it, vi } from "vitest";
import { editJournal, installEditJournal } from "@/bridge/edit-journal";
import { conflictsOf, type WorldTag } from "@/data/world-tags";
import { Burgs } from "@/model/political/burgs-generator";
import { nextWorldTags, worldTagsFor, worldTagsHtml } from "./world-tags";

function makeBurgs(count: number): { burgs: Array<{ i: number; removed: boolean; worldTags?: string[] }> } {
  return { burgs: Array.from({ length: count }, (_, i) => ({ i, removed: false })) };
}

function stubPack(p: ReturnType<typeof makeBurgs>): ReturnType<typeof makeBurgs> {
  vi.stubGlobal("pack", p);
  return p;
}

beforeEach(() => {
  vi.stubGlobal("options", { map: { seed: "WorldTags-Seed" } });
  editJournal.reset();
});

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
