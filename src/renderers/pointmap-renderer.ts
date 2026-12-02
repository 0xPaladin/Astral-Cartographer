import { Icons } from "@/model/icons";
import { Pointmaps } from "@/model/story/pointmap";
import type { Pointmap, PointmapNode, PointmapRoute } from "@/types/pointmap";
import { rn } from "@/utils/number-utils";
import { escapeHtml } from "@/utils/string-utils";

export const POINTMAP_NODE_RADIUS = 18;

export interface PointmapSelection {
  kind: "node" | "route";
  id: number;
}

export interface PointmapViewState {
  selected?: PointmapSelection | null;
  connectFromId?: number | null;
  playerView?: boolean;
  showRouteLabels?: boolean;
  transform?: string;
}

const STATUS_STYLE = {
  open: { stroke: "#4a4238", dash: "", width: 2.4, opacity: 1 },
  hidden: { stroke: "#7a6e62", dash: "6 5", width: 2.1, opacity: 0.72 },
  locked: { stroke: "#a8322d", dash: "", width: 2.6, opacity: 1 }
} as const;

function routeGeometry(
  from: PointmapNode,
  to: PointmapNode,
  curve = 0,
  directed = false
): { path: string; midX: number; midY: number } {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const cx = (from.x + to.x) / 2 + nx * curve;
  const cy = (from.y + to.y) / 2 + ny * curve;

  let endX = to.x;
  let endY = to.y;
  if (directed) {
    const tx = to.x - cx;
    const ty = to.y - cy;
    const tLen = Math.hypot(tx, ty) || 1;
    const trim = Math.min(POINTMAP_NODE_RADIUS + 4, len * 0.4);
    endX = to.x - (tx / tLen) * trim;
    endY = to.y - (ty / tLen) * trim;
  }

  const path = curve
    ? `M${rn(from.x, 1)},${rn(from.y, 1)} Q${rn(cx, 1)},${rn(cy, 1)} ${rn(endX, 1)},${rn(endY, 1)}`
    : `M${rn(from.x, 1)},${rn(from.y, 1)} L${rn(endX, 1)},${rn(endY, 1)}`;
  const midX = rn(0.25 * from.x + 0.5 * cx + 0.25 * to.x, 1);
  const midY = rn(0.25 * from.y + 0.5 * cy + 0.25 * to.y, 1);
  return { path, midX, midY };
}

function renderRoute(
  route: PointmapRoute,
  nodeById: Map<number, PointmapNode>,
  pointmap: Pointmap,
  state: PointmapViewState
): string {
  const from = nodeById.get(route.from);
  const to = nodeById.get(route.to);
  if (!from || !to) return "";

  const isSelected = state.selected?.kind === "route" && state.selected.id === route.i;
  const style = STATUS_STYLE[route.status];
  const { path, midX, midY } = routeGeometry(from, to, route.curve ?? 0, Boolean(route.directed));
  const markerEnd = route.directed
    ? ` marker-end="url(#pointmapArrow${route.status === "locked" ? "Locked" : route.status === "hidden" ? "Hidden" : ""})"`
    : "";

  const labelText = state.showRouteLabels !== false ? Pointmaps.formatRouteLabel(route, pointmap.timeUnit) : "";
  const showLock = route.status === "locked";
  const badgeWidth = Math.max(showLock ? 18 : 0, labelText.length * 6.2 + (showLock ? 24 : 12));
  const textX = showLock && labelText ? midX + 6 : midX;

  const badge =
    labelText || showLock
      ? `<g class="pointmap-route-badge" transform="translate(${midX} ${midY})">
          <rect x="${rn(-badgeWidth / 2, 1)}" y="-9" width="${rn(badgeWidth, 1)}" height="18" rx="9" fill="#fdfaf2" stroke="${isSelected ? "#5e4fa2" : style.stroke}" stroke-width="${isSelected ? 1.6 : 1}" />
          ${
            showLock
              ? `<g transform="translate(${labelText ? rn(-badgeWidth / 2 + 6, 1) : -4} -5)">
                  <path d="M1.5,4.5 V3 a2.5,2.5 0 0 1 5,0 V4.5 M0.5,4.5 H7.5 V9.5 H0.5 Z" fill="none" stroke="#a8322d" stroke-width="1.2" stroke-linejoin="round" />
                </g>`
              : ""
          }
          ${
            labelText
              ? `<text x="${textX - midX}" y="3.5" text-anchor="middle" font-size="10" font-weight="600" fill="#2f2923">${escapeHtml(labelText)}</text>`
              : ""
          }
        </g>`
      : "";

  return `<g class="pointmap-route" data-route-id="${route.i}" style="cursor:pointer" opacity="${style.opacity}">
    <path d="${path}" fill="none" stroke="transparent" stroke-width="14" />
    ${isSelected ? `<path d="${path}" fill="none" stroke="#5e4fa2" stroke-width="${style.width + 4.5}" stroke-opacity="0.35" stroke-linecap="round" />` : ""}
    <path d="${path}" fill="none" stroke="${style.stroke}" stroke-width="${style.width}"${style.dash ? ` stroke-dasharray="${style.dash}"` : ""} stroke-linecap="round"${markerEnd} />
    ${badge}
  </g>`;
}

