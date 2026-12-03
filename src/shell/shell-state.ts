import type { GlobePickResult, SystemPick } from "@/bridge/globe-stage";
import {
  DEFAULT_PAINTER_OPTIONS,
  type OrogenPainterOptions,
  type OrogenPaletteId,
  type OrogenPhysicalLayer,
  type OrogenSeason
} from "@/bridge/orogen-layer-painter";
import { CivilizationRegenPipeline, OrogenGenerationPipeline } from "@/bridge/orogen-pipeline";
import { orogenService } from "@/bridge/orogen-service";
import {
  createDefaultOrogenSpec,
  type OrogenProgress,
  type OrogenQuality,
  type OrogenSpec,
  type OrogenWorldData
} from "@/bridge/orogen-spec";
import type { SkinSpec } from "@/bridge/skin/skin-spec";
import type { SystemToggles } from "@/bridge/system/system-layer";
import { adoptSystem, type SystemModel } from "@/bridge/system/system-model";
import type { ViewportModeBridge, WorldViewportMode } from "@/bridge/viewport-mode-bridge";
import type { PlanetWorldData, SkinWorldData, Surface } from "@/bridge/world-data";
import {
  type AstralPersistenceEnvelope,
  buildEnvelopeFromSkin,
  buildEnvelopeFromSpec,
  type EnvelopeExtras,
  registerAstralPersistenceProvider
} from "@/bridge/world-persistence";
import { registerMap } from "@/model/map-history";
import { Options } from "@/model/options/options-model";
import { AUTO_BURG_LIMIT } from "@/model/options/options-schema";
import { Hatches } from "@/renderers/hatches";
import { type LayerId, Layers } from "@/renderers/layers";
import { undraw } from "@/renderers/undraw";
import { setLivingWorld } from "@/renderers/view-mode";
import { applyGraphSize, fitMapToScreen } from "@/ui/map/canvas";
import { invokeActiveZooming, resetZoom } from "@/ui/map/zoom";
import { debounce } from "@/utils/common-utils";

export type ShellTabId = "create" | "layers" | "editors";

/** The point or sibling the inspector is showing. */
export type InspectedPick = GlobePickResult | SystemPick;

export type WorldPresetId = "earthlike" | "continents" | "pangaea" | "archipelago" | "oceanWorld";

export const WORLD_PRESETS: Record<
  WorldPresetId,
  {
    label: string;
    plates: Partial<OrogenSpec["plates"]>;
  }
> = {
  earthlike: {
    label: "Earth-like",
    plates: { count: 80, continents: 4, continentSizeVariety: 0.35, landCoverage: 0.3 }
  },
  continents: {
    label: "Continents",
    plates: { count: 75, continents: 6, continentSizeVariety: 0.45, landCoverage: 0.35 }
  },
  pangaea: {
    label: "Pangaea",
    plates: { count: 60, continents: 1, continentSizeVariety: 0.2, landCoverage: 0.38 }
  },
  archipelago: {
    label: "Archipelago",
    plates: { count: 100, continents: 10, continentSizeVariety: 0.65, landCoverage: 0.22 }
  },
  oceanWorld: {
    label: "Ocean World",
    plates: { count: 85, continents: 5, continentSizeVariety: 0.5, landCoverage: 0.14 }
  }
};

export interface ShellState {
  activeTab: ShellTabId;
  drawerOpen: boolean;
  preset: WorldPresetId;
  spec: OrogenSpec;
  painter: OrogenPainterOptions;
  mode: WorldViewportMode;
  cloudsEnabled: boolean;
  autoRotate: boolean;
  overlayOpacity: number;
  generating: boolean;
  progress: OrogenProgress | null;
  error: string | null;
  world: PlanetWorldData | null;
  inspectedPick: InspectedPick | null;
  /** the generated system around the active planet */
  system: SystemModel | null;
  viewLevel: "planet" | "system";
  selectedBodyId: string | null;
  survey: { done: number; total: number } | null;
  systemToggles: SystemToggles;
  civCultures: number;
  civStates: number;
  civReligions: number;
  civCultureSet: string;
  civDensity: number;
  civFreeBurgs: number;
  civProvincesRatio: number;
  civSizeVariety: number;
  civBurgs: number;
  realmSkyBurgs: boolean;
  realmUnderdarkBurgs: boolean;
  realmUnderwaterBurgs: boolean;
  realmTitanBurgs: boolean;
  realmHordeBurgs: boolean;
  wanderers: number;
  livingWorld: boolean;
}

