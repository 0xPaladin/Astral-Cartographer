// Sector vessels layer: renders mobile megaships, docked tethers, and interstellar transit paths.
import type { SectorVessel, VesselClass } from "@/model/astral/sector-vessels";
import { Layers } from "@/renderers/layers";
import { isAstralView } from "@/renderers/view-mode";
import { zoomFontSize } from "@/renderers/viewport/viewport";
import { type Box, ViewportLayers, type ViewportRenderContext } from "@/renderers/viewport/viewport-renderer";
import { rn } from "@/utils/number-utils";
import { escapeHtml } from "@/utils/string-utils";

export interface SectorVesselRenderItem {
  vessel: SectorVessel;
  pos: { x: number; y: number } | null;
}

const CLASS_SCALE: Record<VesselClass, number> = {
  worldship: 1.35,
  ark: 1.15,
  foundry: 1.1,
  fleet_carrier: 1.0,
  dreadnought: 0.9,
  survey_cruiser: 0.75
};

const CLASS_LABEL: Record<VesselClass, string> = {
  worldship: "Worldship",
  ark: "Habitat Ark",
  foundry: "Mobile Foundry",
  fleet_carrier: "Fleet Carrier",
  dreadnought: "Dreadnought",
  survey_cruiser: "Survey Cruiser"
};

const DEFAULT_VESSEL_COLOR = "#a855f7";

let vesselsProvider: (() => SectorVesselRenderItem[]) | null = null;
const layer = ViewportLayers.register({ id: "vessels", render: reconcileVessels });

export function setSectorVesselsProvider(provider: (() => SectorVesselRenderItem[]) | null): void {
  vesselsProvider = provider;
}

export function drawVessels(): void {
  layer.render();
}

export function removeVessels(): void {
  document.querySelector("#vessels")?.replaceChildren();
}

function inBounds(x: number, y: number, bounds: Box, pad: number): boolean {
  return x + pad >= bounds.x0 && x - pad <= bounds.x1 && y + pad >= bounds.y0 && y - pad <= bounds.y1;
}

function vesselColor(vessel: SectorVessel): string {
  const stateColor = vessel.stateId && typeof pack !== "undefined" ? pack.states?.[vessel.stateId]?.color : undefined;
  return stateColor || DEFAULT_VESSEL_COLOR;
}

function locationSummary(vessel: SectorVessel): string {
  const { location } = vessel;
  if (location.kind === "sector") return `Deep Space (${Math.round(location.x)}, ${Math.round(location.y)})`;
  if (location.kind === "system") {
    const name =
      (typeof pack !== "undefined" ? pack.burgs?.[location.burgId]?.name : undefined) ?? `#${location.burgId}`;
    return `Docked at ${name}`;
  }
  const fromName =
    (typeof pack !== "undefined" ? pack.burgs?.[location.fromBurgId]?.name : undefined) ?? `#${location.fromBurgId}`;
  const toName =
    (typeof pack !== "undefined" ? pack.burgs?.[location.toBurgId]?.name : undefined) ?? `#${location.toBurgId}`;
  return `In transit: ${fromName} → ${toName} (${Math.round(location.progress * 100)}%)`;
}

