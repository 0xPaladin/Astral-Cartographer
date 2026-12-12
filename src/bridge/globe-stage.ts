import { GlobeView } from "@orogen/v2/js/app/globe-view.js";
import { cloudFields, cloudStorms } from "@orogen/v2/js/view/clouds.js";
import * as THREE from "three";
import type { SectorVessel } from "@/model/astral/sector-vessels";
import { Pack } from "@/model/graph/pack-generator";
import { Icons } from "@/model/icons";
import type { Belt } from "@/model/physical/astral-system/system";
import { formationTokens } from "@/model/political/astral-forces";
import { isSurfaceBurg } from "@/model/political/burgs-generator";
import { Factions } from "@/model/political/factions-generator";
import { Military } from "@/model/political/military-generator";
import { isAstralMilitaryUnits } from "@/model/political/military-units";
import { Characters } from "@/model/society/characters";
import type { CelestialBody } from "@/model/system/solar-system";
import type { SystemStructure } from "@/model/system/system-structures";
import type { OrogenRegionRaster } from "@/model/system/world-regions";
import { getMarkerContent } from "@/renderers/draw-markers";
import { Layers } from "@/renderers/layers";
import type { Faction } from "@/types/factions";
import { log } from "@/utils/logger";
import { compositeFmgOverlayToCanvas } from "./fmg-overlay-compositor";
import {
  DETAIL_SLOT,
  detailAvailable,
  detailPaintedLayer,
  detailPayloadOf,
  type OrogenDetailPayload,
  OrogenDetailService,
  type OrogenDetailTile,
  OrogenDetailTiles,
  OrogenTileLayers,
  paintDetailTile
} from "./orogen-detail";
import { DEFAULT_PAINTER_OPTIONS, type OrogenPainterOptions, paintOrogenPhysicalCanvas } from "./orogen-layer-painter";
import { orogenService } from "./orogen-service";
import { inspectOrogenPoint, type OrogenCellInspection } from "./resource-bridge";
import { SystemLayer } from "./system/system-layer";
import {
  bodySwatchColor,
  extractRegionTerrainRaster,
  paintWorldCanvas,
  worldCenterLonDeg,
  worldPalette
} from "./system/system-look";
import { isLandable, type SystemModel, surfaceForBody, surfacePreviewKey } from "./system/system-model";
import { SYSTEM_SCALE, systemTierMix } from "./system/system-scale";
import type { PlanetWorldData } from "./world-data";
import { isSkinWorld } from "./world-data";
import { fmgPointToLonLat, lonLatToFmgPoint } from "./world-projection";

export interface GlobePickResult {
  kind: "cell";
  lonDeg: number;
  latDeg: number;
  fmgX: number;
  fmgY: number;
  cellId: number;
  burgId: number;
  stateId: number;
  cultureId: number;
  orogen: OrogenCellInspection;
  clientX: number;
  clientY: number;
}

/** A sibling body, belt, or structure under the pointer, while the system tier is showing. */
export type SystemPick =
  | { kind: "body"; body: CelestialBody; clientX: number; clientY: number }
  | { kind: "belt"; belt: Belt; clientX: number; clientY: number }
  | { kind: "structure"; structure: SystemStructure; clientX: number; clientY: number }
  | { kind: "vessel"; vessel: SectorVessel; clientX: number; clientY: number };

export type HoverPick = GlobePickResult | SystemPick | null;

export interface GlobePinItem {
  id: string;
  /** the visible text of the pin; empty shows none */
  label: string;
  /** hover tooltip, when it differs from the label */
  title?: string;
  lonDeg: number;
  latDeg: number;
  kind: "capital" | "burg" | "state" | "marker" | "military" | "factionHq" | "factionOutpost" | "character";
  color?: string;
  /** inline svg or glyph markup drawn before the label (icon art, faction emblem) */
  icon?: string;
  /** a short value drawn after the icon (regiment total, outpost tier) */
  value?: string;
}

export interface GlobeStageOptions {
  container: HTMLElement;
  onHover?: (pick: HoverPick) => void;
  onClick?: (pick: HoverPick) => void;
  /** survey progress of a system's sibling previews */
  onSurveyProgress?: (done: number, total: number) => void;
  /** fast terrain-only preview painted for a system body, shared with the 2D chart and region map */
  onBodyPreview?: (
    systemSeed: string,
    bodyId: string,
    canvas: HTMLCanvasElement,
    centerLonDeg: number,
    previewKey: string,
    terrain?: OrogenRegionRaster
  ) => void;
  /** the system clock, reported while orbital motion runs */
  onSystemTime?: (years: number) => void;
  onSystemFactionClick?: (factionId: string) => void;
  onSystemCharacterClick?: (characterId: string) => void;
  textureWidth?: number;
}

const DEG_TO_RAD = Math.PI / 180;

/** where a faction's HQ sits: its burg, its marker, or its cell */
function factionHqCoords(faction: Faction): [number, number] | undefined {
  if (faction.hq.burgId && pack.burgs?.[faction.hq.burgId]) {
    const burg = pack.burgs[faction.hq.burgId];
    return [burg.x, burg.y];
  }
  if (faction.hq.markerId !== undefined && pack.markers?.[faction.hq.markerId]) {
    const marker = pack.markers[faction.hq.markerId];
    return [marker.x, marker.y];
  }
  if (pack.cells?.p?.[faction.hq.cell]) return pack.cells.p[faction.hq.cell];
  return undefined;
}