export interface ShellControllerDeps {
  generatePlanet?: (
    spec: OrogenSpec,
    opts: { onProgress?: (progress: OrogenProgress) => void }
  ) => Promise<OrogenWorldData>;
  generateSkin?: (spec: SkinSpec, opts: { onProgress?: (progress: OrogenProgress) => void }) => Promise<SkinWorldData>;
  runFullPipeline?: (world: PlanetWorldData) => Promise<void>;
  runCivPipeline?: (world: PlanetWorldData, civSeed: string) => Promise<void>;
}

const DEFAULT_FMG_OVERLAY_LAYERS: LayerId[] = ["states", "borders", "routes", "burgIcons", "labels", "markers"];

export class AstralShellController {
  private state: ShellState;
  private readonly listeners = new Set<(state: ShellState) => void>();
  private viewportBridge: ViewportModeBridge | null = null;
  private unsubscribeLayers: (() => void) | null = null;
  private readonly deps: Required<ShellControllerDeps>;

  private readonly scheduleOverlayRefresh = debounce(() => {
    void this.viewportBridge?.refreshFmgLayers();
  }, 120);

  constructor(deps: ShellControllerDeps = {}) {
    this.deps = {
      generatePlanet: deps.generatePlanet ?? ((spec, opts) => orogenService.generate(spec, opts)),
      generateSkin:
        deps.generateSkin ??
        ((spec, opts) => {
          return orogenService.generateSkin(spec, opts);
        }),
      runFullPipeline:
        deps.runFullPipeline ??
        (async world => {
          await OrogenGenerationPipeline.run({ world });
        }),
      runCivPipeline:
        deps.runCivPipeline ??
        (async (world, civSeed) => {
          await CivilizationRegenPipeline.run({ world, civSeed });
        })
    };

    const defaultSpec = createDefaultOrogenSpec("Astral-1", {
      quality: "fast",
      plates: WORLD_PRESETS.earthlike.plates
    });

    this.state = {
      activeTab: "create",
      drawerOpen: true,
      preset: "earthlike",
      spec: defaultSpec,
      painter: { ...DEFAULT_PAINTER_OPTIONS },
      mode: "globe3d",
      cloudsEnabled: true,
      autoRotate: false,
      overlayOpacity: 0.78,
      generating: false,
      progress: null,
      error: null,
      world: null,
      inspectedPick: null,
      system: null,
      viewLevel: "planet",
      selectedBodyId: null,
      survey: null,
      systemToggles: { orbits: true, labels: true, habitableZone: true },
      civCultures: 12,
      civStates: 20,
      civReligions: 7,
      civCultureSet: "world",
      civDensity: 5,
      civFreeBurgs: 0,
      civProvincesRatio: 20,
      civSizeVariety: 4,
      civBurgs: AUTO_BURG_LIMIT,
      realmSkyBurgs: false,
      realmUnderdarkBurgs: false,
      realmUnderwaterBurgs: false,
      realmTitanBurgs: false,
      realmHordeBurgs: false,
      wanderers: 2,
      livingWorld: false
    };
  }

  getState(): ShellState {
    return this.state;
  }

  subscribe(listener: (state: ShellState) => void): () => void {
    this.listeners.add(listener);
    listener(this.state);
    return () => this.listeners.delete(listener);
  }

  registerPersistence(): () => void {
    return registerAstralPersistenceProvider({
      getEnvelope: () => this.getPersistenceEnvelope(),
      applyLoadedEnvelope: async envelope => {
        if (envelope) {
          await this.restoreFromPersistence(envelope);
        } else {
          await this.clearOrogenWorld();
        }
      }
    });
  }

  getPersistenceEnvelope(): AstralPersistenceEnvelope | null {
    const world = this.state.world;
    if (!world) return null;
    const extras: EnvelopeExtras = {
      painter: this.state.painter,
      mode: this.state.mode,
      cloudsEnabled: this.state.cloudsEnabled,
      overlayOpacity: this.state.overlayOpacity,
      civCultures: this.state.civCultures,
      civStates: this.state.civStates,
      civReligions: this.state.civReligions,
      civCultureSet: this.state.civCultureSet,
      civDensity: this.state.civDensity,
      civFreeBurgs: this.state.civFreeBurgs,
      civProvincesRatio: this.state.civProvincesRatio,
      civSizeVariety: this.state.civSizeVariety,
      civBurgs: this.state.civBurgs,
      realmSkyBurgs: this.state.realmSkyBurgs,
      realmUnderdarkBurgs: this.state.realmUnderdarkBurgs,
      realmUnderwaterBurgs: this.state.realmUnderwaterBurgs,
      realmTitanBurgs: this.state.realmTitanBurgs,
      realmHordeBurgs: this.state.realmHordeBurgs,
      wanderers: this.state.wanderers,
      livingWorld: this.state.livingWorld
    };
    if (world.kind === "skin") return buildEnvelopeFromSkin(world.spec, extras);
    const resolvedSpec: OrogenSpec = {
      ...world.spec,
      antimeridianLon: world.antimeridianLon
    };
    return buildEnvelopeFromSpec(resolvedSpec, extras);
  }

