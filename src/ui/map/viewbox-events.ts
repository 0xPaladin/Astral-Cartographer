// Default interaction on the map canvas: pan/zoom, click-to-edit, the context menu and hover tooltips
import { drag, select } from "d3";
import { Controllers } from "@/controllers";
import type { LabelType } from "@/model/annotations/labels-generator";
import { dragLegendBox, legendBoxFromEvent } from "@/renderers/draw-legend";
import { LegendBoxes } from "@/renderers/legend-boxes";
import { isAstralView } from "@/renderers/view-mode";
import type { Deal } from "@/types/economy";
import { tip } from "@/ui/tooltips";
import { debounce } from "@/utils/common-utils";
import { sentences, t } from "@/utils/i18n";
import { findEl } from "@/utils/node-utils";
import { handleMouseMove } from "./map-tooltip";
import { handleStoryCanvasClick, isStoryPlayLocked } from "./story-navigation";
import { applyZoomBehavior } from "./zoom";

const onMouseMove = debounce(handleMouseMove, 100);

export function applyDefaultViewboxEvents(): void {
  applyZoomBehavior();

  select<SVGGElement, unknown>("#viewbox")
    .style("cursor", "default")
    .on(".drag", null)
    .on("click", onClick)
    .on("dblclick", onDblClick)
    .on("contextmenu", onContextMenu)
    .on("touchmove mousemove", onMouseMove);

  select<SVGGElement, unknown>("#legend")
    .on("mousemove", () => tip(sentences(t("Drag to change the position"), t("Click to hide the legend box"))))
    .on("click", hideLegendBox)
    .call(drag<SVGGElement, unknown>().on("start", dragLegendBox));

  select<SVGGElement, unknown>("#scaleBar")
    .on("mousemove", () => tip(t("Units Editor")))
    .on("click", () => Controllers.UnitsEditor.open());
}

/** A click on a legend box hides that box alone */
function hideLegendBox(event: MouseEvent): void {
  const name = legendBoxFromEvent(event)?.dataset.legend;
  if (name) LegendBoxes.hide(name);
}

// map group id -> editor to open. The click target is resolved by walking up its ancestors
type Opener = (target: SVGElement, parent: SVGElement) => void;

const PARENT_EDITORS: Record<string, Opener> = {
  ice: target => Controllers.IceEditor.open(target),
  terrain: target => Controllers.ReliefEditor.open(target),
  goodsCells: () => Controllers.GoodsEditor.open(),
  goodsTraffic: () => Controllers.GoodsEditor.open()
};

const GRAND_EDITORS: Record<string, Opener> = {
  emblems: target => Controllers.EmblemsEditor.open(undefined, undefined, undefined, target),
  routes: target => Controllers.RouteEditor.open(target.id),
  rivers: target => Controllers.RiverEditor.open(target.id),
  journeys: (_target, parent) => Controllers.JourneyEditor.open(Number(parent.id.replace("journey", ""))),
  markers: target => Controllers.MarkersEditor.open(undefined, target),
  ruler: () => Controllers.MeasurersEditor.open(),
  goodsIcons: () => Controllers.GoodsEditor.open(),
  goodsBurgs: (_target, parent) => Controllers.BurgEconomyOverview.open(Number(parent.dataset.id)),
  lakes: target => Controllers.LakesEditor.open(target),
  tradeAnimation: (_target, parent) => Controllers.TradeDetails.open(select<SVGElement, Deal>(parent).datum()),
  markets: (target, parent) => {
    if (target.classList.contains("pin")) Controllers.MarketOverview.open(Number(parent.dataset.id));
  }
};

const GREAT_EDITORS: Record<string, Opener> = {
  burgIcons: target => {
    const id = Number(target.dataset.id);
    if (isAstralView()) Controllers.AstralSystemEditor.open(id);
    else Controllers.BurgEditor.open(id);
  },
  systems: (_target, parent) => {
    const id = Number(parent.dataset.id); // the marker group for a burg, read as a system
    if (Number.isInteger(id)) Controllers.AstralSystemEditor.open(id);
  },
  markers: target => Controllers.MarkersEditor.open(undefined, target),
  ruler: () => Controllers.MeasurersEditor.open(),
  armies: (_target, parent) => {
    if (parent.dataset.formation) {
      Controllers.FormationEditor.open(Number(parent.dataset.state), Number(parent.dataset.id));
      return;
    }
    Controllers.RegimentEditor.open(`#${parent.id}`);
  }
};

