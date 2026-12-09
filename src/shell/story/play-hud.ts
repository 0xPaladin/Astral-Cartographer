import { Characters } from "@/model/society/characters";
import type { PresentedBlock, PresentedChoice, StoryRuntime } from "@/model/story/if-runtime";
import { clearStoryEntityPulse, pulseStoryEntity } from "@/renderers/overlays/story-triggers";
import type { AstralShellController } from "@/shell/shell-state";
import { ACTIONS } from "@/types/character-actions";
import type { StoryEntityRef } from "@/types/story";
import { focusMapEntity } from "@/ui/map/story-navigation";
import { escapeHtml } from "@/utils/string-utils";
import type { StoryPlayController, StoryPlayState } from "./play-session";

export interface PlayHudHandle {
  element: HTMLElement;
  dispose: () => void;
}

function renderDebugStripHtml(state: StoryPlayState, runtime: StoryRuntime | null, varsOpen: boolean): string {
  if (state.mode !== "playtest" || !state.bundle || !runtime) return "";
  const rtState = runtime.getState();
  const cur = runtime.getCursor();
  const deltaCount = Object.values(runtime.exportSave().worldDeltas).reduce((acc, ops) => acc + ops.length, 0);
  const clockBtns = Object.entries(state.bundle.declarations.clocks)
    .map(
      ([id, decl]) =>
        `<button type="button" class="astral-btn astral-chip" data-debug-clock="${escapeHtml(id)}">${escapeHtml(decl.label)} ${rtState.clocks[id] ?? 0}/${decl.max} +1</button>`
    )
    .join("");
  const varRows = varsOpen
    ? Object.entries(rtState.vars)
        .map(([k, v]) => {
          if (typeof v === "boolean") {
            return `<button type="button" class="astral-btn astral-chip" data-debug-toggle-var="${escapeHtml(k)}">${escapeHtml(k)}: ${String(v)}</button>`;
          }
          return `<label class="astral-story-debug__row"><span>${escapeHtml(k)}</span><input type="text" class="astral-control" data-debug-var="${escapeHtml(k)}" value="${escapeHtml(String(v))}"/></label>`;
        })
        .join("")
    : "";

  return /* html */ `
    <div class="astral-panel astral-story-debug" data-role="playtest-debug">
      <div class="astral-story-debug__row">
        <strong>Playtest</strong>
        <span class="astral-caption">${escapeHtml(cur.currentScene)} · Deltas ${deltaCount}</span>
      </div>
      <div class="astral-story-debug__row">
        <button type="button" class="astral-btn astral-chip" data-debug-tick="-1">Tick -1</button>
        <span class="astral-caption">Tick ${rtState.tick}</span>
        <button type="button" class="astral-btn astral-chip" data-debug-tick="1">Tick +1</button>
        ${clockBtns}
      </div>
      <div class="astral-story-debug__row">
        <button type="button" class="astral-btn astral-chip" data-debug-vars-toggle>Vars (${Object.keys(rtState.vars).length})</button>
        <button type="button" class="astral-btn astral-chip" data-debug-reset>Reset</button>
        <button type="button" class="astral-btn astral-btn--primary" data-exit-studio>Back to Studio</button>
      </div>
      ${varsOpen ? `<div class="astral-story-debug__row">${varRows || `<span class="astral-caption">No declared vars</span>`}</div>` : ""}
    </div>`;
}

function charName(id: number): string {
  try {
    return typeof pack !== "undefined" ? (Characters.get(id)?.name ?? `Character ${id}`) : `Character ${id}`;
  } catch {
    return `Character ${id}`;
  }
}

function initials(name: string): string {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map(part => part[0]?.toUpperCase() ?? "")
    .join("");
}

function formatLocationTrail(shell: AstralShellController, state: StoryPlayState): string {
  const s = shell.getState();
  const parts: string[] = [];
  if (s.hasSector) parts.push("Sector");
  if (s.viewLevel === "system" || s.viewLevel === "planet") {
    parts.push(s.system?.name ?? "System");
  }
  if (s.viewLevel === "planet") {
    const body = s.system?.bodies.find(b => b.id === s.activeBodyId);
    parts.push(body?.name ?? s.spec.seed);
  }
  if (state.activePointmap) parts.push(`Site #${state.activePointmap.markerId}`);
  return parts.join(" ▸ ") || "World";
}

