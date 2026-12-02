import { type D3DragEvent, type D3ZoomEvent, drag, select, type ZoomBehavior, zoom, zoomIdentity } from "d3";
import { Controllers } from "@/controllers";
import { Icons } from "@/model/icons";
import type { Marker } from "@/model/story/markers-generator";
import { POINTMAP_DIFFICULTIES, POINTMAP_STATUSES, POINTMAP_TIME_UNITS, Pointmaps } from "@/model/story/pointmap";
import {
  getPointmapBounds,
  type PointmapSelection,
  renderPointmap,
  renderPointmapMarkup
} from "@/renderers/pointmap-renderer";
import type {
  Pointmap,
  PointmapDifficulty,
  PointmapNode,
  PointmapRoute,
  PointmapRouteStatus,
  PointmapTimeUnit
} from "@/types/pointmap";
import { Dialog } from "@/ui/dialog/dialog";
import { refreshEditors } from "@/ui/dialog/dialog-helpers";
import { clearMainTip, tip } from "@/ui/tooltips";
import { downloadFile } from "@/utils/file-utils";
import { sentences, t } from "@/utils/i18n";
import { ensureEl, findEl } from "@/utils/node-utils";
import { escapeHtml } from "@/utils/string-utils";

type EditorMode = "select" | "addNode" | "connect";

const dialogId = "pointmapEditor" as const;
const STYLE_ID = "pointmapEditorStyle";

// User UI choices remembered across sessions; map data is cleared on close
let playerView = false;
let showRouteLabels = true;

let markerId: number | null = null;
let nodePath: number[] = [];
let mode: EditorMode = "select";
let selected: PointmapSelection | null = null;
let connectFromId: number | null = null;
let pathFromId: number | null = null;
let pathToId: number | null = null;
let currentTransform = zoomIdentity;
let zoomBehavior: ZoomBehavior<SVGSVGElement, unknown> | null = null;
let resizeObserver: ResizeObserver | null = null;

function currentMarker(): Marker | undefined {
  return markerId === null ? undefined : pack.markers.find(marker => marker.i === markerId);
}

function activePointmap(): Pointmap | undefined {
  return markerId === null ? undefined : Pointmaps.get(markerId, nodePath);
}

function dialogTitle(marker: Marker): string {
  const crumbs = Pointmaps.breadcrumbs(marker.i, nodePath);
  const trail = crumbs.map(entry => entry.label).join(" › ");
  return `${t("Pointmap")}: ${trail || marker.name || t("Marker")}`;
}

function open(id: number, path: readonly number[] = []): void {
  if (options.app.mode) return;
  const marker = pack.markers.find(entry => entry.i === id);
  if (!marker) return;

  Pointmaps.ensure(id, path);
  refreshEditors();
  const markerLock = findEl("markerLock");
  if (markerLock && findEl("markerEditor")?.dataset.entity === `marker:${id}`) {
    markerLock.className = "icon-lock";
    findEl("markerPointmap")?.classList.add("pressed");
  }

  markerId = id;
  nodePath = [...path];
  mode = "select";
  selected = null;
  connectFromId = null;
  pathFromId = null;
  pathToId = null;
  currentTransform = zoomIdentity;

  renderDialog(marker);

  Dialog.open(dialogId, {
    title: dialogTitle(marker),
    width: Math.min(780, Math.max(540, window.innerWidth - 40)),
    height: Math.min(540, Math.max(380, window.innerHeight - 60)),
    minWidth: 520,
    minHeight: 360,
    resizable: true,
    position: { my: "center", at: "center", of: "svg" },
    onClose: closeEditor,
    onResize: handleResize
  });

  setupCanvas();
  fitView();
  renderAll();
}

function appendStyleSheet(): void {
  if (findEl(STYLE_ID)) return;
  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = /* css */ `
    #pointmapEditor {
      display: flex;
      flex-direction: column;
      gap: 0.45em;
      height: 100%;
      max-width: none;
      box-sizing: border-box;
      overflow: hidden;
    }
    /* Override global .dialog > div { width: max-content } so the canvas stretches on resize */
    #pointmapEditor > div {
      width: 100%;
      box-sizing: border-box;
    }
    #pointmapToolbar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.35em;
    }
    #pointmapToolbar .pm-spacer {
      flex: 1;
    }
    #pointmapBreadcrumbs {
      display: none;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.3em;
      font-size: 0.88em;
      padding: 0.2em 0.4em;
      background: #f2ece1;
      border: 1px solid #d5cdc0;
      border-radius: 3px;
    }
    #pointmapBreadcrumbs .pm-crumb {
      background: none;
      border: none;
      padding: 1px 4px;
      color: #4a3f88;
      cursor: pointer;
      text-decoration: underline;
    }
    #pointmapBreadcrumbs .pm-crumb-current {
      font-weight: 700;
      color: #2f2923;
    }
    #pointmapMain {
      display: flex;
      gap: 0.6em;
      flex: 1 1 auto;
      min-height: 0;
    }
    #pointmapCanvasWrap {
      flex: 1 1 auto;
      min-width: 220px;
      position: relative;
      border: 1px solid #b8ab98;
      background: #f7f2e7;
      overflow: hidden;
    }
    #pointmapCanvas {
      width: 100%;
      height: 100%;
      display: block;
      user-select: none;
    }
    #pointmapHint {
      position: absolute;
      left: 8px;
      bottom: 6px;
      font-size: 0.8em;
      color: #5b5044;
      background: rgba(247, 242, 231, 0.88);
      padding: 2px 6px;
      border-radius: 3px;
      pointer-events: none;
    }
    #pointmapInspector {
      width: 240px;
      flex: 0 0 240px;
      overflow-y: auto;
      border-left: 1px solid #d5cdc0;
      padding-left: 0.6em;
      display: flex;
      flex-direction: column;
      gap: 0.45em;
      font-size: 0.92em;
    }
    #pointmapInspector .pm-row {
      display: flex;
      flex-direction: column;
      gap: 0.15em;
    }
    #pointmapInspector .pm-inline {
      display: flex;
      align-items: center;
      gap: 0.35em;
    }
    #pointmapInspector label {
      font-weight: 600;
      font-size: 0.88em;
      color: #443b32;
    }
    #pointmapInspector input[type="text"],
    #pointmapInspector input[type="number"],
    #pointmapInspector select,
    #pointmapInspector textarea {
      width: 100%;
      box-sizing: border-box;
    }
    #pointmapInspector textarea {
      resize: vertical;
      font-family: inherit;
    }
    #pointmapInspector .pm-section-title {
      font-weight: 700;
      border-bottom: 1px solid #ddd4c6;
      padding-bottom: 0.2em;
      margin-bottom: 0.1em;
    }
    #pointmapInspector .pm-links {
      display: flex;
      flex-direction: column;
      gap: 0.2em;
    }
    #pointmapInspector .pm-link-btn {
      text-align: left;
      padding: 2px 6px;
      font-size: 0.88em;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
  `;
  document.head.appendChild(style);
}

