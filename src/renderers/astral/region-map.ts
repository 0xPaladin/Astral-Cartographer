// SVG preview for a RegionMap: Natural Earth 1 Orogen backdrop with Voronoi cells, routes and burgs.
import type { RegionMapLayout } from "@/bridge/system/region-map-layout";
import type { RegionTerrain, WorldRegion, WorldRegionMap } from "@/model/system/world-regions";
import { escapeHtml } from "@/utils/string-utils";

export type RegionMapViewMode = "terrain" | "culture" | "state";
export type RegionMapSelection = { kind: "region" | "burg"; id: string };

export interface RegionMapColors {
  cultures: Record<string, string>;
  states: Record<string, string>;
}

export interface RegionMapRenderOptions {
  mode: RegionMapViewMode;
  colors: RegionMapColors;
  selected?: RegionMapSelection;
  backgroundUrl?: string;
  showGraticule?: boolean;
}

const TERRAIN_COLORS: Record<RegionTerrain, string> = {
  coast: "#2563eb",
  plain: "#4d7c0f",
  forest: "#166534",
  highland: "#78716c",
  desert: "#b45309",
  ice: "#bae6fd",
  sea: "#0c4a6e",
  sealed: "#7e22ce"
};

const FRONTIER = "#64748b";

export function renderRegionMapSvg(
  map: WorldRegionMap,
  layout: RegionMapLayout,
  options: RegionMapRenderOptions
): string {
  const clipId = `region-clip-${map.bodyId.replace(/[^A-Za-z0-9_-]/g, "-")}`;
  const selected = options.selected;
  const hasBackdrop = Boolean(options.backgroundUrl);

  const regionPaint = (region: WorldRegion): { fill: string; opacity?: number } => {
    if (options.mode === "terrain") {
      const fill = TERRAIN_COLORS[region.terrain];
      if (!hasBackdrop) return { fill };
      return { fill, opacity: region.terrain === "sea" ? 0.14 : 0.24 };
    }
    if (hasBackdrop && region.terrain === "sea") {
      return { fill: TERRAIN_COLORS.sea, opacity: 0.06 };
    }
    const fill =
      options.mode === "culture"
        ? (options.colors.cultures[region.cultureId ?? ""] ?? FRONTIER)
        : (options.colors.states[region.stateId ?? ""] ?? FRONTIER);
    return hasBackdrop ? { fill, opacity: 0.48 } : { fill };
  };

  const backdrop = options.backgroundUrl
    ? `<image class="astral-regions__bg" href="${escapeHtml(options.backgroundUrl)}" x="0" y="0" width="${layout.width}" height="${layout.height}" preserveAspectRatio="none" />`
    : "";

  const graticule =
    options.showGraticule !== false && layout.graticulePath
      ? `<path class="astral-regions__graticule" d="${layout.graticulePath}" />`
      : "";

  const cells = map.regions
    .map(region => {
      const points = layout.polygons.get(region.id) ?? [];
      if (!points.length) return "";
      const isSelected = selected?.kind === "region" && selected.id === region.id;
      const paint = regionPaint(region);
      const opacityAttr = paint.opacity !== undefined ? ` fill-opacity="${paint.opacity}"` : "";
      const polygon = points
        .map(point => `${Math.round(point.x * 10) / 10},${Math.round(point.y * 10) / 10}`)
        .join(" ");
      return `<polygon class="astral-regions__region${isSelected ? " is-selected" : ""}" data-region-id="${escapeHtml(
        region.id
      )}" points="${polygon}" fill="${paint.fill}"${opacityAttr}><title>${escapeHtml(
        `${region.name ?? region.id} · ${region.terrain} · suitability ${region.suitability}% · ${region.population} people`
      )}</title></polygon>`;
    })
    .join("");

  const routes = map.routes
    .map(route => {
      const d = layout.routePaths.get(`${route.from}->${route.to}`);
      if (d) {
        return `<path class="astral-regions__route astral-regions__route--${route.kind}" d="${d}" fill="none" />`;
      }
      const from = layout.burgs.get(route.from);
      const to = layout.burgs.get(route.to);
      if (!from || !to) return "";
      return `<line class="astral-regions__route astral-regions__route--${route.kind}" x1="${from.x}" y1="${from.y}" x2="${to.x}" y2="${to.y}" />`;
    })
    .join("");

  const burgs = map.burgs
    .map(burg => {
      const point = layout.burgs.get(burg.id);
      if (!point) return "";
      const isSelected = selected?.kind === "burg" && selected.id === burg.id;
      const radius = burg.kind === "capital" ? 6 : isSelected ? 6 : 4.5;
      const state = map.regions.find(region => region.id === burg.regionId)?.stateId;
      const stroke = options.colors.states[state ?? ""] ?? FRONTIER;
      const label =
        burg.kind === "capital" || isSelected
          ? `<text class="astral-regions__burg-label" x="${point.x}" y="${point.y - radius - 3}">${escapeHtml(
              burg.name
            )}</text>`
          : "";
      return `<g class="astral-regions__burg${isSelected ? " is-selected" : ""}" data-burg-id="${escapeHtml(
        burg.id
      )}"><circle cx="${point.x}" cy="${point.y}" r="${radius}" fill="#f8fafc" stroke="${stroke}" stroke-width="${
        burg.kind === "capital" ? 2.5 : 1.5
      }"><title>${escapeHtml(`${burg.name} · ${burg.kind} · ${burg.population} people`)}</title></circle>${label}</g>`;
    })
    .join("");

  return /* html */ `<svg class="astral-regions__svg" viewBox="0 0 ${layout.width} ${layout.height}" role="img" aria-label="World regions">
    <defs><clipPath id="${clipId}"><path d="${layout.spherePath}" /></clipPath></defs>
    <path class="astral-regions__disk" d="${layout.spherePath}" />
    <g clip-path="url(#${clipId})">
      ${backdrop}
      ${graticule}
      ${cells}
      ${routes}
      ${burgs}
    </g>
    <path class="astral-regions__rim" d="${layout.spherePath}" />
  </svg>`;
}