function renderInlinesHtml(inlines: Extract<PresentedBlock, { kind: "prose" }>["inlines"]): string {
  return inlines
    .map(part => {
      if (part.kind === "text") return escapeHtml(part.text);
      return `<button type="button" class="astral-story-entity" data-entity-kind="${escapeHtml(part.ref!.kind)}" data-entity-id="${escapeHtml(String(part.ref!.id))}">${escapeHtml(part.text)}</button>`;
    })
    .join("");
}

function renderBlocksHtml(blocks: readonly PresentedBlock[]): string {
  return blocks
    .map(block => {
      if (block.kind === "speaker") {
        if (block.target === "narrator") return "";
        const label = block.name ?? (block.target === "pov" ? "Protagonist" : charName(Number(block.target.id)));
        return /* html */ `
          <div class="astral-story-speaker">
            <div class="astral-story-speaker__avatar">${escapeHtml(initials(label))}</div>
            <div>
              <div class="astral-story-speaker__name">${escapeHtml(label)}</div>
              ${block.mood ? `<div class="astral-story-speaker__mood">${escapeHtml(block.mood)}</div>` : ""}
            </div>
          </div>`;
      }
      if (block.divider) return `<hr class="astral-story-divider"/>`;
      return `<p class="astral-story-prose${block.quote ? " astral-story-prose--quote" : ""}">${renderInlinesHtml(block.inlines)}</p>`;
    })
    .join("");
}

function renderChoicesHtml(choices: readonly PresentedChoice[], runtime: StoryRuntime | null): string {
  if (!choices.length) return "";
  const hero = runtime?.getEffectiveHero();
  return choices
    .map(ch => {
      const meta = ch.locked
        ? `Locked: ${ch.lockedReason ?? "Unavailable"}`
        : ch.check
          ? `${ch.check.action.toUpperCase()} ${hero?.actions[ch.check.action] ?? "d4"} · DC ${ch.check.dc}`
          : ch.sticky
            ? "Repeat"
            : "";
      return /* html */ `
        <button type="button" class="astral-story-choice" data-choice-id="${escapeHtml(ch.id)}"${ch.locked ? " disabled" : ""}>
          <span>${renderInlinesHtml(ch.label)}</span>
          ${meta ? `<span class="astral-story-choice__meta">${escapeHtml(meta)}</span>` : ""}
        </button>`;
    })
    .join("");
}

function renderProgressClocksHtml(state: StoryPlayState, runtime: StoryRuntime | null): string {
  if (!state.bundle || !runtime) return "";
  const clockValues = runtime.getState().clocks;
  return Object.entries(state.bundle.declarations.clocks)
    .filter(([, decl]) => decl.visible)
    .map(([id, decl]) => {
      const val = clockValues[id] ?? 0;
      const dots = Array.from({ length: decl.max }, (_, idx) => {
        const filled = idx < val ? " astral-story-clock-pip__dot--filled" : "";
        return `<span class="astral-story-clock-pip__dot${filled}"></span>`;
      }).join("");
      return `<div class="astral-story-clock-pip" title="${escapeHtml(decl.label)}: ${val}/${decl.max}"><span>${escapeHtml(decl.label)}</span><span class="astral-story-clock-pip__dots">${dots}</span></div>`;
    })
    .join("");
}

