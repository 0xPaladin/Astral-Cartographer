import { parseChapter } from "@/model/story/if-parser";
import { computeStoryContentHash } from "@/model/story/if-schema";
import { validateStoryBundle } from "@/model/story/if-validator";
import { Layers } from "@/renderers/layers";
import { viewport } from "@/renderers/viewport/viewport";
import type { ShellState } from "@/shell/shell-state";
import { ACTIONS } from "@/types/character-actions";
import type { LocationRef, SceneAst, StoryBundle, StoryEntityRef } from "@/types/story";

export interface AutocompleteItem {
  label: string;
  detail: string;
  insertText: string;
}

export interface OutlineSceneCard {
  chapterId: string;
  sceneId: string;
  qualifiedId: string;
  title?: string;
  scale: string;
  triggers: number;
  outgoing: string[];
  incomingCount: number;
  errorCount: number;
  line: number;
}

export function createDefaultStoryBundle(seed = "Astral-1"): StoryBundle {
  const initialSource = `=== opening ===
@title "Opening Beat"
@stage sector zoom:2
Write your opening scene here. Use [[burg:1]] or @stage to connect the map.

* [Explore the map] -> @roam
* [Finish demo] -> @end "To Be Continued"
`;
  const bundle: StoryBundle = {
    schemaVersion: 1,
    meta: {
      id: `story-${seed.toLowerCase().replace(/[^a-z0-9_-]+/g, "-")}-${Date.now().toString(36)}`,
      title: `${seed} Chronicle`,
      author: "",
      version: "1.0.0",
      blurb: "",
      entryScene: "01_chapter.opening",
      coverStage: { scale: "sector", zoom: 2 },
      playOnly: false,
      compiledOnly: false,
      contentHash: "00000000"
    },
    clock: {
      unitSingular: "watch",
      unitPlural: "watches",
      startTick: 0,
      ticksPerCycle: 4,
      phases: ["Dawn", "Midday", "Dusk", "Night"],
      displayTemplate: "Day {cycle} · {phase}",
      travelCosts: { sectorJump: 0, systemBodyHop: 0, journeyPerHour: 0 }
    },
    declarations: {
      vars: {},
      clocks: {},
      cast: {
        playablePovIds: [],
        allowPlayerPovSwitch: false,
        perPovKnowledge: false
      },
      codex: {},
      spoilerPolicy: {
        hideRawEntityNotes: true,
        hiddenMarkers: []
      }
    },
    chapters: [
      {
        id: "01_chapter",
        title: "Chapter 1",
        source: initialSource,
        ast: parseChapter("01_chapter", initialSource)
      }
    ]
  };
  bundle.meta.contentHash = computeStoryContentHash(bundle);
  return bundle;
}

export function captureStageLocation(state: ShellState): LocationRef {
  const activeLayers = typeof Layers !== "undefined" ? Layers.state.active.slice(0, 8) : undefined;
  const zoom = Number((viewport.scale || 1).toFixed(2));
  const cx = viewport.width ? Math.round((viewport.width / 2 - viewport.x) / (viewport.scale || 1)) : undefined;
  const cy = viewport.height ? Math.round((viewport.height / 2 - viewport.y) / (viewport.scale || 1)) : undefined;

  if (state.viewLevel === "sector") {
    const target: LocationRef["scale"] extends "sector" ? never : never = undefined as never;
    void target;
    return {
      scale: "sector",
      ...(state.selectedSystemBurgId !== null
        ? { target: { kind: "burg" as const, id: state.selectedSystemBurgId } }
        : cx !== undefined && cy !== undefined
          ? { target: [cx, cy] as [number, number] }
          : {}),
      zoom,
      ...(activeLayers?.length ? { layers: activeLayers } : {})
    };
  }

  if (state.viewLevel === "system" && state.activeSystemBurgId !== null) {
    return {
      scale: "system",
      systemBurgId: state.activeSystemBurgId,
      ...(state.selectedBodyId ? { focusBodyId: state.selectedBodyId } : {})
    };
  }

  if (state.mode === "globe3d") {
    return {
      scale: "globe3d",
      ...(state.activeSystemBurgId !== null ? { systemBurgId: state.activeSystemBurgId } : {}),
      ...(state.activeBodyId ? { bodyId: state.activeBodyId } : {}),
      ...(state.inspectedPick && "latDeg" in state.inspectedPick
        ? {
            target: {
              lat: Number(state.inspectedPick.latDeg.toFixed(1)),
              lon: Number(state.inspectedPick.lonDeg.toFixed(1))
            }
          }
        : {})
    };
  }

  return {
    scale: "world2d",
    ...(state.activeSystemBurgId !== null ? { systemBurgId: state.activeSystemBurgId } : {}),
    ...(state.activeBodyId ? { bodyId: state.activeBodyId } : {}),
    ...(cx !== undefined && cy !== undefined ? { target: [cx, cy] as [number, number] } : {}),
    zoom,
    ...(activeLayers?.length ? { layers: activeLayers } : {})
  };
}

