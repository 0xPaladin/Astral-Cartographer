import type { ScriptLibrary } from "@/model/scripting/script-library";
import { type ScriptPackFile, ScriptPackFileSchema } from "@/model/scripting/script-schema";
import type { ScriptPackage, ScriptStep } from "@/types/scripting";
import { downloadFile } from "@/utils/file-utils";

export interface ImportScriptPackResult {
  entryId: string;
  imported: string[];
  overwritten: string[];
  skipped: string[];
}

function collectCalls(steps: readonly ScriptStep[] | undefined, into: Set<string>): void {
  for (const step of steps ?? []) {
    if (step.kind === "call") into.add(step.scriptId);
    else if (step.kind === "if") {
      collectCalls(step.thenSteps, into);
      collectCalls(step.elseSteps, into);
    }
  }
}

function directDependencies(pkg: ScriptPackage): string[] {
  const ids = new Set<string>();
  for (const module of pkg.modules) collectCalls(module.program?.steps, ids);
  for (const step of pkg.pipeline?.steps ?? []) ids.add(step.scriptId);
  for (const phase of pkg.pipeline?.phases ?? []) {
    for (const step of phase.steps) ids.add(step.scriptId);
  }
  return [...ids];
}

/** Entry package plus every resolvable script it calls, once each. */
export function collectScriptDependencies(
  entry: ScriptPackage,
  resolve: (id: string) => ScriptPackage | undefined
): ScriptPackage[] {
  const out: ScriptPackage[] = [];
  const seen = new Set<string>();
  const visit = (pkg: ScriptPackage): void => {
    if (seen.has(pkg.meta.id)) return;
    seen.add(pkg.meta.id);
    out.push(pkg);
    for (const id of directDependencies(pkg)) {
      const child = resolve(id);
      if (child) visit(child);
    }
  };
  visit(entry);
  return out;
}

export function serializeScriptPack(
  packages: readonly ScriptPackage[],
  entryId: string,
  exportedAt = new Date().toISOString()
): string {
  const pack: ScriptPackFile = {
    format: "astral-script-pack",
    schemaVersion: 1,
    exportedAt,
    entryId,
    packages: [...packages]
  };
  return JSON.stringify(ScriptPackFileSchema.parse(pack), null, 2);
}

export function parseScriptPack(text: string): ScriptPackFile {
  return ScriptPackFileSchema.parse(JSON.parse(text));
}

function slug(value: string): string {
  return (
    value
      .replace(/[^a-z0-9_-]+/gi, "-")
      .replace(/^-|-$/g, "")
      .toLowerCase() || "script"
  );
}

/** Bundle an entry and its non-builtin dependencies into one shareable `.acscript.json`. */
export function exportScriptPackFile(
  entry: ScriptPackage,
  resolve: (id: string) => ScriptPackage | undefined,
  exportedAt = new Date().toISOString()
): ScriptPackFile {
  const dependencies = collectScriptDependencies(entry, resolve).filter(pkg => !pkg.meta.builtin);
  const pack = ScriptPackFileSchema.parse({
    format: "astral-script-pack",
    schemaVersion: 1,
    exportedAt,
    entryId: entry.meta.id,
    packages: dependencies.some(pkg => pkg.meta.id === entry.meta.id) ? dependencies : [entry, ...dependencies]
  });
  downloadFile(JSON.stringify(pack, null, 2), `${slug(entry.meta.id)}.acscript.json`, "application/json");
  return pack;
}

export async function importScriptPack(
  text: string,
  library: ScriptLibrary,
  options: { overwrite?: boolean } = {}
): Promise<ImportScriptPackResult> {
  const pack = parseScriptPack(text);
  const overwrite = options.overwrite ?? true;
  const builtinIds = new Set(library.listBuiltins().map(pkg => pkg.meta.id));
  const existing = new Set((await library.listUser()).map(pkg => pkg.meta.id));
  const result: ImportScriptPackResult = { entryId: pack.entryId, imported: [], overwritten: [], skipped: [] };

  for (const pkg of pack.packages) {
    const id = pkg.meta.id;
    if (builtinIds.has(id)) {
      result.skipped.push(id);
      continue;
    }
    if (existing.has(id) && !overwrite) {
      result.skipped.push(id);
      continue;
    }
    await library.save(pkg);
    if (existing.has(id)) result.overwritten.push(id);
    else {
      result.imported.push(id);
      existing.add(id);
    }
  }

  return result;
}