function isShellManagedAstral(): boolean {
  return isAstralView() && typeof document !== "undefined" && document.body.classList.contains("astral-shell-active");
}

export function resolveStarSystemId(element: Element): number | null {
  const label = element.closest<SVGTextElement>('#labels text[data-label-type="burg"]');
  if (label) {
    const id = Number(label.dataset.id);
    return Number.isInteger(id) ? id : null;
  }
  const sys = element.closest<SVGElement>("#systems [data-id]");
  if (sys) {
    const id = Number(sys.dataset.id);
    return Number.isInteger(id) ? id : null;
  }
  if (isAstralView()) {
    const icon = element.closest<SVGElement>("#burgIcons [data-id]");
    if (icon) {
      const id = Number(icon.dataset.id);
      return Number.isInteger(id) ? id : null;
    }
  }
  return null;
}

/** Open the editor for a map element, as a click on it does; false when it has none */
export function openEditor(element: Element): boolean {
  if (element.closest("#vessels [data-vessel]")) {
    Controllers.AstralMegastructures.open();
    return true;
  }

  if (isShellManagedAstral()) {
    const systemId = resolveStarSystemId(element);
    if (systemId !== null) {
      document.dispatchEvent(new CustomEvent("astral:system-select", { detail: { burgId: systemId } }));
      return true;
    }
  }

  const target = element as SVGElement;
  const parent = target.parentElement as SVGElement | null;
  const grand = parent?.parentElement as SVGElement | null;
  const great = grand?.parentElement as SVGElement | null;
  const ancestor = great?.parentElement as SVGElement | null;
  if (!parent || !grand || !great || !ancestor) return false;

  const label = target.closest<SVGTextElement>("#labels text[data-label-type]");
  if (label) {
    const id = Number(label.dataset.id);
    const type = label.dataset.labelType as LabelType;
    if (type === "burg") {
      if (isAstralView()) {
        const systemEditor = findEl("astralSystemEditor");
        const isSystemEditorOpen = systemEditor?.dataset.entity === `burg:${id}`;
        if (isSystemEditorOpen) Controllers.LabelsEditor.open(type, id);
        else Controllers.AstralSystemEditor.open(id);
      } else {
        const burgEditor = findEl("burgEditor");
        const isBurgEditorOpen = burgEditor?.dataset.burgId === String(id);
        if (isBurgEditorOpen) Controllers.LabelsEditor.open(type, id);
        else Controllers.BurgEditor.open(id);
      }
    } else Controllers.LabelsEditor.open(type, id);
    return true;
  }

  const network = target.closest<SVGElement>("#networks [data-network]");
  if (network) {
    const id = Number(network.dataset.network);
    if (Number.isInteger(id)) {
      Controllers.AstralNetworks.openEditor(id);
      return true;
    }
  }

  const open = PARENT_EDITORS[parent.id] || GRAND_EDITORS[grand.id] || GREAT_EDITORS[great.id];
  open?.(target, parent);
  return Boolean(open);
}

function onClick(event: MouseEvent): void {
  if (!event?.target || options.map.viewOnly) return;
  if (handleStoryCanvasClick(event.target as Element)) return;
  if (isStoryPlayLocked()) return;
  const handled = openEditor(event.target as Element);
  if (!handled && isShellManagedAstral()) {
    document.dispatchEvent(new CustomEvent("astral:system-select", { detail: { burgId: null } }));
  }
}

function onDblClick(event: MouseEvent): void {
  if (!event?.target || options.map.viewOnly || !isShellManagedAstral()) return;
  if (isStoryPlayLocked()) return;
  const systemId = resolveStarSystemId(event.target as Element);
  if (systemId === null) return;
  event.stopPropagation();
  document.dispatchEvent(new CustomEvent("astral:system-enter", { detail: { burgId: systemId } }));
}

/** Right-click on the map belongs to the context menu; Shift+right-click keeps the browser's own */
function onContextMenu(event: MouseEvent): void {
  if (event.shiftKey || options.app.mode || options.map.viewOnly || isStoryPlayLocked()) return;
  event.preventDefault();
  Controllers.ContextMenu.open(event);
}