function renderDialog(marker: Marker): void {
  Dialog.destroy(dialogId);
  appendStyleSheet();

  const html = /* html */ `<div id="${dialogId}" class="dialog" data-marker="${marker.i}">
    <div id="pointmapToolbar">
      <button id="pmModeSelect" class="icon-move" data-mode="select" data-tip="${t("Select and drag points")}">${t("Select")}</button>
      <button id="pmModeAdd" class="icon-plus" data-mode="addNode" data-tip="${t("Click canvas to add a point")}">${t("Add Point")}</button>
      <button id="pmModeConnect" class="icon-fork" data-mode="connect" data-tip="${t("Click two points to connect them")}">${t("Connect")}</button>
      <span class="pm-spacer"></span>
      <button id="pmToggleLabels" data-tip="${t("Show route time and difficulty labels")}">${t("Labels")}</button>
      <button id="pmTogglePlayer" class="${playerView ? "icon-eye-off" : "icon-eye"}" data-tip="${t("Toggle Player View (hides hidden points and routes)")}">${t("Player View")}</button>
      <button id="pmFitView" class="icon-resize-full" data-tip="${t("Fit pointmap to view")}"></button>
      <button id="pmExportSvg" class="icon-download" data-tip="${t("Export pointmap as SVG")}">SVG</button>
      <button id="pmExportMd" class="icon-book" data-tip="${t("Export pointmap as Markdown")}">MD</button>
      <button id="pmDeleteAll" class="icon-trash" data-tip="${t("Remove pointmap")}"></button>
    </div>
    <div id="pointmapBreadcrumbs"></div>
    <div id="pointmapMain">
      <div id="pointmapCanvasWrap">
        <svg id="pointmapCanvas"></svg>
        <div id="pointmapHint"></div>
      </div>
      <div id="pointmapInspector"></div>
    </div>
  </div>`;
  ensureEl("dialogs").insertAdjacentHTML("beforeend", html);

  ensureEl("pmModeSelect").addEventListener("click", () => setMode("select"));
  ensureEl("pmModeAdd").addEventListener("click", () => setMode("addNode"));
  ensureEl("pmModeConnect").addEventListener("click", () => setMode("connect"));
  ensureEl("pmToggleLabels").addEventListener("click", toggleLabels);
  ensureEl("pmTogglePlayer").addEventListener("click", togglePlayerView);
  ensureEl("pmFitView").addEventListener("click", fitView);
  ensureEl("pmExportSvg").addEventListener("click", exportSvg);
  ensureEl("pmExportMd").addEventListener("click", exportMarkdown);
  ensureEl("pmDeleteAll").addEventListener("click", confirmDeletePointmap);
  ensureEl(dialogId).addEventListener("keydown", onDialogKeyDown);
}

function canvasSize(svgEl: SVGSVGElement): [number, number] {
  const rect = svgEl.getBoundingClientRect();
  return [rect.width || 480, rect.height || 360];
}

function handleResize(): void {
  const svgEl = findEl<SVGSVGElement>("pointmapCanvas");
  if (svgEl && zoomBehavior) {
    const [width, height] = canvasSize(svgEl);
    zoomBehavior.extent([
      [0, 0],
      [width, height]
    ]);
  }
  renderCanvas();
}

function setupCanvas(): void {
  const svgEl = ensureEl<SVGSVGElement>("pointmapCanvas");
  const svgSel = select(svgEl);
  const [width, height] = canvasSize(svgEl);

  zoomBehavior = zoom<SVGSVGElement, unknown>()
    .extent([
      [0, 0],
      [width, height]
    ])
    .scaleExtent([0.3, 3])
    .filter(event => {
      if (event.type === "dblclick") return false;
      const target = event.target as Element | null;
      if (mode === "select" && target?.closest(".pointmap-node")) return false;
      return !event.button || event.type === "wheel";
    })
    .on("zoom", (event: D3ZoomEvent<SVGSVGElement, unknown>) => {
      currentTransform = event.transform;
      svgEl.querySelector(".pointmap-viewport")?.setAttribute("transform", currentTransform.toString());
    });

  svgSel.call(zoomBehavior);
  svgEl.addEventListener("click", onCanvasClick);
  svgEl.addEventListener("dblclick", onCanvasDoubleClick);

  if (typeof ResizeObserver !== "undefined") {
    resizeObserver?.disconnect();
    resizeObserver = new ResizeObserver(() => handleResize());
    resizeObserver.observe(ensureEl("pointmapCanvasWrap"));
  }
}