export function globeUvToLonLat(u: number, v: number): [lonDeg: number, latDeg: number] {
  const lonDeg = u * 360 - 180;
  const latDeg = (v - 0.5) * 180;
  return [lonDeg, latDeg];
}

export function lonLatToUnitSphere(lonDeg: number, latDeg: number): [number, number, number] {
  const lat = latDeg * DEG_TO_RAD;
  const lon = lonDeg * DEG_TO_RAD;
  return [Math.cos(lat) * Math.cos(lon), Math.sin(lat), -Math.cos(lat) * Math.sin(lon)];
}

/**
 * Persistent Orogen V2 3D Globe viewport with a synchronized transparent FMG overlay sphere,
 * raycasted geographic + FMG cell picking, and crisp screen-space projected pins/labels.
 */
export class GlobeStage {
  private readonly container: HTMLElement;
  private readonly glCanvas: HTMLCanvasElement;
  private readonly pinsLayer: HTMLDivElement;
  private baseCanvas: HTMLCanvasElement;
  private seaMaskCanvas: HTMLCanvasElement;
  private overlayCanvas: HTMLCanvasElement;
  private readonly globeView: GlobeView;
  private overlayTexture: THREE.CanvasTexture;
  private readonly overlayMaterial: THREE.MeshBasicMaterial;
  private readonly overlayMesh: THREE.Mesh;

  private world: PlanetWorldData | null = null;
  private painterOpts: OrogenPainterOptions = { ...DEFAULT_PAINTER_OPTIONS };
  private cloudsEnabled = false;
  private overlayVisible = true;
  private overlayOpacity = 1;
  private systemLayer: SystemLayer;
  private systemModel: SystemModel | null = null;
  private activeBodyId: string | null = null;
  private pins: GlobePinItem[] = [];
  private pinEls = new Map<string, HTMLDivElement>();
  private rafId: number | null = null;
  private pointerDownPos: [number, number] | null = null;
  private disposed = false;
  private readonly maxTextureWidth: number;
  private detailService: OrogenDetailService | null = null;
  private detailTiles: OrogenDetailTiles | null = null;
  private detailLayers: OrogenTileLayers | null = null;
  private detailPayload: OrogenDetailPayload | null = null;
  private detailWantedAt = 0;
  private previewedActiveKey: string | null = null;

  private readonly onHover?: (pick: HoverPick) => void;
  private readonly onClick?: (pick: HoverPick) => void;
  private readonly onSurveyProgress?: (done: number, total: number) => void;
  private readonly onBodyPreview?: GlobeStageOptions["onBodyPreview"];
  private readonly previewCache = new Map<
    string,
    { canvas: HTMLCanvasElement; centerLonDeg: number; terrain: OrogenRegionRaster }
  >();
  private readonly projVec = new THREE.Vector3();
  private readonly camDir = new THREE.Vector3();

  constructor(options: GlobeStageOptions) {
    this.container = options.container;
    this.onHover = options.onHover;
    this.onClick = options.onClick;
    this.onSurveyProgress = options.onSurveyProgress;
    this.onBodyPreview = options.onBodyPreview;

    const texW = options.textureWidth ?? 2048;
    const texH = texW >> 1;
    this.maxTextureWidth = options.textureWidth ?? 4096;

    this.glCanvas = document.createElement("canvas");
    this.glCanvas.className = "astral-globe-canvas";
    Object.assign(this.glCanvas.style, {
      position: "absolute",
      inset: "0",
      width: "100%",
      height: "100%",
      display: "block"
    });

    this.pinsLayer = document.createElement("div");
    this.pinsLayer.className = "astral-globe-pins";
    Object.assign(this.pinsLayer.style, {
      position: "absolute",
      inset: "0",
      pointerEvents: "none",
      overflow: "hidden"
    });

    this.container.append(this.glCanvas, this.pinsLayer);

    this.baseCanvas = document.createElement("canvas");
    this.baseCanvas.width = texW;
    this.baseCanvas.height = texH;

    this.seaMaskCanvas = document.createElement("canvas");
    this.seaMaskCanvas.width = texW;
    this.seaMaskCanvas.height = texH;

    this.overlayCanvas = document.createElement("canvas");
    this.overlayCanvas.width = texW;
    this.overlayCanvas.height = texH;

    this.globeView = new GlobeView(this.glCanvas, this.baseCanvas, { space: true });
    this.globeView.setSmooth(true);
    this.globeView.controls.autoRotateSpeed = 0.45;

    this.overlayTexture = this.createOverlayTexture(this.overlayCanvas);

    this.overlayMaterial = new THREE.MeshBasicMaterial({
      map: this.overlayTexture,
      transparent: true,
      depthWrite: false,
      opacity: 1
    });

    // Apply the identical spherical texture lookup as Orogen's globe so borders/routes stay pin-sharp at poles.
    this.overlayMaterial.onBeforeCompile = shader => {
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vOverlaySphere;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvOverlaySphere = position;");
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vOverlaySphere;")
        .replace(
          "#include <map_fragment>",
          `vec3 osd = normalize(vOverlaySphere);
    vec2 otc = vec2(fract(atan(osd.z, -osd.x) / 6.283185307179586), 1.0 - acos(clamp(osd.y, -1.0, 1.0)) / 3.141592653589793);
    vec2 ogx = dFdx(otc), ogy = dFdy(otc);
    ogx.x -= floor(ogx.x + 0.5); ogy.x -= floor(ogy.x + 0.5);
    float ocl = max(sqrt(max(0.0, 1.0 - osd.y * osd.y)), 0.02);
    ogx.x *= ocl; ogy.x *= ocl;
#ifdef USE_MAP
    vec4 sampledDiffuseColor = textureGrad(map, otc, ogx, ogy);
    diffuseColor *= sampledDiffuseColor;
#endif`
        );
    };

    this.overlayMesh = new THREE.Mesh(new THREE.SphereGeometry(1.001, 128, 64), this.overlayMaterial);
    this.overlayMesh.renderOrder = 1;
    this.globeView.scene.add(this.overlayMesh);

    this.systemLayer = new SystemLayer(this.globeView, {
      container: this.container,
      onTime: options.onSystemTime,
      onFactionClick: options.onSystemFactionClick,
      onCharacterClick: options.onSystemCharacterClick
    });

    this.bindPointerEvents();
    this.globeView.resize(true);
    this.startLoop();
  }

