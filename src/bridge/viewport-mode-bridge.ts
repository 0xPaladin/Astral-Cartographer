import { viewport } from "@/renderers/viewport/viewport";
import { onViewportChange, zoomTo } from "@/ui/map/zoom";
import { log } from "@/utils/logger";
import { findEl } from "@/utils/node-utils";
import { GlobeStage, type GlobeStageOptions } from "./globe-stage";
import {
  detailAvailable,
  detailPaintedLayer,
  detailPayloadOf,
  type OrogenDetailPayload,
  OrogenDetailService,
  paintDetailWindow
} from "./orogen-detail";
import {
  blitEquirectRotated,
  DEFAULT_PAINTER_OPTIONS,
  type OrogenPainterOptions,
  orogenToFmgShiftFraction,
  paintOrogenPhysicalCanvas
} from "./orogen-layer-painter";
import { SystemChartStage } from "./system/system-chart-stage";
import type { PlanetWorldData } from "./world-data";
import { isSkinWorld } from "./world-data";
import { fmgPointToLonLat, lonLatToFmgPoint } from "./world-projection";

export type WorldViewportMode = "globe3d" | "map2d" | "chart2d";

export interface ViewportModeBridgeOptions {
  globeContainer: HTMLElement;
  mapSvg?: SVGSVGElement | null;
  onModeChange?: (mode: WorldViewportMode) => void;
  onHover?: ConstructorParameters<typeof GlobeStage>[0]["onHover"];
  onClick?: ConstructorParameters<typeof GlobeStage>[0]["onClick"];
  onChartSelect?: (bodyId: string) => void;
  onPortalCreate?: (fromBodyId: string, toBodyId: string) => void;
  onPortalClick?: (portalId: string) => void;
  onFactionClick?: (factionId: string) => void;
  onCharacterClick?: (characterId: string) => void;
  onBackground?: () => void;
  onSurveyProgress?: GlobeStageOptions["onSurveyProgress"];
  onBodyPreview?: GlobeStageOptions["onBodyPreview"];
  onSystemTime?: GlobeStageOptions["onSystemTime"];
}

const SVG_NS = "http://www.w3.org/2000/svg";
const BACKDROP_GROUP_ID = "orogenBackdrop";

/**
 * Coordinates seamless switching between the persistent 3D Orogen Globe (`globe3d`, default)
 * and FMG's editable 2D SVG map (`map2d`) with aligned physical backdrops and camera centers.
 */
export class ViewportModeBridge {
  private readonly globeStage: GlobeStage;
  private readonly chartStage: SystemChartStage;
  private readonly mapSvg: SVGSVGElement | null;
  private readonly onModeChange?: (mode: WorldViewportMode) => void;
  private readonly rawCanvas: HTMLCanvasElement;
  private readonly shiftedCanvas: HTMLCanvasElement;

  /** The shell boots on the 2D sector chart; opening a world switches the globe on. */
  private mode: WorldViewportMode = "map2d";
  private world: PlanetWorldData | null = null;
  private painterOpts: OrogenPainterOptions = { ...DEFAULT_PAINTER_OPTIONS };
  private backdropDataUrl: string | null = null;
  private detailService: OrogenDetailService | null = null;
  private detailPayload: OrogenDetailPayload | null = null;
  private sharpCanvas: HTMLCanvasElement | null = null;
  private sharpAbort: AbortController | null = null;
  private sharpTimer: ReturnType<typeof setTimeout> | null = null;
  private readonly unsubscribeViewport: () => void;

  constructor(opts: ViewportModeBridgeOptions) {
    this.mapSvg = opts.mapSvg ?? findEl<SVGSVGElement>("map") ?? null;
    this.onModeChange = opts.onModeChange;

    this.rawCanvas = document.createElement("canvas");
    this.rawCanvas.width = 2048;
    this.rawCanvas.height = 1024;

    this.shiftedCanvas = document.createElement("canvas");
    this.shiftedCanvas.width = 2048;
    this.shiftedCanvas.height = 1024;

    this.globeStage = new GlobeStage({
      container: opts.globeContainer,
      onHover: opts.onHover,
      onClick: opts.onClick,
      onSurveyProgress: opts.onSurveyProgress,
      onBodyPreview: opts.onBodyPreview,
      onSystemTime: opts.onSystemTime,
      onSystemFactionClick: opts.onFactionClick,
      onSystemCharacterClick: opts.onCharacterClick
    });
    this.chartStage = new SystemChartStage({
      container: opts.globeContainer,
      onSelect: opts.onChartSelect,
      onPortalCreate: opts.onPortalCreate,
      onPortalClick: opts.onPortalClick,
      onFactionClick: opts.onFactionClick,
      onCharacterClick: opts.onCharacterClick,
      onBackground: opts.onBackground
    });

    this.unsubscribeViewport = onViewportChange(() => this.schedule2dSharp());
    this.applyVisibility();
  }