  async restoreFromPersistence(envelope: AstralPersistenceEnvelope): Promise<PlanetWorldData | null> {
    this.resetSystemState();
    const painter: OrogenPainterOptions = { ...DEFAULT_PAINTER_OPTIONS, ...envelope.painter };
    const cloudsEnabled = envelope.cloudsEnabled ?? this.state.cloudsEnabled;
    const overlayOpacity = envelope.overlayOpacity ?? this.state.overlayOpacity;

    this.update({
      ...(envelope.orogenSpec ? { spec: envelope.orogenSpec } : {}),
      painter,
      cloudsEnabled,
      overlayOpacity,
      ...(envelope.civCultures !== undefined ? { civCultures: envelope.civCultures } : {}),
      ...(envelope.civStates !== undefined ? { civStates: envelope.civStates } : {}),
      ...(envelope.civReligions !== undefined ? { civReligions: envelope.civReligions } : {}),
      ...(envelope.civCultureSet !== undefined ? { civCultureSet: envelope.civCultureSet } : {}),
      ...(envelope.civDensity !== undefined ? { civDensity: envelope.civDensity } : {}),
      ...(envelope.civFreeBurgs !== undefined ? { civFreeBurgs: envelope.civFreeBurgs } : {}),
      ...(envelope.civProvincesRatio !== undefined ? { civProvincesRatio: envelope.civProvincesRatio } : {}),
      ...(envelope.civSizeVariety !== undefined ? { civSizeVariety: envelope.civSizeVariety } : {}),
      ...(envelope.civBurgs !== undefined ? { civBurgs: envelope.civBurgs } : {}),
      ...(envelope.realmSkyBurgs !== undefined ? { realmSkyBurgs: envelope.realmSkyBurgs } : {}),
      ...(envelope.realmUnderdarkBurgs !== undefined ? { realmUnderdarkBurgs: envelope.realmUnderdarkBurgs } : {}),
      ...(envelope.realmUnderwaterBurgs !== undefined ? { realmUnderwaterBurgs: envelope.realmUnderwaterBurgs } : {}),
      ...(envelope.realmTitanBurgs !== undefined ? { realmTitanBurgs: envelope.realmTitanBurgs } : {}),
      ...(envelope.realmHordeBurgs !== undefined ? { realmHordeBurgs: envelope.realmHordeBurgs } : {}),
      ...(envelope.wanderers !== undefined ? { wanderers: envelope.wanderers } : {}),
      ...(envelope.livingWorld !== undefined ? { livingWorld: envelope.livingWorld } : {}),
      generating: true,
      error: null,
      progress: { stage: "cache", pct: 15, label: "Restoring planet from cache..." }
    });

    if (envelope.livingWorld !== undefined) {
      setLivingWorld(envelope.livingWorld);
    }

    try {
      const world = envelope.skin
        ? await this.deps.generateSkin(envelope.skin, {
            onProgress: progress => this.update({ progress })
          })
        : await this.deps.generatePlanet(envelope.orogenSpec!, {
            onProgress: progress => this.update({ progress })
          });

      this.viewportBridge?.setWorld(world, painter);
      this.viewportBridge?.getGlobeStage().setClouds(cloudsEnabled);
      this.viewportBridge?.getGlobeStage().setOverlayOptions({ opacity: overlayOpacity, visible: true });
      await this.viewportBridge?.refreshFmgLayers();

      if (envelope.mode && envelope.mode !== this.state.mode) {
        await this.setMode(envelope.mode);
      }

      this.update({
        world,
        generating: false,
        progress: { stage: "done", pct: 100, label: "World restored" }
      });
      return world;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.update({ generating: false, error: message, progress: null });
      return null;
    }
  }