  setVisible(visible: boolean): void {
    this.glCanvas.style.display = visible ? "block" : "none";
    this.pinsLayer.style.display = visible ? "block" : "none";
    this.globeView.controls.enabled = visible;
    if (visible) {
      this.globeView.resize(true);
      this.globeView.render();
      this.updatePinPositions();
    }
  }

  setWorld(world: PlanetWorldData, painterOpts?: Partial<OrogenPainterOptions>): void {
    this.clearSystem();
    this.world = world;
    this.previewedActiveKey = null;
    if (painterOpts) this.painterOpts = { ...this.painterOpts, ...painterOpts };
    this.resizeTexture(world.raster.w);
    this.resetDetail();
    this.repaintPhysical();
    this.syncClouds();
    this.refreshPinsFromPack();
  }

  clearWorld(): void {
    this.world = null;
    this.previewedActiveKey = null;
    this.detailPayload = null;
    this.detailTiles?.reset(null, 0);
    this.detailLayers?.clear();
    this.baseCanvas.getContext("2d")?.clearRect(0, 0, this.baseCanvas.width, this.baseCanvas.height);
    this.overlayCanvas.getContext("2d")?.clearRect(0, 0, this.overlayCanvas.width, this.overlayCanvas.height);
    this.overlayTexture.needsUpdate = true;
    this.globeView.setClouds({ on: false, fields: null, storms: null, drift: false, lit: true, shadow: true });
    this.globeView.setSeaMask(null);
    this.globeView.textureChanged();
    this.setPins([]);
    this.globeView.render();
  }

  updatePhysicalOptions(opts: Partial<OrogenPainterOptions>): void {
    this.painterOpts = { ...this.painterOpts, ...opts };
    if (this.world) {
      this.repaintPhysical();
      this.syncClouds();
    }
  }

  setOverlayOptions(opts: { visible?: boolean; opacity?: number }): void {
    if (opts.visible !== undefined) {
      this.overlayVisible = opts.visible;
      this.overlayMesh.visible = opts.visible;
    }
    if (opts.opacity !== undefined) {
      this.overlayOpacity = Math.max(0, Math.min(1, opts.opacity));
    }
    this.overlayMaterial.opacity = this.overlayVisible ? this.overlayOpacity * (1 - this.systemMix()) : 0;
    this.globeView.render();
  }

  /** The solar system drawn around the active world; the camera can now leave the planet tier. */
  setSystem(
    model: SystemModel,
    activeBodyId: string = model.homeworldId,
    textures?: Map<string, HTMLCanvasElement>
  ): void {
    this.systemModel = model;
    this.activeBodyId = activeBodyId;
    this.globeView.controls.maxDistance = SYSTEM_SCALE.maxDistance;
    this.globeView.camera.far = SYSTEM_SCALE.farPlane;
    this.globeView.camera.updateProjectionMatrix();
    this.systemLayer.setModel(model, activeBodyId);
    if (textures) {
      for (const [bodyId, canvas] of textures) this.systemLayer.setBodyTexture(bodyId, canvas);
    }
    for (const body of model.bodies) {
      if (!isLandable(body) || textures?.has(body.id)) continue;
      const surface = surfaceForBody(model, body, "preview");
      if (!surface) continue;
      const key = surfacePreviewKey(surface);
      const cached = this.previewCache.get(key);
      if (!cached) continue;
      this.previewCache.delete(key);
      this.previewCache.set(key, cached);
      if (body.id !== activeBodyId) this.systemLayer.setBodyTexture(body.id, cached.canvas);
      this.onBodyPreview?.(model.systemSeed, body.id, cached.canvas, cached.centerLonDeg, key, cached.terrain);
    }
    if (this.world === null) {
      const activeBody = model.bodies.find(body => body.id === activeBodyId);
      const activeSurface = activeBody ? surfaceForBody(model, activeBody, "preview") : null;
      const activeKey = activeSurface ? surfacePreviewKey(activeSurface) : null;
      if (activeBody && this.previewedActiveKey !== activeKey) this.paintPlaceholderSphere(activeBody);
    }
    void this.loadPreviews(model);
    this.globeView.textureChanged();
  }

  /** Fly the camera in from the system tier to the newly active world. */
  landOnBody(): void {
    this.systemLayer.resetHome();
    this.systemLayer.flyIn();
  }

  setSystemTime(years: number): void {
    this.systemLayer.setTime(years);
    this.globeView.textureChanged();
  }

  setSystemMotion(on: boolean): void {
    this.systemLayer.setMotion(on);
  }