export function formatStageDirective(loc: LocationRef): string {
  const parts: string[] = ["@stage", loc.scale];
  if (loc.scale !== "sector" && loc.systemBurgId !== undefined) parts.push(`system:${loc.systemBurgId}`);
  if (loc.scale !== "sector" && loc.bodyId) parts.push(`body:${JSON.stringify(loc.bodyId)}`);
  if (loc.scale === "system" && loc.focusBodyId) parts.push(`focus:${JSON.stringify(loc.focusBodyId)}`);
  if (loc.scale === "pointmap") {
    parts.push(`marker:${loc.markerId}`);
    if (loc.nodeId !== undefined) parts.push(`node:${loc.nodeId}`);
  }
  if ((loc.scale === "sector" || loc.scale === "world2d" || loc.scale === "globe3d") && loc.target) {
    if ("kind" in loc.target) parts.push(`target:${loc.target.kind}:${loc.target.id}`);
    else if (Array.isArray(loc.target)) parts.push(`target:[${loc.target[0]},${loc.target[1]}]`);
    else if ("cell" in loc.target) parts.push(`target:cell:${loc.target.cell}`);
    else parts.push(`lat:${loc.target.lat} lon:${loc.target.lon}`);
  }
  if ("zoom" in loc && loc.zoom !== undefined) parts.push(`zoom:${loc.zoom}`);
  if ("layers" in loc && loc.layers?.length) parts.push(`layers:[${loc.layers.join(",")}]`);
  return parts.join(" ");
}

export function formatPickedEntitySnippet(ref: StoryEntityRef, asTrigger = false): string {
  return asTrigger ? `@trigger click ${ref.kind}:${ref.id}` : `[[${ref.kind}:${ref.id}]]`;
}

export function sceneAtCursor(source: string, cursorOffset: number): SceneAst | null {
  const lineNum = source.slice(0, Math.max(0, cursorOffset)).split(/\r?\n/).length;
  const ast = parseChapter("_cursor", source);
  let match: SceneAst | null = null;
  for (const scene of ast.scenes) {
    if (scene.line <= lineNum) match = scene;
    else break;
  }
  return match ?? ast.scenes[0] ?? null;
}

const DIRECTIVES: AutocompleteItem[] = [
  { label: "@title", detail: "Scene display title", insertText: '@title "Scene Title"' },
  { label: "@pov", detail: "Switch active POV character", insertText: "@pov char:" },
  { label: "@stage", detail: "Set camera scale and layers", insertText: "@stage " },
  { label: "@trigger click", detail: "Trigger on map entity click", insertText: "@trigger click " },
  { label: "@trigger tick", detail: "Trigger on story clock tick", insertText: "@trigger tick >= " },
  { label: "@trigger clock", detail: "Trigger on progress clock", insertText: "@trigger clock " },
  { label: "@speaker", detail: "Open speaker dialogue card", insertText: "@speaker char:" },
  { label: "@narrator", detail: "Return to narrator prose", insertText: "@narrator" },
  { label: "@check", detail: "HeroSheet action check choice", insertText: "* @check infiltrate dc:6 [Attempt]" },
  { label: "@once", detail: "Allow triggers to fire once", insertText: "@once" },
  { label: "@priority", detail: "Trigger tie-breaker priority", insertText: "@priority 10" },
  { label: "@roam", detail: "Exit to map exploration", insertText: "-> @roam" }
];