/** Pure SVG markup builder for mobile megaships on the 2D sector chart. */
export function renderVesselsMarkup(
  items: readonly SectorVesselRenderItem[],
  bounds: ViewportRenderContext["bounds"]
): string {
  const unit = 2.4 * (zoomFontSize("vessels", bounds.scale) / 100);
  const pad = 4 * unit;
  const parts: string[] = [];

  for (const { vessel, pos } of items) {
    if (!pos) continue;
    const color = vesselColor(vessel);
    let drawX = pos.x;
    let drawY = pos.y;
    let angleDeg = 0;

    if (vessel.location.kind === "transit" && typeof pack !== "undefined") {
      const from = pack.burgs?.[vessel.location.fromBurgId];
      const to = pack.burgs?.[vessel.location.toBurgId];
      if (from && !from.removed && to && !to.removed) {
        angleDeg = (Math.atan2(to.y - from.y, to.x - from.x) * 180) / Math.PI;
        if (
          inBounds(pos.x, pos.y, bounds, pad) ||
          inBounds(from.x, from.y, bounds, pad) ||
          inBounds(to.x, to.y, bounds, pad)
        ) {
          parts.push(
            `<g class="vesselTransitGroup" data-vessel="${escapeHtml(vessel.id)}">`,
            `<line class="vesselTransit" x1="${rn(from.x, 2)}" y1="${rn(from.y, 2)}" x2="${rn(to.x, 2)}" y2="${rn(to.y, 2)}" stroke="${escapeHtml(color)}" stroke-width="${rn(0.16 * unit, 2)}" stroke-dasharray="${rn(0.55 * unit, 2)} ${rn(0.35 * unit, 2)}" stroke-opacity="0.7" fill="none" />`,
            `<circle cx="${rn(to.x, 2)}" cy="${rn(to.y, 2)}" r="${rn(0.45 * unit, 2)}" fill="none" stroke="${escapeHtml(color)}" stroke-width="${rn(0.12 * unit, 2)}" stroke-opacity="0.7" />`,
            `</g>`
          );
        }
      }
    } else if (vessel.location.kind === "system") {
      const offset = 1.6 * unit;
      drawX = pos.x + offset;
      drawY = pos.y - offset;
      if (inBounds(pos.x, pos.y, bounds, pad) || inBounds(drawX, drawY, bounds, pad)) {
        parts.push(
          `<line class="vesselTether" x1="${rn(pos.x, 2)}" y1="${rn(pos.y, 2)}" x2="${rn(drawX, 2)}" y2="${rn(drawY, 2)}" stroke="${escapeHtml(color)}" stroke-width="${rn(0.12 * unit, 2)}" stroke-dasharray="${rn(0.3 * unit, 2)} ${rn(0.25 * unit, 2)}" stroke-opacity="0.65" />`
        );
      }
    }

    if (!inBounds(drawX, drawY, bounds, pad)) continue;
    const scale = unit * (CLASS_SCALE[vessel.vesselClass] ?? 1);
    const labelSize = rn(1.05 * unit, 2);
    const opacity = vessel.status === "derelict" || vessel.status === "ruin" ? 0.6 : 0.95;

    parts.push(
      `<g id="vessel-${escapeHtml(vessel.id)}" class="vesselMarker" data-vessel="${escapeHtml(vessel.id)}" data-name="${escapeHtml(vessel.name)}" data-class="${escapeHtml(CLASS_LABEL[vessel.vesselClass])}" data-status="${escapeHtml(vessel.status)}" data-location="${escapeHtml(locationSummary(vessel))}" transform="translate(${rn(drawX, 2)} ${rn(drawY, 2)})" opacity="${opacity}" style="cursor:pointer">`,
      `<polygon points="0.85,0 -0.55,0.5 -0.25,0 -0.55,-0.5" transform="rotate(${rn(angleDeg, 1)}) scale(${rn(scale, 2)})" fill="${escapeHtml(color)}" stroke="#0f172a" stroke-width="${rn(0.14, 2)}" />`,
      `<text x="0" y="${rn(1.35 * unit, 2)}" text-anchor="middle" font-size="${labelSize}" fill="#e2e8f0" stroke="#0f172a" stroke-width="${rn(0.2 * unit, 2)}" paint-order="stroke">${escapeHtml(vessel.name)}</text>`,
      `</g>`
    );
  }

  return parts.join("");
}

function reconcileVessels({ root, bounds }: ViewportRenderContext): void {
  if (!Layers.isOn("vessels") || !isAstralView()) return;
  const container = root.querySelector<SVGGElement>("#vessels");
  if (!container) return;
  const items = vesselsProvider?.() ?? [];
  container.innerHTML = renderVesselsMarkup(items, bounds);
}