  getMode(): WorldViewportMode {
    return this.mode;
  }

  getGlobeStage(): GlobeStage {
    return this.globeStage;
  }

  /** The 2D System Chart; the shell feeds it the model and the loaded real maps. */
  getChartStage(): SystemChartStage {
    return this.chartStage;
  }

  setWorld(world: PlanetWorldData, painterOpts?: Partial<OrogenPainterOptions>): void {
    this.world = world;
    if (painterOpts) this.painterOpts = { ...this.painterOpts, ...painterOpts };
    this.backdropDataUrl = null;
    this.hideSharp();
    this.detailPayload = !isSkinWorld(world) && detailAvailable(world) ? detailPayloadOf(world) : null;
    this.configureCanvasSize(world.raster.w);
    this.globeStage.setWorld(world, this.painterOpts);
    if (this.mode === "map2d") {
      this.sync2dBackdrop();
      this.schedule2dSharp();
    }
  }

  clearWorld(): void {
    this.world = null;
    this.backdropDataUrl = null;
    this.detailPayload = null;
    this.abortSharp();
    this.globeStage.clearWorld();
    if (!this.mapSvg) return;
    this.mapSvg.querySelector(`#${BACKDROP_GROUP_ID}`)?.remove();
    for (const id of [
      "ocean",
      "oceanBase",
      "oceanPattern",
      "oceanLayers",
      "terrs",
      "landmass",
      "heightmap",
      "biomes"
    ]) {
      const el = this.mapSvg.querySelector<SVGElement>(`#${id}`);
      if (el) el.style.display = "";
    }
  }

  updatePhysicalOptions(opts: Partial<OrogenPainterOptions>): void {
    this.painterOpts = { ...this.painterOpts, ...opts };
    this.backdropDataUrl = null;
    this.globeStage.updatePhysicalOptions(this.painterOpts);
    if (this.mode === "map2d") {
      this.sync2dBackdrop();
      this.schedule2dSharp();
    }
  }

  async refreshFmgLayers(): Promise<void> {
    if (this.mode === "globe3d") {
      try {
        await this.globeStage.refreshFmgOverlay(this.mapSvg);
      } catch (error) {
        log.error("FMG globe overlay refresh failed:", error);
      }
    } else {
      this.globeStage.refreshPinsFromPack();
    }
  }

  async setMode(next: WorldViewportMode): Promise<void> {
    if (this.mode === next) return;
    const prev = this.mode;
    this.mode = next;
    this.applyVisibility();

    if (next === "globe3d") this.hideSharp();
    if (this.world && prev !== "chart2d" && next !== "chart2d") {
      if (prev === "globe3d" && next === "map2d") {
        this.sync2dBackdrop();
        this.schedule2dSharp();
        this.focus2dFromGlobeCamera();
      } else if (prev === "map2d" && next === "globe3d") {
        this.focusGlobeFrom2dCenter();
        await this.globeStage.refreshFmgOverlay(this.mapSvg);
      }
    }

    this.onModeChange?.(next);
  }