  async clearOrogenWorld(): Promise<void> {
    this.resetSystemState();
    this.viewportBridge?.clearWorld();
    this.update({
      world: null,
      inspectedPick: null,
      progress: null,
      error: null
    });
    if (this.state.mode === "globe3d") {
      await this.setMode("map2d");
    }
  }

  attachViewportBridge(bridge: ViewportModeBridge): void {
    this.viewportBridge = bridge;
    bridge.getGlobeStage().setClouds(this.state.cloudsEnabled);
    bridge.getGlobeStage().setAutoRotate(this.state.autoRotate);
    bridge.getGlobeStage().setOverlayOptions({ opacity: this.state.overlayOpacity, visible: true });

    if (!this.unsubscribeLayers && typeof Layers !== "undefined") {
      this.unsubscribeLayers = Layers.subscribe(() => {
        if (this.state.world && !this.state.generating) {
          this.scheduleOverlayRefresh();
        }
      });
    }
  }

  getViewportBridge(): ViewportModeBridge | null {
    return this.viewportBridge;
  }

  setTab(tab: ShellTabId): void {
    this.update({ activeTab: tab, drawerOpen: true });
  }

  setDrawerOpen(open: boolean): void {
    this.update({ drawerOpen: open });
  }

  toggleDrawer(): void {
    this.update({ drawerOpen: !this.state.drawerOpen });
  }

  setPreset(preset: WorldPresetId): void {
    const patch = WORLD_PRESETS[preset].plates;
    this.update({
      preset,
      spec: {
        ...this.state.spec,
        plates: { ...this.state.spec.plates, ...patch }
      }
    });
  }

  updateSpec(patch: {
    seed?: string;
    quality?: OrogenQuality;
    plates?: Partial<OrogenSpec["plates"]>;
    sculpt?: Partial<OrogenSpec["sculpt"]>;
    climate?: Partial<OrogenSpec["climate"]>;
  }): void {
    this.update({
      spec: {
        ...this.state.spec,
        ...(patch.seed !== undefined ? { seed: patch.seed } : {}),
        ...(patch.quality !== undefined ? { quality: patch.quality } : {}),
        plates: { ...this.state.spec.plates, ...patch.plates },
        sculpt: { ...this.state.spec.sculpt, ...patch.sculpt },
        climate: { ...this.state.spec.climate, ...patch.climate }
      }
    });
  }

  updateCivilizationOptions(patch: {
    cultures?: number;
    states?: number;
    religions?: number;
    cultureSet?: string;
    density?: number;
    freeBurgs?: number;
    provincesRatio?: number;
    sizeVariety?: number;
    burgs?: number;
    realmSkyBurgs?: boolean;
    realmUnderdarkBurgs?: boolean;
    realmUnderwaterBurgs?: boolean;
    realmTitanBurgs?: boolean;
    realmHordeBurgs?: boolean;
    wanderers?: number;
    livingWorld?: boolean;
  }): void {
    this.update({
      ...(patch.cultures !== undefined ? { civCultures: patch.cultures } : {}),
      ...(patch.states !== undefined ? { civStates: patch.states } : {}),
      ...(patch.religions !== undefined ? { civReligions: patch.religions } : {}),
      ...(patch.cultureSet !== undefined ? { civCultureSet: patch.cultureSet } : {}),
      ...(patch.density !== undefined ? { civDensity: patch.density } : {}),
      ...(patch.freeBurgs !== undefined ? { civFreeBurgs: patch.freeBurgs } : {}),
      ...(patch.provincesRatio !== undefined ? { civProvincesRatio: patch.provincesRatio } : {}),
      ...(patch.sizeVariety !== undefined ? { civSizeVariety: patch.sizeVariety } : {}),
      ...(patch.burgs !== undefined ? { civBurgs: patch.burgs } : {}),
      ...(patch.realmSkyBurgs !== undefined ? { realmSkyBurgs: patch.realmSkyBurgs } : {}),
      ...(patch.realmUnderdarkBurgs !== undefined ? { realmUnderdarkBurgs: patch.realmUnderdarkBurgs } : {}),
      ...(patch.realmUnderwaterBurgs !== undefined ? { realmUnderwaterBurgs: patch.realmUnderwaterBurgs } : {}),
      ...(patch.realmTitanBurgs !== undefined ? { realmTitanBurgs: patch.realmTitanBurgs } : {}),
      ...(patch.realmHordeBurgs !== undefined ? { realmHordeBurgs: patch.realmHordeBurgs } : {}),
      ...(patch.wanderers !== undefined ? { wanderers: patch.wanderers } : {}),
      ...(patch.livingWorld !== undefined ? { livingWorld: patch.livingWorld } : {})
    });
    if (patch.livingWorld !== undefined) {
      setLivingWorld(patch.livingWorld);
    }
  }

