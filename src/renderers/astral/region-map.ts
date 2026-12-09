// SVG preview for a RegionMap: flat Voronoi cells, routes and burgs. Pure string output.
import type { RegionMapLayout } from "@/bridge/system/region-map-layout";
import type { RegionTerrain, WorldRegionMap } from "@/model/system/world-regions";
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
  const regionFill = (regionId: string, terrain: RegionTerrain): string => {
    if (options.mode === "terrain") return TERRAIN_COLORS[terrain];
    const region = map.regions.find(entry => entry.id === regionId);
    if (options.mode === "culture") return options.colors.cultures[region?.cultureId ?? ""] ?? FRONTIER;
    return options.colors.states[region?.stateId ?? ""] ?? FRONTIER;
  };

  const cells = map.regions
    .map(region => {
      const points = layout.polygons.get(region.id) ?? [];
      if (!points.length) return "";
      const isSelected = selected?.kind === "region" && selected.id === region.id;
      const polygon = points
        .map(point => `${Math.round(point.x * 10) / 10},${Math.round(point.y * 10) / 10}`)
        .join(" ");
      return `<polygon class="astral-regions__region${isSelected ? " is-selected" : ""}" data-region-id="${escapeHtml(
        region.id
      )}" points="${polygon}" fill="${regionFill(region.id, region.terrain)}"><title>${escapeHtml(
        `${region.name ?? region.id} · ${region.terrain} · suitability ${region.suitability}% · ${region.population} people`
      )}</title></polygon>`;
    })
    .join("");

  const routes = map.routes
    .map(route => {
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

  return /* html */ `<svg class="astral-regions__svg" viewBox="0 0 ${layout.size} ${layout.size}" role="img" aria-label="World regions">
    <defs><clipPath id="${clipId}"><circle cx="${layout.cx}" cy="${layout.cy}" r="${layout.radius}" /></clipPath></defs>
    <circle class="astral-regions__disk" cx="${layout.cx}" cy="${layout.cy}" r="${layout.radius}" />
    <g clip-path="url(#${clipId})">
      ${cells}
      ${routes}
      ${burgs}
    </g>
    <circle class="astral-regions__rim" cx="${layout.cx}" cy="${layout.cy}" r="${layout.radius}" />
  </svg>`;
}