function toGraphCoords(clientX: number, clientY: number): [number, number] {
  const rect = ensureEl<SVGSVGElement>("pointmapCanvas").getBoundingClientRect();
  return currentTransform.invert([clientX - rect.left, clientY - rect.top]);
}

function navigateTo(nextPath: readonly number[]): void {
  const marker = currentMarker();
  if (!marker) return;
  nodePath = [...nextPath];
  mode = "select";
  selected = null;
  connectFromId = null;
  pathFromId = null;
  pathToId = null;
  Dialog.update(dialogId, { title: dialogTitle(marker) });
  fitView();
  renderAll();
}

function enterSubPointmap(nodeId: number): void {
  if (markerId === null) return;
  const nextPath = [...nodePath, nodeId];
  Pointmaps.ensure(markerId, nextPath);
  navigateTo(nextPath);
}

function setMode(nextMode: EditorMode): void {
  mode = nextMode;
  if (mode !== "connect") connectFromId = null;
  renderAll();
}

function toggleLabels(): void {
  showRouteLabels = !showRouteLabels;
  renderAll();
}

function togglePlayerView(): void {
  playerView = !playerView;
  if (playerView) {
    const marker = currentMarker();
    // If currently inside a hidden ancestor node, step back up to the deepest visible level
    if (marker?.pointmap) {
      let current: Pointmap | undefined = marker.pointmap;
      let visibleDepth = 0;
      for (let i = 0; i < nodePath.length; i++) {
        const node: PointmapNode | undefined = current?.nodes.find(entry => entry.i === nodePath[i]);
        if (!node || node.hidden) break;
        visibleDepth = i + 1;
        current = node.pointmap;
      }
      if (visibleDepth < nodePath.length) {
        navigateTo(nodePath.slice(0, visibleDepth));
        return;
      }
    }

    const pointmap = activePointmap();
    if (selected?.kind === "node" && pointmap?.nodes.find(n => n.i === selected!.id)?.hidden) selected = null;
    if (selected?.kind === "route" && pointmap?.routes.find(r => r.i === selected!.id)?.status === "hidden")
      selected = null;
  }
  renderAll();
}

function fitView(): void {
  const pointmap = activePointmap();
  const svgEl = findEl<SVGSVGElement>("pointmapCanvas");
  if (!pointmap || !svgEl || !zoomBehavior) return;

  const [width, height] = canvasSize(svgEl);
  zoomBehavior.extent([
    [0, 0],
    [width, height]
  ]);
  const bounds = getPointmapBounds(pointmap, playerView, 64);
  const scale = Math.min(width / bounds.width, height / bounds.height, 1.5);
  const tx = width / 2 - (bounds.x + bounds.width / 2) * scale;
  const ty = height / 2 - (bounds.y + bounds.height / 2) * scale;
  const next = zoomIdentity.translate(tx, ty).scale(scale);
  currentTransform = next;
  select(svgEl).call(zoomBehavior.transform, next);
}

function onCanvasClick(event: MouseEvent): void {
  if (event.defaultPrevented || markerId === null) return;
  const target = event.target as Element | null;
  if (!target) return;

  const nodeEl = target.closest<SVGGElement>(".pointmap-node");
  if (nodeEl) {
    const nodeId = Number(nodeEl.dataset.nodeId);
    handleNodeClick(nodeId);
    return;
  }

  const routeEl = target.closest<SVGGElement>(".pointmap-route");
  if (routeEl) {
    const routeId = Number(routeEl.dataset.routeId);
    selected = { kind: "route", id: routeId };
    connectFromId = null;
    renderAll();
    return;
  }

  if (mode === "addNode") {
    const [x, y] = toGraphCoords(event.clientX, event.clientY);
    const created = Pointmaps.addNode(markerId, { x, y }, nodePath);
    selected = { kind: "node", id: created.i };
    renderAll();
    findEl<HTMLInputElement>("pmNodeName")?.focus();
    return;
  }

  if (mode === "connect") {
    connectFromId = null;
    renderAll();
    return;
  }

  if (selected) {
    selected = null;
    renderAll();
  }
}

function onCanvasDoubleClick(event: MouseEvent): void {
  if (markerId === null || mode !== "select") return;
  const target = event.target as Element | null;
  const nodeEl = target?.closest<SVGGElement>(".pointmap-node");
  if (nodeEl) {
    const nodeId = Number(nodeEl.dataset.nodeId);
    const node = activePointmap()?.nodes.find(entry => entry.i === nodeId);
    if (node?.pointmap) enterSubPointmap(node.i);
    return;
  }
  if (target?.closest(".pointmap-route")) return;

  const [x, y] = toGraphCoords(event.clientX, event.clientY);
  const created = Pointmaps.addNode(markerId, { x, y }, nodePath);
  selected = { kind: "node", id: created.i };
  renderAll();
  findEl<HTMLInputElement>("pmNodeName")?.focus();
}

function handleNodeClick(nodeId: number): void {
  if (markerId === null) return;
  if (mode === "connect") {
    if (connectFromId === null) {
      connectFromId = nodeId;
      selected = { kind: "node", id: nodeId };
    } else if (connectFromId === nodeId) {
      connectFromId = null;
    } else {
      const route = Pointmaps.addRoute(markerId, { from: connectFromId, to: nodeId }, nodePath);
      selected = { kind: "route", id: route.i };
      connectFromId = null;
    }
    renderAll();
    return;
  }

  selected = { kind: "node", id: nodeId };
  renderAll();
}

