import { afterEach, describe, expect, it, vi } from "vitest";
import { ScriptLibrary } from "@/model/scripting/script-library";
import { sealScriptPackage } from "@/model/scripting/script-schema";
import {
  collectScriptDependencies,
  exportScriptPackFile,
  importScriptPack,
  parseScriptPack,
  serializeScriptPack
} from "@/services/io/script-files";
import { LocalDB } from "@/services/local-db";
import type { ScriptPackage } from "@/types/scripting";

function action(id: string, steps: ScriptPackage["modules"][number]["program"]): ScriptPackage {
  return sealScriptPackage({
    meta: {
      id,
      title: id,
      version: "1.0.0",
      kind: "action",
      scopes: ["world2d"],
      portable: true,
      tags: []
    },
    modules: [{ id: "main", program: steps }]
  });
}

function mockLocalDb(): void {
  const store = new Map<string, unknown>();
  vi.spyOn(LocalDB, "isSupported").mockReturnValue(true);
  vi.spyOn(LocalDB, "get").mockImplementation(async key => (store.get(key) as never) ?? null);
  vi.spyOn(LocalDB, "set").mockImplementation(async (key, value) => {
    store.set(key, value);
  });
  vi.spyOn(LocalDB, "remove").mockImplementation(async key => {
    store.delete(key);
  });
}

describe("script files", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("round-trips a .acscript.json pack", () => {
    const pkg = action("user/one", { steps: [] });
    const text = serializeScriptPack([pkg], pkg.meta.id, "2026-12-11T00:00:00.000Z");
    const pack = parseScriptPack(text);

    expect(pack.format).toBe("astral-script-pack");
    expect(pack.entryId).toBe(pkg.meta.id);
    expect(pack.packages[0]?.meta.id).toBe(pkg.meta.id);
  });

  it("collects call and pipeline dependencies once", () => {
    const dep = action("user/dep", { steps: [] });
    const entry = action("user/entry", {
      steps: [
        { kind: "call", id: "call", scriptId: dep.meta.id },
        { kind: "call", id: "again", scriptId: dep.meta.id }
      ]
    });
    const resolve = (id: string) => [dep, entry].find(pkg => pkg.meta.id === id);

    expect(collectScriptDependencies(entry, resolve).map(pkg => pkg.meta.id)).toEqual([entry.meta.id, dep.meta.id]);
  });

  it("exports the entry and non-builtin dependencies", () => {
    const dep = action("user/dep", { steps: [] });
    const entry = action("user/entry", {
      steps: [
        { kind: "call", id: "dep", scriptId: dep.meta.id },
        { kind: "call", id: "builtin", scriptId: "builtin/fortify-burg" }
      ]
    });
    const builtin = new ScriptLibrary().listBuiltins()[0]!;
    const resolve = (id: string) => [dep, entry, builtin].find(pkg => pkg.meta.id === id);

    const click = vi.fn();
    vi.stubGlobal("window", {
      URL: { createObjectURL: () => "blob:1", revokeObjectURL: vi.fn() },
      setTimeout: vi.fn()
    });
    vi.stubGlobal("document", { createElement: () => ({ download: "", href: "", click }) });

    const pack = exportScriptPackFile(entry, resolve, "2026-12-11T00:00:00.000Z");
    expect(pack.packages.map(pkg => pkg.meta.id)).toEqual([entry.meta.id, dep.meta.id]);
    expect(pack.packages.every(pkg => !pkg.meta.builtin)).toBe(true);
    expect(click).toHaveBeenCalledTimes(1);
  });

  it("imports packages, skips builtins and overwrites when allowed", async () => {
    mockLocalDb();
    const library = new ScriptLibrary();
    const dep = action("user/dep", { steps: [] });
    const builtin = library.listBuiltins()[0]!;
    const text = serializeScriptPack([dep, builtin], dep.meta.id, "2026-12-11T00:00:00.000Z");

    const first = await importScriptPack(text, library);
    expect(first.imported).toEqual([dep.meta.id]);
    expect(first.skipped).toEqual([builtin.meta.id]);

    const second = await importScriptPack(text, library);
    expect(second.overwritten).toEqual([dep.meta.id]);
    expect(await library.listUser()).toHaveLength(1);

    await library.clearUser();
    const noOverwrite = await importScriptPack(text, library, { overwrite: false });
    expect(noOverwrite.imported).toEqual([dep.meta.id]);
  });
});
