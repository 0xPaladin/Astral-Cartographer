import { createPackWorldLookup } from "@/bridge/story-world-bridge";
import { computeScriptContentHash, ScriptPackageSchema, sealScriptPackage } from "@/model/scripting/script-schema";
import { parseChapter } from "@/model/story/if-parser";
import { validateScriptModule } from "@/model/story/if-validator";
import type { ScriptKind, ScriptPackage } from "@/types/scripting";
import type {
  ChapterAst,
  StoryBundle,
  StoryDeclarations,
  StoryDiagnostic,
  StoryScalar,
  StoryScale
} from "@/types/story";

export function packageSource(pkg: ScriptPackage): string {
  return pkg.modules[0]?.source ?? "";
}

export function packageChapter(pkg: ScriptPackage): ChapterAst {
  const module = pkg.modules[0];
  return module?.ast ?? parseChapter(module?.id ?? "main", module?.source ?? "");
}

export function withModuleSource(pkg: ScriptPackage, source: string): ScriptPackage {
  const module = pkg.modules[0] ?? { id: "main" };
  const ast = parseChapter(module.id, source);
  const next: ScriptPackage = {
    ...pkg,
    modules: [{ ...module, source, ast }, ...pkg.modules.slice(1)]
  };
  if (pkg.meta.kind === "story") return ScriptPackageSchema.parse(next);
  const hashed = { ...next, meta: { ...next.meta, contentHash: "" } };
  hashed.meta.contentHash = computeScriptContentHash(hashed);
  return ScriptPackageSchema.parse(hashed);
}

/** `hasScript` tells whether a `! call` target is in the library; without it that check is skipped */
export function scriptDiagnostics(pkg: ScriptPackage, hasScript?: (id: string) => boolean): StoryDiagnostic[] {
  const lookup = createPackWorldLookup();
  return validateScriptModule(packageChapter(pkg), hasScript ? { ...lookup, hasScript } : lookup);
}

/** Recompute the script hash after metadata or pipeline edits; story packages keep their story hash. */
export function resealPackage(pkg: ScriptPackage): ScriptPackage {
  if (pkg.meta.kind === "story") return pkg;
  const next = { ...pkg, meta: { ...pkg.meta, contentHash: "" } };
  next.meta.contentHash = computeScriptContentHash(next);
  return ScriptPackageSchema.parse(next);
}

export function defaultDeclarations(): StoryDeclarations {
  return {
    vars: {},
    clocks: {},
    cast: { playablePovIds: [], allowPlayerPovSwitch: false, perPovKnowledge: false },
    spoilerPolicy: { hideRawEntityNotes: true, hiddenMarkers: [] }
  };
}

/** Wrap a DSL module as a StoryBundle so the existing runtime can execute its handlers. */
export function scriptModuleBundle(pkg: ScriptPackage, chapter: ChapterAst): StoryBundle {
  return {
    schemaVersion: 1,
    meta: {
      id: pkg.meta.id,
      title: pkg.meta.title,
      ...(pkg.meta.author ? { author: pkg.meta.author } : {}),
      version: pkg.meta.version,
      ...(pkg.meta.description ? { blurb: pkg.meta.description } : {}),
      entryScene: "module.run",
      playOnly: false,
      compiledOnly: false,
      contentHash: pkg.meta.contentHash
    },
    clock: pkg.clock ?? { unitSingular: "tick", unitPlural: "ticks", startTick: 0 },
    declarations: pkg.declarations ?? defaultDeclarations(),
    chapters: [{ id: chapter.id, title: chapter.title, tags: chapter.tags, ast: chapter }]
  };
}

const ACTION_TEMPLATE = `@script id:"user/fortify-burg" kind:action scopes:[sector,world2d,globe3d] portable:true
@input burg: entity label:"Burg"
@input walls: boolean = true label:"Build walls"
@output done: boolean = false

@run
! world.burg.setBuilding $burg "walls" $walls
! set output.done = true
`;

const SIMULATION_TEMPLATE = `@script id:"user/season-beat" kind:simulation scopes:[world2d,globe3d] portable:true
@output resolved: number = 0

@plan phase:default
propose id:"beat" action:"Season beat" score:10 reason:"template beat"
  ! set output.resolved = 1

@run
! set output.resolved = 1
`;

const PIPELINE_TEMPLATE = `@script id:"user/my-chain" kind:pipeline scopes:[sector,world2d,globe3d] portable:true

// Add steps in the Chain tab.
`;

export function createScriptTemplate(kind: ScriptKind, seed = Date.now().toString(36)): ScriptPackage {
  const slug = `${kind}-${seed}`;
  const scopes: StoryScale[] = kind === "pipeline" ? ["sector", "world2d", "globe3d"] : ["world2d", "globe3d"];
  const pipelineSource = PIPELINE_TEMPLATE.replace("user/my-chain", `user/${slug}`);
  if (kind === "pipeline") {
    return sealScriptPackage({
      meta: {
        id: `user/${slug}`,
        title: "New Chain",
        version: "1.0.0",
        kind,
        scopes,
        portable: true,
        tags: ["chain"]
      },
      modules: [{ id: "main", source: pipelineSource }],
      pipeline: { mode: "sequential", steps: [] }
    });
  }

  const source = (kind === "simulation" ? SIMULATION_TEMPLATE : ACTION_TEMPLATE)
    .replace("user/season-beat", `user/${slug}`)
    .replace("user/fortify-burg", `user/${slug}`);
  return sealScriptPackage({
    meta: {
      id: `user/${slug}`,
      title: kind === "simulation" ? "New Simulation Rule" : "New Action",
      version: "1.0.0",
      kind,
      scopes,
      portable: true,
      tags: [kind]
    },
    modules: [{ id: "main", source, ast: parseChapter("main", source) }]
  });
}

export function parseInputValue(decl: { type: string; default?: StoryScalar }, raw: string | boolean): StoryScalar {
  if (typeof raw === "boolean") return raw;
  if (decl.type === "number") return Number(raw);
  if (decl.type === "boolean") return raw === "true";
  return raw;
}

export function mergePackages(
  builtins: readonly ScriptPackage[],
  user: readonly ScriptPackage[],
  pinned: readonly ScriptPackage[]
): ScriptPackage[] {
  const map = new Map<string, ScriptPackage>();
  for (const pkg of builtins) map.set(pkg.meta.id, pkg);
  for (const pkg of user) map.set(pkg.meta.id, pkg);
  for (const pkg of pinned) map.set(pkg.meta.id, pkg);
  return [...map.values()];
}

export function sourceLineOffset(source: string, targetLine: number): number {
  const lines = source.split(/\r?\n/);
  let offset = 0;
  for (let index = 0; index < Math.min(targetLine - 1, lines.length); index++) {
    offset += lines[index]!.length + 1;
  }
  return offset;
}
