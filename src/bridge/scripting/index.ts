import { CapabilityRegistry, ScriptCapabilityRun } from "@/model/scripting/registry";
import type { ScriptRunOptions } from "@/types/scripting";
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
  return registry;
}

export function createScriptRun(options: ScriptRunOptions = {}): ScriptCapabilityRun {
  return new ScriptCapabilityRun(createScriptingRegistry(), options);
}

/** The shared registry the story bridge and app-level runners use. */
export const scriptingRegistry = createScriptingRegistry();