function renderModalHtml(state: StoryPlayState, runtime: StoryRuntime | null, selectedCastId: number | null): string {
  if (!state.activeModal || !state.bundle || !runtime) return "";

  if (state.activeModal === "cast") {
    const povIds = state.bundle.declarations.cast.playablePovIds;
    const viewId =
      selectedCastId && povIds.includes(selectedCastId) ? selectedCastId : (state.scene?.activePov ?? povIds[0] ?? 1);
    const hero = runtime.getEffectiveHero(viewId);
    const tabs = povIds
      .map(
        id =>
          `<button type="button" class="astral-story-pov-chip${id === viewId ? " astral-story-pov-chip--active" : ""}" data-cast-tab="${id}">${escapeHtml(charName(id))}</button>`
      )
      .join("");
    const actionsHtml = ACTIONS.map(
      act =>
        `<span class="astral-chip">${escapeHtml(act)}: <strong>${escapeHtml(hero.actions[act] ?? "d4")}</strong></span>`
    ).join("");
    const invHtml = hero.inventory?.length
      ? hero.inventory.map(item => `<span class="astral-chip">${escapeHtml(item)}</span>`).join("")
      : `<span class="astral-caption">Empty</span>`;

    return /* html */ `
      <div class="astral-modal" data-role="play-modal">
        <div class="astral-panel astral-modal__box astral-story-modal-box">
          <div class="astral-story-modal-head">
            <span class="astral-modal__step">Cast &amp; POV Sheet</span>
            <button type="button" class="astral-btn astral-btn--ghost" data-close-modal>✕</button>
          </div>
          ${povIds.length > 1 ? `<div class="astral-row">${tabs}</div>` : ""}
          <div class="astral-inspector__grid">
            <span class="astral-inspector__key">Character</span><span>${escapeHtml(charName(viewId))}</span>
            <span class="astral-inspector__key">Attributes</span><span>Might ${hero.attributes.might} · Agility ${hero.attributes.agility} · Wits ${hero.attributes.wits} · Presence ${hero.attributes.presence}</span>
            <span class="astral-inspector__key">Vitals</span><span>Resolve ${hero.condition?.resolve ?? 0}/${hero.condition?.maxResolve ?? 0} · Stamina ${hero.condition?.stamina ?? 0}/${hero.condition?.maxStamina ?? 0} · XP ${hero.xp}</span>
          </div>
          <div class="astral-caption">Actions</div>
          <div class="astral-row">${actionsHtml}</div>
          <div class="astral-caption">Inventory</div>
          <div class="astral-row">${invHtml}</div>
        </div>
      </div>`;
  }

  if (state.activeModal === "codex") {
    const unlockedIds = runtime.getUnlockedCodex();
    const codexEntries = state.bundle.declarations.codex ?? {};
    const codexHtml = unlockedIds.length
      ? unlockedIds
          .map(id => codexEntries[id])
          .filter(Boolean)
          .map(
            entry =>
              `<div class="astral-story-slot-row"><div><strong>${escapeHtml(entry!.title)}</strong><div class="astral-caption">${escapeHtml(entry!.body)}</div></div></div>`
          )
          .join("")
      : `<p class="astral-modal__text">No codex entries unlocked yet.</p>`;

    const logHtml = runtime
      .getTranscript()
      .slice(-15)
      .reverse()
      .map(
        entry =>
          `<div class="astral-story-slot-row"><span>${escapeHtml(entry.choiceLabel ?? entry.sceneId)}</span><span class="astral-caption">Tick ${entry.tick} · ${escapeHtml(charName(entry.povId))}</span></div>`
      )
      .join("");

    return /* html */ `
      <div class="astral-modal" data-role="play-modal">
        <div class="astral-panel astral-modal__box astral-story-modal-box">
          <div class="astral-story-modal-head">
            <span class="astral-modal__step">Codex &amp; Travel Log</span>
            <button type="button" class="astral-btn astral-btn--ghost" data-close-modal>✕</button>
          </div>
          <div class="astral-caption">Codex</div>
          ${codexHtml}
          <div class="astral-caption">Recent Log</div>
          ${logHtml || `<p class="astral-modal__text">No scenes recorded yet.</p>`}
        </div>
      </div>`;
  }

  const slotsHtml = state.slots.length
    ? state.slots
        .map(
          slot => /* html */ `
          <div class="astral-story-slot-row">
            <div>
              <strong>${escapeHtml(slot.slotName)}</strong>
              <div class="astral-caption">${escapeHtml(slot.currentScene)} · Tick ${slot.tick}</div>
            </div>
            <div class="astral-row">
              <button type="button" class="astral-btn astral-btn--primary" data-load-slot="${escapeHtml(slot.id)}">Load</button>
              <button type="button" class="astral-btn astral-btn--ghost" data-delete-slot="${escapeHtml(slot.id)}">✕</button>
            </div>
          </div>`
        )
        .join("")
    : `<p class="astral-modal__text">No manual browser saves yet.</p>`;

  return /* html */ `
    <div class="astral-modal" data-role="play-modal">
      <div class="astral-panel astral-modal__box astral-story-modal-box">
        <div class="astral-story-modal-head">
          <span class="astral-modal__step">Save &amp; Load</span>
          <button type="button" class="astral-btn astral-btn--ghost" data-close-modal>✕</button>
        </div>
        <div class="astral-row">
          <input type="text" class="astral-control" data-slot-name placeholder="Slot name..." />
          <button type="button" class="astral-btn astral-btn--primary" data-save-slot>Save Slot</button>
        </div>
        ${slotsHtml}
        <div class="astral-modal__actions">
          <button type="button" class="astral-btn" data-export-play>Export .play.json</button>
          <button type="button" class="astral-btn" data-import-play>Import .play.json</button>
          <button type="button" class="astral-btn" data-restart-story>Restart</button>
        </div>
      </div>
    </div>`;
}