function bindNodeDragging(): void {
  if (mode !== "select" || markerId === null) return;
  const svgEl = findEl<SVGSVGElement>("pointmapCanvas");
  if (!svgEl) return;

  const activeMarkerId = markerId;
  const activePath = [...nodePath];
  const nodeDrag = drag<SVGGElement, unknown>()
    .subject(function () {
      const id = Number(this.dataset.nodeId);
      const node = activePointmap()?.nodes.find(entry => entry.i === id);
      return node ? { x: node.x, y: node.y } : { x: 0, y: 0 };
    })
    .on("drag", function (event: D3DragEvent<SVGGElement, unknown, { x: number; y: number }>) {
      this.setAttribute("transform", `translate(${event.x} ${event.y})`);
    })
    .on("end", function (event: D3DragEvent<SVGGElement, unknown, { x: number; y: number }>) {
      const id = Number(this.dataset.nodeId);
      const node = activePointmap()?.nodes.find(entry => entry.i === id);
      if (!node) return;
      if (Math.hypot(event.x - node.x, event.y - node.y) < 1) return;
      Pointmaps.moveNode(activeMarkerId, id, event.x, event.y, activePath);
      selected = { kind: "node", id };
      renderAll();
    });

  select(svgEl).selectAll<SVGGElement, unknown>(".pointmap-node").call(nodeDrag);
}

function onDialogKeyDown(event: KeyboardEvent): void {
  if (event.key !== "Delete" && event.key !== "Backspace") return;
  const active = document.activeElement;
  if (active && ["INPUT", "TEXTAREA", "SELECT"].includes(active.tagName)) return;
  if (!selected || markerId === null) return;

  event.preventDefault();
  if (selected.kind === "node") Pointmaps.removeNode(markerId, selected.id, nodePath);
  else Pointmaps.removeRoute(markerId, selected.id, nodePath);
  selected = null;
  renderAll();
}

function renderAll(): void {
  updateToolbar();
  renderBreadcrumbs();
  renderCanvas();
  renderInspector();
}

function updateToolbar(): void {
  ensureEl("pmModeSelect").classList.toggle("pressed", mode === "select");
  ensureEl("pmModeAdd").classList.toggle("pressed", mode === "addNode");
  ensureEl("pmModeConnect").classList.toggle("pressed", mode === "connect");
  ensureEl("pmToggleLabels").classList.toggle("pressed", showRouteLabels);

  const playerBtn = ensureEl("pmTogglePlayer");
  playerBtn.classList.toggle("pressed", playerView);
  playerBtn.classList.toggle("icon-eye-off", playerView);
  playerBtn.classList.toggle("icon-eye", !playerView);

  const deleteBtn = ensureEl("pmDeleteAll");
  deleteBtn.dataset.tip = nodePath.length ? t("Remove this sub-pointmap") : t("Remove pointmap from marker");

  const hint = ensureEl("pointmapHint");
  if (mode === "addNode") hint.textContent = t("Click anywhere on the canvas to place a point");
  else if (mode === "connect")
    hint.textContent =
      connectFromId === null
        ? t("Click the starting point for a route")
        : t("Click a destination point (or background to cancel)");
  else hint.textContent = t("Drag points to arrange · Double-click canvas to add · Double-click mapped point to enter");
}

function renderBreadcrumbs(): void {
  const bar = findEl("pointmapBreadcrumbs");
  if (!bar || markerId === null) return;

  if (!nodePath.length) {
    bar.style.display = "none";
    bar.innerHTML = "";
    return;
  }

  const crumbs = Pointmaps.breadcrumbs(markerId, nodePath);
  const trailHtml = crumbs
    .map((crumb, index) => {
      const isLast = index === crumbs.length - 1;
      if (isLast) return `<span class="pm-crumb-current">${escapeHtml(crumb.label)}</span>`;
      return `<button type="button" class="pm-crumb" data-crumb-depth="${index}">${escapeHtml(crumb.label)}</button><span>›</span>`;
    })
    .join("");

  bar.style.display = "flex";
  bar.innerHTML = `<button type="button" id="pmBreadcrumbUp" data-tip="${t("Go up one level")}">← ${t("Up")}</button>${trailHtml}`;

  ensureEl("pmBreadcrumbUp").addEventListener("click", () => navigateTo(nodePath.slice(0, -1)));
  bar.querySelectorAll<HTMLElement>("[data-crumb-depth]").forEach(btn => {
    btn.addEventListener("click", () => {
      const depth = Number(btn.dataset.crumbDepth);
      navigateTo(crumbs[depth]?.path ?? []);
    });
  });
}

function renderCanvas(): void {
  const pointmap = activePointmap();
  const svgEl = findEl<SVGSVGElement>("pointmapCanvas");
  if (!pointmap || !svgEl) return;

  renderPointmap(svgEl, pointmap, {
    selected,
    connectFromId,
    playerView,
    showRouteLabels,
    transform: currentTransform.toString()
  });
  bindNodeDragging();
}

function renderInspector(): void {
  const marker = currentMarker();
  const pointmap = activePointmap();
  const panel = findEl("pointmapInspector");
  if (!marker || !pointmap || !panel) return;

  if (selected?.kind === "node") {
    const node = pointmap.nodes.find(entry => entry.i === selected!.id);
    if (node) {
      renderNodeInspector(panel, marker, pointmap, node);
      return;
    }
    selected = null;
  }

  if (selected?.kind === "route") {
    const route = pointmap.routes.find(entry => entry.i === selected!.id);
    if (route) {
      renderRouteInspector(panel, marker, pointmap, route);
      return;
    }
    selected = null;
  }

  renderOverviewInspector(panel, marker, pointmap);
}

