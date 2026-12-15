import { createScriptingRegistry, queryCapability, runPositionalCapability } from "@/bridge/scripting";
import { createStoryWorldHost, worldScopeKey } from "@/bridge/story-world-bridge";
import { Living } from "@/model/physical/living-generator";
import { livingStepIdFromPackage } from "@/model/physical/living-primitives/preset";
import { ScriptLibrary } from "@/model/scripting/script-library";
import { ScriptRunner } from "@/model/scripting/script-runner";
import { type StoryProposal, StoryRuntime, type StoryRuntimeHost } from "@/model/story/if-runtime";
import { exportScriptPackFile, importScriptPack } from "@/services/io/script-files";
import type { AstralShellController } from "@/shell/shell-state";
import type { CapabilityOp, ScriptKind, ScriptPackage, ScriptScalar } from "@/types/scripting";
import type { StoryDiagnostic, StoryScalar } from "@/types/story";
import { uploadFile } from "@/utils/file-utils";
import { escapeHtml } from "@/utils/string-utils";
import {
  createScriptTemplate,
  mergePackages,
  packageChapter,
  packageSource,
  parseInputValue,
  resealPackage,
  scriptDiagnostics,
  scriptModuleBundle,
  sourceLineOffset,
  withModuleSource
} from "./script-studio-helpers";
import { createShellScriptHost } from "./shell-host";

export type ScriptStudioTab = "write" | "setup" | "chain" | "outline" | "share";

export interface ScriptStudioOptions {
  onOpenStory?: () => void;
  onOpenChange?: (open: boolean) => void;
}

export interface ScriptStudioHandle {
  element: HTMLElement;
  open: () => void;
  close: () => void;
  toggle: () => void;
  select: (id: string) => void;
  isOpen: () => boolean;
  dispose: () => void;
}

interface RunOutcome {
  ok: boolean;
  outputs: Record<string, ScriptScalar>;
  labels: string[];
  ops: CapabilityOp[];
  proposals: StoryProposal[];
  error?: string;
}

type RunMode = "sandbox" | "commit" | "plan" | "resolve";

/** Outputs as the result panel prints them: anything structured, such as a query record, as JSON */
function printableOutputs(outputs: Record<string, unknown>): Record<string, ScriptScalar> {
  return Object.fromEntries(
    Object.entries(outputs).map(([key, value]) => [
      key,
      value !== null && typeof value === "object" ? JSON.stringify(value) : (value as ScriptScalar)
    ])
  );
}