  randomizeSeed(): string {
    const seed = `Astral-${Math.floor(100000 + Math.random() * 900000)}`;
    this.updateSpec({ seed });
    return seed;
  }

  setInspectedPick(pick: InspectedPick | null): void {
    this.update({ inspectedPick: pick });
  }

  setPhysicalLayer(patch: Partial<OrogenPainterOptions>): void {
    const painter = { ...this.state.painter, ...patch };
    this.update({ painter });
    this.viewportBridge?.updatePhysicalOptions(painter);
  }

  setPhysicalLayerId(layer: OrogenPhysicalLayer): void {
    this.setPhysicalLayer({ layer });
  }

  setPalette(palette: OrogenPaletteId): void {
    this.setPhysicalLayer({ palette });
  }

  setSeason(season: OrogenSeason): void {
    this.setPhysicalLayer({ season });
  }

  setCloudsEnabled(enabled: boolean): void {
    this.update({ cloudsEnabled: enabled });
    this.viewportBridge?.getGlobeStage().setClouds(enabled);
  }

  setAutoRotate(enabled: boolean): void {
    this.update({ autoRotate: enabled });
    this.viewportBridge?.getGlobeStage().setAutoRotate(enabled);
  }

  setOverlayOpacity(opacity: number): void {
    const clamped = Math.max(0, Math.min(1, opacity));
    this.update({ overlayOpacity: clamped });
    this.viewportBridge?.getGlobeStage().setOverlayOptions({ opacity: clamped });
  }

  toggleFmgLayer(layerId: LayerId): void {
    if (typeof Layers === "undefined") return;
    Layers.toggle(layerId);
    void this.viewportBridge?.refreshFmgLayers();
    this.emit();
  }

  setFmgOverlaysVisible(visible: boolean): void {
    if (typeof Layers !== "undefined") {
      if (visible) {
        Layers.show(...DEFAULT_FMG_OVERLAY_LAYERS);
      } else {
        for (const id of DEFAULT_FMG_OVERLAY_LAYERS) Layers.hide(id);
      }
    }
    this.viewportBridge?.getGlobeStage().setOverlayOptions({ visible });
    void this.viewportBridge?.refreshFmgLayers();
    this.emit();
  }

  async setMode(mode: WorldViewportMode): Promise<void> {
    if (this.state.mode === mode) return;
    if (mode === "map2d" && this.state.viewLevel === "system") this.returnToPlanet();
    this.update({ mode });
    await this.viewportBridge?.setMode(mode);
  }

  /** Build the system around the active planet on first use, and hand it to the stage. */
  ensureSystem(): SystemModel | null {
    if (this.state.system) return this.state.system;
    const world = this.state.world;
    if (!world) return null;
    const surface: Surface =
      world.kind === "skin" ? { kind: "skin", spec: world.spec } : { kind: "orogen", spec: world.spec };
    const model = adoptSystem(surface);
    this.update({ system: model });
    this.viewportBridge?.getGlobeStage().setSystem(model);
    return model;
  }

  async zoomToSystem(): Promise<void> {
    if (!this.state.world || this.state.generating) return;
    if (this.state.mode !== "globe3d") await this.setMode("globe3d");
    const model = this.ensureSystem();
    if (!model) return;
    this.viewportBridge?.getGlobeStage().flyToSystem();
    this.update({ viewLevel: "system" });
  }

  returnToPlanet(): void {
    if (this.state.viewLevel !== "system") return;
    this.viewportBridge?.getGlobeStage().returnToPlanet();
    this.update({ viewLevel: "planet", selectedBodyId: null });
  }

  setSystemToggle(patch: Partial<SystemToggles>): void {
    const systemToggles = { ...this.state.systemToggles, ...patch };
    this.update({ systemToggles });
    this.viewportBridge?.getGlobeStage().setSystemToggles(systemToggles);
  }

  setSurveyProgress(done: number, total: number): void {
    this.update({ survey: total > 0 ? { done, total } : null });
  }

  setSelectedBody(bodyId: string | null): void {
    this.update({ selectedBodyId: bodyId });
  }

  async sync2dToGlobe(): Promise<void> {
    await this.viewportBridge?.refreshFmgLayers();
  }

