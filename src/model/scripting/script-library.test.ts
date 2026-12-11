import { afterEach, describe, expect, it, vi } from "vitest";
import { ScriptLibrary } from "@/model/scripting/script-library";
import { sealScriptPackage } from "@/model/scripting/script-schema";
import { LocalDB } from "@/services/local-db";

function userPackage(id = "user/test"): ReturnType<typeof sealScriptPackage> {
  return sealScriptPackage({
    meta: {
      id,
      title: "User Test",
      version: "1.0.0",
      kind: "action",
      scopes: ["world2d"],
      portable: true,
      tags: []
    },
    modules: [{ id: "main", program: { steps: [] } }]
  });
}

function mockLocalDb(): Map<string, unknown> {
  const store = new Map<string, unknown>();
  vi.spyOn(LocalDB, "isSupported").mockReturnValue(true);
  vi.spyOn(LocalDB, "get").mockImplementation(async key => (store.get(key) as never) ?? null);
  vi.spyOn(LocalDB, "set").mockImplementation(async (key, value) => {
    store.set(key, value);
  });
  vi.spyOn(LocalDB, "remove").mockImplementation(async key => {
    store.delete(key);
  });
  return store;
}

describe("script library", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("lists builtins and resolves them", () => {
    const library = new ScriptLibrary();
    expect(library.listBuiltins().length).toBeGreaterThan(0);
    const resolve = library.resolve();
    expect(resolve("builtin/fortify-burg")?.meta.title).toBe("Fortify a Burg");
  });

  it("saves, lists, overwrites and removes user packages via LocalDB", async () => {
    mockLocalDb();
    const library = new ScriptLibrary();
    const pkg = userPackage();

    const saved = await library.save(pkg);
    expect(saved.meta.builtin).toBe(false);
    expect(await library.listUser()).toHaveLength(1);

    await library.save({ ...pkg, meta: { ...pkg.meta, title: "Updated" } });
    const user = await library.listUser();
    expect(user).toHaveLength(1);
    expect(user[0]!.meta.title).toBe("Updated");

    expect(await library.remove(pkg.meta.id)).toBe(true);
    expect(await library.listUser()).toHaveLength(0);
    expect(await library.remove("builtin/fortify-burg")).toBe(false);
  });

  it("resolves builtins and user packages together", async () => {
    mockLocalDb();
    const library = new ScriptLibrary();
    const pkg = userPackage();
    await library.save(pkg);

    const resolve = library.resolve(await library.listUser());
    expect(resolve("builtin/fortify-burg")?.meta.id).toBe("builtin/fortify-burg");
    expect(resolve(pkg.meta.id)?.meta.id).toBe(pkg.meta.id);
    expect(resolve("missing")).toBeUndefined();
  });
});
