import {
  burgAt,
  DEFAULT_REGION_MAP_HEIGHT,
  DEFAULT_REGION_MAP_WIDTH,
  layoutRegionMap,
  regionAt
} from "@/bridge/system/region-map-layout";
import { usesSystemEconomy } from "@/model/system/system-economy";
import {
  DEFAULT_REGION_LAND_BIAS,
  type RegionDetail,
  type WorldBurg,
  type WorldRegion,
  type WorldRegionMap
} from "@/model/system/world-regions";
import { type RegionMapSelection, type RegionMapViewMode, renderRegionMapSvg } from "@/renderers/astral/region-map";
import { Dialog } from "@/ui/dialog/dialog";
import { ensureEl } from "@/utils/node-utils";
import { si } from "@/utils/number-utils";
import { escapeHtml } from "@/utils/string-utils";
import type { AstralShellController } from "../shell-state";
import { openRegionEconomy, openRegionGoods, openRegionMarkets } from "./region-economy";

const DIALOG_ID = "worldRegionsDialog" as const;
const MAP_WIDTH = DEFAULT_REGION_MAP_WIDTH;
const MAP_HEIGHT = DEFAULT_REGION_MAP_HEIGHT;
const MODES: { id: RegionMapViewMode; label: string }[] = [
  { id: "terrain", label: "Terrain" },
  { id: "culture", label: "Culture" },
  { id: "state", label: "State" }
];

/** Open the read-only RegionMap preview for one world. */
export function openWorldRegions(controller: AstralShellController, bodyId: string): void {
  const model = controller.getState().system;
  const body = model?.bodies.find(entry => entry.id === bodyId);
  const map = model?.society?.bodies[bodyId]?.regionMap;
  if (!model?.society || !body || !map) return;

  Dialog.closeAll();
  Dialog.destroy(DIALOG_ID);
  const systemEconomy = usesSystemEconomy(model.society.regime);
  ensureEl("dialogs").insertAdjacentHTML(
    "beforeend",
    /* html */ `<div id="${DIALOG_ID}" class="dialog stable">
      <div class="astral-regions">
        <div class="astral-regions__map" data-regions-map></div>
        <aside class="astral-regions__side">
          <div class="astral-regions__summary" data-regions-summary></div>
          <div class="astral-row astral-regions__modes" data-regions-modes>${MODES.map(
            mode =>
              `<button type="button" class="astral-btn astral-btn--ghost" data-region-mode="${mode.id}">${mode.label}</button>`
          ).join("")}</div>
          ${
            systemEconomy
              ? ""
              : `<div class="astral-row astral-regions__modes">
            <button type="button" class="astral-btn astral-btn--ghost" data-region-goods>Goods</button>
            <button type="button" class="astral-btn astral-btn--ghost" data-region-markets>Markets</button>
            <button type="button" class="astral-btn astral-btn--ghost" data-region-economy>Economy</button>
          </div>`
          }
          <div class="astral-regions__authoring" data-regions-authoring>
            <label>Detail <select data-region-detail>${["sector", "standard", "authored"]
              .map(
                id =>
                  `<option value="${id}"${id === (model.society?.bodies[bodyId]?.detail ?? "sector") ? " selected" : ""}>${id}</option>`
              )
              .join("")}</select></label>
            <label>Burgs <input data-region-burgs type="number" min="0" max="120" step="1" value="${
              model.society?.bodies[bodyId]?.requestedBurgs ?? map.burgs.length
            }"${burgsLocked(model.society?.bodies[bodyId]?.detail ?? "sector") ? " disabled" : ""} /></label>
            <label class="astral-regions__bias">
              <span>Land bias <strong data-region-land-bias-value>${Math.round(
                (model.society?.bodies[bodyId]?.landBias ?? map.landBias ?? DEFAULT_REGION_LAND_BIAS) * 100
              )}%</strong></span>
              <input data-region-land-bias type="range" min="0" max="100" step="5" value="${Math.round(
                (model.society?.bodies[bodyId]?.landBias ?? map.landBias ?? DEFAULT_REGION_LAND_BIAS) * 100
              )}" />
            </label>
          </div>
          <div class="astral-regions__details" data-regions-details></div>
        </aside>
      </div>
    </div>`
  );
  const panel = mountWorldRegionsPanel(controller, bodyId, ensureEl(DIALOG_ID));
  Dialog.open(DIALOG_ID, {
    title: `Regions of ${body.name}`,
    width: "fit-content",
    resizable: false,
    position: { my: "center center", at: "center center", of: "svg" },
    onClose: () => panel.destroy()
  });
}

