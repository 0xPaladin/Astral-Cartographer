import { ScriptWorkspaceBundleSchema, scriptPackageFromStory } from "@/model/scripting/script-schema";
import type { ScriptWorkspaceBundle } from "@/types/scripting";
import type { StoryBundle } from "@/types/story";

export const SCRIPT_RECORD_PREFIX = "__ASTRAL_SCRIPTS_V1__:";

export interface ActiveScriptPersistenceProvider {
  getWorkspace: () => ScriptWorkspaceBundle | null;
  applyLoadedWorkspace: (workspace: ScriptWorkspaceBundle | null) => Promise<void> | void;
}

let activeProvider: ActiveScriptPersistenceProvider | null = null;
let workspaceOverride: ScriptWorkspaceBundle | null | undefined;

export function registerScriptPersistenceProvider(provider: ActiveScriptPersistenceProvider): () => void {
  activeProvider = provider;
  return () => {
    if (activeProvider === provider) activeProvider = null;
  };
}

export function withScriptsOverride<T>(workspace: ScriptWorkspaceBundle | null, run: () => T): T {
  const previous = workspaceOverride;
  workspaceOverride = workspace;
  try {
    return run();
  } finally {
    workspaceOverride = previous;
  }
}

export function getCurrentScriptWorkspace(): ScriptWorkspaceBundle | null {
  if (workspaceOverride !== undefined) return workspaceOverride;
  return activeProvider?.getWorkspace() ?? null;
}

export function serializeScriptRecord(workspace: ScriptWorkspaceBundle): string {
  const validated = ScriptWorkspaceBundleSchema.parse(workspace);
  return `${SCRIPT_RECORD_PREFIX}${JSON.stringify(validated)}`;
}

export function serializeCurrentScriptRecord(): string | null {
  const workspace = getCurrentScriptWorkspace();
  if (!workspace?.packages.length) return null;
  return serializeScriptRecord(workspace);
}

export function parseScriptRecord(line: string): ScriptWorkspaceBundle | null {
  const trimmed = line.trim();
  if (!trimmed.startsWith(SCRIPT_RECORD_PREFIX)) return null;
  try {
    const parsed = ScriptWorkspaceBundleSchema.safeParse(JSON.parse(trimmed.slice(SCRIPT_RECORD_PREFIX.length)));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export function extractScriptWorkspaceFromMapLines(lines: readonly string[]): {
  cleanLines: string[];
  scripts: ScriptWorkspaceBundle | null;
} {
  let scripts: ScriptWorkspaceBundle | null = null;
  const cleanLines: string[] = [];
  for (const line of lines) {
    if (line.trimStart().startsWith(SCRIPT_RECORD_PREFIX)) {
      const parsed = parseScriptRecord(line);
      if (parsed) scripts = parsed;
      continue;
    }
    cleanLines.push(line);
  }
  return { cleanLines, scripts };
}

export async function notifyLoadedScriptWorkspace(workspace: ScriptWorkspaceBundle | null): Promise<void> {
  if (activeProvider) await activeProvider.applyLoadedWorkspace(workspace);
}

/** A legacy story cartridge becomes a one-package script workspace. */
export function scriptWorkspaceFromStory(bundle: StoryBundle): ScriptWorkspaceBundle {
  return {
    schemaVersion: 1,
    packages: [scriptPackageFromStory(bundle)],
    activePackageId: bundle.meta.id
  };
}
