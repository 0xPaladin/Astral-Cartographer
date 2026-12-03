import { ViewportLayers } from "@/renderers/viewport/viewport-renderer";
import { log } from "@/utils/logger";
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

// burgs and labels are drawn by the globe's own pin layer, never baked into the texture
const LABEL_LAYER_IDS = ["labels", "textPaths", "burgIcons"] as const;

// likewise, these render as globe pins (and their 2D groups stay untouched)
const PIN_LAYER_IDS = ["markers", "armies", "factions"] as const;

export interface FmgOverlayOptions {
  mapWidth: number;
  mapHeight: number;
  antimeridianLon: number;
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
  options: Pick<FmgOverlayOptions, "mapWidth" | "mapHeight" | "includeWater">
): SVGSVGElement {
  const { mapWidth, mapHeight, includeWater = false } = options;
  const clone = sourceSvg.cloneNode(true) as SVGSVGElement;

  copyComputedStyles(sourceSvg, clone);

  // the live map is visibility:hidden while the globe is up; the clone has to render regardless
  clone.style.visibility = "visible";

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
    clone.querySelector(`#${id}`)?.remove();
  }

  if (!includeWater) {
    for (const id of ["lakes", "rivers"] as const) {
      clone.querySelector(`#${id}`)?.remove();
    }
  }

  for (const id of LABEL_LAYER_IDS) {
    clone.querySelector(`#${id}`)?.remove();
  }

  for (const id of PIN_LAYER_IDS) {
    clone.querySelector(`#${id}`)?.remove();
  }

  // Remove hidden layers so the serialized SVG stays lean.
  clone.querySelectorAll("g").forEach(group => {
    if (group.style.display === "none" || group.classList.contains("hidden")) {
      group.remove();
    }
  });

  return clone;
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Failed to rasterize the FMG overlay SVG"));
    img.src = url;
  });
}

async function rasterizeSvg(svg: SVGSVGElement): Promise<HTMLImageElement> {
  const serialized = new XMLSerializer().serializeToString(svg);
  // A Blob URL has no data-URL size cap: the style-inlined clone of a full map is megabytes,
  // past Chrome's ~2MB limit for image data URLs
  const url = URL.createObjectURL(new Blob([serialized], { type: "image/svg+xml;charset=utf-8" }));
  try {
    const img = await loadImage(url);
    if (!img.naturalWidth) throw new Error("The FMG overlay SVG decoded empty");
    return img;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** One-shot per session: what the clone carries and whether it rasterized, for diagnosing paint issues */
let compositeLogged = false;
function logCompositeOnce(sourceSvg: SVGSVGElement, svg: SVGSVGElement, canvas: HTMLCanvasElement): void {
  if (compositeLogged) return;
  compositeLogged = true;
  const sample = (label: string, markup: string | undefined): string => {
    const text = markup ?? `${label}: missing`;
    return `${label} [${text.length}b] ${text.slice(0, 400)}`;
  };
  const ctx = canvas.getContext("2d");
  let visible = 0;
  let colored = 0;
  if (ctx) {
    const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
    for (let i = 0; i < data.length; i += 40) {
      if (data[i + 3]! > 8) {
        visible++;
        if (data[i]! + data[i + 1]! + data[i + 2]! > 60) colored++;
      }
    }
  }
  log.info(
    `FMG overlay composite: canvas ${canvas.width}x${canvas.height}, sampled visible=${visible} colored=${colored};`,
    sample("statesBody", svg.querySelector("#statesBody")?.outerHTML),
    sample("statesBody path", svg.querySelector("#statesBody path")?.outerHTML),
    sample("routes group", svg.querySelector("#routes > g")?.outerHTML),
    sample("routes path", svg.querySelector("#routes path")?.outerHTML)
  );

  const fillPaths = [...svg.querySelectorAll("#statesBody path")];
  const first = fillPaths[0];
  log.info(
    "FMG overlay fill attrs:",
    `paths=${fillPaths.length}`,
    `withFillAttr=${fillPaths.filter(p => p.hasAttribute("fill")).length}`,
    `withStyleFill=${fillPaths.filter(p => (p.getAttribute("style") ?? "").includes("fill:")).length}`,
    `firstFill=${first?.getAttribute("fill")}`,
    `firstStyle=${first?.getAttribute("style")}`,
    `firstTail=${first?.outerHTML.slice(-180)}`
  );

  const livePath = sourceSvg.querySelector("#statesBody path");
  if (livePath && typeof window.getComputedStyle === "function") {
    const computed = window.getComputedStyle(livePath);
    log.info(
      "FMG overlay live paint:",
      `liveFillAttr=${livePath.getAttribute("fill")}`,
      `liveComputedFill=${computed.fill}`,
      `liveComputedFillOpacity=${computed.fillOpacity}`,
      `liveStyleAttr=${livePath.getAttribute("style")}`
    );
  }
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
  const img = await rasterizeSvg(overlaySvg);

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
  logCompositeOnce(sourceSvg, overlaySvg, targetCanvas);
}