  clearSystem(): void {
    this.systemModel = null;
    this.activeBodyId = null;
    this.systemLayer.clear();
    if (this.globeView.camera.position.length() > SYSTEM_SCALE.vendorMaxDistance) {
      this.globeView.camera.position.setLength(SYSTEM_SCALE.homeDistance);
      this.globeView.zoomTo = SYSTEM_SCALE.homeDistance;
      this.globeView.controls.update();
    }
    this.globeView.controls.maxDistance = SYSTEM_SCALE.vendorMaxDistance;
    this.globeView.camera.far = 200;
    this.globeView.camera.updateProjectionMatrix();
    this.overlayMaterial.opacity = this.overlayVisible ? this.overlayOpacity : 0;
    this.pinsLayer.style.opacity = "1";
    this.globeView.textureChanged();
  }

  flyToSystem(): void {
    this.systemLayer.flyOut();
  }

  focusSystemBody(bodyId: string): void {
    this.systemLayer.focusBody(bodyId);
  }

  returnToPlanet(): void {
    this.systemLayer.flyIn();
  }

  setSystemToggles(toggles: Parameters<SystemLayer["setToggles"]>[0]): void {
    this.systemLayer.setToggles(toggles);
    this.globeView.textureChanged();
  }

  setClouds(enabled: boolean): void {
    this.cloudsEnabled = enabled;
    this.syncClouds();
  }

  setAutoRotate(enabled: boolean): void {
    this.globeView.controls.autoRotate = enabled;
  }

  lookAt(latDeg: number, lonDeg: number): void {
    this.globeView.lookAt(latDeg, lonDeg);
    this.globeView.render();
    this.updatePinPositions();
  }

  /** Return the geographic coordinate currently at the center of the globe camera. */
  getCenterLonLat(): [lonDeg: number, latDeg: number] {
    const pos = this.globeView.camera.position;
    const len = pos.length() || 1;
    const latRad = Math.asin(Math.max(-1, Math.min(1, pos.y / len)));
    const lonRad = Math.atan2(-pos.z, pos.x);
    return [lonRad / DEG_TO_RAD, latRad / DEG_TO_RAD];
  }

  async refreshFmgOverlay(sourceSvg: SVGSVGElement | null): Promise<void> {
    if (!this.world || !sourceSvg) return;
    const { width, height } = options.map.graph;
    await compositeFmgOverlayToCanvas(sourceSvg, this.overlayCanvas, {
      mapWidth: width,
      mapHeight: height,
      antimeridianLon: this.world.antimeridianLon,
      includeWater: false
    });
    this.overlayTexture.needsUpdate = true;
    this.overlayMesh.visible = this.overlayVisible;
    this.globeView.render();
    this.refreshPinsFromPack();
  }