/** Mount the preview in `container`; exported for the shell tests. */
export function mountWorldRegionsPanel(
  controller: AstralShellController,
  bodyId: string,
  container: HTMLElement
): { refresh: () => void; destroy: () => void } {
  const initialModel = controller.getState().system;
  const initialSociety = initialModel?.society;
  const initialMap = initialSociety?.bodies[bodyId]?.regionMap;
  if (!initialModel || !initialSociety || !initialMap) return { refresh() {}, destroy() {} };

  let mode: RegionMapViewMode = "terrain";
  let selected: RegionMapSelection | undefined;
  let currentLayout = layoutRegionMap(initialMap, { width: MAP_WIDTH, height: MAP_HEIGHT });
  let lastRenderedMap: WorldRegionMap | undefined;
  let lastRenderedBg: string | undefined;

  const currentSnapshot = () => {
    const model = controller.getState().system;
    const society = model?.society;
    const bodySociety = society?.bodies[bodyId];
    const map = bodySociety?.regionMap;
    if (!model || !society || !bodySociety || !map) return null;
    const colors = {
      cultures: Object.fromEntries(society.cultures.map(culture => [culture.id, culture.color])),
      states: Object.fromEntries(bodySociety.polities.map(polity => [polity.id, polity.color]))
    };
    const context: PanelContext = {
      bodyId,
      detail: bodySociety.detail ?? "sector",
      cultureIds: society.cultures.map(culture => culture.id),
      stateIds: bodySociety.polities.map(polity => polity.id),
      cultureNames: new Map(society.cultures.map(culture => [culture.id, culture.name])),
      stateNames: new Map(bodySociety.polities.map(polity => [polity.id, polity.name]))
    };
    const backgroundUrl = controller.getRegionBackgroundUrl?.(bodyId, MAP_WIDTH, MAP_HEIGHT);
    return { map, bodySociety, colors, context, backgroundUrl };
  };

  const render = () => {
    const snap = currentSnapshot();
    if (!snap) return;
    const { map, bodySociety, colors, context, backgroundUrl } = snap;
    if (map !== lastRenderedMap) {
      currentLayout = layoutRegionMap(map, { width: MAP_WIDTH, height: MAP_HEIGHT });
      lastRenderedMap = map;
    }
    lastRenderedBg = backgroundUrl;

    const mapEl = container.querySelector<HTMLElement>("[data-regions-map]");
    const summaryEl = container.querySelector<HTMLElement>("[data-regions-summary]");
    const detailsEl = container.querySelector<HTMLElement>("[data-regions-details]");
    if (!mapEl || !summaryEl || !detailsEl) return;
    mapEl.innerHTML = renderRegionMapSvg(map, currentLayout, { mode, colors, selected, backgroundUrl });
    summaryEl.innerHTML = summaryHtml(map, context);
    detailsEl.innerHTML = detailsHtml(map, context, selected);

    const biasPct = Math.round((bodySociety.landBias ?? map.landBias ?? DEFAULT_REGION_LAND_BIAS) * 100);
    const biasInput = container.querySelector<HTMLInputElement>("[data-region-land-bias]");
    const biasLabel = container.querySelector<HTMLElement>("[data-region-land-bias-value]");
    if (biasInput) biasInput.value = String(biasPct);
    if (biasLabel) biasLabel.textContent = `${biasPct}%`;

    for (const button of container.querySelectorAll<HTMLButtonElement>("[data-region-mode]")) {
      const active = button.dataset.regionMode === mode;
      button.classList.toggle("astral-btn--primary", active);
      button.setAttribute("aria-pressed", String(active));
    }
  };

  const onClick = (event: Event) => {
    const target = event.target as HTMLElement;
    const modeButton = target.closest<HTMLButtonElement>("[data-region-mode]");
    if (modeButton?.dataset.regionMode) {
      mode = modeButton.dataset.regionMode as RegionMapViewMode;
      render();
      return;
    }
    if (target.closest("[data-region-goods]")) {
      openRegionGoods(controller, bodyId);
      return;
    }
    if (target.closest("[data-region-markets]")) {
      openRegionMarkets(controller, bodyId);
      return;
    }
    if (target.closest("[data-region-economy]")) {
      openRegionEconomy(controller, bodyId);
      return;
    }
    const svg = target.closest<SVGSVGElement>(".astral-regions__svg");
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const scaleX = currentLayout.width / rect.width;
    const scaleY = currentLayout.height / rect.height;
    const x = (event as MouseEvent).clientX - rect.left;
    const y = (event as MouseEvent).clientY - rect.top;
    const pointX = x * scaleX;
    const pointY = y * scaleY;
    const burgId = burgAt(currentLayout, pointX, pointY);
    if (burgId) {
      selected = { kind: "burg", id: burgId };
      render();
      return;
    }
    const regionId = regionAt(currentLayout, pointX, pointY);
    if (regionId) {
      selected = { kind: "region", id: regionId };
      render();
    }
  };

  const onInput = (event: Event) => {
    const target = event.target as HTMLInputElement;
    if (target.dataset.regionLandBias === undefined) return;
    const label = container.querySelector<HTMLElement>("[data-region-land-bias-value]");
    if (label && Number.isFinite(target.valueAsNumber)) label.textContent = `${Math.round(target.valueAsNumber)}%`;
  };

  const onChange = (event: Event) => {
    const target = event.target as HTMLInputElement | HTMLSelectElement;
    if (target.dataset.regionDetail !== undefined) {
      controller.setSystemBodyRegion(bodyId, { detail: target.value as RegionDetail });
      openWorldRegions(controller, bodyId);
      return;
    }
    if (target.dataset.regionBurgs !== undefined) {
      const val = (target as HTMLInputElement).valueAsNumber;
      if (Number.isFinite(val)) controller.setSystemBodyRegion(bodyId, { burgs: Math.max(0, Math.round(val)) });
      openWorldRegions(controller, bodyId);
      return;
    }
    if (target.dataset.regionLandBias !== undefined) {
      const val = (target as HTMLInputElement).valueAsNumber;
      if (Number.isFinite(val)) {
        controller.setSystemBodyRegion(bodyId, { landBias: Math.min(1, Math.max(0, val / 100)) });
        selected = undefined;
        render();
      }
      return;
    }
    const regionId = target.dataset.regionId;
    const burgId = target.dataset.burgId;
    if (!regionId && !burgId) return;
    const current = controller.getState().system?.society?.bodies[bodyId];
    if (!current?.regionMap) return;
    const next = structuredClone(current.regionMap);
    if (regionId) {
      const region = next.regions.find(entry => entry.id === regionId);
      if (!region) return;
      if (target.dataset.regionCulture !== undefined) {
        if (target.value) region.cultureId = target.value;
        else delete region.cultureId;
      } else if (target.dataset.regionState !== undefined) {
        if (target.value) region.stateId = target.value;
        else delete region.stateId;
      }
    }
    if (burgId && target.dataset.regionBurgName !== undefined) {
      const burg = next.burgs.find(entry => entry.id === burgId);
      if (!burg) return;
      burg.name = target.value.trim() || burg.name;
    }
    controller.setSystemBodyRegion(bodyId, { regionMap: next });
    openWorldRegions(controller, bodyId);
  };

  const unsubscribe = controller.subscribe?.(() => {
    const snap = currentSnapshot();
    if (!snap) return;
    if (snap.map !== lastRenderedMap || snap.backgroundUrl !== lastRenderedBg) render();
  });

  container.addEventListener("click", onClick);
  container.addEventListener("input", onInput);
  container.addEventListener("change", onChange);
  render();
  return {
    refresh: render,
    destroy: () => {
      unsubscribe?.();
      container.removeEventListener("click", onClick);
      container.removeEventListener("input", onInput);
      container.removeEventListener("change", onChange);
    }
  };
}