  sync2dBackdrop(): void {
    if (!this.world || !this.mapSvg) return;
    const viewbox = this.mapSvg.querySelector("#viewbox");
    if (!viewbox) return;

    if (!this.backdropDataUrl) {
      paintOrogenPhysicalCanvas(this.world, this.rawCanvas, this.painterOpts, null);
      const ctx = this.shiftedCanvas.getContext("2d");
      if (ctx) {
        blitEquirectRotated(
          this.rawCanvas,
          this.rawCanvas.width,
          this.rawCanvas.height,
          ctx,
          this.shiftedCanvas.width,
          this.shiftedCanvas.height,
          orogenToFmgShiftFraction(this.world.antimeridianLon)
        );
        this.backdropDataUrl = this.shiftedCanvas.toDataURL("image/png");
      }
    }

    if (!this.backdropDataUrl) return;

    let group = this.mapSvg.querySelector<SVGGElement>(`#${BACKDROP_GROUP_ID}`);
    if (!group) {
      group = document.createElementNS(SVG_NS, "g");
      group.id = BACKDROP_GROUP_ID;
      viewbox.insertBefore(group, viewbox.firstChild);
    }

    let img = group.querySelector<SVGImageElement>("image:not([data-sharp])");
    if (!img) {
      img = document.createElementNS(SVG_NS, "image");
      img.setAttribute("preserveAspectRatio", "none");
      group.appendChild(img);
    }

    const { width, height } = options.map.graph;
    img.setAttribute("x", "0");
    img.setAttribute("y", "0");
    img.setAttribute("width", String(width));
    img.setAttribute("height", String(height));
    img.setAttribute("href", this.backdropDataUrl);

    // Keep opaque FMG physical background layers transparent when Orogen backdrop is active.
    for (const id of [
      "ocean",
      "oceanBase",
      "oceanPattern",
      "oceanLayers",
      "terrs",
      "landmass",
      "heightmap",
      "biomes"
    ]) {
      const el = this.mapSvg.querySelector<SVGElement>(`#${id}`);
      if (el) el.style.display = "none";
    }
  }

  private configureCanvasSize(width: number): void {
    const next = Math.max(1024, Math.min(4096, Math.round(width)));
    for (const canvas of [this.rawCanvas, this.shiftedCanvas]) {
      if (canvas.width === next) continue;
      canvas.width = next;
      canvas.height = next >> 1;
    }
  }

  private schedule2dSharp(): void {
    if (this.mode !== "map2d" || !this.world) return;
    if (this.sharpTimer !== null) clearTimeout(this.sharpTimer);
    this.sharpTimer = setTimeout(() => {
      this.sharpTimer = null;
      void this.refresh2dSharp();
    }, 240);
  }

  private async refresh2dSharp(): Promise<void> {
    const world = this.world;
    const payload = this.detailPayload;
    if (!world || !payload || this.mode !== "map2d" || !this.mapSvg || !detailPaintedLayer(this.painterOpts)) {
      this.hideSharp();
      return;
    }

    const { width: mapW, height: mapH } = options.map.graph;
    const scale = viewport.scale || 1;
    const viewW = viewport.width || mapW;
    const viewH = viewport.height || mapH;
    const left = Math.max(0, Math.min(mapW, -viewport.x / scale));
    const top = Math.max(0, Math.min(mapH, -viewport.y / scale));
    const right = Math.max(0, Math.min(mapW, (viewW - viewport.x) / scale));
    const bottom = Math.max(0, Math.min(mapH, (viewH - viewport.y) / scale));
    const rectW = right - left;
    const rectH = bottom - top;
    if (rectW <= 0 || rectH <= 0 || rectW > mapW * 0.55) {
      this.hideSharp();
      return;
    }

    const dpr = Math.min(typeof devicePixelRatio === "number" ? devicePixelRatio : 1, 2);
    const maxPixels = 4_000_000;
    const cap = Math.floor(Math.sqrt(maxPixels * (rectW / rectH)));
    const outW = Math.max(256, Math.min(4096, cap, Math.ceil(rectW * scale * dpr)));
    const W = Math.max(2, (Math.round((outW * mapW) / rectW) >> 1) << 1);
    const H = W >> 1;
    const shift = orogenToFmgShiftFraction(world.antimeridianLon);
    const win = {
      W,
      x0: Math.round(((left / mapW + shift) % 1) * W),
      y0: Math.round((top / mapH) * H),
      w: Math.max(2, Math.round((rectW / mapW) * W)),
      h: Math.max(2, Math.round((rectH / mapH) * H))
    };

    this.sharpAbort?.abort();
    const controller = new AbortController();
    this.sharpAbort = controller;
    if (!this.detailService) this.detailService = new OrogenDetailService();
    const service = this.detailService;

    try {
      const pixels = await service.window(payload, payload.seed, win, controller.signal);
      if (controller.signal.aborted || this.world !== world || this.mode !== "map2d") return;
      if (!this.sharpCanvas) this.sharpCanvas = document.createElement("canvas");
      const canvas = this.sharpCanvas;
      paintDetailWindow(canvas, pixels, win, payload, this.painterOpts);
      this.showSharpImage(canvas, left, top, rectW, rectH);
    } catch (error) {
      if ((error as Error)?.name !== "AbortError") console.error(error);
    }
  }

