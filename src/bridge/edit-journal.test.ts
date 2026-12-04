// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import "@/model/globals";
import { Biomes } from "@/model/physical/biomes-generator";
import { editJournal, installEditJournal } from "./edit-journal";

const fakeBiomes = (name = "Forest") => {
  globalThis.pack = {
    biomes: [
      { i: 0, name: "Marine" },
      { i: 1, name, color: "#00ff00", habitability: 50, development: 0 }
    ]
  } as never;
};

describe("edit journal", () => {
  beforeEach(() => {
    installEditJournal();
    editJournal.reset();
    fakeBiomes();
  });

  it("records validated edits and replays them onto a fresh base", () => {
    editJournal.attach("Journal-1", { base: "recipe" });
    Biomes.rename(1, "Jungle");
    Biomes.recolor(1, "#123456");

    const state = editJournal.snapshot("Journal-1")!;
    expect(state.entries).toEqual([
      { model: "Biomes", method: "rename", args: [1, "Jungle"] },
      { model: "Biomes", method: "recolor", args: [1, "#123456"] }
    ]);
    expect(editJournal.canRebuild("Journal-1")).toBe(true);
    expect(editJournal.revision("Journal-1")).toBe(2);

    fakeBiomes();
    editJournal.replay(state.entries);
    expect(pack.biomes[1]).toMatchObject({ name: "Jungle", color: "#123456" });
  });

  it("does not record while suspended, and marks a snapshot-only edit", () => {
    editJournal.attach("Journal-2", { base: "recipe" });
    editJournal.suspend(() => Biomes.rename(1, "Silent"));
    expect(editJournal.snapshot("Journal-2")!.entries).toEqual([]);
    expect(editJournal.revision("Journal-2")).toBe(0);

    editJournal.markUnjournaled();
    Biomes.rename(1, "Later");
    const state = editJournal.snapshot("Journal-2")!;
    expect(state.entries).toEqual([]);
    expect(state.unjournaled).toBe(true);
    expect(editJournal.canRebuild("Journal-2")).toBe(false);
  });

  it("keeps a snapshot base out of the replay chain", () => {
    editJournal.attach("Journal-3", { base: "snapshot" });
    Biomes.rename(1, "Lost");
    const state = editJournal.snapshot("Journal-3")!;
    expect(state).toEqual({ base: "snapshot", entries: [], unjournaled: true });
    expect(editJournal.canRebuild("Journal-3")).toBe(false);
  });

  it("resumes a parked world without dropping its entries", () => {
    editJournal.attach("Journal-4", { base: "recipe" });
    Biomes.rename(1, "Kept");
    editJournal.detach();
    editJournal.attach("Journal-5", { base: "recipe" });
    editJournal.resume("Journal-4");
    Biomes.recolor(1, "#abcdef");
    expect(editJournal.snapshot("Journal-4")!.entries).toHaveLength(2);
  });
});