interface PanelContext {
  bodyId: string;
  detail: string;
  cultureIds: string[];
  stateIds: string[];
  cultureNames: Map<string, string>;
  stateNames: Map<string, string>;
}

function burgsLocked(detail: RegionDetail): boolean {
  return detail === "sector" || detail === "standard";
}

function summaryHtml(map: WorldRegionMap, context: PanelContext): string {
  const people = map.regions.reduce((sum, region) => sum + region.population, 0);
  return /* html */ `<div class="astral-regions__title">${escapeHtml(context.detail)} detail</div>
    <div class="astral-caption">${map.regions.length} regions · ${map.burgs.length} burgs · ${map.states.length} states · ${si(people)} people</div>`;
}

function detailsHtml(map: WorldRegionMap, context: PanelContext, selected?: RegionMapSelection): string {
  if (!selected) return `<div class="astral-caption">Click a region or burg to inspect it.</div>`;
  if (selected.kind === "region") {
    const region = map.regions.find(entry => entry.id === selected.id);
    return region ? regionHtml(map, context, region) : "";
  }
  const burg = map.burgs.find(entry => entry.id === selected.id);
  return burg ? burgHtml(map, context, burg) : "";
}

function regionHtml(map: WorldRegionMap, context: PanelContext, region: WorldRegion): string {
  const culture = ownerSelect("culture", region.cultureId, context, region.id);
  const state = ownerSelect("state", region.stateId, context, region.id);
  return /* html */ `<div class="astral-regions__title">${escapeHtml(region.name ?? `Region ${region.id}`)}</div>
    <div class="astral-regions__facts">
      <span>Terrain</span><span>${escapeHtml(region.terrain)}</span>
      <span>Suitability</span><span>${region.suitability}%</span>
      <span>Area</span><span>${si(region.areaKm2)} km²</span>
      <span>People</span><span>${si(region.population)}</span>
      <span>Culture</span><span>${culture}</span>
      <span>State</span><span>${state}</span>
      <span>Burg</span><span>${burgName(map, region.burgId)}</span>
    </div>`;
}

