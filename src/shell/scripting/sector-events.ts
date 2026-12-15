import { queryCapability, runPositionalCapability } from "@/bridge/scripting";
import type { ScriptBridgeHost } from "@/bridge/scripting/hosts";
import { createStoryWorldHost } from "@/bridge/story-world-bridge";
import { StoryRuntime } from "@/model/story/if-runtime";
import type { ScriptPackage, ScriptScalar } from "@/types/scripting";
import { log } from "@/utils/logger";
import { packageChapter, scriptModuleBundle } from "./script-studio-helpers";

/** What a pinned script sees when the sector finishes generating */
export interface SectorGeneratedPayload {
  seed: string;
  systems: number;
  empires: number;
  zones: number;
  [key: string]: unknown;
}

const SECTOR_SCOPE = { scale: "sector" } as const;
const SECTOR_GENERATED = "sector:generated";

/**
 * Deliver `sector:generated` to the pinned scripts' `@on` handlers. Each script gets its own and can call other
 * scripts; a failing handler is logged and the next still runs. Returns the number of scripts invoked.
 */
export function runSectorGeneratedScripts(
  packages: readonly ScriptPackage[],
  host: ScriptBridgeHost,
  payload: SectorGeneratedPayload
): number {
  const pinned = packages.filter(pkg => {
    try {
      return Boolean(
        packageChapter(pkg).handlers?.some(handler => handler.kind === "on" && handler.event === SECTOR_GENERATED)
      );
    } catch {
      return false;
    }
  });
  if (!pinned.length || !host.sector) return 0;

  const ctx = { mode: "commit" as const, scope: SECTOR_SCOPE, host };
  const resolve = (id: string) => packages.find(pkg => pkg.meta.id === id);
  const runCapability = (verb: string, args: unknown[]) => runPositionalCapability(verb, args, ctx);

  const runHandler = (
    pkg: ScriptPackage,
    kind: "on" | "run",
    event: string | undefined,
    inputs: Record<string, ScriptScalar>,
    depth: number
  ): { ok: boolean; outputs?: Record<string, ScriptScalar>; error?: string } => {
    if (depth > 8) return { ok: false, error: "Script call depth exceeded" };
    const runtimeHost = createStoryWorldHost({
      mapId: payload.seed,
      getScopeKey: () => "sector",
      query: collection => queryCapability(collection, ctx),
      runCapability,
      runScript: (scriptId, childInputs) => {
        const child = resolve(scriptId);
        if (!child) return { ok: false, error: `Unknown script '${scriptId}'` };
        return runHandler(child, "run", undefined, childInputs, depth + 1);
      }
    });
    const runtime = new StoryRuntime(scriptModuleBundle(pkg, packageChapter(pkg)), runtimeHost);
    const result = runtime.runHandler(kind, { inputs, ...(event ? { event, payload } : {}) });
    return {
      ok: result.ok,
      outputs: result.outputs,
      ...(result.error ? { error: result.error } : {})
    };
  };

  let ran = 0;
  for (const pkg of pinned) {
    try {
      const result = runHandler(pkg, "on", SECTOR_GENERATED, {}, 0);
      if (!result.ok) {
        log.warn(`Sector event '${SECTOR_GENERATED}' failed in '${pkg.meta.id}': ${result.error ?? "unknown error"}`);
      }
      ran += 1;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      log.warn(`Sector event '${SECTOR_GENERATED}' failed in '${pkg.meta.id}': ${message}`);
    }
  }
  return ran;
}