export function mountScriptStudio(
  host: HTMLElement,
  shell: AstralShellController,
  studioOptions: ScriptStudioOptions = {}
): ScriptStudioHandle {
  const root = document.createElement("aside");
  root.className = "astral-panel astral-script-studio";
  root.setAttribute("aria-label", "Script Studio");
  root.hidden = true;
  host.appendChild(root);

  const library = new ScriptLibrary();
  const builtins = library.listBuiltins();
  let user: ScriptPackage[] = [];
  let activeId: string | null = null;
  let activeTab: ScriptStudioTab = "write";
  let filter = "";
  let openState = false;
  let inputValues: Record<string, string | boolean> = {};
  let lastRun: RunOutcome | null = null;
  let sourceDirty = false;
  let loading = true;

  const allPackages = (): ScriptPackage[] =>
    mergePackages(builtins, user, shell.getState().scriptWorkspace?.packages ?? []);

  const pinnedIds = (): Set<string> =>
    new Set((shell.getState().scriptWorkspace?.packages ?? []).map(pkg => pkg.meta.id));

  const activePackage = (): ScriptPackage | undefined => allPackages().find(pkg => pkg.meta.id === activeId);

  const isPinned = (id: string): boolean => pinnedIds().has(id);

  const setWorkspace = (packages: ScriptPackage[]): void => {
    shell.setScriptWorkspace(
      packages.length ? { schemaVersion: 1, packages, ...(activeId ? { activePackageId: activeId } : {}) } : null
    );
  };

  const updatePackage = (next: ScriptPackage): void => {
    const normalized = next.meta.kind === "story" ? next : resealPackage(next);
    const pkg = normalized.meta.builtin ? { ...normalized, meta: { ...normalized.meta, builtin: false } } : normalized;
    if (user.some(entry => entry.meta.id === pkg.meta.id)) {
      user = user.map(entry => (entry.meta.id === pkg.meta.id ? pkg : entry));
    } else if (next.meta.builtin) {
      user = [pkg, ...user];
    }
    if (isPinned(pkg.meta.id)) {
      setWorkspace(
        (shell.getState().scriptWorkspace?.packages ?? []).map(entry => (entry.meta.id === pkg.meta.id ? pkg : entry))
      );
    }
  };

  const selectPackage = (id: string): void => {
    activeId = id;
    activeTab = "write";
    inputValues = {};
    lastRun = null;
    sourceDirty = false;
    render();
  };

  const applyLivingPreset = (pkg: ScriptPackage): void => {
    const refs = (pkg.pipeline?.phases ?? []).flatMap(phase => phase.steps).concat(pkg.pipeline?.steps ?? []);
    const steps = refs.flatMap(ref => {
      const stepId = livingStepIdFromPackage(ref.scriptId);
      return stepId ? [{ id: stepId, label: stepId, enabled: ref.enabled }] : [];
    });
    if (!steps.length) return;
    Living.setPreset({ id: pkg.meta.id, title: pkg.meta.title, steps });
    lastRun = {
      ok: true,
      outputs: {},
      labels: [`Applied ${steps.length} Living World phases`],
      ops: [],
      proposals: []
    };
    render();
  };

  const refreshLibrary = async (): Promise<void> => {
    loading = true;
    render();
    const stored = await library.listUser();
    user = mergePackages([], stored, user);
    loading = false;
    if (!activeId) activeId = user[0]?.meta.id ?? builtins[0]?.meta.id ?? null;
    render();
  };

  const currentInputs = (pkg: ScriptPackage): Record<string, StoryScalar> => {
    const chapter = packageChapter(pkg);
    const decls = chapter.inputs ?? pkg.inputs ?? {};
    const values: Record<string, StoryScalar> = {};
    for (const [name, decl] of Object.entries(decls)) {
      const stored = inputValues[name];
      if (stored !== undefined) values[name] = parseInputValue(decl, stored);
      else if (decl.default !== undefined) values[name] = decl.default;
      else if (decl.type === "boolean") values[name] = false;
    }
    return values;
  };

  const packageScope = () => {
    const state = shell.getState();
    if (state.viewLevel === "sector") return { scale: "sector" as const };
    if (state.viewLevel === "system") {
      return { scale: "system" as const, ...(state.system?.systemSeed ? { systemKey: state.system.systemSeed } : {}) };
    }
    return {
      scale: state.mode === "globe3d" ? ("globe3d" as const) : ("world2d" as const),
      ...(state.system?.systemSeed ? { systemKey: state.system.systemSeed } : {}),
      ...(state.activeBodyId ? { bodyId: state.activeBodyId } : {})
    };
  };

  const diagnose = (pkg: ScriptPackage): StoryDiagnostic[] =>
    scriptDiagnostics(pkg, id => allPackages().some(entry => entry.meta.id === id));

  const runProgram = (pkg: ScriptPackage, mode: RunMode): RunOutcome => {
    const runner = new ScriptRunner(createScriptingRegistry(), id => allPackages().find(entry => entry.meta.id === id));
    const runOptions = { inputs: currentInputs(pkg), scope: packageScope(), host: createShellScriptHost(shell) };
    const result =
      mode === "commit" || mode === "resolve" ? runner.run(pkg, runOptions) : runner.preview(pkg, runOptions);
    return {
      ok: result.ok,
      outputs: printableOutputs(result.outputs),
      labels: [...result.labels],
      ops: [...result.ops],
      proposals: [],
      ...(result.error ? { error: result.error } : {})
    };
  };

  const runDsl = (pkg: ScriptPackage, mode: RunMode): RunOutcome => {
    const chapter = packageChapter(pkg);
    const scope = packageScope();
    const capabilityMode = mode === "commit" || mode === "resolve" ? "commit" : "sandbox";
    const bridgeHost = createShellScriptHost(shell);
    const ctx = { mode: capabilityMode, scope, host: bridgeHost } as const;
    const labels: string[] = [];
    const ops: CapabilityOp[] = [];
    const proposals: StoryProposal[] = [];
    let depth = 0;

    const executeChild = (
      scriptId: string,
      inputs: Record<string, StoryScalar>
    ): ReturnType<NonNullable<StoryRuntimeHost["runScript"]>> => {
      const child = allPackages().find(entry => entry.meta.id === scriptId);
      if (!child) return { ok: false, error: `Unknown script '${scriptId}'` };
      if (depth >= 8) return { ok: false, error: "Script call depth exceeded" };
      depth += 1;
      try {
        if (child.pipeline || child.modules.some(module => module.program)) {
          const result = new ScriptRunner(createScriptingRegistry(), id =>
            allPackages().find(entry => entry.meta.id === id)
          ).run(child, { inputs, scope, host: bridgeHost });
          return {
            ok: result.ok,
            outputs: Object.fromEntries(
              Object.entries(result.outputs).map(([key, value]) => [key, typeof value === "object" ? 0 : value])
            ),
            ...(result.error ? { error: result.error } : {})
          };
        }
        const runtime = new StoryRuntime(scriptModuleBundle(child, packageChapter(child)), createHost(executeChild));
        const result = runtime.runHandler("run", { inputs });
        return { ok: result.ok, outputs: result.outputs, ...(result.error ? { error: result.error } : {}) };
      } finally {
        depth -= 1;
      }
    };

    const createHost = (runScript: NonNullable<StoryRuntimeHost["runScript"]>): StoryRuntimeHost =>
      createStoryWorldHost({
        mapId: String(typeof options !== "undefined" && options?.map?.seed ? options.map.seed : "map"),
        getScopeKey: () =>
          worldScopeKey(
            scope.scale === "sector" ? undefined : "systemKey" in scope ? scope.systemKey : undefined,
            "bodyId" in scope ? scope.bodyId : undefined
          ),
        query: collection => queryCapability(collection, ctx),
        runCapability: (verb, args) => {
          const result = runPositionalCapability(verb, args, ctx);
          labels.push(result.label);
          ops.push(result.op);
          return result.value;
        },
        runScript,
        onPropose: proposal => {
          proposals.push(proposal);
          return mode === "plan";
        }
      });

    const runtime = new StoryRuntime(scriptModuleBundle(pkg, chapter), createHost(executeChild));
    const result = runtime.runHandler(mode === "plan" || mode === "resolve" ? "plan" : "run", {
      inputs: currentInputs(pkg)
    });
    return {
      ok: result.ok,
      outputs: printableOutputs(result.outputs),
      labels: [...labels, ...result.emitted.map(event => `emit ${event.event}`)],
      ops,
      proposals: result.proposals.length ? result.proposals : proposals,
      ...(result.error ? { error: result.error } : {})
    };
  };

  const runActive = (mode: RunMode): void => {
    const pkg = activePackage();
    if (!pkg) return;
    try {
      const outcome =
        pkg.pipeline || pkg.modules.some(module => module.program) ? runProgram(pkg, mode) : runDsl(pkg, mode);
      lastRun = outcome;
    } catch (error) {
      lastRun = {
        ok: false,
        outputs: {},
        labels: [],
        ops: [],
        proposals: [],
        error: error instanceof Error ? error.message : String(error)
      };
    }
    render();
  };

  const saveActive = async (): Promise<void> => {
    const pkg = activePackage();
    if (!pkg || pkg.meta.builtin) return;
    const saved = await library.save(resealPackage(pkg));
    user = [saved, ...user.filter(entry => entry.meta.id !== saved.meta.id)];
    updatePackage(saved);
    sourceDirty = false;
    render();
  };

  const pinActive = (): void => {
    const pkg = activePackage();
    if (!pkg) return;
    const current = shell.getState().scriptWorkspace?.packages ?? [];
    setWorkspace(
      current.some(entry => entry.meta.id === pkg.meta.id)
        ? current.filter(entry => entry.meta.id !== pkg.meta.id)
        : [...current, { ...pkg }]
    );
    render();
  };

  const cloneActive = async (): Promise<void> => {
    const pkg = activePackage();
    if (!pkg) return;
    const id = `${pkg.meta.id}-copy`;
    const source = packageSource(pkg).replace(/@script\s+id:"[^"]*"/, `@script id:"${id}"`);
    const draft = {
      ...withModuleSource(pkg, source),
      meta: { ...pkg.meta, id, title: `${pkg.meta.title} (copy)`, builtin: false }
    };
    const saved = await library.save(resealPackage(draft));
    user = [saved, ...user.filter(entry => entry.meta.id !== saved.meta.id)];
    activeId = saved.meta.id;
    render();
  };

  const newScript = async (kind: ScriptKind): Promise<void> => {
    const pkg = createScriptTemplate(kind, Date.now().toString(36));
    user = [pkg, ...user];
    activeId = pkg.meta.id;
    activeTab = "write";
    lastRun = null;
    await library.save(pkg);
    render();
  };

  const importFile = (input: HTMLInputElement): void => {
    uploadFile(input, async text => {
      try {
        await importScriptPack(text, library);
        await refreshLibrary();
      } catch (error) {
        lastRun = { ok: false, outputs: {}, labels: [], ops: [], proposals: [], error: String(error) };
        render();
      }
    });
  };

  const jumpToLine = (line: number): void => {
    const textarea = root.querySelector<HTMLTextAreaElement>("[data-script-source]");
    if (!textarea) return;
    const index = sourceLineOffset(textarea.value, line);
    textarea.focus();
    textarea.setSelectionRange(index, index);
  };

  const renderRail = (): string => {
    const query = filter.trim().toLowerCase();
    const groups: Array<{ title: string; items: readonly ScriptPackage[] }> = [
      { title: "Pinned to Map", items: shell.getState().scriptWorkspace?.packages ?? [] },
      { title: "User Library", items: user },
      { title: "Built-in", items: builtins }
    ];
    const item = (pkg: ScriptPackage): string => {
      const active = pkg.meta.id === activeId;
      const pinned = isPinned(pkg.meta.id);
      return /* html */ `<button type="button" class="astral-script-studio__item${active ? " astral-script-studio__item--active" : ""}" data-script-select="${escapeHtml(pkg.meta.id)}">
        <span class="astral-script-studio__item-name">${escapeHtml(pkg.meta.title)}</span>
        <span class="astral-caption">${escapeHtml(pkg.meta.kind)}${pkg.meta.builtin ? " · builtin" : ""}${pinned ? " · pinned" : ""}</span>
      </button>`;
    };
    const groupHtml = (group: { title: string; items: readonly ScriptPackage[] }): string => {
      const items = group.items.filter(
        pkg => !query || pkg.meta.title.toLowerCase().includes(query) || pkg.meta.id.toLowerCase().includes(query)
      );
      return items.length
        ? `<div class="astral-script-studio__group"><div class="astral-caption">${group.title}</div>${items.map(item).join("")}</div>`
        : "";
    };
    return /* html */ `
      <div class="astral-script-studio__rail-controls">
        <input type="text" class="astral-control" data-script-filter value="${escapeHtml(filter)}" placeholder="Filter scripts..."/>
        <div class="astral-row">
          <button type="button" class="astral-btn astral-btn--primary" data-script-new="action">+ Action</button>
          <button type="button" class="astral-btn" data-script-new="simulation">+ Simulation</button>
          <button type="button" class="astral-btn" data-script-new="pipeline">+ Chain</button>
        </div>
        <div class="astral-row">
          <button type="button" class="astral-btn astral-btn--ghost" data-script-import>Import</button>
          <input type="file" class="native" accept=".json,application/json" data-script-import-file hidden/>
        </div>
      </div>
      <div class="astral-script-studio__rail-list">
        ${loading ? `<div class="astral-caption">Loading library…</div>` : groups.map(groupHtml).join("") || `<div class="astral-caption">No scripts match.</div>`}
      </div>`;
  };

  const renderWrite = (pkg: ScriptPackage): string => {
    const chapter = packageChapter(pkg);
    const diagnostics = diagnose(pkg);
    const portability = pkg.meta.portable ? `<span class="astral-chip">portable</span>` : "";
    const decls = chapter.inputs ?? pkg.inputs ?? {};
    const inputsHtml = Object.entries(decls)
      .map(([name, decl]) => {
        const value = inputValues[name] ?? decl.default ?? (decl.type === "boolean" ? false : "");
        if (decl.type === "boolean") {
          return `<label class="astral-chip"><input type="checkbox" class="native" data-script-input="${escapeHtml(name)}"${value === true ? " checked" : ""}/> ${escapeHtml(decl.label ?? name)}</label>`;
        }
        return `<label class="astral-field"><span class="astral-field__label">${escapeHtml(decl.label ?? name)}</span><input type="${decl.type === "number" ? "number" : "text"}" class="astral-control" data-script-input="${escapeHtml(name)}" value="${escapeHtml(String(value))}"/></label>`;
      })
      .join("");
    const diagHtml = diagnostics.length
      ? diagnostics
          .map(
            diagnostic =>
              `<button type="button" class="astral-script-studio__diag${diagnostic.severity === "warning" ? " astral-script-studio__diag--warning" : ""}" data-script-jump-line="${diagnostic.line}">[${escapeHtml(diagnostic.code)}] ${escapeHtml(diagnostic.message)}</button>`
          )
          .join("")
      : `<div class="astral-caption">No validation issues</div>`;
    const outcome = lastRun
      ? `<div class="astral-script-studio__result" data-script-result>
          <div class="astral-caption">${lastRun.ok ? "Run complete" : "Run failed"}: ${escapeHtml(pkg.meta.title)}</div>
          ${lastRun.error ? `<div class="astral-script-studio__error">${escapeHtml(lastRun.error)}</div>` : ""}
          ${
            Object.entries(lastRun.outputs).length
              ? `<div class="astral-caption">Outputs: ${Object.entries(lastRun.outputs)
                  .map(([key, value]) => `${escapeHtml(key)}=${escapeHtml(String(value))}`)
                  .join(", ")}</div>`
              : ""
          }
          ${lastRun.labels.length ? `<div class="astral-caption">Effects: ${lastRun.labels.map(escapeHtml).join(" · ")}</div>` : ""}
          ${lastRun.proposals.length ? `<div class="astral-caption">Plan rows</div>${lastRun.proposals.map(row => `<div class="astral-script-studio__plan-row"><span>${escapeHtml(row.action)}</span><span class="astral-caption">${row.score !== undefined ? escapeHtml(String(row.score)) : ""} ${escapeHtml(row.reason ?? "")}</span></div>`).join("")}<button type="button" class="astral-btn astral-btn--primary" data-script-resolve-plan>Resolve Plan</button>` : ""}
        </div>`
      : "";
    return /* html */ `
      <div class="astral-script-studio__write">
        <div class="astral-script-studio__toolbar">
          <span class="astral-chip">${escapeHtml(pkg.meta.kind)}</span>
          ${portability}
          <button type="button" class="astral-btn" data-script-save${pkg.meta.builtin ? " disabled" : ""}>Save</button>
          <button type="button" class="astral-btn" data-script-pin>${isPinned(pkg.meta.id) ? "Unpin" : "Pin"}</button>
          <button type="button" class="astral-btn" data-script-clone>Clone</button>
          <button type="button" class="astral-btn" data-script-dry>Dry Run</button>
          <button type="button" class="astral-btn astral-btn--primary" data-script-run>Run</button>
          ${chapter.handlers?.some(handler => handler.kind === "plan") ? `<button type="button" class="astral-btn" data-script-plan>Plan</button>` : ""}
        </div>
        ${inputsHtml ? `<div class="astral-script-studio__inputs">${inputsHtml}</div>` : ""}
        <textarea class="astral-script-studio__source" data-script-source spellcheck="false"${pkg.meta.builtin ? " readonly" : ""}>${escapeHtml(packageSource(pkg))}</textarea>
        <div class="astral-script-studio__diagnostics">${diagHtml}</div>
        ${outcome}
      </div>`;
  };

  const renderSetup = (pkg: ScriptPackage): string => {
    const scopes = ["sector", "system", "world2d", "globe3d", "pointmap"];
    return /* html */ `
      <div class="astral-script-studio__scroll">
        <div class="astral-script-studio__card">
          <div class="astral-caption">Script Metadata</div>
          <label class="astral-field"><span class="astral-field__label">Title</span><input type="text" class="astral-control" data-script-meta="title" value="${escapeHtml(pkg.meta.title)}"/></label>
          <label class="astral-field"><span class="astral-field__label">Version</span><input type="text" class="astral-control" data-script-meta="version" value="${escapeHtml(pkg.meta.version)}"/></label>
          <label class="astral-field"><span class="astral-field__label">Description</span><input type="text" class="astral-control" data-script-meta="description" value="${escapeHtml(pkg.meta.description ?? "")}"/></label>
          <label class="astral-field"><span class="astral-field__label">Kind</span><select class="astral-control" data-script-meta="kind">${["action", "simulation", "pipeline", "story"].map(kind => `<option value="${kind}"${pkg.meta.kind === kind ? " selected" : ""}>${kind}</option>`).join("")}</select></label>
          <div class="astral-row">${scopes.map(scope => `<label class="astral-chip"><input type="checkbox" class="native" data-script-scope="${scope}"${pkg.meta.scopes.includes(scope as never) ? " checked" : ""}/> ${scope}</label>`).join("")}</div>
          <label class="astral-row"><input type="checkbox" class="native" data-script-portable${pkg.meta.portable ? " checked" : ""}/> Portable (warn on hardcoded ids)</label>
        </div>
        <div class="astral-script-studio__card">
          <div class="astral-caption">Declarations</div>
          <div class="astral-caption">Inputs, outputs and stores are declared in source with @input, @output and @store.</div>
          <div class="astral-row"><span class="astral-chip">Inputs: ${Object.keys(packageChapter(pkg).inputs ?? pkg.inputs ?? {}).length || 0}</span><span class="astral-chip">Outputs: ${Object.keys(packageChapter(pkg).outputs ?? pkg.outputs ?? {}).length || 0}</span><span class="astral-chip">Stores: ${Object.keys(packageChapter(pkg).stores ?? pkg.stores ?? {}).length || 0}</span></div>
        </div>
        ${pkg.meta.kind === "story" ? `<div class="astral-script-studio__card"><div class="astral-caption">Interactive Fiction</div><button type="button" class="astral-btn astral-btn--primary" data-script-open-story>Open Story Studio</button></div>` : ""}
      </div>`;
  };

  const renderChain = (pkg: ScriptPackage): string => {
    if (!pkg.pipeline)
      return `<div class="astral-script-studio__scroll"><p class="astral-modal__text">This script is not a chain. Create a Chain or switch the kind in Setup.</p></div>`;
    if (pkg.pipeline.mode === "phased") {
      return `<div class="astral-script-studio__scroll">${(pkg.pipeline.phases ?? [])
        .map(
          (phase, phaseIndex) => /* html */ `<div class="astral-script-studio__card">
            <div class="astral-caption">${escapeHtml(phase.label)} · ${phase.mode}</div>
            ${phase.steps
              .map(
                (step, stepIndex) => /* html */ `<label class="astral-script-studio__plan-row">
                  <span><input type="checkbox" class="native" data-chain-phase="${phaseIndex}" data-chain-step="${stepIndex}"${step.enabled ? " checked" : ""}/> ${escapeHtml(step.scriptId)}</span>
                  <span class="astral-caption">${step.enabled ? "enabled" : "disabled"}</span>
                </label>`
              )
              .join("")}
          </div>`
        )
        .join(
          ""
        )}${pkg.meta.id.startsWith("living/") ? `<button type="button" class="astral-btn astral-btn--primary" data-script-apply-living>Apply to Living World</button>` : ""}</div>`;
    }
    const steps = pkg.pipeline.steps ?? [];
    const options = allPackages().filter(entry => entry.meta.id !== pkg.meta.id);
    return /* html */ `
      <div class="astral-script-studio__scroll">
        <div class="astral-script-studio__card">
          <div class="astral-caption">Sequential Chain</div>
          ${
            steps
              .map(
                (step, index) => /* html */ `<div class="astral-script-studio__chain-row" data-chain-index="${index}">
                <label><input type="checkbox" class="native" data-chain-toggle${step.enabled ? " checked" : ""}/> ${escapeHtml(step.scriptId)}</label>
                <div class="astral-row">
                  <button type="button" class="astral-btn astral-btn--ghost" data-chain-up ${index === 0 ? "disabled" : ""}>↑</button>
                  <button type="button" class="astral-btn astral-btn--ghost" data-chain-down ${index === steps.length - 1 ? "disabled" : ""}>↓</button>
                  <button type="button" class="astral-btn astral-btn--ghost" data-chain-remove>✕</button>
                </div>
              </div>`
              )
              .join("") || `<div class="astral-caption">No steps yet.</div>`
          }
          <div class="astral-row">
            <select class="astral-control" data-chain-target>${options.map(entry => `<option value="${escapeHtml(entry.meta.id)}">${escapeHtml(entry.meta.title)}</option>`).join("")}</select>
            <button type="button" class="astral-btn astral-btn--primary" data-chain-add>+ Step</button>
          </div>
        </div>
      </div>`;
  };

  const renderOutline = (pkg: ScriptPackage): string => {
    const chapter = packageChapter(pkg);
    const rows = [
      ...(chapter.handlers ?? []).map(handler => ({
        label: `@${handler.kind}${handler.event ? ` ${handler.event}` : ""}${handler.phase ? ` · ${handler.phase}` : ""}`,
        line: handler.line
      })),
      ...chapter.scenes.map(scene => ({ label: `=== ${scene.id} ===`, line: scene.line }))
    ];
    return /* html */ `
      <div class="astral-script-studio__scroll">
        ${rows.map(row => `<button type="button" class="astral-script-studio__outline-row" data-script-jump-line="${row.line}"><span>${escapeHtml(row.label)}</span><span class="astral-caption">line ${row.line}</span></button>`).join("") || `<div class="astral-caption">No handlers or scenes yet.</div>`}
      </div>`;
  };

  const renderShare = (pkg: ScriptPackage): string => {
    const dependencies = pkg.pipeline?.steps?.length ?? 0;
    return /* html */ `
      <div class="astral-script-studio__scroll">
        <div class="astral-script-studio__card">
          <div class="astral-caption">Share</div>
          <div class="astral-row">
            <button type="button" class="astral-btn astral-btn--primary" data-script-export>Export .acscript.json</button>
            <button type="button" class="astral-btn" data-script-pin>${isPinned(pkg.meta.id) ? "Unpin" : "Pin to Map"}</button>
            <button type="button" class="astral-btn" data-script-import>Import</button>
          </div>
          ${pkg.meta.id.startsWith("living/") ? `<button type="button" class="astral-btn astral-btn--primary" data-script-apply-living>Apply to Living World</button>` : ""}
          <div class="astral-caption">Chain dependencies: ${dependencies}. Export bundles every resolvable non-builtin dependency.</div>
          <div class="astral-caption">Hash: ${escapeHtml(pkg.meta.contentHash)}</div>
        </div>
      </div>`;
  };

  const render = (): void => {
    if (!openState) {
      root.hidden = true;
      return;
    }
    root.hidden = false;
    const pkg = activePackage();
    if (!pkg) {
      root.innerHTML = /* html */ `<header class="astral-script-studio__head"><span class="astral-script-studio__title">Script Studio</span><div class="astral-row"><button type="button" class="astral-btn astral-btn--ghost" data-script-close>✕</button></div></header><div class="astral-script-studio__layout">${renderRail()}<section class="astral-script-studio__main"><p class="astral-modal__text">Create an action, simulation or chain to begin.</p></section></div>`;
      return;
    }
    const tabs = (["write", "setup", "chain", "outline", "share"] as ScriptStudioTab[])
      .map(
        tab =>
          `<button type="button" class="astral-btn astral-btn--ghost astral-tabs__tab${activeTab === tab ? " astral-tabs__tab--active" : ""}" data-script-tab="${tab}">${tab[0]!.toUpperCase()}${tab.slice(1)}</button>`
      )
      .join("");
    const body =
      activeTab === "write"
        ? renderWrite(pkg)
        : activeTab === "setup"
          ? renderSetup(pkg)
          : activeTab === "chain"
            ? renderChain(pkg)
            : activeTab === "outline"
              ? renderOutline(pkg)
              : renderShare(pkg);
    root.innerHTML = /* html */ `
      <header class="astral-script-studio__head">
        <span class="astral-script-studio__title">Script Studio · ${escapeHtml(pkg.meta.title)}${sourceDirty ? " •" : ""}</span>
        <div class="astral-row">
          <button type="button" class="astral-btn" data-script-open-story>Story Studio</button>
          <button type="button" class="astral-btn astral-btn--ghost" data-script-close>✕</button>
        </div>
      </header>
      <div class="astral-script-studio__layout">
        <aside class="astral-script-studio__rail">${renderRail()}</aside>
        <section class="astral-script-studio__main">
          <nav class="astral-tabs">${tabs}</nav>
          <div class="astral-script-studio__body">${body}</div>
        </section>
      </div>`;
  };

  const click = (event: Event): void => {
    const target = event.target as HTMLElement;
    const select = target.closest<HTMLElement>("[data-script-select]");
    if (select?.dataset.scriptSelect) {
      selectPackage(select.dataset.scriptSelect);
      return;
    }
    const tab = target.closest<HTMLElement>("[data-script-tab]");
    if (tab?.dataset.scriptTab) {
      activeTab = tab.dataset.scriptTab as ScriptStudioTab;
      render();
      return;
    }
    const newButton = target.closest<HTMLElement>("[data-script-new]");
    if (newButton?.dataset.scriptNew) {
      void newScript(newButton.dataset.scriptNew as ScriptKind);
      return;
    }
    if (target.closest("[data-script-close]")) {
      close();
      return;
    }
    if (target.closest("[data-script-open-story]")) {
      close();
      studioOptions.onOpenStory?.();
      return;
    }
    if (target.closest("[data-script-save]")) {
      void saveActive();
      return;
    }
    if (target.closest("[data-script-pin]")) {
      pinActive();
      return;
    }
    if (target.closest("[data-script-clone]")) {
      void cloneActive();
      return;
    }
    if (target.closest("[data-script-dry]")) {
      runActive("sandbox");
      return;
    }
    if (target.closest("[data-script-plan]")) {
      runActive("plan");
      return;
    }
    if (target.closest("[data-script-resolve-plan]")) {
      runActive("resolve");
      return;
    }
    if (target.closest("[data-script-run]")) {
      runActive("commit");
      return;
    }
    if (target.closest("[data-script-export]")) {
      const pkg = activePackage();
      if (pkg) exportScriptPackFile(pkg, id => allPackages().find(entry => entry.meta.id === id));
      return;
    }
    if (target.closest("[data-script-import]")) {
      root.querySelector<HTMLInputElement>("[data-script-import-file]")?.click();
      return;
    }
    if (target.closest("[data-script-apply-living]")) {
      const pkg = activePackage();
      if (pkg) applyLivingPreset(pkg);
      return;
    }
    const jump = target.closest<HTMLElement>("[data-script-jump-line]");
    if (jump?.dataset.scriptJumpLine) {
      jumpToLine(Number(jump.dataset.scriptJumpLine));
      return;
    }
    const chainRow = target.closest<HTMLElement>("[data-chain-index]");
    if (chainRow) {
      const pkg = activePackage();
      if (!pkg?.pipeline?.steps) return;
      const index = Number(chainRow.dataset.chainIndex);
      const steps = [...pkg.pipeline.steps];
      if (target.closest("[data-chain-remove]")) steps.splice(index, 1);
      else if (target.closest("[data-chain-up]") && index > 0)
        [steps[index - 1], steps[index]] = [steps[index]!, steps[index - 1]!];
      else if (target.closest("[data-chain-down]") && index < steps.length - 1)
        [steps[index], steps[index + 1]] = [steps[index + 1]!, steps[index]!];
      else if (target.closest("[data-chain-toggle]"))
        steps[index] = { ...steps[index]!, enabled: !steps[index]!.enabled };
      else return;
      updatePackage({ ...pkg, pipeline: { ...pkg.pipeline, steps } });
      render();
      return;
    }
    if (target.closest("[data-chain-add]")) {
      const pkg = activePackage();
      if (!pkg?.pipeline) return;
      const select = root.querySelector<HTMLSelectElement>("[data-chain-target]");
      if (!select?.value) return;
      const steps = [
        ...(pkg.pipeline.steps ?? []),
        { id: `step-${Date.now().toString(36)}`, scriptId: select.value, enabled: true }
      ];
      updatePackage({ ...pkg, pipeline: { ...pkg.pipeline, steps } });
      render();
    }
  };

  const input = (event: Event): void => {
    const target = event.target as HTMLElement;
    if (target instanceof HTMLTextAreaElement && target.dataset.scriptSource !== undefined) {
      const pkg = activePackage();
      if (!pkg || pkg.meta.builtin) return;
      updatePackage(withModuleSource(pkg, target.value));
      sourceDirty = true;
      const diagnosticsEl = root.querySelector<HTMLElement>(".astral-script-studio__diagnostics");
      if (diagnosticsEl) {
        const diagnostics = diagnose(activePackage()!);
        diagnosticsEl.innerHTML = diagnostics.length
          ? diagnostics
              .map(
                diagnostic =>
                  `<button type="button" class="astral-script-studio__diag${diagnostic.severity === "warning" ? " astral-script-studio__diag--warning" : ""}" data-script-jump-line="${diagnostic.line}">[${escapeHtml(diagnostic.code)}] ${escapeHtml(diagnostic.message)}</button>`
              )
              .join("")
          : `<div class="astral-caption">No validation issues</div>`;
      }
      return;
    }
    if (target instanceof HTMLInputElement && target.dataset.scriptInput) {
      inputValues[target.dataset.scriptInput] = target.type === "checkbox" ? target.checked : target.value;
      return;
    }
    if (target instanceof HTMLInputElement && target.dataset.scriptFilter !== undefined) {
      filter = target.value;
      const caret = target.selectionStart ?? filter.length;
      render();
      const next = root.querySelector<HTMLInputElement>("[data-script-filter]");
      next?.focus();
      next?.setSelectionRange(caret, caret);
      return;
    }
    if (target instanceof HTMLInputElement && target.dataset.scriptMeta) {
      const pkg = activePackage();
      if (!pkg) return;
      const key = target.dataset.scriptMeta as "title" | "version" | "description" | "kind";
      updatePackage({ ...pkg, meta: { ...pkg.meta, [key]: target.value } });
      sourceDirty = true;
    }
  };

  const change = (event: Event): void => {
    const target = event.target as HTMLElement;
    const pkg = activePackage();
    if (!pkg) return;
    if (target instanceof HTMLSelectElement && target.dataset.scriptMeta) {
      const key = target.dataset.scriptMeta as "title" | "version" | "description" | "kind";
      updatePackage({ ...pkg, meta: { ...pkg.meta, [key]: target.value } });
      sourceDirty = true;
      render();
      return;
    }
    if (target instanceof HTMLInputElement && target.dataset.scriptScope) {
      const scope = target.dataset.scriptScope as never;
      const scopes = target.checked ? [...pkg.meta.scopes, scope] : pkg.meta.scopes.filter(entry => entry !== scope);
      updatePackage({ ...pkg, meta: { ...pkg.meta, scopes } });
      sourceDirty = true;
      return;
    }
    if (target instanceof HTMLInputElement && target.dataset.scriptPortable !== undefined) {
      updatePackage({ ...pkg, meta: { ...pkg.meta, portable: target.checked } });
      sourceDirty = true;
      return;
    }
    if (target instanceof HTMLInputElement && target.dataset.chainPhase !== undefined) {
      const phaseIndex = Number(target.dataset.chainPhase);
      const stepIndex = Number(target.dataset.chainStep);
      if (!pkg.pipeline?.phases?.[phaseIndex]?.steps[stepIndex]) return;
      const phases = pkg.pipeline.phases.map((phase, index) =>
        index === phaseIndex
          ? {
              ...phase,
              steps: phase.steps.map((step, inner) =>
                inner === stepIndex ? { ...step, enabled: target.checked } : step
              )
            }
          : phase
      );
      updatePackage({ ...pkg, pipeline: { ...pkg.pipeline, phases } });
      render();
      return;
    }
    if (target instanceof HTMLInputElement && target.dataset.scriptImportFile !== undefined) {
      importFile(target);
    }
  };

  const open = (): void => {
    openState = true;
    if (!activeId) activeId = allPackages()[0]?.meta.id ?? null;
    render();
    studioOptions.onOpenChange?.(true);
  };
  const close = (): void => {
    openState = false;
    root.hidden = true;
    studioOptions.onOpenChange?.(false);
  };

  root.addEventListener("click", click);
  root.addEventListener("input", input);
  root.addEventListener("change", change);
  void refreshLibrary();

  return {
    element: root,
    open,
    close,
    toggle: () => (openState ? close() : open()),
    select: (id: string) => {
      openState = true;
      selectPackage(id);
    },
    isOpen: () => openState,
    dispose: () => {
      root.removeEventListener("click", click);
      root.removeEventListener("input", input);
      root.removeEventListener("change", change);
      root.remove();
    }
  };
}
