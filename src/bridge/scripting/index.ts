import { CapabilityRegistry, ScriptCapabilityRun } from "@/model/scripting/registry";
import { ScriptRunner } from "@/model/scripting/script-runner";
import type { CapabilityContext, CapabilityResult, ScriptPackage, ScriptRunOptions } from "@/types/scripting";
import { registerLivingCapabilities } from "./living-capabilities";
import { registerSectorCapabilities } from "./sector-capabilities";
import { registerSiteCapabilities } from "./site-capabilities";
import { registerSystemCapabilities } from "./system-capabilities";
import { registerWorldCapabilities } from "./world-capabilities";

export type { AddSectorVesselInput, ScriptBridgeHost, SystemScriptModel } from "./hosts";

/** Every scale adapter in one registry. The app creates one per session. */
export function createScriptingRegistry(): CapabilityRegistry {
  const registry = new CapabilityRegistry();
  registerSectorCapabilities(registry);
  registerSystemCapabilities(registry);
  registerWorldCapabilities(registry);
  registerSiteCapabilities(registry);
  registerLivingCapabilities(registry);
  return registry;
}

export function createScriptRun(options: ScriptRunOptions = {}): ScriptCapabilityRun {
  return new ScriptCapabilityRun(createScriptingRegistry(), options);
}

/** Headless runner bound to the app's full capability registry. */
export function createScriptRunner(resolve?: (id: string) => ScriptPackage | undefined): ScriptRunner {
  return new ScriptRunner(scriptingRegistry, resolve);
}

export function queryCapability(collection: string, ctx: CapabilityContext): readonly unknown[] {
  const def = scriptingRegistry.query(collection);
  if (!def) throw new Error(`Unknown query '${collection}'`);
  if (!def.scopes.includes(ctx.scope.scale)) {
    throw new Error(`Query '${collection}' does not run at scale '${ctx.scope.scale}'`);
  }
  return def.list(ctx);
}

/** Map DSL positional args to the verb's named schema keys, in declaration order. */
export function runPositionalCapability(verb: string, args: unknown[], ctx: CapabilityContext): CapabilityResult {
  const def = scriptingRegistry.verb(verb);
  if (!def) throw new Error(`Unknown capability '${verb}'`);
  const shape = (def.argsSchema as unknown as { shape?: Record<string, unknown> }).shape;
  if (!shape) return scriptingRegistry.run(verb, (args[0] as Record<string, unknown> | undefined) ?? {}, ctx);
  const names = Object.keys(shape);
  const named: Record<string, unknown> = {};
  names.forEach((name, index) => {
    if (index < args.length) named[name] = args[index];
  });
  return scriptingRegistry.run(verb, named, ctx);
}

/** The shared registry the story bridge and app-level runners use. */
export const scriptingRegistry = createScriptingRegistry();