  refreshPinsFromPack(): void {
    if (!this.world || !pack?.cells?.p) {
      this.setPins([]);
      return;
    }

    const { width, height } = options.map.graph;
    const nextPins: GlobePinItem[] = [];
    const showBurgPins = Layers.isOn("burgIcons");
    const showLabels = Layers.isOn("labels");

    if (showBurgPins) {
      for (const burg of pack.burgs ?? []) {
        if (!burg?.i || burg.removed || !isSurfaceBurg(burg)) continue;
        if (!burg.capital && (burg.population ?? 0) < 12) continue;
        const [lonDeg, latDeg] = fmgPointToLonLat(burg.x, burg.y, width, height, this.world.antimeridianLon);
        const stateColor = burg.state ? pack.states?.[burg.state]?.color : undefined;
        nextPins.push({
          id: `burg-${burg.i}`,
          label: showLabels ? (burg.name ?? `Burg ${burg.i}`) : "",
          title: burg.name,
          lonDeg,
          latDeg,
          kind: burg.capital ? "capital" : "burg",
          color: stateColor
        });
      }
    }

    if (showLabels) {
      for (const state of pack.states ?? []) {
        if (!state?.i || state.removed || !state.pole) continue;
        const [lonDeg, latDeg] = fmgPointToLonLat(
          state.pole[0],
          state.pole[1],
          width,
          height,
          this.world.antimeridianLon
        );
        nextPins.push({
          id: `state-${state.i}`,
          label: state.name,
          lonDeg,
          latDeg,
          kind: "state",
          color: state.color
        });
      }
    }

    if (Layers.isOn("markers")) {
      for (const marker of pack.markers ?? []) {
        if (!marker?.i || marker.hidden) continue;
        const [lonDeg, latDeg] = fmgPointToLonLat(marker.x, marker.y, width, height, this.world.antimeridianLon);
        nextPins.push({
          id: `marker-${marker.i}`,
          label: "",
          title: marker.note || marker.name,
          lonDeg,
          latDeg,
          kind: "marker",
          icon: `<svg viewBox="0 0 30 30" width="18px" height="18px" overflow="visible">${getMarkerContent(marker)}</svg>`
        });
      }
    }

    if (Layers.isOn("military")) {
      const astral = isAstralMilitaryUnits(options.map.military?.units);
      for (const state of pack.states ?? []) {
        if (!state?.i || state.removed) continue;
        if (astral && state.formations?.length) {
          for (const token of formationTokens(state)) {
            const [lonDeg, latDeg] = fmgPointToLonLat(token.x, token.y, width, height, this.world.antimeridianLon);
            nextPins.push({
              id: `formation-${state.i}-${token.i}`,
              label: "",
              title: token.name,
              lonDeg,
              latDeg,
              kind: "military",
              color: state.color,
              icon: token.icon ? Icons.html(token.icon, undefined, 'width="10px" height="10px"') : undefined,
              value: String(Military.getTotal(token))
            });
          }
          continue;
        }
        for (const regiment of state.military ?? []) {
          if (!regiment || regiment.hidden) continue;
          const [lonDeg, latDeg] = fmgPointToLonLat(regiment.x, regiment.y, width, height, this.world.antimeridianLon);
          nextPins.push({
            id: `regiment-${state.i}-${regiment.i}`,
            label: "",
            title: regiment.name,
            lonDeg,
            latDeg,
            kind: "military",
            color: state.color,
            icon: regiment.icon ? Icons.html(regiment.icon, undefined, 'width="10px" height="10px"') : undefined,
            value: String(Military.getTotal(regiment))
          });
        }
      }
    }

    if (Layers.isOn("factions")) {
      const activeFactions = Factions.active();
      const outpostCounts = new Map<number, number>();
      const outpostIndex = new Map<number, number>();
      for (const faction of activeFactions) {
        for (const outpost of faction.outposts) {
          if (!outpost.pillaged) outpostCounts.set(outpost.burgId, (outpostCounts.get(outpost.burgId) ?? 0) + 1);
        }
      }

      for (const faction of activeFactions) {
        const hq = factionHqCoords(faction);
        if (hq) {
          const [lonDeg, latDeg] = fmgPointToLonLat(hq[0], hq[1], width, height, this.world.antimeridianLon);
          nextPins.push({
            id: `faction-hq-${faction.i}`,
            label: faction.name,
            title: faction.name,
            lonDeg,
            latDeg,
            kind: "factionHq",
            color: faction.color,
            icon: faction.hq.pillaged ? "💀" : faction.icon || "⚔️"
          });
        }

        for (const outpost of faction.outposts) {
          if (outpost.pillaged) continue;
          const burg = pack.burgs?.[outpost.burgId];
          if (!burg || burg.removed) continue;
          const totalAtBurg = outpostCounts.get(outpost.burgId) ?? 1;
          const curIdx = outpostIndex.get(outpost.burgId) ?? 0;
          outpostIndex.set(outpost.burgId, curIdx + 1);
          const angle = (curIdx / Math.max(1, totalAtBurg)) * Math.PI * 2 - Math.PI / 2;
          const radius = 12 + Math.min(10, totalAtBurg * 2);
          const [lonDeg, latDeg] = fmgPointToLonLat(
            burg.x + Math.cos(angle) * radius,
            burg.y + Math.sin(angle) * radius,
            width,
            height,
            this.world.antimeridianLon
          );
          nextPins.push({
            id: `faction-outpost-${faction.i}-${outpost.burgId}`,
            label: faction.name,
            title: `${faction.name} — outpost`,
            lonDeg,
            latDeg,
            kind: "factionOutpost",
            color: faction.color,
            value: String(outpost.tier)
          });
        }
      }
    }

    if (Layers.isOn("characters")) {
      for (const character of Characters.active()) {
        if (character.cell === undefined) continue;
        const point = pack.cells?.p?.[character.cell];
        if (!point) continue;
        const [lonDeg, latDeg] = fmgPointToLonLat(point[0], point[1], width, height, this.world.antimeridianLon);
        nextPins.push({
          id: `character-${character.i}`,
          label: character.hero ? character.name : "",
          title: `${character.name}${character.hero ? " (Hero)" : ""}`,
          lonDeg,
          latDeg,
          kind: "character",
          color: character.hero ? "#f59e0b" : "#38bdf8",
          icon: character.hero ? "★" : "•"
        });
      }
    }

    this.setPins(nextPins);
  }

  setPins(pins: GlobePinItem[]): void {
    this.pins = pins;
    this.pinsLayer.innerHTML = "";
    this.pinEls.clear();

    for (const pin of pins) {
      const el = document.createElement("div");
      el.className = `astral-pin astral-pin--${pin.kind}`;
      el.title = pin.title ?? pin.label;
      Object.assign(el.style, {
        position: "absolute",
        transform: "translate(-50%, -50%)",
        whiteSpace: "nowrap",
        fontSize: pin.kind === "state" ? "11px" : pin.kind === "capital" ? "11px" : "10px",
        fontWeight: pin.kind === "state" || pin.kind === "capital" ? "600" : "400",
        letterSpacing: pin.kind === "state" ? "0.08em" : "0",
        textTransform: pin.kind === "state" ? "uppercase" : "none",
        color: pin.kind === "state" ? "rgba(255,255,255,0.88)" : "#fff",
        textShadow: "0 1px 3px rgba(0,0,0,0.9), 0 0 2px rgba(0,0,0,0.9)",
        userSelect: "none",
        display: "none"
      });

      if (pin.kind === "marker") el.style.fontSize = "16px";
      else if (pin.kind === "military")
        Object.assign(el.style, {
          fontWeight: "700",
          background: pin.color ?? "#94a3b8",
          border: "1px solid rgba(15,23,42,0.8)",
          borderRadius: "3px",
          padding: "1px 3px"
        });
      else if (pin.kind === "factionHq")
        Object.assign(el.style, {
          fontWeight: "600",
          background: pin.color ?? "#94a3b8",
          border: "1px solid rgba(15,23,42,0.8)",
          borderRadius: "999px",
          padding: "1px 6px"
        });
      else if (pin.kind === "factionOutpost")
        Object.assign(el.style, {
          fontWeight: "700",
          background: pin.color ?? "#94a3b8",
          border: "1px solid rgba(15,23,42,0.8)",
          borderRadius: "999px",
          padding: "1px 4px"
        });
      else if (pin.kind === "character")
        Object.assign(el.style, {
          fontWeight: "600",
          background: pin.color ?? "#38bdf8",
          color: "#0f172a",
          textShadow: "none",
          border: "1px solid rgba(15,23,42,0.85)",
          borderRadius: "999px",
          padding: "1px 5px"
        });

      if (pin.kind === "capital" || pin.kind === "burg") {
        const dot = document.createElement("span");
        Object.assign(dot.style, {
          display: "inline-block",
          width: pin.kind === "capital" ? "7px" : "5px",
          height: pin.kind === "capital" ? "7px" : "5px",
          borderRadius: "999px",
          marginRight: "4px",
          verticalAlign: "middle",
          background: pin.kind === "capital" ? "#fbbf24" : "#e2e8f0",
          border: "1px solid #0f172a"
        });
        el.appendChild(dot);
      }

      if (pin.icon) {
        const icon = document.createElement("span");
        icon.style.display = "inline-block";
        icon.style.verticalAlign = "middle";
        if (pin.kind !== "marker") icon.style.marginRight = "3px";
        icon.innerHTML = pin.icon;
        el.appendChild(icon);
      }

      if (pin.value) {
        const value = document.createElement("span");
        value.textContent = pin.value;
        if (pin.kind === "factionOutpost") value.style.marginRight = "3px";
        el.appendChild(value);
      }

      if (pin.label) {
        const text = document.createElement("span");
        text.textContent = pin.label;
        el.appendChild(text);
      }

      this.pinsLayer.appendChild(el);
      this.pinEls.set(pin.id, el);
    }

    this.updatePinPositions();
  }

