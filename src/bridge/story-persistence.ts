import { parseChapter } from "@/model/story/if-parser";
import { computeStoryContentHash, StoryBundleSchema } from "@/model/story/if-schema";
import { validateStoryBundle } from "@/model/story/if-validator";
import type { LocationRef, StoryBundle } from "@/types/story";

export const STORY_RECORD_PREFIX = "__ASTRAL_STORY_V1__:";

export interface ActiveStoryPersistenceProvider {
  getStory: () => StoryBundle | null;
  applyLoadedStory: (bundle: StoryBundle | null) => Promise<void> | void;
}

export interface DependencyAuditIssue {
  severity: "error" | "warning";
  code: string;
  message: string;
  sceneId?: string;
}

export interface SectorDependencyContext {
  hasSector: boolean;
  knownSystemBurgIds: ReadonlySet<number>;
  hasSystemBody: (systemBurgId: number, bodyId?: string) => boolean;
  isWorldStable: (systemBurgId: number, bodyId?: string) => boolean;
}

let activeStoryProvider: ActiveStoryPersistenceProvider | null = null;
let storyOverride: StoryBundle | null | undefined;

export function registerStoryPersistenceProvider(provider: ActiveStoryPersistenceProvider): () => void {
  activeStoryProvider = provider;
  return () => {
    if (activeStoryProvider === provider) activeStoryProvider = null;
  };
}

export function withStoryOverride<T>(bundle: StoryBundle | null, run: () => T): T {
  const prev = storyOverride;
  storyOverride = bundle;
  try {
    return run();
  } finally {
    storyOverride = prev;
  }
}

export function serializeStoryRecord(bundle: StoryBundle): string {
  const validated = StoryBundleSchema.parse(bundle);
  return `${STORY_RECORD_PREFIX}${JSON.stringify(validated)}`;
}

export function serializeCurrentStoryRecord(): string | null {
  const bundle = storyOverride !== undefined ? storyOverride : (activeStoryProvider?.getStory() ?? null);
  return bundle ? serializeStoryRecord(bundle) : null;
}

export function parseStoryRecord(line: string): StoryBundle | null {
  const trimmed = line.trim();
  if (!trimmed.startsWith(STORY_RECORD_PREFIX)) return null;
  try {
    const parsed = StoryBundleSchema.safeParse(JSON.parse(trimmed.slice(STORY_RECORD_PREFIX.length)));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export function extractStoryBundleFromMapLines(lines: readonly string[]): {
  cleanLines: string[];
  story: StoryBundle | null;
} {
  let story: StoryBundle | null = null;
  const cleanLines: string[] = [];

  for (const line of lines) {
    if (line.trimStart().startsWith(STORY_RECORD_PREFIX)) {
      const parsed = parseStoryRecord(line);
      if (parsed) story = parsed;
      continue;
    }
    cleanLines.push(line);
  }

  return { cleanLines, story };
}

export async function notifyLoadedStoryBundle(story: StoryBundle | null): Promise<void> {
  if (activeStoryProvider) {
    await activeStoryProvider.applyLoadedStory(story);
  }
}

export function compileStoryBundleForExport(
  bundle: StoryBundle,
  opts: { playOnly?: boolean; compiledOnly?: boolean } = {}
): StoryBundle {
  const playOnly = opts.playOnly ?? bundle.meta.playOnly;
  const compiledOnly = opts.compiledOnly ?? bundle.meta.compiledOnly;

  const chapters = bundle.chapters.map(ch => {
    const ast = ch.source !== undefined ? parseChapter(ch.id, ch.source) : ch.ast!;
    return compiledOnly
      ? {
          id: ch.id,
          ...(ch.title ? { title: ch.title } : {}),
          ...(ch.defaultPov ? { defaultPov: ch.defaultPov } : {}),
          ...(ch.tags ? { tags: ch.tags } : {}),
          ast
        }
      : { ...ch, ast };
  });

  const draft: StoryBundle = {
    ...bundle,
    meta: {
      ...bundle.meta,
      playOnly,
      compiledOnly,
      contentHash: bundle.meta.contentHash
    },
    chapters
  };
  draft.meta.contentHash = computeStoryContentHash(draft);
  return StoryBundleSchema.parse(draft);
}

function collectLocationRefs(bundle: StoryBundle): Array<{ sceneId?: string; loc: LocationRef }> {
  const refs: Array<{ sceneId?: string; loc: LocationRef }> = [];
  if (bundle.meta.coverStage) refs.push({ loc: bundle.meta.coverStage });
  if (bundle.declarations.cast.initialLocations) {
    for (const loc of Object.values(bundle.declarations.cast.initialLocations)) refs.push({ loc });
  }
  const chapters = bundle.chapters.map(ch => ch.ast ?? parseChapter(ch.id, ch.source ?? ""));
  for (const ch of chapters) {
    for (const scene of ch.scenes) {
      const qid = `${ch.id}.${scene.id}`;
      if (scene.stage && scene.stage.scale !== "follow_pov") refs.push({ sceneId: qid, loc: scene.stage });
      for (const b of scene.body) {
        if (b.kind === "effect" && b.effect.kind === "stage" && b.effect.stage.scale !== "follow_pov") {
          refs.push({ sceneId: qid, loc: b.effect.stage });
        } else if (b.kind === "effect" && b.effect.kind === "charMove") {
          refs.push({ sceneId: qid, loc: b.effect.location });
        }
      }
    }
  }
  return refs;
}

export function auditStoryBundleDependencies(
  bundle: StoryBundle,
  ctx?: SectorDependencyContext
): DependencyAuditIssue[] {
  const issues: DependencyAuditIssue[] = validateStoryBundle(bundle).diagnostics.map(d => ({
    severity: d.severity,
    code: d.code,
    message: d.message,
    ...(d.sceneId ? { sceneId: `${d.chapterId}.${d.sceneId}` } : {})
  }));

  if (!ctx) return issues;
  const seen = new Set<string>();

  for (const { sceneId, loc } of collectLocationRefs(bundle)) {
    if (loc.scale === "sector" || loc.systemBurgId === undefined) continue;
    const key = `${loc.systemBurgId}|${loc.bodyId ?? ""}`;
    if (seen.has(key)) continue;
    seen.add(key);

    if (ctx.hasSector && !ctx.knownSystemBurgIds.has(loc.systemBurgId)) {
      issues.push({
        severity: "error",
        code: "MISSING_SECTOR_SYSTEM",
        message: `Referenced system:${loc.systemBurgId} does not exist on the sector chart`,
        ...(sceneId ? { sceneId } : {})
      });
      continue;
    }
    if (loc.bodyId && !ctx.hasSystemBody(loc.systemBurgId, loc.bodyId)) {
      issues.push({
        severity: "error",
        code: "MISSING_SYSTEM_BODY",
        message: `Referenced body '${loc.bodyId}' not found in system:${loc.systemBurgId}`,
        ...(sceneId ? { sceneId } : {})
      });
      continue;
    }
    if (!ctx.isWorldStable(loc.systemBurgId, loc.bodyId)) {
      issues.push({
        severity: "warning",
        code: "UNPINNED_WORLD_DEPENDENCY",
        message: `Body '${loc.bodyId ?? "default"}' in system:${loc.systemBurgId} has unpinned non-journaled edits`,
        ...(sceneId ? { sceneId } : {})
      });
    }
  }

  return issues;
}