function renderNode(node: PointmapNode, state: PointmapViewState): string {
  const isSelected = state.selected?.kind === "node" && state.selected.id === node.i;
  const isConnectFrom = state.connectFromId === node.i;
  const fill = node.color || "#fdf8ec";
  const stroke = isSelected ? "#5e4fa2" : node.hidden ? "#7a6e62" : "#3c3228";
  const icon = node.icon
    ? `<use href="${escapeHtml(Icons.href(node.icon))}" x="-11" y="-11" width="22" height="22"${Icons.paintAttributes(node.icon)} />`
    : `<circle r="4.5" fill="#4a4238" />`;
  const visitedBadge = node.visited
    ? `<g transform="translate(13 -13)">
        <circle r="6" fill="#2e7d32" stroke="#ffffff" stroke-width="1.2" />
        <path d="M-2.6,0.2 L-0.7,2.2 L3,-2" fill="none" stroke="#ffffff" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" />
      </g>`
    : "";
  const showSubmapBadge = Boolean(
    node.pointmap && (!state.playerView || node.pointmap.nodes.some(child => !child.hidden))
  );
  const submapBadge = showSubmapBadge
    ? `<g class="pointmap-submap-badge" transform="translate(13 13)">
        <circle r="6.5" fill="#5e4fa2" stroke="#ffffff" stroke-width="1.2" />
        <path d="M-2.1,1.3 L0,-2 L2.1,1.3" fill="none" stroke="#ffffff" stroke-width="0.95" />
        <circle cx="-2.1" cy="1.3" r="1.15" fill="#ffffff" />
        <circle cx="2.1" cy="1.3" r="1.15" fill="#ffffff" />
        <circle cx="0" cy="-2" r="1.15" fill="#ffffff" />
      </g>`
    : "";

  return `<g class="pointmap-node" data-node-id="${node.i}" transform="translate(${rn(node.x, 1)} ${rn(node.y, 1)})" style="cursor:grab" opacity="${node.hidden ? 0.74 : 1}">
    ${isSelected ? `<circle r="${POINTMAP_NODE_RADIUS + 5}" fill="none" stroke="#5e4fa2" stroke-width="2" stroke-opacity="0.55" />` : ""}
    ${isConnectFrom ? `<circle r="${POINTMAP_NODE_RADIUS + 7}" fill="none" stroke="#2b7a78" stroke-width="2" stroke-dasharray="4 3" />` : ""}
    <circle r="${POINTMAP_NODE_RADIUS}" fill="${escapeHtml(fill)}" stroke="${stroke}" stroke-width="${isSelected ? 2.6 : 1.8}"${node.hidden ? ' stroke-dasharray="4 3"' : ""} />
    ${icon}
    ${visitedBadge}
    ${submapBadge}
    <text y="${POINTMAP_NODE_RADIUS + 14}" text-anchor="middle" font-size="12" font-weight="600" fill="#241f1a" stroke="#f7f2e7" stroke-width="3.2" paint-order="stroke">${escapeHtml(node.name)}</text>
  </g>`;
}

export function getPointmapBounds(
  pointmap: Pointmap,
  playerView = false,
  padding = 72
): { x: number; y: number; width: number; height: number } {
  const nodes = pointmap.nodes.filter(node => !playerView || !node.hidden);
  if (!nodes.length) return { x: 0, y: 0, width: 480, height: 360 };
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const node of nodes) {
    if (node.x < minX) minX = node.x;
    if (node.y < minY) minY = node.y;
    if (node.x > maxX) maxX = node.x;
    if (node.y > maxY) maxY = node.y;
  }
  return {
    x: rn(minX - padding, 1),
    y: rn(minY - padding, 1),
    width: rn(Math.max(240, maxX - minX + padding * 2), 1),
    height: rn(Math.max(180, maxY - minY + padding * 2), 1)
  };
}

export function renderPointmapMarkup(pointmap: Pointmap, state: PointmapViewState = {}): string {
  const playerView = Boolean(state.playerView);
  const visibleNodes = pointmap.nodes.filter(node => !playerView || !node.hidden);
  const nodeById = new Map(visibleNodes.map(node => [node.i, node]));
  const visibleRoutes = pointmap.routes.filter(route => {
    if (playerView && route.status === "hidden") return false;
    return nodeById.has(route.from) && nodeById.has(route.to);
  });

  const defs = `<defs>
    <pattern id="pointmapGrid" width="24" height="24" patternUnits="userSpaceOnUse">
      <circle cx="12" cy="12" r="1" fill="#cbbda8" />
    </pattern>
    <marker id="pointmapArrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse">
      <path d="M1,1.5 L9,5 L1,8.5 z" fill="#4a4238" />
    </marker>
    <marker id="pointmapArrowHidden" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse">
      <path d="M1,1.5 L9,5 L1,8.5 z" fill="#7a6e62" />
    </marker>
    <marker id="pointmapArrowLocked" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse">
      <path d="M1,1.5 L9,5 L1,8.5 z" fill="#a8322d" />
    </marker>
  </defs>`;

  const routesMarkup = visibleRoutes.map(route => renderRoute(route, nodeById, pointmap, state)).join("");
  const nodesMarkup = visibleNodes.map(node => renderNode(node, state)).join("");
  const transformAttr = state.transform ? ` transform="${escapeHtml(state.transform)}"` : "";

  return `${defs}
  <rect class="pointmap-bg" width="100%" height="100%" fill="#f7f2e7" />
  <g class="pointmap-viewport"${transformAttr}>
    <rect x="-5000" y="-5000" width="10000" height="10000" fill="url(#pointmapGrid)" pointer-events="none" />
    <g class="pointmap-routes">${routesMarkup}</g>
    <g class="pointmap-nodes">${nodesMarkup}</g>
  </g>`;
}

export function renderPointmap(svg: SVGSVGElement, pointmap: Pointmap, state: PointmapViewState = {}): void {
  const existingTransform = svg.querySelector(".pointmap-viewport")?.getAttribute("transform") ?? undefined;
  svg.innerHTML = renderPointmapMarkup(pointmap, {
    ...state,
    transform: state.transform ?? existingTransform
  });
}