  pickAtClient(clientX: number, clientY: number): GlobePickResult | null {
    if (!this.world) return null;
    const uv = this.globeView.uvAt(clientX, clientY);
    if (!uv) return null;

    const [lonDeg, latDeg] = globeUvToLonLat(uv.x, uv.y);
    const { width, height } = options.map.graph;
    const [fmgX, fmgY] = lonLatToFmgPoint(lonDeg, latDeg, width, height, this.world.antimeridianLon);

    let cellId = -1;
    let burgId = 0;
    let stateId = 0;
    let cultureId = 0;
    if (pack?.cells?.p?.length) {
      cellId = Pack.findCell(fmgX, fmgY) ?? -1;
      if (cellId >= 0) {
        burgId = pack.cells.burg?.[cellId] ?? 0;
        stateId = pack.cells.state?.[cellId] ?? 0;
        cultureId = pack.cells.culture?.[cellId] ?? 0;
      }
    }

    return {
      kind: "cell",
      lonDeg,
      latDeg,
      fmgX,
      fmgY,
      cellId,
      burgId,
      stateId,
      cultureId,
      orogen: inspectOrogenPoint(this.world, lonDeg, latDeg),
      clientX,
      clientY
    };
  }

  private createOverlayTexture(canvas: HTMLCanvasElement): THREE.CanvasTexture {
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = THREE.RepeatWrapping;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.anisotropy = Math.min(8, this.globeView.renderer.capabilities.getMaxAnisotropy());
    return texture;
  }

  private resizeTexture(width: number): void {
    const gpuMax = this.globeView.renderer.capabilities.maxTextureSize || 4096;
    const max = Math.max(1024, Math.min(this.maxTextureWidth, gpuMax));
    const next = Math.max(1024, Math.min(max, Math.round(width)));
    if (this.baseCanvas.width === next) return;
    const nextH = next >> 1;

    // Replace canvases rather than resizing in place so Three.js allocates fresh CanvasTextures at the new size.
    const nextBase = document.createElement("canvas");
    nextBase.width = next;
    nextBase.height = nextH;
    this.baseCanvas = nextBase;
    this.globeView.setSource(nextBase);

    const nextSea = document.createElement("canvas");
    nextSea.width = next;
    nextSea.height = nextH;
    this.seaMaskCanvas = nextSea;

    const nextOverlay = document.createElement("canvas");
    nextOverlay.width = next;
    nextOverlay.height = nextH;
    this.overlayCanvas = nextOverlay;
    this.overlayTexture.dispose();
    this.overlayTexture = this.createOverlayTexture(nextOverlay);
    this.overlayMaterial.map = this.overlayTexture;
    this.overlayMaterial.needsUpdate = true;

    this.globeView.textureChanged();
  }

  private resetDetail(): void {
    if (!this.world) return;
    if (isSkinWorld(this.world) || !detailAvailable(this.world)) {
      this.detailPayload = null;
      this.detailTiles?.reset(null, 0);
      this.detailLayers?.clear();
      return;
    }
    this.detailPayload = detailPayloadOf(this.world);
    this.detailService ??= new OrogenDetailService();
    const patchSpan = Math.max(
      1,
      Math.floor(Math.min(8192, this.globeView.renderer.capabilities.maxTextureSize || 4096) / DETAIL_SLOT)
    );
    this.detailTiles ??= new OrogenDetailTiles(this.detailService, {
      keep: 200,
      most: 150,
      maxLevel: 9,
      maxSpan: patchSpan
    });
    this.detailLayers ??= new OrogenTileLayers(this.globeView, patchSpan);
    this.detailTiles.reset(this.detailPayload, this.world.numericSeed);
    this.detailLayers.clear();
  }

  private detailLookKey(): string {
    const opts = this.painterOpts;
    return `${opts.layer}|${opts.palette}|${opts.season}|${opts.shaded}|${opts.water}|${opts.riverQ}|${opts.byRegime}`;
  }