  async generateWorld(seedOverride?: string): Promise<OrogenWorldData | null> {
    if (this.state.generating) return null;

    this.resetSystemState();
    if (seedOverride !== undefined) {
      this.updateSpec({ seed: seedOverride });
    }

    this.applyCivOptionsToFmg();
    this.update({
      generating: true,
      error: null,
      progress: { stage: "starting", pct: 1, label: "Initializing planet engine..." }
    });

    try {
      const world = await this.deps.generatePlanet(this.state.spec, {
        onProgress: progress => this.update({ progress })
      });

      this.update({ progress: { stage: "fmg", pct: 94, label: "Generating civilizations & RPG world..." } });
      await this.runWithDomSync(async () => {
        await this.deps.runFullPipeline(world);
      });

      this.viewportBridge?.setWorld(world, this.state.painter);
      await this.viewportBridge?.refreshFmgLayers();

      this.update({
        world,
        generating: false,
        progress: { stage: "done", pct: 100, label: "World ready" }
      });
      return world;
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") {
        this.update({ generating: false, progress: null });
        return null;
      }
      const message = error instanceof Error ? error.message : String(error);
      this.update({ generating: false, error: message, progress: null });
      return null;
    }
  }

  async regenerateCivilization(civSeed?: string): Promise<void> {
    const world = this.state.world;
    if (!world || this.state.generating) return;

    this.applyCivOptionsToFmg();
    const seed = civSeed ?? `${world.spec.seed}:${Date.now()}`;
    this.update({
      generating: true,
      error: null,
      progress: { stage: "civ", pct: 50, label: "Regenerating cultures, realms & RPG world..." }
    });

    try {
      await this.runWithDomSync(async () => {
        await this.deps.runCivPipeline(world, seed);
      });
      await this.viewportBridge?.refreshFmgLayers();
      this.update({
        generating: false,
        progress: { stage: "done", pct: 100, label: "Civilization updated" }
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.update({ generating: false, error: message, progress: null });
    }
  }

  private applyCivOptionsToFmg(): void {
    if (typeof options === "undefined") return;
    const generation = options.generation;
    generation.cultures.limit = this.state.civCultures;
    generation.cultures.set = this.state.civCultureSet;
    generation.cultures.sizeVariety = this.state.civSizeVariety;
    generation.graph.density = this.state.civDensity;
    generation.states.limit = this.state.civStates;
    generation.states.freeBurgs = this.state.civFreeBurgs;
    generation.states.sizeVariety = this.state.civSizeVariety;
    generation.provinces.ratio = this.state.civProvincesRatio;
    generation.religions.limit = this.state.civReligions;
    generation.burgs.limit = this.state.civBurgs;
    const population = options.map.population;
    population.skyBurgs = this.state.realmSkyBurgs;
    population.underdarkBurgs = this.state.realmUnderdarkBurgs;
    population.underwaterBurgs = this.state.realmUnderwaterBurgs;
    population.titanBurgs = this.state.realmTitanBurgs;
    population.hordeBurgs = this.state.realmHordeBurgs;
    population.wanderers = this.state.wanderers;
    setLivingWorld(this.state.livingWorld);
  }

  private async runWithDomSync(task: () => Promise<void>): Promise<void> {
    const hasDom = typeof document !== "undefined" && Boolean(document.getElementById("map"));
    if (hasDom) {
      resetZoom(0);
      undraw();
    }

    await task();

    if (hasDom) {
      applyGraphSize();
      Hatches.sync();
      Options.persist();
      if (document.getElementById("optionsContent")) {
        const { syncOptionInputs } = await import("@/app/chrome/tabs/options-tab");
        syncOptionInputs();
      }
      registerMap();
      if (!Layers.state.active.length) {
        Layers.show(...DEFAULT_FMG_OVERLAY_LAYERS);
      }
      Layers.drawAll();
      fitMapToScreen();
      invokeActiveZooming();
    }
  }

  private update(patch: Partial<ShellState>): void {
    this.state = { ...this.state, ...patch };
    this.emit();
  }

  private resetSystemState(): void {
    if (!this.state.system && this.state.viewLevel === "planet" && !this.state.survey) return;
    this.viewportBridge?.getGlobeStage().clearSystem();
    this.update({ system: null, viewLevel: "planet", selectedBodyId: null, survey: null });
  }

  private emit(): void {
    for (const listener of this.listeners) {
      listener(this.state);
    }
  }
}

export const astralShell = new AstralShellController();
