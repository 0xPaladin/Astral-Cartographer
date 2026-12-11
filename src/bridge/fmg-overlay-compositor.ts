import { ViewportLayers } from "@/renderers/viewport/viewport-renderer";
import { fmgToOrogenShiftFraction } from "./orogen-layer-painter";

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
const PIN_LAYER_IDS = ["markers", "armies", "factions", "characters"] as const;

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
 * Clone an FMG `#map` SVG into a full-map 2:1 transparent overlay SVG ready for painting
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

  // Remove hidden layers so the painted overlay stays lean.
  clone.querySelectorAll("g").forEach(group => {
    if (group.style.display === "none" || group.classList.contains("hidden")) {
      group.remove();
    }
  });

  return clone;
}

/* Direct canvas painting: the clone's shapes carry their effective paint as attributes and
   inline styles, so each is drawn onto the 2D context without an SVG-image round trip. */

interface Paint {
  fill: string;
  stroke: string;
  strokeWidth: number;
  dasharray: string | null;
  fillOpacity: number;
  strokeOpacity: number;
  opacity: number;
  fillRule: string;
}

const INITIAL_PAINT: Paint = {
  fill: "#000000",
  stroke: "none",
  strokeWidth: 1,
  dasharray: null,
  fillOpacity: 1,
  strokeOpacity: 1,
  opacity: 1,
  fillRule: "nonzero"
};

const SKIPPED_TAGS = new Set([
  "clipPath",
  "defs",
  "filter",
  "mask",
  "pattern",
  "symbol",
  "style",
  "text",
  "title",
  "desc",
  "use",
  "foreignObject",
  "linearGradient",
  "radialGradient",
  "marker"
]);

function styleProps(el: Element): Record<string, string> {
  const out: Record<string, string> = {};
  for (const declaration of (el.getAttribute("style") ?? "").split(";")) {
    const [name, ...rest] = declaration.split(":");
    const value = rest.join(":").trim();
    if (name?.trim() && value) out[name.trim()] = value;
  }
  return out;
}

/** the element's own paint: inline style over presentation attributes, over what it inherits */
function localPaint(el: Element, inherited: Paint): Paint {
  const declarations = styleProps(el);
  const value = (prop: string): string | null => declarations[prop] ?? el.getAttribute(prop) ?? null;
  const number = (prop: string, fallback: number): number => {
    const parsed = Number.parseFloat(value(prop) ?? "");
    return Number.isFinite(parsed) ? parsed : fallback;
  };
  return {
    fill: value("fill") ?? inherited.fill,
    stroke: value("stroke") ?? inherited.stroke,
    strokeWidth: number("stroke-width", inherited.strokeWidth),
    dasharray: value("stroke-dasharray") ?? inherited.dasharray,
    fillOpacity: number("fill-opacity", inherited.fillOpacity),
    strokeOpacity: number("stroke-opacity", inherited.strokeOpacity),
    opacity: number("opacity", inherited.opacity),
    fillRule: value("fill-rule") ?? inherited.fillRule
  };
}

function numberAttr(el: Element, name: string): number {
  const parsed = Number.parseFloat(el.getAttribute(name) ?? "");
  return Number.isFinite(parsed) ? parsed : 0;
}

function shapePath(el: Element): Path2D | null {
  if (el.tagName === "path") {
    const d = el.getAttribute("d");
    return d ? new Path2D(d) : null;
  }
  if (el.tagName === "rect") {
    const width = numberAttr(el, "width");
    const height = numberAttr(el, "height");
    if (!(width > 0 && height > 0)) return null;
    const path = new Path2D();
    path.rect(numberAttr(el, "x"), numberAttr(el, "y"), width, height);
    return path;
  }
  if (el.tagName === "circle") {
    const radius = numberAttr(el, "r");
    if (!(radius > 0)) return null;
    const path = new Path2D();
    path.arc(numberAttr(el, "cx"), numberAttr(el, "cy"), radius, 0, Math.PI * 2);
    return path;
  }
  if (el.tagName === "line") {
    const path = new Path2D();
    path.moveTo(numberAttr(el, "x1"), numberAttr(el, "y1"));
    path.lineTo(numberAttr(el, "x2"), numberAttr(el, "y2"));
    return path;
  }
  if (el.tagName === "polygon" || el.tagName === "polyline") {
    const points = el
      .getAttribute("points")
      ?.trim()
      .split(/[\s,]+/)
      .map(Number)
      .filter(n => Number.isFinite(n));
    if (!points || points.length < 4) return null;
    const path = new Path2D();
    path.moveTo(points[0]!, points[1]!);
    for (let i = 2; i + 1 < points.length; i += 2) path.lineTo(points[i]!, points[i + 1]!);
    if (el.tagName === "polygon") path.closePath();
    return path;
  }
  return null;
}

function paintTree(parent: Element, ctx: CanvasRenderingContext2D, inherited: Paint): void {
  for (const el of parent.children) {
    if (SKIPPED_TAGS.has(el.tagName)) continue;
    const paint = localPaint(el, inherited);

    if (el.tagName === "g") {
      ctx.save();
      ctx.globalAlpha = paint.opacity;
      paintTree(el, ctx, paint);
      ctx.restore();
      continue;
    }

    const path = shapePath(el);
    if (!path) continue;
    if (paint.fill !== "none") {
      ctx.globalAlpha = paint.opacity * paint.fillOpacity;
      ctx.fillStyle = paint.fill;
      ctx.fill(path, paint.fillRule as CanvasFillRule);
    }
    if (paint.stroke !== "none" && paint.strokeWidth > 0) {
      ctx.globalAlpha = paint.opacity * paint.strokeOpacity;
      ctx.strokeStyle = paint.stroke;
      ctx.lineWidth = paint.strokeWidth;
      ctx.setLineDash(paint.dasharray && paint.dasharray !== "none" ? paint.dasharray.split(/[\s,]+/).map(Number) : []);
      ctx.stroke(path);
      ctx.setLineDash([]);
    }
  }
}

/**
 * Paint FMG's active civilization/RPG layers onto `targetCanvas` in Orogen's
 * canonical [-180..+180) equirectangular coordinate space with transparent background.
 */
export function compositeFmgOverlayToCanvas(
  sourceSvg: SVGSVGElement,
  targetCanvas: HTMLCanvasElement,
  options: FmgOverlayOptions
): void {
  const ctx = targetCanvas.getContext("2d");
  if (!ctx) return;

  const overlaySvg = buildTransparentFmgOverlaySvg(sourceSvg, options);
  ctx.clearRect(0, 0, targetCanvas.width, targetCanvas.height);

  const shiftFrac = fmgToOrogenShiftFraction(options.antimeridianLon);
  const norm = ((shiftFrac % 1) + 1) % 1;
  const splitX = Math.round(norm * options.mapWidth);

  ctx.save();
  ctx.scale(targetCanvas.width / options.mapWidth, targetCanvas.height / options.mapHeight);
  const paintMap = (offsetX: number): void => {
    ctx.save();
    ctx.translate(offsetX, 0);
    paintTree(overlaySvg.querySelector("#viewbox") ?? overlaySvg, ctx, INITIAL_PAINT);
    ctx.restore();
  };
  if (splitX > 0 && splitX < options.mapWidth) {
    paintMap(-splitX);
    paintMap(options.mapWidth - splitX);
  } else {
    paintMap(0);
  }
  ctx.restore();
}