  private paintDetailTileCanvas(tile: OrogenDetailTile): HTMLCanvasElement {
    const look = this.detailLookKey();
    if (tile.look !== look) {
      paintDetailTile(tile, this.detailPayload!, this.painterOpts);
      tile.look = look;
    }
    return tile.canvas!;
  }

  private samplePlaces(): Array<readonly [number, number] | null> {
    const rect = this.glCanvas.getBoundingClientRect();
    const places: Array<readonly [number, number] | null> = [];
    for (let row = 0; row <= 8; row++) {
      for (let col = 0; col <= 8; col++) {
        const uv = this.globeView.uvAt(rect.left + (rect.width * col) / 8, rect.top + (rect.height * row) / 8, rect);
        places.push(uv ? [uv.x * 360 - 180, (uv.y - 0.5) * 180] : null);
      }
    }
    return places;
  }

  private updateDetail(now: number): void {
    if (now - this.detailWantedAt < 80) return;
    this.detailWantedAt = now;

    const tiles = this.detailTiles;
    const layers = this.detailLayers;
    const payload = this.detailPayload;
    if (
      !tiles ||
      !layers ||
      !payload ||
      !this.world ||
      this.glCanvas.style.display === "none" ||
      !detailPaintedLayer(this.painterOpts)
    ) {
      layers?.hide();
      return;
    }

    const places = this.samplePlaces();
    const dpr = typeof devicePixelRatio === "number" ? devicePixelRatio : 1;
    const screenPx = this.glCanvas.clientHeight * Math.min(dpr, 1.5);
    const range = tiles.want(payload, this.world.numericSeed, places, screenPx, this.baseCanvas.width);
    if (!range) {
      layers.hide();
      return;
    }
    layers.lay(tiles, this.detailLookKey(), tile => this.paintDetailTileCanvas(tile), 8);
  }

  dispose(): void {
    this.disposed = true;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.systemLayer.dispose();
    this.detailTiles?.reset();
    this.detailService?.terminate();
    this.overlayTexture.dispose();
    this.overlayMaterial.dispose();
    this.overlayMesh.geometry.dispose();
    this.globeView.renderer.dispose();
    this.glCanvas.remove();
    this.pinsLayer.remove();
  }

  private systemMix(): number {
    return this.systemModel ? systemTierMix(this.globeView.camera.position.length()) : 0;
  }

  private paintPlaceholderSphere(body: CelestialBody): void {
    const ctx = this.baseCanvas.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = bodySwatchColor(body);
    ctx.fillRect(0, 0, this.baseCanvas.width, this.baseCanvas.height);
    this.globeView.setSeaMask(null);
    this.globeView.textureChanged();
    this.globeView.render();
  }

  private paintActivePreview(world: PlanetWorldData): void {
    this.resizeTexture(world.raster.w);
    if (isSkinWorld(world)) {
      paintOrogenPhysicalCanvas(
        world,
        this.baseCanvas,
        { ...this.painterOpts, palette: worldPalette(world) },
        this.seaMaskCanvas
      );
      this.globeView.setSeaMask(null);
    } else {
      const { glinting } = paintOrogenPhysicalCanvas(world, this.baseCanvas, this.painterOpts, this.seaMaskCanvas);
      this.globeView.setSeaMask(glinting ? this.seaMaskCanvas : null);
      if (glinting) this.globeView.seaMaskChanged();
    }
    this.globeView.textureChanged();
    this.globeView.render();
  }

  /** Bake each body's fast terrain-only preview in the background, shared across 3D Orrery and 2D Chart. */
  private async loadPreviews(model: SystemModel): Promise<void> {
    const activeBody =
      this.world === null && this.activeBodyId ? model.bodies.find(body => body.id === this.activeBodyId) : undefined;
    const activeSurface = activeBody && isLandable(activeBody) ? surfaceForBody(model, activeBody, "preview") : null;
    const activeKey = activeSurface ? surfacePreviewKey(activeSurface) : null;
    const activeNeedsPreview = Boolean(activeBody && isLandable(activeBody) && this.previewedActiveKey !== activeKey);
    const planets = model.bodies.filter(
      body =>
        body.kind === "planet" &&
        body.id !== this.activeBodyId &&
        isLandable(body) &&
        !this.systemLayer.hasTexture(body.id)
    );
    const moons = model.bodies
      .filter(
        body =>
          body.kind === "moon" &&
          body.id !== this.activeBodyId &&
          isLandable(body) &&
          !this.systemLayer.hasTexture(body.id)
      )
      .sort((a, b) => {
        const aClaimed = (model.society?.bodies[a.id]?.polities.length ?? 0) > 0 ? 1 : 0;
        const bClaimed = (model.society?.bodies[b.id]?.polities.length ?? 0) > 0 ? 1 : 0;
        return bClaimed - aClaimed;
      });
    const targets = activeNeedsPreview && activeBody ? [activeBody, ...planets, ...moons] : [...planets, ...moons];
    let done = 0;
    this.onSurveyProgress?.(0, targets.length);
    for (const body of targets) {
      if (this.systemModel !== model) return;
      const isActiveAnchor = this.world === null && body.id === this.activeBodyId;
      const surface = surfaceForBody(model, body, "preview");
      if (surface) {
        const key = surfacePreviewKey(surface);
        try {
          const world =
            surface.kind === "skin"
              ? await orogenService.generateSkin(surface.spec, {
                  priority: "background",
                  rasterWidth: 512,
                  skipCache: true
                })
              : await orogenService.generateTerrain(surface.spec, {
                  priority: "background",
                  rasterWidth: 512,
                  skipCache: true
                });
          if (this.systemModel !== model) return;
          const canvas = paintWorldCanvas(world, 512);
          const centerLonDeg = worldCenterLonDeg(world);
          const terrain = extractRegionTerrainRaster(world);
          this.previewCache.delete(key);
          this.previewCache.set(key, { canvas, centerLonDeg, terrain });
          if (this.previewCache.size > 64) {
            const oldest = this.previewCache.keys().next().value;
            if (oldest !== undefined) this.previewCache.delete(oldest);
          }
          this.onBodyPreview?.(model.systemSeed, body.id, canvas, centerLonDeg, key, terrain);
          if (isActiveAnchor && this.world === null) {
            this.previewedActiveKey = key;
            this.paintActivePreview(world);
          } else if (body.id !== this.activeBodyId) {
            this.systemLayer.setBodyTexture(body.id, canvas);
            this.globeView.textureChanged();
          }
        } catch (error) {
          if (!(error instanceof DOMException && error.name === "AbortError")) {
            log.warn("System preview failed", error);
          }
        }
      }
      done++;
      this.onSurveyProgress?.(done, targets.length);
    }
  }

