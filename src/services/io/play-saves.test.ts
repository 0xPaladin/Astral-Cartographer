import { afterEach, describe, expect, it, vi } from "vitest";
import { parsePlaySave } from "@/model/story/if-schema";
import {
  clearPlayAutosave,
  deletePlaySlot,
  exportPlaySaveFile,
  importPlaySaveText,
  listPlaySlots,
  readPlayAutosave,
  savePlaySlot,
  writePlayAutosave
} from "@/services/io/play-saves";
import { LocalDB } from "@/services/local-db";
import type { PlaySave } from "@/types/story";

function sampleSave(storyId = "kessel-drift", contentHash = "aaaa1111"): PlaySave {
  return {
    schemaVersion: 1,
    savedAt: "2026-12-09T10:00:00.000Z",
    slotName: "Docking",
    storyMeta: { storyId, storyVersion: "1.0.0", contentHash, mapId: "m1" },
    cursor: {
      mode: "scene",
      currentScene: "ch1.intro",
      activePov: 14,
      activeStage: { scale: "sector", zoom: 4 }
    },
    state: {
      tick: 3,
      clocks: { alert: 1 },
      vars: { key: true },
      visitedScenes: { "ch1.intro": 1 },
      visitedChoices: [],
      unlockedCodex: ["relay"],
      revealedGlobal: { markers: [], pointmapNodes: {}, pointmapRoutes: {}, journeys: [] }
    },
    povStates: {},
    worldDeltas: {},
    transcript: []
  };
}

describe("play-saves", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("writes, reads, lists, and deletes autosaves and manual slots via LocalDB", async () => {
    const store = new Map<string, unknown>();
    vi.spyOn(LocalDB, "isSupported").mockReturnValue(true);
    vi.spyOn(LocalDB, "get").mockImplementation(async key => (store.get(key) as never) ?? null);
    vi.spyOn(LocalDB, "set").mockImplementation(async (key, val) => {
      store.set(key, val);
    });
    vi.spyOn(LocalDB, "remove").mockImplementation(async key => {
      store.delete(key);
    });

    const save = sampleSave();
    await writePlayAutosave(save);
    const loaded = await readPlayAutosave("kessel-drift");
    expect(loaded?.state.tick).toBe(3);

    const slot = await savePlaySlot(save, "Before Raid");
    expect(slot.slotName).toBe("Before Raid");
    expect(await listPlaySlots("kessel-drift")).toHaveLength(1);

    const remaining = await deletePlaySlot("kessel-drift", slot.id);
    expect(remaining).toHaveLength(0);

    await clearPlayAutosave("kessel-drift");
    expect(await readPlayAutosave("kessel-drift")).toBeNull();
  });

  it("validates .play.json imports, catches mismatched storyId, and flags contentHash drift", () => {
    const raw = JSON.stringify(sampleSave("kessel-drift", "oldhash1"));

    expect(() => importPlaySaveText(raw, { id: "other-story", contentHash: "oldhash1" })).toThrow(/belongs to story/);

    const ok = importPlaySaveText(raw, { id: "kessel-drift", contentHash: "oldhash1" });
    expect(ok.hashMismatch).toBe(false);

    const drifted = importPlaySaveText(raw, { id: "kessel-drift", contentHash: "newhash2" });
    expect(drifted.hashMismatch).toBe(true);
    expect(parsePlaySave(raw).cursor.currentScene).toBe("ch1.intro");
  });

  it("exports .play.json files cleanly", () => {
    const click = vi.fn();
    vi.stubGlobal("window", {
      URL: { createObjectURL: () => "blob:1", revokeObjectURL: vi.fn() },
      setTimeout: vi.fn()
    });
    vi.stubGlobal("document", {
      createElement: () => ({ download: "", href: "", click })
    });

    exportPlaySaveFile(sampleSave(), "The Kessel Drift");
    expect(click).toHaveBeenCalledTimes(1);
    vi.unstubAllGlobals();
  });
});