function renderOverviewInspector(panel: HTMLElement, marker: Marker, pointmap: Pointmap): void {
  const hiddenNodes = pointmap.nodes.filter(n => n.hidden).length;
  const hiddenRoutes = pointmap.routes.filter(r => r.status === "hidden").length;
  const lockedRoutes = pointmap.routes.filter(r => r.status === "locked").length;
  const visibleNodes = pointmap.nodes.filter(n => !playerView || !n.hidden);
  const crumbs = Pointmaps.breadcrumbs(marker.i, nodePath);
  const fallbackTitle = crumbs.at(-1)?.label ?? marker.name ?? "";

  if (pathFromId !== null && !visibleNodes.some(n => n.i === pathFromId)) pathFromId = null;
  if (pathToId !== null && !visibleNodes.some(n => n.i === pathToId)) pathToId = null;

  const nodeOptions = visibleNodes.map(n => `<option value="${n.i}">${escapeHtml(n.name)}</option>`).join("");

  let pathSummary = "";
  if (pathFromId !== null && pathToId !== null) {
    const result = Pointmaps.shortestPath(pointmap, pathFromId, pathToId, {
      includeHidden: !playerView,
      includeLocked: false
    });
    if (result) {
      const steps = result.routes.length;
      const timeText = result.totalMinutes ? ` · ${formatDuration(result.totalMinutes)}` : "";
      pathSummary = `${steps} ${steps === 1 ? t("leg") : t("legs")}${timeText}`;
    } else {
      pathSummary = t("No passable route");
    }
  }

  panel.innerHTML = /* html */ `
    <div class="pm-section-title">${t("Pointmap Settings")}</div>
    <div class="pm-row">
      <label for="pmTitle">${t("Title")}</label>
      <input id="pmTitle" type="text" value="${escapeHtml(pointmap.title || "")}" placeholder="${escapeHtml(fallbackTitle)}" />
    </div>
    <div class="pm-row">
      <label for="pmTimeUnit">${t("Default Time Unit")}</label>
      <select id="pmTimeUnit">
        ${POINTMAP_TIME_UNITS.map(unit => `<option value="${unit}" ${pointmap.timeUnit === unit ? "selected" : ""}>${unitLabel(unit)}</option>`).join("")}
      </select>
    </div>
    <div class="pm-row" style="font-size: 0.88em; color: #5b5044">
      <div>${t("Points")}: <b>${pointmap.nodes.length}</b>${hiddenNodes ? ` (${hiddenNodes} ${t("hidden")})` : ""}</div>
      <div>${t("Routes")}: <b>${pointmap.routes.length}</b>${hiddenRoutes || lockedRoutes ? ` (${hiddenRoutes} ${t("hidden")}, ${lockedRoutes} ${t("locked")})` : ""}</div>
    </div>
    <div class="pm-section-title" style="margin-top: 0.4em">${t("Travel Check")}</div>
    <div class="pm-row">
      <select id="pmPathFrom"><option value="">${t("From point...")}</option>${nodeOptions}</select>
      <select id="pmPathTo"><option value="">${t("To point...")}</option>${nodeOptions}</select>
      <div id="pmPathResult" style="font-size: 0.88em; color: #443b32">${escapeHtml(pathSummary)}</div>
    </div>
  `;

  ensureEl<HTMLInputElement>("pmTitle").addEventListener("change", event => {
    const value = (event.target as HTMLInputElement).value;
    Pointmaps.update(marker.i, { title: value }, nodePath);
    Dialog.update(dialogId, { title: dialogTitle(marker) });
    renderBreadcrumbs();
  });
  ensureEl<HTMLSelectElement>("pmTimeUnit").addEventListener("change", event => {
    Pointmaps.update(marker.i, { timeUnit: (event.target as HTMLSelectElement).value as PointmapTimeUnit }, nodePath);
    renderCanvas();
  });

  const fromSelect = ensureEl<HTMLSelectElement>("pmPathFrom");
  const toSelect = ensureEl<HTMLSelectElement>("pmPathTo");
  if (pathFromId !== null) fromSelect.value = String(pathFromId);
  if (pathToId !== null) toSelect.value = String(pathToId);
  fromSelect.addEventListener("change", () => {
    pathFromId = fromSelect.value ? Number(fromSelect.value) : null;
    renderInspector();
  });
  toSelect.addEventListener("change", () => {
    pathToId = toSelect.value ? Number(toSelect.value) : null;
    renderInspector();
  });
}

