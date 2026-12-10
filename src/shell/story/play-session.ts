import { createStoryWorldHost, syncStoryWorldDeltas, worldScopeKey } from "@/bridge/story-world-bridge";
import { parseChapter } from "@/model/story/if-parser";
import {
  type ChoiceResolution,
  type EligibleMapTrigger,
  type PresentedScene,
  StoryRuntime
} from "@/model/story/if-runtime";
import { drawStoryTriggers, removeStoryTriggerOverlay } from "@/renderers/overlays/story-triggers";
import {
  clearPlayAutosave,
  deletePlaySlot,
  exportPlaySaveFile,
  importPlaySaveText,
  listPlaySlots,
  type PlaySaveSlot,
  readPlayAutosave,
  savePlaySlot,
  writePlayAutosave
} from "@/services/io/play-saves";
import type { AstralShellController, StoryShellMode } from "@/shell/shell-state";
import type { HeroSheet } from "@/types/character";
import type { LocationRef, PlaySave, StoryBundle, StoryEntityRef, StoryScalar } from "@/types/story";
import { setStoryClickInterceptor, setStoryPlayLock } from "@/ui/map/story-navigation";
import { applyStageLocation } from "./play-choreography";

export type PlayModalKind = "cast" | "codex" | "saves" | null;

export interface CrossScaleLeadCounts {
  sector: number;
  system: number;
  planet: number;
  pointmap: number;
}

export interface StoryPlayState {
  mode: StoryShellMode;
  bundle: StoryBundle | null;
  playOnly: boolean;
  hasAutosave: boolean;
  autosaveSummary: { currentScene: string; tick: number; savedAt: string } | null;
  scene: PresentedScene | null;
  lastCheck: ChoiceResolution["checkResult"] | null;
  toast: string | null;
  activeModal: PlayModalKind;
  leads: EligibleMapTrigger[];
  crossScaleLeads: CrossScaleLeadCounts;
  slots: PlaySaveSlot[];
  activePointmap: { markerId: number; nodeId?: number } | null;
  error: string | null;
}

function emptyLeadCounts(): CrossScaleLeadCounts {
  return { sector: 0, system: 0, planet: 0, pointmap: 0 };
}

function summarizeLeads(leads: readonly EligibleMapTrigger[]): CrossScaleLeadCounts {
  const counts = emptyLeadCounts();
  for (const lead of leads) {
    if (lead.scale === "sector") counts.sector++;
    else if (lead.scale === "system") counts.system++;
    else if (lead.scale === "pointmap") counts.pointmap++;
    else counts.planet++;
  }
  return counts;
}

export class StoryPlayController {
  private runtime: StoryRuntime | null = null;
  private readonly appliedScopes = new Set<string>();
  private readonly listeners = new Set<(state: StoryPlayState) => void>();
  private stageToken = 0;
  private state: StoryPlayState = {
    mode: "off",
    bundle: null,
    playOnly: false,
    hasAutosave: false,
    autosaveSummary: null,
    scene: null,
    lastCheck: null,
    toast: null,
    activeModal: null,
    leads: [],
    crossScaleLeads: emptyLeadCounts(),
    slots: [],
    activePointmap: null,
    error: null
  };

  constructor(private readonly shell: AstralShellController) {}

  getState(): StoryPlayState {
    return this.state;
  }

  getRuntime(): StoryRuntime | null {
    return this.runtime;
  }

  subscribe(listener: (state: StoryPlayState) => void): () => void {
    this.listeners.add(listener);
    listener(this.state);
    return () => this.listeners.delete(listener);
  }

  async loadBundle(rawBundle: StoryBundle, opts: { mode?: StoryShellMode; startAtScene?: string } = {}): Promise<void> {
    const needsCompile = rawBundle.chapters.some(ch => !ch.ast);
    const compiledBundle: StoryBundle = needsCompile
      ? {
          ...rawBundle,
          chapters: rawBundle.chapters.map(ch => (ch.ast ? ch : { ...ch, ast: parseChapter(ch.id, ch.source ?? "") }))
        }
      : rawBundle;
    const mode = opts.mode ?? (compiledBundle.meta.playOnly ? "cover" : "play");
    this.runtime = null;
    this.appliedScopes.clear();
    this.update({
      bundle: compiledBundle,
      playOnly: compiledBundle.meta.playOnly,
      scene: null,
      lastCheck: null,
      activeModal: null,
      activePointmap: null,
      error: null
    });
    this.applyLockState(mode, compiledBundle.meta.playOnly);

    const [autosave, slots] = await Promise.all([
      readPlayAutosave(compiledBundle.meta.id),
      listPlaySlots(compiledBundle.meta.id)
    ]);

    this.update({
      ...(mode === "cover" ? { mode: "cover" as StoryShellMode } : {}),
      hasAutosave: Boolean(autosave),
      autosaveSummary: autosave
        ? { currentScene: autosave.cursor.currentScene, tick: autosave.state.tick, savedAt: autosave.savedAt }
        : null,
      slots
    });
    this.shell.setStoryBundle(compiledBundle, mode);

    if (mode === "cover") {
      if (compiledBundle.meta.coverStage) {
        await this.navigateToStage(compiledBundle.meta.coverStage);
      }
      return;
    }

    if (mode === "play" || mode === "playtest") {
      this.startNewStory(opts.startAtScene, mode);
    }
  }

