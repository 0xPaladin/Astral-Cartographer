import { createPackWorldLookup } from "@/bridge/story-world-bridge";
import { Controllers } from "@/controllers";
import { parseChapter } from "@/model/story/if-parser";
import { computeStoryContentHash } from "@/model/story/if-schema";
import { validateStoryBundle } from "@/model/story/if-validator";
import type { AstralShellController } from "@/shell/shell-state";
import type { StoryBundle, StoryDiagnostic, StoryVarDecl } from "@/types/story";
import { setStoryClickInterceptor } from "@/ui/map/story-navigation";
import { escapeHtml } from "@/utils/string-utils";
import { applyStageLocation } from "./play-choreography";
import type { StoryPlayController } from "./play-session";
import {
  type AutocompleteItem,
  buildAutocompleteCandidates,
  captureStageLocation,
  createDefaultStoryBundle,
  formatPickedEntitySnippet,
  formatStageDirective,
  sceneAtCursor,
  summarizeSceneOutline
} from "./studio-helpers";

export type StudioTabId = "write" | "setup" | "outline" | "publish";

export interface StoryStudioHandle {
  element: HTMLElement;
  open: () => void;
  close: () => void;
  toggle: () => void;
  isOpen: () => boolean;
  dispose: () => void;
}

function tokenBeforeCursor(text: string, pos: number): string {
  const before = text.slice(0, pos);
  const match = before.match(/(?:^|\s)([@[a-zA-Z0-9_.:|-]+)$/);
  return match ? match[1]! : "";
}

function lineStartOffset(text: string, targetLine: number): number {
  const lines = text.split(/\r?\n/);
  let offset = 0;
  for (let i = 0; i < Math.min(targetLine - 1, lines.length); i++) {
    offset += lines[i]!.length + 1;
  }
  return offset;
}

export function mountStoryStudio(
  host: HTMLElement,
  shell: AstralShellController,
  play: StoryPlayController,
  onOpenChange?: (open: boolean) => void,
  onOpenScripts?: () => void
): StoryStudioHandle {
  const root = document.createElement("aside");
  root.className = "astral-panel astral-story-studio";
  root.setAttribute("aria-label", "Story Studio");
  root.hidden = true;
  host.appendChild(root);

  let openState = false;
  let activeTab: StudioTabId = "write";
  let activeChapterId = "";
  let pickingMode = false;
  let pickAsTrigger = false;
  let outlineFilter = "";
  let acItems: AutocompleteItem[] = [];
  let acToken = "";
  let cursorPos = 0;

  const ensureDraft = (): StoryBundle => {
    const existing = shell.getState().storyBundle;
    if (existing) {
      if (!activeChapterId || !existing.chapters.some(c => c.id === activeChapterId)) {
        activeChapterId = existing.chapters[0]?.id ?? "";
      }
      return existing;
    }
    const fresh = createDefaultStoryBundle(shell.getState().sectorSeed || shell.getState().spec.seed);
    activeChapterId = fresh.chapters[0]!.id;
    shell.setStoryBundle(fresh, "off");
    return fresh;
  };

  const commitBundle = (next: StoryBundle) => {
    const withAsts: StoryBundle = {
      ...next,
      chapters: next.chapters.map(ch => (ch.source !== undefined ? { ...ch, ast: parseChapter(ch.id, ch.source) } : ch))
    };
    withAsts.meta = { ...withAsts.meta, contentHash: computeStoryContentHash(withAsts) };
    shell.setStoryBundle(withAsts, "off");
  };

  const stopPicking = () => {
    if (!pickingMode) return;
    pickingMode = false;
    setStoryClickInterceptor(null);
  };

  const insertAtCursor = (snippet: string, replaceToken = "") => {
    const draft = ensureDraft();
    const ch = draft.chapters.find(c => c.id === activeChapterId) ?? draft.chapters[0];
    if (!ch) return;
    const src = ch.source ?? "";
    const ta = root.querySelector<HTMLTextAreaElement>("[data-studio-source]");
    const end = ta ? ta.selectionStart : cursorPos;
    const start = replaceToken ? Math.max(0, end - replaceToken.length) : end;
    const updated = `${src.slice(0, start)}${snippet}${src.slice(end)}`;
    cursorPos = start + snippet.length;
    acItems = [];
    acToken = "";

    commitBundle({
      ...draft,
      chapters: draft.chapters.map(c => (c.id === ch.id ? { ...c, source: updated } : c))
    });

    const refreshedTa = root.querySelector<HTMLTextAreaElement>("[data-studio-source]");
    if (refreshedTa) {
      refreshedTa.focus();
      refreshedTa.setSelectionRange(cursorPos, cursorPos);
    }
  };

  const renderWriteTab = (draft: StoryBundle, diagnostics: StoryDiagnostic[]): string => {
    const activeChapter = draft.chapters.find(c => c.id === activeChapterId) ?? draft.chapters[0];
    const source = activeChapter?.source ?? "";
    const parsed = activeChapter ? (activeChapter.ast ?? parseChapter(activeChapter.id, source)) : null;

    const chaptersHtml = draft.chapters
      .map(ch => {
        const chErrors = diagnostics.filter(d => d.chapterId === ch.id && d.severity === "error").length;
        const isActive = ch.id === activeChapter?.id;
        const scenesHtml = isActive
          ? (parsed?.scenes ?? [])
              .map(
                sc =>
                  `<button type="button" class="astral-story-studio__scene-link" data-jump-line="${sc.line}">=== ${escapeHtml(sc.id)} ===</button>`
              )
              .join("")
          : "";
        return /* html */ `
          <div>
            <button type="button" class="astral-story-studio__chapter${isActive ? " astral-story-studio__chapter--active" : ""}" data-select-chapter="${escapeHtml(ch.id)}">
              <span>${escapeHtml(ch.id)}</span>
              ${chErrors ? `<span class="astral-caption">${chErrors}!</span>` : ""}
            </button>
            ${scenesHtml}
          </div>`;
      })
      .join("");

    const acHtml = acItems.length
      ? `<div class="astral-story-studio__autocomplete" data-role="studio-ac">${acItems
          .map(
            (item, idx) =>
              `<button type="button" class="astral-story-studio__ac-item" data-ac-idx="${idx}"><span>${escapeHtml(item.label)}</span><span class="astral-caption">${escapeHtml(item.detail)}</span></button>`
          )
          .join("")}</div>`
      : "";

    const diagHtml = diagnostics.length
      ? diagnostics
          .map(
            d =>
              `<button type="button" class="astral-story-studio__diag-row${d.severity === "warning" ? " astral-story-studio__diag-row--warning" : ""}" data-diag-chapter="${escapeHtml(d.chapterId)}" data-jump-line="${d.line}">[${escapeHtml(d.code)}] ${escapeHtml(d.chapterId)}:${d.line} — ${escapeHtml(d.message)}</button>`
          )
          .join("")
      : `<div class="astral-caption">No validation issues</div>`;

    return /* html */ `
      <div class="astral-story-studio__write">
        <div class="astral-story-studio__rail">
          <button type="button" class="astral-btn astral-btn--primary" data-add-chapter>+ Chapter</button>
          ${draft.chapters.length > 1 && activeChapter ? `<button type="button" class="astral-btn" data-delete-chapter="${escapeHtml(activeChapter.id)}">Delete Chapter</button>` : ""}
          ${chaptersHtml}
        </div>
        <div class="astral-story-studio__editor-col">
          <div class="astral-story-studio__toolbar">
            <button type="button" class="astral-btn astral-chip" data-studio-capture-stage>Capture Stage</button>
            <button type="button" class="astral-btn astral-chip${pickingMode ? " astral-chip--active" : ""}" data-studio-pick-entity>${pickingMode ? "Cancel Pick" : "Pick on Map"}</button>
            <label class="astral-row"><input type="checkbox" class="native" data-pick-trigger-toggle${pickAsTrigger ? " checked" : ""}/> <span class="astral-caption">as @trigger</span></label>
            <button type="button" class="astral-btn astral-chip" data-studio-preview-stage>Preview Stage</button>
            <button type="button" class="astral-btn astral-btn--primary" data-studio-play-here>Play from Here</button>
          </div>
          <textarea class="astral-story-studio__textarea" data-studio-source spellcheck="false">${escapeHtml(source)}</textarea>
          ${acHtml}
          <div class="astral-story-studio__diagnostics" data-role="studio-diagnostics">${diagHtml}</div>
        </div>
      </div>`;
  };

  const renderSetupTab = (draft: StoryBundle): string => {
    const figures = typeof pack !== "undefined" ? (pack.history?.figures ?? []).filter(f => f && !f.removed) : [];
    const povChecks = figures.length
      ? figures
          .slice(0, 20)
          .map(f => {
            const checked = draft.declarations.cast.playablePovIds.includes(f.i) ? " checked" : "";
            return `<label class="astral-chip"><input type="checkbox" class="native" data-pov-toggle="${f.i}"${checked}/> ${escapeHtml(f.name)}</label>`;
          })
          .join("")
      : `<span class="astral-caption">No characters in pack.history.figures yet.</span>`;

    const varsHtml = Object.entries(draft.declarations.vars)
      .map(
        ([k, v]) =>
          `<div class="astral-story-slot-row"><span><strong>var.${escapeHtml(k)}</strong> (${v.type}) = ${escapeHtml(String(v.initial))}</span><button type="button" class="astral-btn astral-btn--ghost" data-del-var="${escapeHtml(k)}">✕</button></div>`
      )
      .join("");

    const clocksHtml = Object.entries(draft.declarations.clocks)
      .map(
        ([k, c]) =>
          `<div class="astral-story-slot-row"><span><strong>clock.${escapeHtml(k)}</strong> "${escapeHtml(c.label)}" (0..${c.max})</span><button type="button" class="astral-btn astral-btn--ghost" data-del-clock="${escapeHtml(k)}">✕</button></div>`
      )
      .join("");

    return /* html */ `
      <div class="astral-story-studio__scroll">
        <div class="astral-story-studio__card">
          <div class="astral-caption">Story Manifest</div>
          <label class="astral-field"><span class="astral-field__label">Title</span><input type="text" class="astral-control" data-meta="title" value="${escapeHtml(draft.meta.title)}"/></label>
          <label class="astral-field"><span class="astral-field__label">Author</span><input type="text" class="astral-control" data-meta="author" value="${escapeHtml(draft.meta.author ?? "")}"/></label>
          <label class="astral-field"><span class="astral-field__label">Entry Scene</span><input type="text" class="astral-control" data-meta="entryScene" value="${escapeHtml(draft.meta.entryScene)}"/></label>
          <label class="astral-field"><span class="astral-field__label">Blurb</span><input type="text" class="astral-control" data-meta="blurb" value="${escapeHtml(draft.meta.blurb ?? "")}"/></label>
          <div class="astral-row">
            <button type="button" class="astral-btn" data-capture-cover-stage>Capture Cover Stage</button>
            <label><input type="checkbox" class="native" data-meta-bool="playOnly"${draft.meta.playOnly ? " checked" : ""}/> Play Mode Only Lock</label>
            <label><input type="checkbox" class="native" data-meta-bool="compiledOnly"${draft.meta.compiledOnly ? " checked" : ""}/> Strip Source on Publish</label>
          </div>
        </div>

        <div class="astral-story-studio__card">
          <div class="astral-caption">Story Clock</div>
          <div class="astral-row">
            <label class="astral-field"><span class="astral-field__label">Unit</span><input type="text" class="astral-control" data-clock-cfg="unitSingular" value="${escapeHtml(draft.clock.unitSingular)}"/></label>
            <label class="astral-field"><span class="astral-field__label">Plural</span><input type="text" class="astral-control" data-clock-cfg="unitPlural" value="${escapeHtml(draft.clock.unitPlural)}"/></label>
            <label class="astral-field"><span class="astral-field__label">Ticks/Cycle</span><input type="number" class="astral-control" data-clock-num="ticksPerCycle" value="${draft.clock.ticksPerCycle ?? 4}"/></label>
          </div>
          <label class="astral-field"><span class="astral-field__label">Phases (comma-separated)</span><input type="text" class="astral-control" data-clock-phases value="${escapeHtml((draft.clock.phases ?? []).join(", "))}"/></label>
        </div>

        <div class="astral-story-studio__card">
          <div class="astral-row">
            <span class="astral-caption">Playable POV Cast</span>
            <button type="button" class="astral-btn astral-chip" data-open-chars-editor>Characters Editor</button>
          </div>
          <div class="astral-row">${povChecks}</div>
          <div class="astral-row">
            <label><input type="checkbox" class="native" data-cast-bool="allowPlayerPovSwitch"${draft.declarations.cast.allowPlayerPovSwitch ? " checked" : ""}/> Allow POV Switcher Strip</label>
            <label><input type="checkbox" class="native" data-cast-bool="perPovKnowledge"${draft.declarations.cast.perPovKnowledge ? " checked" : ""}/> Per-POV Knowledge Fog</label>
          </div>
        </div>

        <div class="astral-story-studio__card">
          <div class="astral-caption">Variables &amp; Named Clocks</div>
          <div class="astral-row">
            <input type="text" class="astral-control" data-new-var-name placeholder="var name"/>
            <select class="astral-control" data-new-var-type><option value="boolean">boolean</option><option value="number">number</option><option value="string">string</option></select>
            <button type="button" class="astral-btn" data-add-var>+ Var</button>
          </div>
          ${varsHtml}
          <div class="astral-row">
            <input type="text" class="astral-control" data-new-clock-id placeholder="clock id"/>
            <input type="number" class="astral-control" data-new-clock-max value="6" min="1"/>
            <button type="button" class="astral-btn" data-add-clock>+ Clock</button>
          </div>
          ${clocksHtml}
        </div>
      </div>`;
  };

  const renderOutlineTab = (draft: StoryBundle): string => {
    const q = outlineFilter.trim().toLowerCase();
    const cards = summarizeSceneOutline(draft).filter(
      c => !q || c.qualifiedId.toLowerCase().includes(q) || (c.title ?? "").toLowerCase().includes(q)
    );
    const listHtml = cards
      .map(
        card => /* html */ `
        <div class="astral-story-studio__card">
          <div class="astral-story-modal-head">
            <strong>${escapeHtml(card.title ?? card.qualifiedId)}</strong>
            <span class="astral-caption">${escapeHtml(card.scale)} · in:${card.incomingCount} out:${card.outgoing.length} trig:${card.triggers}${card.errorCount ? ` · ${card.errorCount} err` : ""}</span>
          </div>
          <div class="astral-row">
            <button type="button" class="astral-btn" data-outline-edit="${escapeHtml(card.chapterId)}" data-jump-line="${card.line}">Edit</button>
            <button type="button" class="astral-btn astral-btn--primary" data-outline-play="${escapeHtml(card.qualifiedId)}">Play from Here</button>
          </div>
        </div>`
      )
      .join("");

    return /* html */ `
      <div class="astral-story-studio__scroll">
        <input type="text" class="astral-control" data-outline-filter value="${escapeHtml(outlineFilter)}" placeholder="Filter scenes..."/>
        ${listHtml || `<p class="astral-modal__text">No matching scenes.</p>`}
      </div>`;
  };

  const renderPublishTab = (draft: StoryBundle): string => {
    const issues = shell.auditStoryBundle(draft);
    const errors = issues.filter(i => i.severity === "error");
    const warnings = issues.filter(i => i.severity === "warning");
    const issuesHtml = issues.length
      ? issues
          .map(
            i =>
              `<div class="astral-story-slot-row"><span>[${escapeHtml(i.code)}] ${escapeHtml(i.message)}</span><span class="astral-caption">${escapeHtml(i.severity)}</span></div>`
          )
          .join("")
      : `<div class="astral-caption">Audit clean: zero errors or unpinned world warnings.</div>`;

    return /* html */ `
      <div class="astral-story-studio__scroll">
        <div class="astral-story-studio__card">
          <div class="astral-caption">Export Dependency &amp; Link Audit</div>
          <div class="astral-row">
            <span class="astral-chip">Chapters: ${draft.chapters.length}</span>
            <span class="astral-chip">Errors: ${errors.length}</span>
            <span class="astral-chip">Warnings: ${warnings.length}</span>
          </div>
          ${issuesHtml}
        </div>
        <div class="astral-story-studio__card">
          <div class="astral-caption">Export Cartridge</div>
          <div class="astral-row">
            <button type="button" class="astral-btn" data-export-draft>Save Editable Draft</button>
            <button type="button" class="astral-btn astral-btn--primary" data-export-play-cartridge>Export Play Cartridge (playOnly)</button>
          </div>
        </div>
      </div>`;
  };

  const render = () => {
    if (!openState) {
      root.hidden = true;
      return;
    }
    root.hidden = false;
    const draft = ensureDraft();
    const validation = validateStoryBundle(draft, createPackWorldLookup());

    const tabsHtml = (["write", "setup", "outline", "publish"] as StudioTabId[])
      .map(
        t =>
          `<button type="button" class="astral-btn astral-btn--ghost astral-tabs__tab${activeTab === t ? " astral-tabs__tab--active" : ""}" data-studio-tab="${t}">${t[0]!.toUpperCase()}${t.slice(1)}</button>`
      )
      .join("");

    const bodyHtml =
      activeTab === "write"
        ? renderWriteTab(draft, validation.diagnostics)
        : activeTab === "setup"
          ? renderSetupTab(draft)
          : activeTab === "outline"
            ? renderOutlineTab(draft)
            : renderPublishTab(draft);

    root.innerHTML = /* html */ `
      <header class="astral-story-studio__head">
        <span class="astral-story-studio__title">Story Studio · ${escapeHtml(draft.meta.title)}</span>
        <div class="astral-row">
          <button type="button" class="astral-btn" data-open-script-studio>Scripts</button>
          <button type="button" class="astral-btn astral-btn--primary" data-studio-play-all>Play</button>
          <button type="button" class="astral-btn astral-btn--ghost" data-studio-close>✕</button>
        </div>
      </header>
      <nav class="astral-tabs">${tabsHtml}</nav>
      <div class="astral-story-studio__body">${bodyHtml}</div>
    `;
  };

  const onInput = (event: Event) => {
    const target = event.target as HTMLElement;
    const draft = ensureDraft();

    if (target instanceof HTMLTextAreaElement && target.dataset.studioSource !== undefined) {
      cursorPos = target.selectionStart;
      acToken = tokenBeforeCursor(target.value, cursorPos);
      acItems = acToken ? buildAutocompleteCandidates(acToken, draft) : [];
      const activeId = activeChapterId || draft.chapters[0]?.id;
      commitBundle({
        ...draft,
        chapters: draft.chapters.map(c => (c.id === activeId ? { ...c, source: target.value } : c))
      });
      const diagEl = root.querySelector<HTMLElement>('[data-role="studio-diagnostics"]');
      const nextDraft = shell.getState().storyBundle ?? draft;
      const diagnostics = validateStoryBundle(nextDraft, createPackWorldLookup()).diagnostics;
      if (diagEl) {
        diagEl.innerHTML = diagnostics.length
          ? diagnostics
              .map(
                d =>
                  `<button type="button" class="astral-story-studio__diag-row${d.severity === "warning" ? " astral-story-studio__diag-row--warning" : ""}" data-diag-chapter="${escapeHtml(d.chapterId)}" data-jump-line="${d.line}">[${escapeHtml(d.code)}] ${escapeHtml(d.chapterId)}:${d.line} — ${escapeHtml(d.message)}</button>`
              )
              .join("")
          : `<div class="astral-caption">No validation issues</div>`;
      }
      // Update autocomplete dropdown in-place without disturbing textarea focus/caret
      const col = target.parentElement;
      const existingAc = col?.querySelector('[data-role="studio-ac"]');
      if (acItems.length && col) {
        const html = acItems
          .map(
            (item, idx) =>
              `<button type="button" class="astral-story-studio__ac-item" data-ac-idx="${idx}"><span>${escapeHtml(item.label)}</span><span class="astral-caption">${escapeHtml(item.detail)}</span></button>`
          )
          .join("");
        if (existingAc) existingAc.innerHTML = html;
        else {
          const box = document.createElement("div");
          box.className = "astral-story-studio__autocomplete";
          box.dataset.role = "studio-ac";
          box.innerHTML = html;
          target.after(box);
        }
      } else {
        existingAc?.remove();
      }
      return;
    }

    if (target instanceof HTMLInputElement && target.dataset.outlineFilter !== undefined) {
      outlineFilter = target.value;
      render();
    }
  };

  const onChange = (event: Event) => {
    const target = event.target as HTMLElement;
    const draft = ensureDraft();

    if (target instanceof HTMLInputElement && target.dataset.pickTriggerToggle !== undefined) {
      pickAsTrigger = target.checked;
      return;
    }
    if (target instanceof HTMLInputElement && target.dataset.meta) {
      const k = target.dataset.meta as "title" | "author" | "entryScene" | "blurb";
      commitBundle({ ...draft, meta: { ...draft.meta, [k]: target.value } });
      render();
      return;
    }
    if (target instanceof HTMLInputElement && target.dataset.metaBool) {
      const k = target.dataset.metaBool as "playOnly" | "compiledOnly";
      commitBundle({ ...draft, meta: { ...draft.meta, [k]: target.checked } });
      return;
    }
    if (target instanceof HTMLInputElement && target.dataset.clockCfg) {
      const k = target.dataset.clockCfg as "unitSingular" | "unitPlural";
      commitBundle({ ...draft, clock: { ...draft.clock, [k]: target.value || "tick" } });
      return;
    }
    if (target instanceof HTMLInputElement && target.dataset.clockNum === "ticksPerCycle") {
      const n = Math.max(1, Number(target.value) || 4);
      commitBundle({ ...draft, clock: { ...draft.clock, ticksPerCycle: n } });
      return;
    }
    if (target instanceof HTMLInputElement && target.dataset.clockPhases !== undefined) {
      const phases = target.value
        .split(",")
        .map(s => s.trim())
        .filter(Boolean);
      commitBundle({ ...draft, clock: { ...draft.clock, phases } });
      return;
    }
    if (target instanceof HTMLInputElement && target.dataset.povToggle) {
      const id = Number(target.dataset.povToggle);
      const cur = new Set(draft.declarations.cast.playablePovIds);
      if (target.checked) cur.add(id);
      else cur.delete(id);
      commitBundle({
        ...draft,
        declarations: { ...draft.declarations, cast: { ...draft.declarations.cast, playablePovIds: [...cur] } }
      });
      return;
    }
    if (target instanceof HTMLInputElement && target.dataset.castBool) {
      const k = target.dataset.castBool as "allowPlayerPovSwitch" | "perPovKnowledge";
      commitBundle({
        ...draft,
        declarations: { ...draft.declarations, cast: { ...draft.declarations.cast, [k]: target.checked } }
      });
    }
  };

  const onClick = (event: MouseEvent) => {
    const target = event.target as HTMLElement;
    const draft = ensureDraft();

    if (target.closest("[data-studio-close]")) {
      api.close();
      return;
    }

    if (target.closest("[data-open-script-studio]")) {
      api.close();
      onOpenScripts?.();
      return;
    }

    const tabBtn = target.closest<HTMLElement>("[data-studio-tab]");
    if (tabBtn?.dataset.studioTab) {
      stopPicking();
      activeTab = tabBtn.dataset.studioTab as StudioTabId;
      render();
      return;
    }

    const chBtn = target.closest<HTMLElement>("[data-select-chapter]");
    if (chBtn?.dataset.selectChapter) {
      activeChapterId = chBtn.dataset.selectChapter;
      acItems = [];
      render();
      return;
    }

    if (target.closest("[data-add-chapter]")) {
      const nextNum = draft.chapters.length + 1;
      let id = `chapter_${nextNum}`;
      while (draft.chapters.some(c => c.id === id)) id = `chapter_${nextNum}_${Math.random().toString(36).slice(2, 5)}`;
      const src = `=== ${id}_start ===\nNew chapter scene.\n-> @roam\n`;
      activeChapterId = id;
      commitBundle({ ...draft, chapters: [...draft.chapters, { id, title: `Chapter ${nextNum}`, source: src }] });
      render();
      return;
    }

    const delCh = target.closest<HTMLElement>("[data-delete-chapter]");
    if (delCh?.dataset.deleteChapter && draft.chapters.length > 1) {
      const remaining = draft.chapters.filter(c => c.id !== delCh.dataset.deleteChapter);
      activeChapterId = remaining[0]!.id;
      commitBundle({ ...draft, chapters: remaining });
      render();
      return;
    }

    const acBtn = target.closest<HTMLElement>("[data-ac-idx]");
    if (acBtn?.dataset.acIdx) {
      const item = acItems[Number(acBtn.dataset.acIdx)];
      if (item) {
        insertAtCursor(item.insertText, acToken);
        render();
      }
      return;
    }

    if (target.closest("[data-studio-capture-stage]")) {
      const directive = formatStageDirective(captureStageLocation(shell.getState()));
      insertAtCursor(`${directive}\n`);
      render();
      return;
    }

    if (target.closest("[data-studio-pick-entity]")) {
      if (pickingMode) {
        stopPicking();
        render();
      } else {
        pickingMode = true;
        setStoryClickInterceptor(ref => {
          stopPicking();
          insertAtCursor(formatPickedEntitySnippet(ref, pickAsTrigger));
          render();
          return true;
        });
        render();
      }
      return;
    }

    if (target.closest("[data-studio-preview-stage]")) {
      const ch = draft.chapters.find(c => c.id === activeChapterId) ?? draft.chapters[0];
      const ta = root.querySelector<HTMLTextAreaElement>("[data-studio-source]");
      const scene = sceneAtCursor(ch?.source ?? "", ta?.selectionStart ?? cursorPos);
      if (scene?.stage && scene.stage.scale !== "follow_pov") {
        void applyStageLocation(scene.stage, shell);
      }
      return;
    }

    if (target.closest("[data-studio-play-here]")) {
      const ch = draft.chapters.find(c => c.id === activeChapterId) ?? draft.chapters[0];
      const ta = root.querySelector<HTMLTextAreaElement>("[data-studio-source]");
      const scene = sceneAtCursor(ch?.source ?? "", ta?.selectionStart ?? cursorPos);
      const qid = scene && ch ? `${ch.id}.${scene.id}` : draft.meta.entryScene;
      api.close();
      void play.loadBundle(draft, { mode: "playtest", startAtScene: qid });
      return;
    }

    if (target.closest("[data-studio-play-all]")) {
      api.close();
      void play.loadBundle(draft, { mode: "playtest" });
      return;
    }

    const jumpBtn = target.closest<HTMLElement>("[data-jump-line]");
    if (jumpBtn?.dataset.jumpLine) {
      const chId = jumpBtn.dataset.diagChapter ?? jumpBtn.dataset.outlineEdit;
      if (chId) {
        activeChapterId = chId;
        activeTab = "write";
        render();
      }
      const line = Number(jumpBtn.dataset.jumpLine);
      const ta = root.querySelector<HTMLTextAreaElement>("[data-studio-source]");
      if (ta) {
        const offset = lineStartOffset(ta.value, line);
        ta.focus();
        ta.setSelectionRange(offset, offset);
      }
      return;
    }

    const outlinePlay = target.closest<HTMLElement>("[data-outline-play]");
    if (outlinePlay?.dataset.outlinePlay) {
      api.close();
      void play.loadBundle(draft, { mode: "playtest", startAtScene: outlinePlay.dataset.outlinePlay });
      return;
    }

    if (target.closest("[data-capture-cover-stage]")) {
      commitBundle({ ...draft, meta: { ...draft.meta, coverStage: captureStageLocation(shell.getState()) } });
      render();
      return;
    }

    if (target.closest("[data-open-chars-editor]")) {
      void Controllers.CharactersEditor.open();
      return;
    }

    if (target.closest("[data-add-var]")) {
      const name = root.querySelector<HTMLInputElement>("[data-new-var-name]")?.value.trim() ?? "";
      const type = (root.querySelector<HTMLSelectElement>("[data-new-var-type]")?.value ??
        "boolean") as StoryVarDecl["type"];
      if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(name)) return;
      const initial = type === "boolean" ? false : type === "number" ? 0 : "";
      commitBundle({
        ...draft,
        declarations: { ...draft.declarations, vars: { ...draft.declarations.vars, [name]: { type, initial } } }
      });
      render();
      return;
    }

    const delVar = target.closest<HTMLElement>("[data-del-var]");
    if (delVar?.dataset.delVar) {
      const vars = { ...draft.declarations.vars };
      delete vars[delVar.dataset.delVar];
      commitBundle({ ...draft, declarations: { ...draft.declarations, vars } });
      render();
      return;
    }

    if (target.closest("[data-add-clock]")) {
      const id = root.querySelector<HTMLInputElement>("[data-new-clock-id]")?.value.trim() ?? "";
      const max = Math.max(1, Number(root.querySelector<HTMLInputElement>("[data-new-clock-max]")?.value) || 6);
      if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(id)) return;
      commitBundle({
        ...draft,
        declarations: {
          ...draft.declarations,
          clocks: { ...draft.declarations.clocks, [id]: { label: id, max, initial: 0, visible: true } }
        }
      });
      render();
      return;
    }

    const delClock = target.closest<HTMLElement>("[data-del-clock]");
    if (delClock?.dataset.delClock) {
      const clocks = { ...draft.declarations.clocks };
      delete clocks[delClock.dataset.delClock];
      commitBundle({ ...draft, declarations: { ...draft.declarations, clocks } });
      render();
      return;
    }

    if (target.closest("[data-export-draft]")) {
      void shell.exportStoryCartridge(draft, { playOnly: false, compiledOnly: false });
      return;
    }

    if (target.closest("[data-export-play-cartridge]")) {
      void shell.exportStoryCartridge(draft, { playOnly: true, compiledOnly: draft.meta.compiledOnly });
    }
  };

  root.addEventListener("input", onInput);
  root.addEventListener("change", onChange);
  root.addEventListener("click", onClick);

  const setOpen = (open: boolean) => {
    openState = open;
    render();
    onOpenChange?.(open);
  };

  const api: StoryStudioHandle = {
    element: root,
    open: () => {
      ensureDraft();
      setOpen(true);
    },
    close: () => {
      stopPicking();
      setOpen(false);
    },
    toggle: () => {
      if (openState) api.close();
      else api.open();
    },
    isOpen: () => openState,
    dispose: () => {
      stopPicking();
      root.removeEventListener("input", onInput);
      root.removeEventListener("change", onChange);
      root.removeEventListener("click", onClick);
      root.remove();
    }
  };

  return api;
}