function renderNodeInspector(panel: HTMLElement, marker: Marker, pointmap: Pointmap, node: PointmapNode): void {
  const nodeById = new Map(pointmap.nodes.map(entry => [entry.i, entry]));
  const incident = pointmap.routes.filter(route => route.from === node.i || route.to === node.i);
  const linksHtml = incident
    .map(route => {
      const otherId = route.from === node.i ? route.to : route.from;
      const otherName = nodeById.get(otherId)?.name ?? `#${otherId}`;
      const arrow = route.directed ? (route.from === node.i ? "→" : "←") : "↔";
      const label = Pointmaps.formatRouteLabel(route, pointmap.timeUnit);
      const extra = [route.status !== "open" ? route.status : "", label].filter(Boolean).join(" · ");
      return `<button class="pm-link-btn" data-route-jump="${route.i}">${arrow} ${escapeHtml(otherName)}${extra ? ` (${escapeHtml(extra)})` : ""}</button>`;
    })
    .join("");

  const subInfo = node.pointmap
    ? `<span style="font-size: 0.82em; color: #5b5044">${node.pointmap.nodes.length} ${t("pts")} · ${node.pointmap.routes.length} ${t("routes")}</span>`
    : "";

  panel.innerHTML = /* html */ `
    <div class="pm-section-title">${t("Point")}</div>
    <div class="pm-row">
      <label for="pmNodeName">${t("Name")}</label>
      <input id="pmNodeName" type="text" value="${escapeHtml(node.name)}" />
    </div>
    <div class="pm-row">
      <label>${t("Icon & Color")}</label>
      <div class="pm-inline">
        <span id="pmNodeIconPreview" style="font-size: 1.3em; min-width: 1.5em; display: inline-flex; justify-content: center">${node.icon ? Icons.html(node.icon) : "•"}</span>
        <button id="pmNodeIconPick">${t("Pick")}</button>
        ${node.icon ? `<button id="pmNodeIconClear" class="icon-ccw" data-tip="${t("Clear icon")}"></button>` : ""}
        <input id="pmNodeColor" type="color" value="${escapeHtml(node.color || "#fdf8ec")}" style="width: 2.6em; height: 1.7em" />
      </div>
    </div>
    <div class="pm-row">
      <label for="pmNodeTags">${t("Tags")}</label>
      <input id="pmNodeTags" type="text" value="${escapeHtml((node.tags ?? []).join(", "))}" placeholder="entrance, camp, hazard" />
    </div>
    <div class="pm-inline">
      <label class="pm-inline" style="font-weight: normal; cursor: pointer"><input id="pmNodeHidden" type="checkbox" ${node.hidden ? "checked" : ""} /> ${t("Hidden")}</label>
      <label class="pm-inline" style="font-weight: normal; cursor: pointer"><input id="pmNodeVisited" type="checkbox" ${node.visited ? "checked" : ""} /> ${t("Visited")}</label>
    </div>
    <div class="pm-row">
      <label for="pmNodeNote">${t("Notes")}</label>
      <textarea id="pmNodeNote" rows="4" placeholder="${t("Description, read-aloud text, encounters...")}">${escapeHtml(node.note || "")}</textarea>
    </div>
    <div class="pm-row">
      <label>${t("Sub-Pointmap")}</label>
      <div class="pm-inline">
        <button id="pmNodePointmap" class="icon-sitemap${node.pointmap ? " pressed" : ""}" style="flex: 1" data-tip="${t("Open or create a nested pointmap inside this point")}">${node.pointmap ? t("Open Pointmap") : t("Add Pointmap")}</button>
      </div>
      ${subInfo}
    </div>
    <div class="pm-row">
      <label>${t("Routes")} (${incident.length})</label>
      <div class="pm-links">${linksHtml || `<span style="font-size: 0.85em; color: #7a6e62">${t("None")}</span>`}</div>
    </div>
    <div class="pm-inline" style="margin-top: auto; padding-top: 0.4em">
      <button id="pmNodeConnectFrom" class="icon-fork" style="flex: 1">${t("Connect")}</button>
      <button id="pmNodeDelete" class="icon-trash" data-tip="${t("Delete point")}"></button>
    </div>
  `;

  ensureEl<HTMLInputElement>("pmNodeName").addEventListener("input", event => {
    Pointmaps.updateNode(marker.i, node.i, { name: (event.target as HTMLInputElement).value }, nodePath);
    renderCanvas();
  });
  ensureEl("pmNodeIconPick").addEventListener("click", () => {
    void Controllers.IconPicker.open({
      current: node.icon ?? "",
      live: true,
      onPick: icon => {
        Pointmaps.updateNode(marker.i, node.i, { icon }, nodePath);
        renderAll();
      }
    });
  });
  findEl("pmNodeIconClear")?.addEventListener("click", () => {
    Pointmaps.updateNode(marker.i, node.i, { icon: "" }, nodePath);
    renderAll();
  });
  ensureEl<HTMLInputElement>("pmNodeColor").addEventListener("input", event => {
    Pointmaps.updateNode(marker.i, node.i, { color: (event.target as HTMLInputElement).value }, nodePath);
    renderCanvas();
  });
  ensureEl<HTMLInputElement>("pmNodeTags").addEventListener("change", event => {
    const tags = (event.target as HTMLInputElement).value
      .split(",")
      .map(s => s.trim())
      .filter(Boolean);
    Pointmaps.updateNode(marker.i, node.i, { tags }, nodePath);
  });
  ensureEl<HTMLInputElement>("pmNodeHidden").addEventListener("change", event => {
    Pointmaps.updateNode(marker.i, node.i, { hidden: (event.target as HTMLInputElement).checked }, nodePath);
    renderAll();
  });
  ensureEl<HTMLInputElement>("pmNodeVisited").addEventListener("change", event => {
    Pointmaps.updateNode(marker.i, node.i, { visited: (event.target as HTMLInputElement).checked }, nodePath);
    renderAll();
  });
  ensureEl<HTMLTextAreaElement>("pmNodeNote").addEventListener("input", event => {
    Pointmaps.updateNode(marker.i, node.i, { note: (event.target as HTMLTextAreaElement).value }, nodePath);
  });
  ensureEl("pmNodePointmap").addEventListener("click", () => enterSubPointmap(node.i));
  panel.querySelectorAll<HTMLElement>("[data-route-jump]").forEach(btn => {
    btn.addEventListener("click", () => {
      selected = { kind: "route", id: Number(btn.dataset.routeJump) };
      renderAll();
    });
  });
  ensureEl("pmNodeConnectFrom").addEventListener("click", () => {
    mode = "connect";
    connectFromId = node.i;
    renderAll();
  });
  ensureEl("pmNodeDelete").addEventListener("click", () => {
    Pointmaps.removeNode(marker.i, node.i, nodePath);
    selected = null;
    renderAll();
  });
}