  startNewStory(startAtScene?: string, modeOverride?: StoryShellMode): void {
    const bundle = this.state.bundle;
    if (!bundle) return;
    const effectiveBundle = startAtScene ? { ...bundle, meta: { ...bundle.meta, entryScene: startAtScene } } : bundle;
    const nextMode: StoryShellMode = modeOverride ?? (this.state.mode === "playtest" ? "playtest" : "play");
    this.initRuntime(effectiveBundle);
    const scene = this.runtime!.start();
    this.finishTransition(nextMode, scene, null);
  }

  async continueAutosave(): Promise<void> {
    const bundle = this.state.bundle;
    if (!bundle) return;
    const save = await readPlayAutosave(bundle.meta.id);
    if (!save) {
      this.startNewStory();
      return;
    }
    this.restoreFromSave(save);
  }

  restoreFromSave(save: PlaySave, mode: StoryShellMode = "play"): void {
    const bundle = this.state.bundle;
    if (!bundle) return;
    this.initRuntime(bundle, save);
    const scene = this.runtime!.resume();
    this.finishTransition(mode, scene, null);
  }

  importSave(text: string): { hashMismatch: boolean } {
    const bundle = this.state.bundle;
    if (!bundle) throw new Error("No active story bundle");
    const res = importPlaySaveText(text, bundle.meta);
    this.restoreFromSave(res.save, this.state.mode === "playtest" ? "playtest" : "play");
    return { hashMismatch: res.hashMismatch };
  }

  exportCurrentSave(slotName?: string): void {
    if (!this.runtime || !this.state.bundle) return;
    exportPlaySaveFile(this.runtime.exportSave(slotName), this.state.bundle.meta.title);
  }

  async saveSlot(slotName: string): Promise<void> {
    if (!this.runtime) return;
    const slot = await savePlaySlot(this.runtime.exportSave(slotName), slotName);
    const slots = await listPlaySlots(this.runtime.getBundle().meta.id);
    this.update({ slots, toast: `Saved "${slot.slotName}"` });
  }

  async loadSlot(slotId: string): Promise<void> {
    const slot = this.state.slots.find(s => s.id === slotId);
    if (!slot) return;
    this.restoreFromSave(slot.save, this.state.mode === "playtest" ? "playtest" : "play");
    this.update({ activeModal: null, toast: `Loaded "${slot.slotName}"` });
  }

  async deleteSlot(slotId: string): Promise<void> {
    const bundle = this.state.bundle;
    if (!bundle) return;
    const slots = await deletePlaySlot(bundle.meta.id, slotId);
    this.update({ slots });
  }

  async restartStory(): Promise<void> {
    const bundle = this.state.bundle;
    if (!bundle) return;
    await clearPlayAutosave(bundle.meta.id);
    this.startNewStory();
  }

  choose(choiceId: string): void {
    if (!this.runtime) return;
    const res = this.runtime.choose(choiceId);
    this.finishTransition(this.state.mode, res.scene, res.checkResult ?? null);
  }

  switchPov(charId: number): void {
    if (!this.runtime) return;
    const scene = this.runtime.switchPov(charId, true);
    if (scene) this.finishTransition(this.state.mode, scene, null);
  }

  handleMapEntityClick(ref: StoryEntityRef): boolean {
    if (!this.runtime || (this.state.mode !== "play" && this.state.mode !== "playtest")) return false;
    const scene = this.runtime.triggerMapClick(ref);
    if (!scene) return false;
    this.finishTransition(this.state.mode, scene, null);
    return true;
  }

  async jumpToLead(lead: EligibleMapTrigger): Promise<void> {
    if (!this.runtime) return;
    if (lead.scale === "sector") {
      await applyStageLocation({ scale: "sector", target: lead.target }, this.shell, {
        onScopeReady: scope => this.syncScope(scope)
      });
    } else if (lead.scale === "system" && lead.systemBurgId !== undefined) {
      await applyStageLocation({ scale: "system", systemBurgId: lead.systemBurgId, bodyId: lead.bodyId }, this.shell, {
        onScopeReady: scope => this.syncScope(scope)
      });
    } else if (lead.systemBurgId !== undefined) {
      await applyStageLocation(
        { scale: "world2d", systemBurgId: lead.systemBurgId, bodyId: lead.bodyId, target: lead.target },
        this.shell,
        { onScopeReady: scope => this.syncScope(scope) }
      );
    }
  }