  private showSharpImage(canvas: HTMLCanvasElement, x: number, y: number, width: number, height: number): void {
    if (!this.mapSvg) return;
    const viewbox = this.mapSvg.querySelector("#viewbox");
    if (!viewbox) return;
    let group = this.mapSvg.querySelector<SVGGElement>(`#${BACKDROP_GROUP_ID}`);
    if (!group) {
      group = document.createElementNS(SVG_NS, "g");
      group.id = BACKDROP_GROUP_ID;
      viewbox.insertBefore(group, viewbox.firstChild);
    }
    let img = group.querySelector<SVGImageElement>("image[data-sharp]");
    if (!img) {
      img = document.createElementNS(SVG_NS, "image");
      img.setAttribute("data-sharp", "1");
      img.setAttribute("preserveAspectRatio", "none");
      group.appendChild(img);
    }
    img.setAttribute("x", String(x));
    img.setAttribute("y", String(y));
    img.setAttribute("width", String(width));
    img.setAttribute("height", String(height));
    img.setAttribute("href", canvas.toDataURL("image/png"));
  }

  private hideSharp(): void {
    this.abortSharp();
    this.mapSvg?.querySelector(`#${BACKDROP_GROUP_ID} image[data-sharp]`)?.remove();
  }

  private abortSharp(): void {
    if (this.sharpTimer !== null) {
      clearTimeout(this.sharpTimer);
      this.sharpTimer = null;
    }
    this.sharpAbort?.abort();
    this.sharpAbort = null;
  }

  dispose(): void {
    this.unsubscribeViewport();
    this.abortSharp();
    this.detailService?.terminate();
    this.chartStage.dispose();
    this.globeStage.dispose();
  }

  private applyVisibility(): void {
    const isGlobe = this.mode === "globe3d";
    this.globeStage.setVisible(isGlobe);
    this.chartStage.setVisible(this.mode === "chart2d");
    if (this.mapSvg) {
      const showMap = this.mode === "map2d";
      this.mapSvg.style.visibility = showMap ? "visible" : "hidden";
      this.mapSvg.style.pointerEvents = showMap ? "auto" : "none";
    }
  }

  private focus2dFromGlobeCamera(): void {
    if (!this.world) return;
    const [lonDeg, latDeg] = this.globeStage.getCenterLonLat();
    const { width, height } = options.map.graph;
    const [x, y] = lonLatToFmgPoint(lonDeg, latDeg, width, height, this.world.antimeridianLon);
    try {
      zoomTo(x, y, undefined, 0);
    } catch {
      // Ignore if d3 zoom is not yet attached in headless runs.
    }
  }

  private focusGlobeFrom2dCenter(): void {
    if (!this.world || !this.mapSvg) return;
    const { width, height } = options.map.graph;
    let cx = width / 2;
    let cy = height / 2;

    const transform = this.mapSvg.querySelector("#viewbox")?.getAttribute("transform") ?? "";
    const match = transform.match(/translate\(([-\d.]+)[,\s]+([-\d.]+)\)\s*scale\(([-\d.]+)\)/);
    if (match) {
      const tx = Number(match[1]);
      const ty = Number(match[2]);
      const scale = Number(match[3]) || 1;
      const vw = this.mapSvg.clientWidth || width;
      const vh = this.mapSvg.clientHeight || height;
      cx = (vw / 2 - tx) / scale;
      cy = (vh / 2 - ty) / scale;
    }

    const [lonDeg, latDeg] = fmgPointToLonLat(cx, cy, width, height, this.world.antimeridianLon);
    this.globeStage.lookAt(latDeg, lonDeg);
  }
}