function renderRouteInspector(panel: HTMLElement, marker: Marker, pointmap: Pointmap, route: PointmapRoute): void {
  const nodeById = new Map(pointmap.nodes.map(entry => [entry.i, entry]));
  const fromName = nodeById.get(route.from)?.name ?? `#${route.from}`;
  const toName = nodeById.get(route.to)?.name ?? `#${route.to}`;

  panel.innerHTML = /* html */ `
    <div class="pm-section-title">${t("Route")}</div>
    <div style="font-size: 0.9em; font-weight: 600">${escapeHtml(fromName)} ${route.directed ? "→" : "↔"} ${escapeHtml(toName)}</div>
    <div class="pm-inline">
      <label class="pm-inline" style="font-weight: normal; cursor: pointer"><input id="pmRouteDirected" type="checkbox" ${route.directed ? "checked" : ""} /> ${t("One-way")}</label>
      <button id="pmRouteReverse" class="icon-exchange" data-tip="${t("Reverse direction")}">${t("Reverse")}</button>
    </div>
    <div class="pm-row">
      <label for="pmRouteName">${t("Name")}</label>
      <input id="pmRouteName" type="text" value="${escapeHtml(route.name || "")}" placeholder="${t("Optional route name")}" />
    </div>
    <div class="pm-row">
      <label for="pmRouteStatus">${t("Status")}</label>
      <select id="pmRouteStatus">
        ${POINTMAP_STATUSES.map(status => `<option value="${status}" ${route.status === status ? "selected" : ""}>${statusLabel(status)}</option>`).join("")}
      </select>
    </div>
    <div class="pm-row">
      <label for="pmRouteDifficulty">${t("Difficulty")}</label>
      <select id="pmRouteDifficulty">
        <option value="">${t("None")}</option>
        ${POINTMAP_DIFFICULTIES.map(diff => `<option value="${diff}" ${route.difficulty === diff ? "selected" : ""}>${difficultyLabel(diff)}</option>`).join("")}
      </select>
    </div>
    <div class="pm-row">
      <label for="pmRouteDiffNote">${t("Condition / Check")}</label>
      <input id="pmRouteDiffNote" type="text" value="${escapeHtml(route.difficultyNote || "")}" placeholder="${t("e.g. DC 15 Climb, Iron Key")}" />
    </div>
    <div class="pm-row">
      <label for="pmRouteTime">${t("Travel Time")}</label>
      <div class="pm-inline">
        <input id="pmRouteTime" type="number" min="0" step="0.5" value="${route.time ?? ""}" placeholder="0" style="width: 5em" />
        <select id="pmRouteTimeUnit" style="flex: 1">
          <option value="">${t("Default")} (${unitLabel(pointmap.timeUnit)})</option>
          ${POINTMAP_TIME_UNITS.map(unit => `<option value="${unit}" ${route.timeUnit === unit ? "selected" : ""}>${unitLabel(unit)}</option>`).join("")}
        </select>
      </div>
    </div>
    <div class="pm-row">
      <label for="pmRouteCurve">${t("Curve")}: <span id="pmRouteCurveVal">${route.curve ?? 0}</span></label>
      <input id="pmRouteCurve" type="range" min="-120" max="120" step="4" value="${route.curve ?? 0}" />
    </div>
    <div class="pm-row">
      <label for="pmRouteNote">${t("Notes")}</label>
      <textarea id="pmRouteNote" rows="4" placeholder="${t("Hazards, encounters, clues...")}">${escapeHtml(route.note || "")}</textarea>
    </div>
    <div class="pm-inline" style="margin-top: auto; padding-top: 0.4em">
      <button id="pmRouteDelete" class="icon-trash" style="margin-left: auto">${t("Delete route")}</button>
    </div>
  `;

  ensureEl<HTMLInputElement>("pmRouteDirected").addEventListener("change", event => {
    Pointmaps.updateRoute(marker.i, route.i, { directed: (event.target as HTMLInputElement).checked }, nodePath);
    renderAll();
  });
  ensureEl("pmRouteReverse").addEventListener("click", () => {
    Pointmaps.reverseRoute(marker.i, route.i, nodePath);
    renderAll();
  });
  ensureEl<HTMLInputElement>("pmRouteName").addEventListener("input", event => {
    Pointmaps.updateRoute(marker.i, route.i, { name: (event.target as HTMLInputElement).value }, nodePath);
  });
  ensureEl<HTMLSelectElement>("pmRouteStatus").addEventListener("change", event => {
    Pointmaps.updateRoute(
      marker.i,
      route.i,
      { status: (event.target as HTMLSelectElement).value as PointmapRouteStatus },
      nodePath
    );
    renderCanvas();
  });
  ensureEl<HTMLSelectElement>("pmRouteDifficulty").addEventListener("change", event => {
    const value = (event.target as HTMLSelectElement).value;
    Pointmaps.updateRoute(
      marker.i,
      route.i,
      { difficulty: value ? (value as PointmapDifficulty) : undefined },
      nodePath
    );
    renderCanvas();
  });
  ensureEl<HTMLInputElement>("pmRouteDiffNote").addEventListener("input", event => {
    Pointmaps.updateRoute(marker.i, route.i, { difficultyNote: (event.target as HTMLInputElement).value }, nodePath);
  });
  ensureEl<HTMLInputElement>("pmRouteTime").addEventListener("input", event => {
    const raw = (event.target as HTMLInputElement).value;
    const num = raw === "" ? undefined : Number(raw);
    Pointmaps.updateRoute(marker.i, route.i, { time: num }, nodePath);
    renderCanvas();
  });
  ensureEl<HTMLSelectElement>("pmRouteTimeUnit").addEventListener("change", event => {
    const value = (event.target as HTMLSelectElement).value;
    Pointmaps.updateRoute(marker.i, route.i, { timeUnit: value ? (value as PointmapTimeUnit) : undefined }, nodePath);
    renderCanvas();
  });
  ensureEl<HTMLInputElement>("pmRouteCurve").addEventListener("input", event => {
    const curve = Number((event.target as HTMLInputElement).value);
    ensureEl("pmRouteCurveVal").textContent = String(curve);
    Pointmaps.updateRoute(marker.i, route.i, { curve }, nodePath);
    renderCanvas();
  });
  ensureEl<HTMLTextAreaElement>("pmRouteNote").addEventListener("input", event => {
    Pointmaps.updateRoute(marker.i, route.i, { note: (event.target as HTMLTextAreaElement).value }, nodePath);
  });
  ensureEl("pmRouteDelete").addEventListener("click", () => {
    Pointmaps.removeRoute(marker.i, route.i, nodePath);
    selected = null;
    renderAll();
  });
}