export function mountPlayHud(
  host: HTMLElement,
  shell: AstralShellController,
  play: StoryPlayController
): PlayHudHandle {
  const root = document.createElement("div");
  root.className = "astral-story-layer";
  host.appendChild(root);

  let selectedCastTab: number | null = null;
  let debugVarsOpen = false;

  const render = (state: StoryPlayState) => {
    if (state.mode === "off" || !state.bundle) {
      root.hidden = true;
      root.innerHTML = "";
      return;
    }
    root.hidden = false;
    const runtime = play.getRuntime();
    const { meta } = state.bundle;

    if (state.mode === "cover") {
      const continueBtn = state.hasAutosave
        ? `<button type="button" class="astral-btn astral-btn--primary" data-cover-continue>Continue (${escapeHtml(state.autosaveSummary?.currentScene ?? "")} · Tick ${state.autosaveSummary?.tick ?? 0})</button>`
        : "";
      const studioBtn = !state.playOnly
        ? `<button type="button" class="astral-btn astral-btn--ghost" data-exit-studio>Open in Studio</button>`
        : "";
      root.innerHTML = /* html */ `
        <div class="astral-modal">
          <div class="astral-panel astral-modal__box astral-story-cover">
            <div class="astral-story-cover__meta">${escapeHtml(meta.author ?? "Interactive Story")} · v${escapeHtml(meta.version)}</div>
            <h2 class="astral-story-cover__title">${escapeHtml(meta.title)}</h2>
            ${meta.blurb ? `<p class="astral-modal__text">${escapeHtml(meta.blurb)}</p>` : ""}
            <div class="astral-modal__actions">
              ${continueBtn}
              <button type="button" class="astral-btn${state.hasAutosave ? "" : " astral-btn--primary"}" data-cover-new>New Story</button>
              <button type="button" class="astral-btn" data-import-play>Import .play.json</button>
              ${studioBtn}
            </div>
          </div>
        </div>`;
      return;
    }

    const scene = state.scene;
    const clockText = scene?.clock.text ?? "";
    const clocksHtml = renderProgressClocksHtml(state, runtime);
    const studioBtn = !state.playOnly
      ? `<button type="button" class="astral-btn astral-btn--ghost" data-exit-studio>Studio</button>`
      : "";
    const hudHtml = /* html */ `
      <header class="astral-panel astral-story-hud" data-role="story-hud">
        <div class="astral-story-hud__trail">
          <span class="astral-story-hud__title">${escapeHtml(meta.title)}</span>
          <span class="astral-story-hud__where">${escapeHtml(formatLocationTrail(shell, state))}</span>
        </div>
        <div class="astral-story-hud__clock" data-role="story-clock">${escapeHtml(clockText)}</div>
        ${clocksHtml ? `<div class="astral-story-hud__clocks">${clocksHtml}</div>` : ""}
        <div class="astral-story-hud__actions">
          <button type="button" class="astral-btn astral-btn--ghost" data-open-modal="cast">Cast</button>
          <button type="button" class="astral-btn astral-btn--ghost" data-open-modal="codex">Codex</button>
          <button type="button" class="astral-btn astral-btn--ghost" data-open-modal="saves">Saves</button>
          ${studioBtn}
        </div>
      </header>
      ${state.toast ? `<div class="astral-story-toast">${escapeHtml(state.toast)}</div>` : ""}`;

    let bodyHtml = "";
    if (scene?.mode === "roam") {
      const leadBtns: string[] = [];
      if (state.crossScaleLeads.sector) {
        leadBtns.push(
          `<button type="button" class="astral-btn" data-lead-scale="sector">Sector (${state.crossScaleLeads.sector})</button>`
        );
      }
      if (state.crossScaleLeads.system) {
        leadBtns.push(
          `<button type="button" class="astral-btn" data-lead-scale="system">System (${state.crossScaleLeads.system})</button>`
        );
      }
      if (state.crossScaleLeads.planet) {
        leadBtns.push(
          `<button type="button" class="astral-btn" data-lead-scale="planet">World (${state.crossScaleLeads.planet})</button>`
        );
      }
      bodyHtml = /* html */ `
        <div class="astral-panel astral-story-roam" data-role="roam-bar">
          <span>Explore Map · ${state.leads.length} active lead${state.leads.length === 1 ? "" : "s"}</span>
          <div class="astral-story-roam__leads">${leadBtns.join("")}</div>
          <button type="button" class="astral-btn astral-btn--primary" data-resume-scene>Resume Scene</button>
        </div>`;
    } else if (scene) {
      const povIds = state.bundle.declarations.cast.playablePovIds;
      const showPovStrip = state.bundle.declarations.cast.allowPlayerPovSwitch && povIds.length > 1;
      const povStripHtml = showPovStrip
        ? `<div class="astral-story-dock__povs">${povIds
            .map(
              id =>
                `<button type="button" class="astral-story-pov-chip${id === scene.activePov ? " astral-story-pov-chip--active" : ""}" data-switch-pov="${id}">${escapeHtml(charName(id))}</button>`
            )
            .join("")}</div>`
        : "";
      const checkHtml = state.lastCheck
        ? `<div class="astral-story-check-banner astral-story-check-banner--${state.lastCheck.success ? "success" : "fail"}">${escapeHtml(state.lastCheck.die)} roll ${state.lastCheck.roll} → total ${state.lastCheck.total} (${escapeHtml(state.lastCheck.outcome)})</div>`
        : "";
      const footerHtml =
        scene.mode === "ended"
          ? `<div class="astral-story-dock__choices"><div class="astral-story-dock__scene-title">${escapeHtml(scene.endingTitle ?? "The End")}</div><div class="astral-row"><button type="button" class="astral-btn astral-btn--primary" data-restart-story>Play Again</button><button type="button" class="astral-btn" data-open-modal="saves">Load Save</button></div></div>`
          : `<div class="astral-story-dock__choices">${renderChoicesHtml(scene.choices, runtime)}</div>`;

      bodyHtml = /* html */ `
        <aside class="astral-panel astral-story-dock" data-role="story-dock" aria-label="Story">
          ${povStripHtml}
          <div class="astral-story-dock__head">
            <span class="astral-story-dock__scene-title">${escapeHtml(scene.title ?? scene.qualifiedId)}</span>
            <span class="astral-caption">${escapeHtml(charName(scene.activePov))}</span>
          </div>
          <div class="astral-story-dock__body">
            ${checkHtml}
            ${renderBlocksHtml(scene.blocks)}
          </div>
          ${footerHtml}
        </aside>`;
    }

    const debugHtml = renderDebugStripHtml(state, runtime, debugVarsOpen);
    root.innerHTML = `${hudHtml}${debugHtml}${bodyHtml}${renderModalHtml(state, runtime, selectedCastTab)}`;
  };

  const openImportDialog = () => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".play.json,application/json";
    input.addEventListener("change", () => {
      const file = input.files?.[0];
      if (!file) return;
      void file.text().then(text => {
        try {
          play.importSave(text);
        } catch (err) {
          window.alert((err as Error).message);
        }
      });
    });
    input.click();
  };

  const onClick = (event: MouseEvent) => {
    const target = event.target as HTMLElement;
    if (target.closest("[data-cover-continue]")) return void play.continueAutosave();
    if (target.closest("[data-cover-new]")) return play.startNewStory();
    if (target.closest("[data-exit-studio]")) return play.exitToStudio();
    if (target.closest("[data-resume-scene]")) return play.resumeCurrentScene();
    if (target.closest("[data-close-modal]")) return play.closeModal();
    if (target.closest("[data-export-play]")) return play.exportCurrentSave();
    if (target.closest("[data-import-play]")) return openImportDialog();
    if (target.closest("[data-restart-story]")) return void play.restartStory();
    if (target.closest("[data-debug-reset]")) return play.resetPlaytest();
    if (target.closest("[data-debug-vars-toggle]")) {
      debugVarsOpen = !debugVarsOpen;
      render(play.getState());
      return;
    }

    const debugTick = target.closest<HTMLElement>("[data-debug-tick]");
    if (debugTick?.dataset.debugTick) {
      play.nudgeTick(Number(debugTick.dataset.debugTick));
      return;
    }

    const debugClock = target.closest<HTMLElement>("[data-debug-clock]");
    if (debugClock?.dataset.debugClock) {
      play.nudgeClock(debugClock.dataset.debugClock, 1);
      return;
    }

    const toggleVar = target.closest<HTMLElement>("[data-debug-toggle-var]");
    if (toggleVar?.dataset.debugToggleVar) {
      const name = toggleVar.dataset.debugToggleVar;
      const cur = Boolean(play.getRuntime()?.getState().vars[name]);
      play.setVarOverride(name, !cur);
      return;
    }

    const modalBtn = target.closest<HTMLElement>("[data-open-modal]");
    if (modalBtn?.dataset.openModal) {
      play.openModal(modalBtn.dataset.openModal as "cast" | "codex" | "saves");
      return;
    }

    const choiceBtn = target.closest<HTMLButtonElement>("[data-choice-id]");
    if (choiceBtn?.dataset.choiceId && !choiceBtn.disabled) {
      play.choose(choiceBtn.dataset.choiceId);
      return;
    }

    const povBtn = target.closest<HTMLElement>("[data-switch-pov]");
    if (povBtn?.dataset.switchPov) {
      play.switchPov(Number(povBtn.dataset.switchPov));
      return;
    }

    const castTab = target.closest<HTMLElement>("[data-cast-tab]");
    if (castTab?.dataset.castTab) {
      selectedCastTab = Number(castTab.dataset.castTab);
      render(play.getState());
      return;
    }

    const leadBtn = target.closest<HTMLElement>("[data-lead-scale]");
    if (leadBtn?.dataset.leadScale) {
      void play.jumpToScaleLeads(leadBtn.dataset.leadScale as "sector" | "system" | "planet");
      return;
    }

    if (target.closest("[data-save-slot]")) {
      const input = root.querySelector<HTMLInputElement>("[data-slot-name]");
      void play.saveSlot(input?.value ?? "");
      return;
    }

    const loadSlotBtn = target.closest<HTMLElement>("[data-load-slot]");
    if (loadSlotBtn?.dataset.loadSlot) {
      void play.loadSlot(loadSlotBtn.dataset.loadSlot);
      return;
    }

    const delSlotBtn = target.closest<HTMLElement>("[data-delete-slot]");
    if (delSlotBtn?.dataset.deleteSlot) {
      void play.deleteSlot(delSlotBtn.dataset.deleteSlot);
      return;
    }

    const entityBtn = target.closest<HTMLElement>("[data-entity-kind]");
    if (entityBtn?.dataset.entityKind && entityBtn.dataset.entityId) {
      const ref: StoryEntityRef = {
        kind: entityBtn.dataset.entityKind as StoryEntityRef["kind"],
        id: /^\d+$/.test(entityBtn.dataset.entityId) ? Number(entityBtn.dataset.entityId) : entityBtn.dataset.entityId
      };
      focusMapEntity(ref, 6);
    }
  };

  const onMouseOver = (event: MouseEvent) => {
    const entityBtn = (event.target as HTMLElement).closest<HTMLElement>("[data-entity-kind]");
    if (!entityBtn?.dataset.entityKind || !entityBtn.dataset.entityId) return;
    pulseStoryEntity({
      kind: entityBtn.dataset.entityKind as StoryEntityRef["kind"],
      id: /^\d+$/.test(entityBtn.dataset.entityId) ? Number(entityBtn.dataset.entityId) : entityBtn.dataset.entityId
    });
  };

  const onMouseOut = (event: MouseEvent) => {
    if ((event.target as HTMLElement).closest("[data-entity-kind]")) {
      clearStoryEntityPulse();
    }
  };

  const onChange = (event: Event) => {
    const varInput = (event.target as HTMLElement).closest<HTMLInputElement>("[data-debug-var]");
    if (varInput?.dataset.debugVar) {
      const raw = varInput.value;
      const declType = play.getState().bundle?.declarations.vars[varInput.dataset.debugVar]?.type;
      const val = declType === "number" ? Number(raw) : raw;
      play.setVarOverride(varInput.dataset.debugVar, Number.isNaN(val) ? raw : val);
    }
  };

  root.addEventListener("click", onClick);
  root.addEventListener("change", onChange);
  root.addEventListener("mouseover", onMouseOver);
  root.addEventListener("mouseout", onMouseOut);
  const unsubscribe = play.subscribe(render);

  return {
    element: root,
    dispose: () => {
      unsubscribe();
      clearStoryEntityPulse();
      root.removeEventListener("click", onClick);
      root.removeEventListener("change", onChange);
      root.removeEventListener("mouseover", onMouseOver);
      root.removeEventListener("mouseout", onMouseOut);
      root.remove();
    }
  };
}