function ownerSelect(
  kind: "culture" | "state",
  id: string | undefined,
  context: PanelContext,
  regionId: string
): string {
  const ids = kind === "culture" ? context.cultureIds : context.stateIds;
  const names = kind === "culture" ? context.cultureNames : context.stateNames;
  const attr = kind === "culture" ? "data-region-culture" : "data-region-state";
  return `<select ${attr} data-region-id="${escapeHtml(regionId)}"><option value="">Frontier</option>${ids
    .map(
      entry =>
        `<option value="${escapeHtml(entry)}"${entry === id ? " selected" : ""}>${escapeHtml(names.get(entry) ?? entry)}</option>`
    )
    .join("")}</select>`;
}

function burgHtml(map: WorldRegionMap, context: PanelContext, burg: WorldBurg): string {
  const region = map.regions.find(entry => entry.id === burg.regionId);
  const name = `<input data-region-burg-name data-burg-id="${escapeHtml(burg.id)}" value="${escapeHtml(burg.name)}" />`;
  return /* html */ `<div class="astral-regions__title">${name}</div>
    <div class="astral-regions__facts">
      <span>Kind</span><span>${escapeHtml(burg.kind)}</span>
      <span>Site</span><span>${escapeHtml(burg.site)}</span>
      <span>People</span><span>${si(burg.population)}</span>
      <span>Region</span><span>${escapeHtml(burg.regionId)} · ${escapeHtml(region?.terrain ?? "")}</span>
      <span>Culture</span><span>${ownerName(context, "culture", region?.cultureId)}</span>
      <span>State</span><span>${ownerName(context, "state", region?.stateId)}</span>
    </div>`;
}

function ownerName(context: PanelContext, kind: "culture" | "state", id: string | undefined): string {
  if (!id) return "Frontier";
  const names = kind === "culture" ? context.cultureNames : context.stateNames;
  return escapeHtml(names.get(id) ?? id);
}

function burgName(map: WorldRegionMap, id: string | undefined): string {
  return id ? escapeHtml(map.burgs.find(burg => burg.id === id)?.name ?? id) : "—";
}
