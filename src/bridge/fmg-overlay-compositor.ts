import { ViewportLayers } from "@/renderers/viewport/viewport-renderer";
import { blitEquirectRotated, fmgToOrogenShiftFraction } from "./orogen-layer-painter";

const PHYSICAL_AND_CHROME_LAYER_IDS = [
  "ocean",
  "oceanBase",
  "oceanPattern",
  "oceanLayers",
  "terrs",
  "texture",
  "landmass",
  "heights",
  "biomes",
  "ice",
  "lakes",
  "rivers",
  "vignette",
  "scaleBar",
  "debug",
  "fogging",
  "orogenBackdrop"
] as const;

const LABEL_LAYER_IDS = ["labels", "textPaths", "burgIcons"] as const;

export interface FmgOverlayOptions {
  mapWidth: number;
  mapHeight: number;
  antimeridianLon: number;
  includeLabels?: boolean;
  includeWater?: boolean;
}

const INLINED_STYLE_PROPS = [
  "fill",
  "fill-opacity",
  "fill-rule",
  "stroke",
  "stroke-width",
  "stroke-opacity",
  "stroke-dasharray",
  "stroke-linecap",
  "stroke-linejoin",
  "opacity",
  "display",
  "visibility",
  "mix-blend-mode",
  "font-family",
  "font-size",
  "font-weight",
  "text-anchor"
] as const;

function copyComputedStyles(sourceRoot: Element, cloneRoot: Element): void {
  if (typeof window === "undefined" || typeof window.getComputedStyle !== "function") return;

  const srcEls = sourceRoot.querySelectorAll("g, text, path, circle, rect, line, polyline, polygon");
  const dstEls = cloneRoot.querySelectorAll("g, text, path, circle, rect, line, polyline, polygon");
  const count = Math.min(srcEls.length, dstEls.length);

  for (let i = 0; i < count; i++) {
    const srcEl = srcEls[i]!;
    const dstEl = dstEls[i]!;
    const computed = window.getComputedStyle(srcEl);
    let styleText = dstEl.getAttribute("style") ?? "";

    for (const prop of INLINED_STYLE_PROPS) {
      if (dstEl.hasAttribute(prop)) continue;
      const val = computed.getPropertyValue(prop);
      if (!val || (val === "none" && prop === "stroke-dasharray")) continue;
      if (prop === "display" && val === "inline") continue;
      if (prop === "visibility" && val === "visible") continue;
      if (prop === "opacity" && val === "1") continue;
      styleText += `${prop}:${val};`;
    }

    if (styleText) dstEl.setAttribute("style", styleText);
  }
}

/**
 * Clone an FMG `#map` SVG into a full-map 2:1 transparent overlay SVG ready for rasterization
 * onto the 3D Orogen globe (stripping opaque physical/ocean backgrounds).
 */
export function buildTransparentFmgOverlaySvg(
  sourceSvg: SVGSVGElement,
  options: Pick<FmgOverlayOptions, "mapWidth" | "mapHeight" | "includeLabels" | "includeWater">
): SVGSVGElement {
  const { mapWidth, mapHeight, includeLabels = false, includeWater = false } = options;
  const clone = sourceSvg.cloneNode(true) as SVGSVGElement;

  copyComputedStyles(sourceSvg, clone);

  clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  clone.setAttribute("width", String(mapWidth));
  clone.setAttribute("height", String(mapHeight));
  clone.setAttribute("viewBox", `0 0 ${mapWidth} ${mapHeight}`);
  clone.style.backgroundColor = "transparent";
  clone.style.background = "none";

  const viewbox = clone.querySelector("#viewbox");
  if (viewbox) {
    viewbox.removeAttribute("transform");
  }

  try {
    ViewportLayers.renderTo(clone, undefined);
  } catch {
    // Headless/unit test SVGs may not have ViewportLayers registered.
  }

  for (const id of PHYSICAL_AND_CHROME_LAYER_IDS) {
    if (includeWater && (id === "lakes" || id === "rivers")) continue;
    clone.querySelector(`#${id}`)?.remove();
  }

  if (!includeLabels) {
    for (const id of LABEL_LAYER_IDS) {
      clone.querySelector(`#${id}`)?.remove();
    }
  }

  // Remove hidden layers so the serialized SVG stays lean.
  clone.querySelectorAll("g").forEach(group => {
    if (group.style.display === "none" || group.classList.contains("hidden")) {
      group.remove();
    }
  });

  return clone;
}

export function serializeSvgToDataUrl(svg: SVGSVGElement): string {
  const serialized = new XMLSerializer().serializeToString(svg);
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(serialized)}`;
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Failed to rasterize FMG overlay SVG"));
    img.src = url;
  });
}

/**
 * Rasterize FMG's active civilization/RPG SVG layers onto `targetCanvas` in Orogen's
 * canonical [-180..+180) equirectangular coordinate space with transparent background.
 */
export async function compositeFmgOverlayToCanvas(
  sourceSvg: SVGSVGElement,
  targetCanvas: HTMLCanvasElement,
  options: FmgOverlayOptions
): Promise<void> {
  const ctx = targetCanvas.getContext("2d");
  if (!ctx) return;

  const w = targetCanvas.width || 2048;
  const h = targetCanvas.height || w >> 1;
  if (targetCanvas.width !== w || targetCanvas.height !== h) {
    targetCanvas.width = w;
    targetCanvas.height = h;
  }

  const overlaySvg = buildTransparentFmgOverlaySvg(sourceSvg, options);
  const url = serializeSvgToDataUrl(overlaySvg);
  const img = await loadImage(url);

  const shiftFrac = fmgToOrogenShiftFraction(options.antimeridianLon);
  blitEquirectRotated(
    img,
    img.naturalWidth || options.mapWidth,
    img.naturalHeight || options.mapHeight,
    ctx,
    w,
    h,
    shiftFrac
  );
}