function statusLabel(status: PointmapRouteStatus): string {
  if (status === "open") return t("Open");
  if (status === "hidden") return t("Hidden");
  return t("Locked");
}

function difficultyLabel(difficulty: PointmapDifficulty): string {
  if (difficulty === "trivial") return t("Trivial");
  if (difficulty === "easy") return t("Easy");
  if (difficulty === "moderate") return t("Moderate");
  if (difficulty === "hard") return t("Hard");
  return t("Extreme");
}

function unitLabel(unit: PointmapTimeUnit): string {
  if (unit === "min") return t("Minutes");
  if (unit === "hour") return t("Hours");
  if (unit === "watch") return t("Watches (4h)");
  return t("Days");
}

function formatDuration(minutes: number): string {
  if (minutes < 60) return `${minutes}m`;
  if (minutes < 1440) {
    const hours = Math.floor(minutes / 60);
    const rem = Math.round(minutes % 60);
    return rem ? `${hours}h ${rem}m` : `${hours}h`;
  }
  const days = Math.floor(minutes / 1440);
  const remHours = Math.round((minutes % 1440) / 60);
  return remHours ? `${days}d ${remHours}h` : `${days}d`;
}

function exportSvg(): void {
  const marker = currentMarker();
  const pointmap = activePointmap();
  if (!marker || !pointmap) return;

  const bounds = getPointmapBounds(pointmap, playerView, 72);
  const symbols = Array.from(
    new Set(
      pointmap.nodes
        .filter(n => (!playerView || !n.hidden) && n.icon)
        .map(n => findEl(Icons.reference(n.icon!))?.outerHTML ?? "")
        .filter(Boolean)
    )
  ).join("");

  const inner = renderPointmapMarkup(pointmap, { playerView, showRouteLabels });
  const withSymbols = symbols ? inner.replace("</defs>", `${symbols}</defs>`) : inner;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${bounds.x} ${bounds.y} ${bounds.width} ${bounds.height}" width="${bounds.width}" height="${bounds.height}" font-family="sans-serif">${withSymbols}</svg>`;
  const title = Pointmaps.breadcrumbs(marker.i, nodePath)
    .map(b => b.label)
    .join("-");
  const fileBase = (title || marker.name || "pointmap").replace(/[^\w.-]+/g, "_");
  downloadFile(svg, `${fileBase}.svg`, "image/svg+xml");
  tip(t("Pointmap SVG exported"), false, "success", 3000);
}

function exportMarkdown(): void {
  const marker = currentMarker();
  if (!marker?.pointmap) return;
  const fileBase = (marker.pointmap.title || marker.name || "pointmap").replace(/[^\w.-]+/g, "_");
  downloadFile(Pointmaps.toMarkdown(marker), `${fileBase}.md`, "text/markdown");
  tip(t("Pointmap Markdown exported"), false, "success", 3000);
}

function confirmDeletePointmap(): void {
  if (markerId === null) return;
  const targetId = markerId;
  const targetPath = [...nodePath];
  const isNested = targetPath.length > 0;
  Dialog.confirm({
    title: isNested ? t("Remove sub-pointmap") : t("Remove pointmap"),
    message: sentences(
      isNested
        ? t("Are you sure you want to remove this sub-pointmap?")
        : t("Are you sure you want to remove this pointmap?"),
      t("This action cannot be reverted")
    ),
    confirm: t("Remove"),
    onConfirm: () => {
      Pointmaps.remove(targetId, targetPath);
      if (isNested) {
        navigateTo(targetPath.slice(0, -1));
        return;
      }
      findEl("markerPointmap")?.classList.remove("pressed");
      refreshEditors();
      Dialog.close(dialogId);
    }
  });
}

function closeEditor(): void {
  clearMainTip();
  resizeObserver?.disconnect();
  resizeObserver = null;
  Dialog.destroy(dialogId);
  findEl(STYLE_ID)?.remove();
  markerId = null;
  nodePath = [];
  mode = "select";
  selected = null;
  connectFromId = null;
  pathFromId = null;
  pathToId = null;
  currentTransform = zoomIdentity;
  zoomBehavior = null;
}

export const PointmapEditor = { open };
