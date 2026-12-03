import { GlobeView } from "@orogen/v2/js/app/globe-view.js";
import { cloudFields, cloudStorms } from "@orogen/v2/js/view/clouds.js";
import * as THREE from "three";
import { Pack } from "@/model/graph/pack-generator";
import { isSurfaceBurg } from "@/model/political/burgs-generator";
import { Layers } from "@/renderers/layers";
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
import type { OrogenWorldData } from "./orogen-spec";
import { inspectOrogenPoint, type OrogenCellInspection } from "./resource-bridge";
import { fmgPointToLonLat, lonLatToFmgPoint } from "./world-projection";

export interface GlobePickResult {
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

export interface GlobePinItem {
  id: string;
  label: string;
  lonDeg: number;
  latDeg: number;
  kind: "capital" | "burg" | "state" | "marker";
  color?: string;
}

export interface GlobeStageOptions {
  container: HTMLElement;
  onHover?: (pick: GlobePickResult | null) => void;
  onClick?: (pick: GlobePickResult | null) => void;
  textureWidth?: number;
}

const DEG_TO_RAD = Math.PI / 180;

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
  private readonly baseCanvas: HTMLCanvasElement;
  private readonly seaMaskCanvas: HTMLCanvasElement;
  private readonly overlayCanvas: HTMLCanvasElement;
  private readonly globeView: GlobeView;
  private readonly overlayTexture: THREE.CanvasTexture;
  private readonly overlayMaterial: THREE.MeshBasicMaterial;
  private readonly overlayMesh: THREE.Mesh;

  private world: OrogenWorldData | null = null;
  private painterOpts: OrogenPainterOptions = { ...DEFAULT_PAINTER_OPTIONS };
  private cloudsEnabled = false;
  private overlayVisible = true;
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

  private readonly onHover?: (pick: GlobePickResult | null) => void;
  private readonly onClick?: (pick: GlobePickResult | null) => void;
  private readonly projVec = new THREE.Vector3();
  private readonly camDir = new THREE.Vector3();

  constructor(options: GlobeStageOptions) {
    this.container = options.container;
    this.onHover = options.onHover;
    this.onClick = options.onClick;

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

    this.overlayTexture = new THREE.CanvasTexture(this.overlayCanvas);
    this.overlayTexture.colorSpace = THREE.SRGBColorSpace;
    this.overlayTexture.wrapS = THREE.RepeatWrapping;
    this.overlayTexture.minFilter = THREE.LinearMipmapLinearFilter;
    this.overlayTexture.magFilter = THREE.LinearFilter;
    this.overlayTexture.anisotropy = Math.min(8, this.globeView.renderer.capabilities.getMaxAnisotropy());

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

  setWorld(world: OrogenWorldData, painterOpts?: Partial<OrogenPainterOptions>): void {
    this.world = world;
    if (painterOpts) this.painterOpts = { ...this.painterOpts, ...painterOpts };
    this.resizeTexture(world.raster.w);
    this.resetDetail();
    this.repaintPhysical();
    this.syncClouds();
    this.refreshPinsFromPack();
  }

  clearWorld(): void {
    this.world = null;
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
      this.overlayMaterial.opacity = Math.max(0, Math.min(1, opts.opacity));
    }
    this.globeView.render();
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

    this.setPins(nextPins);
  }

  setPins(pins: GlobePinItem[]): void {
    this.pins = pins;
    this.pinsLayer.innerHTML = "";
    this.pinEls.clear();

    for (const pin of pins) {
      const el = document.createElement("div");
      el.className = `astral-pin astral-pin--${pin.kind}`;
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

      const text = document.createElement("span");
      text.textContent = pin.label;
      el.appendChild(text);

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

  private resizeTexture(width: number): void {
    const gpuMax = this.globeView.renderer.capabilities.maxTextureSize || 4096;
    const max = Math.max(1024, Math.min(this.maxTextureWidth, gpuMax));
    const next = Math.max(1024, Math.min(max, Math.round(width)));
    if (this.baseCanvas.width === next) return;
    for (const canvas of [this.baseCanvas, this.seaMaskCanvas, this.overlayCanvas]) {
      canvas.width = next;
      canvas.height = next >> 1;
    }
    this.overlayTexture.needsUpdate = true;
    this.globeView.textureChanged();
  }

  private resetDetail(): void {
    if (!this.world) return;
    this.detailPayload = detailPayloadOf(this.world);
    if (!detailAvailable(this.world)) {
      this.detailTiles?.reset(null, 0);
      this.detailLayers?.clear();
      return;
    }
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
    this.detailTiles?.reset();
    this.detailService?.terminate();
    this.overlayTexture.dispose();
    this.overlayMaterial.dispose();
    this.overlayMesh.geometry.dispose();
    this.globeView.renderer.dispose();
    this.glCanvas.remove();
    this.pinsLayer.remove();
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
    const show = this.cloudsEnabled && this.painterOpts.layer === "satellite" && Boolean(this.world.climate?.P);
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

  private bindPointerEvents(): void {
    this.glCanvas.addEventListener("pointerdown", e => {
      this.pointerDownPos = [e.clientX, e.clientY];
    });

    this.glCanvas.addEventListener("pointermove", e => {
      if (!this.onHover || !this.world || this.glCanvas.style.display === "none") return;
      this.onHover(this.pickAtClient(e.clientX, e.clientY));
    });

    this.glCanvas.addEventListener("pointerleave", () => {
      this.onHover?.(null);
    });

    this.glCanvas.addEventListener("pointerup", e => {
      if (!this.pointerDownPos || !this.onClick || !this.world) return;
      const moved = Math.hypot(e.clientX - this.pointerDownPos[0], e.clientY - this.pointerDownPos[1]);
      this.pointerDownPos = null;
      if (moved >= 6) return;
      this.onClick(this.pickAtClient(e.clientX, e.clientY));
    });
  }

  private startLoop(): void {
    const tick = () => {
      if (this.disposed) return;
      this.rafId = requestAnimationFrame(tick);
      if (this.glCanvas.style.display === "none") return;
      this.globeView.resize();
      const rendered = this.globeView.renderIfNeeded();
      if (rendered) {
        this.updatePinPositions();
      }
      this.updateDetail(performance.now());
    };
    this.rafId = requestAnimationFrame(tick);
  }
}