  private repaintPhysical(): void {
    if (!this.world) return;
    const { glinting } = paintOrogenPhysicalCanvas(this.world, this.baseCanvas, this.painterOpts, this.seaMaskCanvas);
    this.globeView.setSeaMask(glinting ? this.seaMaskCanvas : null);
    if (glinting) this.globeView.seaMaskChanged();
    this.globeView.textureChanged();
    this.globeView.render();
  }

  private syncClouds(): void {
    if (!this.world) return;
    const show =
      this.cloudsEnabled && this.painterOpts.layer === "satellite" && (this.world.climate?.P?.year?.length ?? 0) > 0;
    this.globeView.setClouds({
      on: show,
      fields: show ? cloudFields(this.world.climate, this.painterOpts.season) : null,
      storms: show ? cloudStorms(this.world.numericSeed, this.world.climate, this.painterOpts.season) : null,
      drift: true,
      lit: true,
      shadow: true
    });
  }

  private updatePinPositions(): void {
    if (!this.pins.length || this.glCanvas.style.display === "none") return;

    const w = this.glCanvas.clientWidth;
    const h = this.glCanvas.clientHeight;
    if (!w || !h) return;

    const cam = this.globeView.camera;
    cam.updateMatrixWorld();
    const camDist = cam.position.length() || 3;
    this.camDir.copy(cam.position).normalize();
    const horizonDot = 1 / Math.max(1.01, camDist) + 0.04;

    for (const pin of this.pins) {
      const el = this.pinEls.get(pin.id);
      if (!el) continue;

      const [sx, sy, sz] = lonLatToUnitSphere(pin.lonDeg, pin.latDeg);
      this.projVec.set(sx, sy, sz);
      if (this.projVec.dot(this.camDir) < horizonDot) {
        el.style.display = "none";
        continue;
      }

      this.projVec.project(cam);
      const x = (this.projVec.x * 0.5 + 0.5) * w;
      const y = (-this.projVec.y * 0.5 + 0.5) * h;
      if (x < -40 || x > w + 40 || y < -20 || y > h + 20) {
        el.style.display = "none";
        continue;
      }

      el.style.display = "block";
      el.style.left = `${x.toFixed(1)}px`;
      el.style.top = `${y.toFixed(1)}px`;
    }
  }

  private pickAtClientOrBody(clientX: number, clientY: number): HoverPick {
    const pick = this.systemLayer.pickSystem(clientX, clientY);
    if (pick) return pick;
    if (this.systemLayer.isInSystemTier()) return null;
    return this.world ? this.pickAtClient(clientX, clientY) : null;
  }

  private bindPointerEvents(): void {
    this.glCanvas.addEventListener("pointerdown", e => {
      this.pointerDownPos = [e.clientX, e.clientY];
    });

    this.glCanvas.addEventListener("pointermove", e => {
      if (!this.onHover || this.glCanvas.style.display === "none") return;
      this.onHover(this.pickAtClientOrBody(e.clientX, e.clientY));
    });

    this.glCanvas.addEventListener("pointerleave", () => {
      this.onHover?.(null);
    });

    this.glCanvas.addEventListener("pointerup", e => {
      if (!this.pointerDownPos || !this.onClick) return;
      const moved = Math.hypot(e.clientX - this.pointerDownPos[0], e.clientY - this.pointerDownPos[1]);
      this.pointerDownPos = null;
      if (moved >= 6) return;
      this.onClick(this.pickAtClientOrBody(e.clientX, e.clientY));
    });
  }

  private startLoop(): void {
    const tick = () => {
      if (this.disposed) return;
      this.rafId = requestAnimationFrame(tick);
      if (this.glCanvas.style.display === "none") return;
      this.globeView.resize();
      this.systemLayer.update();
      const mix = this.systemMix();
      this.overlayMaterial.opacity = this.overlayVisible ? this.overlayOpacity * (1 - mix) : 0;
      this.pinsLayer.style.opacity = String(Math.max(0, 1 - mix * 1.6));
      const rendered = this.globeView.renderIfNeeded();
      if (rendered) {
        this.updatePinPositions();
      }
      this.updateDetail(performance.now());
    };
    this.rafId = requestAnimationFrame(tick);
  }
}