  async jumpToScaleLeads(scale: "sector" | "system" | "planet"): Promise<void> {
    const match = this.state.leads.find(lead =>
      scale === "sector"
        ? lead.scale === "sector"
        : scale === "system"
          ? lead.scale === "system"
          : lead.scale !== "sector" && lead.scale !== "system"
    );
    if (match) await this.jumpToLead(match);
  }

  resumeCurrentScene(): void {
    if (!this.runtime) return;
    const scene = this.runtime.resume();
    this.finishTransition(this.state.mode, scene, null);
  }

  openModal(modal: PlayModalKind): void {
    this.update({ activeModal: modal });
  }

  closeModal(): void {
    this.update({ activeModal: null });
  }

  clearToast(): void {
    this.update({ toast: null });
  }

  getActiveHeroSheet(charId?: number): HeroSheet | null {
    return this.runtime ? this.runtime.getEffectiveHero(charId) : null;
  }

  nudgeTick(delta: number): void {
    if (!this.runtime || this.state.mode !== "playtest") return;
    const scene = this.runtime.debugNudgeTick(delta);
    this.finishTransition("playtest", scene, null);
  }

  nudgeClock(clockId: string, delta: number): void {
    if (!this.runtime || this.state.mode !== "playtest") return;
    const scene = this.runtime.debugNudgeClock(clockId, delta);
    this.finishTransition("playtest", scene, null);
  }

  setVarOverride(name: string, value: StoryScalar): void {
    if (!this.runtime || this.state.mode !== "playtest") return;
    const scene = this.runtime.debugSetVar(name, value);
    this.finishTransition("playtest", scene, null);
  }

  resetPlaytest(): void {
    if (!this.state.bundle) return;
    this.startNewStory();
  }

  exitToStudio(): void {
    if (this.state.playOnly) return;
    this.cleanupOverlays();
    this.shell.setStoryMode("off");
    this.update({ mode: "off", activeModal: null, activePointmap: null, toast: null });
  }

  dispose(): void {
    this.cleanupOverlays();
    this.listeners.clear();
  }

  private initRuntime(bundle: StoryBundle, save?: PlaySave): void {
    this.appliedScopes.clear();
    const host = createStoryWorldHost({
      mapId: String(typeof options !== "undefined" ? (options?.map?.seed ?? "map") : "map"),
      getScopeKey: () => {
        const s = this.shell.getState();
        return worldScopeKey(s.viewLevel === "sector" ? undefined : s.system?.systemSeed, s.activeBodyId ?? undefined);
      },
      onStageChange: stage => {
        void this.navigateToStage(stage);
      },
      onToast: msg => this.update({ toast: msg })
    });
    this.runtime = new StoryRuntime(bundle, host, save);
    setStoryClickInterceptor(ref => this.handleMapEntityClick(ref));
  }

  private finishTransition(
    mode: StoryShellMode,
    scene: PresentedScene,
    lastCheck: ChoiceResolution["checkResult"] | null
  ): void {
    this.shell.setStoryMode(mode);
    this.applyLockState(mode, this.state.playOnly);
    const leads = this.runtime?.getEligibleMapTriggers() ?? [];
    const crossScaleLeads = summarizeLeads(leads);
    const activePointmap =
      scene.stage.scale === "pointmap" ? { markerId: scene.stage.markerId, nodeId: scene.stage.nodeId } : null;

    if (scene.mode === "roam") {
      drawStoryTriggers(leads.map(l => ({ ref: l.target, label: l.title })));
    } else {
      removeStoryTriggerOverlay();
    }

    this.update({
      mode,
      scene,
      lastCheck,
      leads,
      crossScaleLeads,
      activePointmap,
      hasAutosave: true,
      error: null
    });

    if (this.runtime) {
      void writePlayAutosave(this.runtime.exportSave("Autosave"));
    }
  }

  private async navigateToStage(stage: LocationRef): Promise<void> {
    const token = ++this.stageToken;
    await applyStageLocation(stage, this.shell, {
      onScopeReady: scope => {
        if (token === this.stageToken) this.syncScope(scope);
      },
      onPointmapFocus: (markerId, nodeId) => {
        if (token === this.stageToken) this.update({ activePointmap: { markerId, nodeId } });
      }
    });
  }

  private syncScope(scope: string): void {
    if (!this.runtime) return;
    syncStoryWorldDeltas(this.runtime, scope, this.appliedScopes);
  }

  private applyLockState(mode: StoryShellMode, playOnly: boolean): void {
    const locked = playOnly || mode === "play" || mode === "cover";
    setStoryPlayLock(locked);
  }

  private cleanupOverlays(): void {
    setStoryClickInterceptor(null);
    setStoryPlayLock(false);
    removeStoryTriggerOverlay();
  }

  private update(patch: Partial<StoryPlayState>): void {
    this.state = { ...this.state, ...patch };
    for (const listener of this.listeners) listener(this.state);
  }
}
