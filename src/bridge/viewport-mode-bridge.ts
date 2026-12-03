import { zoomTo } from "@/ui/map/zoom";
import { log } from "@/utils/logger";
import { findEl } from "@/utils/node-utils";
import { GlobeStage } from "./globe-stage";
import {
  blitEquirectRotated,
  DEFAULT_PAINTER_OPTIONS,
  type OrogenPainterOptions,
  orogenToFmgShiftFraction,
  paintOrogenPhysicalCanvas
} from "./orogen-layer-painter";
import type { PlanetWorldData } from "./world-data";
import { fmgPointToLonLat, lonLatToFmgPoint } from "./world-projection";

export type WorldViewportMode = "globe3d" | "map2d";

export interface ViewportModeBridgeOptions {
  globeContainer: HTMLElement;
  mapSvg?: SVGSVGElement | null;
  onModeChange?: (mode: WorldViewportMode) => void;
  onHover?: ConstructorParameters<typeof GlobeStage>[0]["onHover"];
  onClick?: ConstructorParameters<typeof GlobeStage>[0]["onClick"];
  onSurveyProgress?: ConstructorParameters<typeof GlobeStage>[0]["onSurveyProgress"];
  onSystemTime?: ConstructorParameters<typeof GlobeStage>[0]["onSystemTime"];
}

const SVG_NS = "http://www.w3.org/2000/svg";
const BACKDROP_GROUP_ID = "orogenBackdrop";

/**
 * Coordinates seamless switching between the persistent 3D Orogen Globe (`globe3d`, default)
 * and FMG's editable 2D SVG map (`map2d`) with aligned physical backdrops and camera centers.
 */
export class ViewportModeBridge {
  private readonly globeStage: GlobeStage;
  private readonly mapSvg: SVGSVGElement | null;
  private readonly onModeChange?: (mode: WorldViewportMode) => void;
  private readonly rawCanvas: HTMLCanvasElement;
  private readonly shiftedCanvas: HTMLCanvasElement;

  private mode: WorldViewportMode = "globe3d";
  private world: PlanetWorldData | null = null;
  private painterOpts: OrogenPainterOptions = { ...DEFAULT_PAINTER_OPTIONS };
  private backdropDataUrl: string | null = null;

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
      onSystemTime: opts.onSystemTime
    });

    this.applyVisibility();
  }

  getMode(): WorldViewportMode {
    return this.mode;
  }

  getGlobeStage(): GlobeStage {
    return this.globeStage;
  }

  setWorld(world: PlanetWorldData, painterOpts?: Partial<OrogenPainterOptions>): void {
    this.world = world;
    if (painterOpts) this.painterOpts = { ...this.painterOpts, ...painterOpts };
    this.backdropDataUrl = null;
    this.globeStage.setWorld(world, this.painterOpts);
    if (this.mode === "map2d") {
      this.sync2dBackdrop();
    }
  }

  clearWorld(): void {
    this.world = null;
    this.backdropDataUrl = null;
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

    if (this.world) {
      if (prev === "globe3d" && next === "map2d") {
        this.sync2dBackdrop();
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

    let img = group.querySelector<SVGImageElement>("image");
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

  dispose(): void {
    this.globeStage.dispose();
  }

  private applyVisibility(): void {
    const isGlobe = this.mode === "globe3d";
    this.globeStage.setVisible(isGlobe);
    if (this.mapSvg) {
      // Keep #map mounted with visibility:hidden in 3D mode so SVG cloning & computed styles stay intact.
      this.mapSvg.style.visibility = isGlobe ? "hidden" : "visible";
      this.mapSvg.style.pointerEvents = isGlobe ? "none" : "auto";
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