export function buildAutocompleteCandidates(token: string, bundle: StoryBundle): AutocompleteItem[] {
  const q = token.toLowerCase();
  if (q.startsWith("@")) {
    return DIRECTIVES.filter(d => d.label.toLowerCase().startsWith(q)).slice(0, 10);
  }
  if (q.startsWith("var.")) {
    const sub = q.slice(4);
    return Object.keys(bundle.declarations.vars)
      .filter(k => k.toLowerCase().includes(sub))
      .slice(0, 10)
      .map(k => ({ label: `var.${k}`, detail: bundle.declarations.vars[k]!.type, insertText: `var.${k}` }));
  }
  if (q.startsWith("clock.")) {
    const sub = q.slice(6);
    const items: AutocompleteItem[] = [
      { label: "clock.phase", detail: "Current clock phase", insertText: "clock.phase" },
      { label: "clock.cycle", detail: "Current cycle number", insertText: "clock.cycle" },
      ...Object.entries(bundle.declarations.clocks).map(([k, decl]) => ({
        label: `clock.${k}`,
        detail: `${decl.label} (0..${decl.max})`,
        insertText: `clock.${k}`
      }))
    ];
    return items.filter(i => i.label.toLowerCase().includes(sub)).slice(0, 10);
  }
  if (q.startsWith("pov.actions.")) {
    const sub = q.slice(12);
    return ACTIONS.filter(a => a.includes(sub))
      .slice(0, 12)
      .map(a => ({ label: `pov.actions.${a}`, detail: "Hero action die", insertText: `pov.actions.${a}` }));
  }
  if (q.startsWith("[[") && typeof pack !== "undefined" && pack) {
    const sub = q.slice(2);
    const items: AutocompleteItem[] = [];
    for (const b of pack.burgs ?? []) {
      if (b && !b.removed && b.name) {
        items.push({ label: `[[burg:${b.i}]]`, detail: b.name, insertText: `[[burg:${b.i}]]` });
      }
    }
    for (const f of pack.history?.figures ?? []) {
      if (f && !f.removed && f.name) {
        items.push({ label: `[[char:${f.i}]]`, detail: f.name, insertText: `[[char:${f.i}]]` });
      }
    }
    for (const m of pack.markers ?? []) {
      if (m) items.push({ label: `[[marker:${m.i}]]`, detail: m.name ?? m.type, insertText: `[[marker:${m.i}]]` });
    }
    for (const st of pack.states ?? []) {
      if (st && st.i > 0 && !st.removed && st.name) {
        items.push({ label: `[[state:${st.i}]]`, detail: st.name, insertText: `[[state:${st.i}]]` });
      }
    }
    for (const fac of pack.factions ?? []) {
      if (fac && fac.i > 0 && !fac.removed && fac.name) {
        items.push({ label: `[[faction:${fac.i}]]`, detail: fac.name, insertText: `[[faction:${fac.i}]]` });
      }
    }
    return items.filter(i => i.label.toLowerCase().includes(sub) || i.detail.toLowerCase().includes(sub)).slice(0, 12);
  }
  return [];
}

export function summarizeSceneOutline(bundle: StoryBundle): OutlineSceneCard[] {
  const validated = validateStoryBundle(bundle);
  const incoming = new Map<string, number>();
  const errorsByScene = new Map<string, number>();

  for (const d of validated.diagnostics) {
    if (d.severity === "error" && d.sceneId) {
      const k = `${d.chapterId}.${d.sceneId}`;
      errorsByScene.set(k, (errorsByScene.get(k) ?? 0) + 1);
    }
  }

  const cards: OutlineSceneCard[] = [];
  for (const ch of validated.chapters) {
    for (const scene of ch.scenes) {
      const qid = `${ch.id}.${scene.id}`;
      const outgoing: string[] = [];
      for (const choice of scene.choices) {
        if (choice.target?.kind === "scene") {
          const targetKey = `${choice.target.chapterId ?? ch.id}.${choice.target.sceneId}`;
          outgoing.push(targetKey);
          incoming.set(targetKey, (incoming.get(targetKey) ?? 0) + 1);
        }
        if (choice.outcomes) {
          for (const br of Object.values(choice.outcomes)) {
            if (br?.target.kind === "scene") {
              const targetKey = `${br.target.chapterId ?? ch.id}.${br.target.sceneId}`;
              outgoing.push(targetKey);
              incoming.set(targetKey, (incoming.get(targetKey) ?? 0) + 1);
            }
          }
        }
      }
      for (const b of scene.body) {
        if (b.kind === "jump" && b.target.kind === "scene") {
          const targetKey = `${b.target.chapterId ?? ch.id}.${b.target.sceneId}`;
          outgoing.push(targetKey);
          incoming.set(targetKey, (incoming.get(targetKey) ?? 0) + 1);
        }
      }
      cards.push({
        chapterId: ch.id,
        sceneId: scene.id,
        qualifiedId: qid,
        ...(scene.title ? { title: scene.title } : {}),
        scale: scene.stage?.scale ?? "inherit",
        triggers: scene.triggers.length,
        outgoing,
        incomingCount: 0,
        errorCount: errorsByScene.get(qid) ?? 0,
        line: scene.line
      });
    }
  }

  for (const card of cards) card.incomingCount = incoming.get(card.qualifiedId) ?? 0;
  return cards;
}
