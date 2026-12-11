import {
  burgAt,
  DEFAULT_REGION_MAP_HEIGHT,
  DEFAULT_REGION_MAP_WIDTH,
  layoutRegionMap,
  regionAt
} from "@/bridge/system/region-map-layout";
import { buildChartLayout, type ChartCell } from "@/bridge/system/system-chart-layout";
import {
  archetypeLabel,
  canvasToPngDataUrl,
  gasGiantVariantFor,
  isGiantBody,
  paintGasGiantEquirect,
  projectEquirectToNaturalEarth1
} from "@/bridge/system/system-look";
import type { SystemModel } from "@/bridge/system/system-model";
import type { Belt } from "@/model/physical/astral-system/system";
import type { CelestialBody } from "@/model/system/solar-system";
import { usesSystemEconomy } from "@/model/system/system-economy";
import { allocateShares, normalizedShares } from "@/model/system/system-population";
import type { BodySociety } from "@/model/system/system-society";
import {
  DEFAULT_REGION_LAND_BIAS,
  type RegionDetail,
  type RegionTerrain,
  type WorldRegion,
  type WorldRegionMap
} from "@/model/system/world-regions";
import { type RegionMapSelection, renderRegionMapSvg } from "@/renderers/astral/region-map";
import { Dialog } from "@/ui/dialog/dialog";
import { ensureEl } from "@/utils/node-utils";
import { si } from "@/utils/number-utils";
import { createRng } from "@/utils/rng";
import { escapeHtml } from "@/utils/string-utils";
import type { AstralShellController } from "../shell-state";
import { openRegionEconomy, openRegionGoods, openRegionMarkets } from "./region-economy";

const DIALOG_ID = "worldRegionsDialog" as const;
const GIANT_DIALOG_ID = "systemGiantPlanetDialog" as const;
const BELT_DIALOG_ID = "systemBeltDialog" as const;
const giantMapCache = new Map<string, string | null>();
const MAP_WIDTH = DEFAULT_REGION_MAP_WIDTH;
const MAP_HEIGHT = DEFAULT_REGION_MAP_HEIGHT;
const TERRAINS: RegionTerrain[] = ["coast", "plain", "forest", "highland", "desert", "ice", "sea", "sealed"];
const REGION_COLUMNS = [
  { key: "name", label: "Region", width: "11em" },
  { key: "terrain", label: "Terrain", width: "6.5em" },
  { key: "suitability", label: "Suitability", width: "5em" },
  { key: "area", label: "Area km²", width: "7em" },
  { key: "population", label: "People", width: "7em" },
  { key: "populationShare", label: "% Pop", width: "5em" },
  { key: "culture", label: "Culture", width: "9em" },
  { key: "state", label: "State", width: "9em" },
  { key: "burg", label: "Burg", width: "9em" }
] as const;
const REGION_TRACKS = REGION_COLUMNS.map(column => `minmax(${column.width}, 1fr)`).join(" ");

/** Open the chart's node as an editor: regions for worlds, a body sheet for giants, a belt sheet for belts. */
export function openSystemNodeView(controller: AstralShellController, nodeId: string): boolean {
  const model = controller.getState().system;
  if (!model) return false;
  const body = model.bodies.find(entry => entry.id === nodeId);
  if (body) {
    if (isGiantBody(body)) {
      openGiantPlanetEditor(controller, body.id);
      return true;
    }
    if (model.society?.bodies[body.id]?.regionMap) {
      openWorldRegions(controller, body.id);
      return true;
    }
    return false;
  }
  if (model.belts.some(belt => belt.id === nodeId)) {
    openBeltEditor(controller, nodeId);
    return true;
  }
  return false;
}

/** Open the world regions editor for one world. */
export function openWorldRegions(controller: AstralShellController, bodyId: string): void {
  const model = controller.getState().system;
  const body = model?.bodies.find(entry => entry.id === bodyId);
  const bodySociety = model?.society?.bodies[bodyId];
  const map = bodySociety?.regionMap;
  if (!model?.society || !body || !bodySociety || !map) return;

  Dialog.closeAll();
  Dialog.destroy(DIALOG_ID);
  const systemEconomy = usesSystemEconomy(model.society.regime);
  ensureEl("dialogs").insertAdjacentHTML(
    "beforeend",
    /* html */ `<div id="${DIALOG_ID}" class="dialog stable editorDialog">
      <div class="astral-regions">
        <div class="astral-regions__layout">
          <div class="astral-regions__map" data-regions-map></div>
          <div class="astral-regions__side">
            <div class="astral-regions__top">
              <div class="astral-regions__info" data-regions-info></div>
              <div class="astral-regions__editor" data-regions-authoring>
                <div class="astral-regions__authoring">
                  <label>Detail <select data-region-detail>${["sector", "standard", "authored"]
                    .map(
                      id =>
                        `<option value="${id}"${id === (bodySociety.detail ?? "sector") ? " selected" : ""}>${id}</option>`
                    )
                    .join("")}</select></label>
                  <label>Burgs <input data-region-burgs type="number" min="0" max="120" step="1" value="${
                    bodySociety.requestedBurgs ?? map.burgs.length
                  }"${burgsLocked(bodySociety.detail ?? "sector") ? " disabled" : ""} /></label>
                  <label class="astral-regions__bias">
                    <span>Land bias <strong data-region-land-bias-value>${Math.round(
                      (bodySociety.landBias ?? map.landBias ?? DEFAULT_REGION_LAND_BIAS) * 100
                    )}%</strong></span>
                    <input data-region-land-bias type="range" min="0" max="100" step="5" value="${Math.round(
                      (bodySociety.landBias ?? map.landBias ?? DEFAULT_REGION_LAND_BIAS) * 100
                    )}" />
                  </label>
                </div>
                ${
                  systemEconomy
                    ? ""
                    : `<div class="astral-row astral-regions__actions">
                  <button type="button" class="astral-btn astral-btn--ghost" data-region-goods>Goods</button>
                  <button type="button" class="astral-btn astral-btn--ghost" data-region-markets>Markets</button>
                  <button type="button" class="astral-btn astral-btn--ghost" data-region-economy>Economy</button>
                </div>`
                }
              </div>
            </div>
            <div class="astral-regions__table-host" data-regions-table></div>
          </div>
        </div>
      </div>
    </div>`
  );
  const panel = mountWorldRegionsPanel(controller, bodyId, ensureEl(DIALOG_ID));
  Dialog.open(DIALOG_ID, {
    title: `Regions of ${body.name}`,
    width: "fit-content",
    resizable: true,
    position: { my: "center center", at: "center center", of: "svg" },
    onClose: () => panel.destroy()
  });
}

/** A giant has no land: show its banded disc and the body sheet, without regions. */
export function openGiantPlanetEditor(controller: AstralShellController, bodyId: string): void {
  const body = controller.getState().system?.bodies.find(entry => entry.id === bodyId);
  if (!body || !isGiantBody(body)) return;

  Dialog.closeAll();
  Dialog.destroy(GIANT_DIALOG_ID);
  ensureEl("dialogs").insertAdjacentHTML(
    "beforeend",
    /* html */ `<div id="${GIANT_DIALOG_ID}" class="dialog stable editorDialog">
      <div class="astral-regions">
        <div class="astral-regions__layout">
          <div class="astral-regions__map" data-giant-map>${giantMapSvg(body)}</div>
          <div class="astral-regions__side">
            <div class="astral-regions__top astral-regions__top--single">
              <div class="astral-regions__info" data-giant-info>${bodyStatsHtml(body)}<div class="astral-caption">No solid surface · orbital access only</div></div>
            </div>
          </div>
        </div>
      </div>
    </div>`
  );
  Dialog.open(GIANT_DIALOG_ID, {
    title: body.name,
    width: "fit-content",
    resizable: true,
    position: { my: "center center", at: "center center", of: "svg" }
  });
}

/** A belt has no surface: show its asteroid sectors, the belt sheet, and the sector table. */
export function openBeltEditor(controller: AstralShellController, beltId: string): void {
  const model = controller.getState().system;
  const belt = model?.belts.find(entry => entry.id === beltId);
  if (!model || !belt) return;
  const cell = beltCell(model, belt.id);

  Dialog.closeAll();
  Dialog.destroy(BELT_DIALOG_ID);
  ensureEl("dialogs").insertAdjacentHTML(
    "beforeend",
    /* html */ `<div id="${BELT_DIALOG_ID}" class="dialog stable editorDialog">
      <div class="astral-regions">
        <div class="astral-regions__layout">
          <div class="astral-regions__map" data-belt-map>${beltMapSvg(belt, cell)}</div>
          <div class="astral-regions__side">
            <div class="astral-regions__top astral-regions__top--single">
              <div class="astral-regions__info" data-belt-info>${beltInfoHtml(model, belt)}</div>
            </div>
            <div class="astral-regions__table-host" data-belt-regions>${beltRegionTableHtml(model, belt, cell)}</div>
          </div>
        </div>
      </div>
    </div>`
  );
  Dialog.open(BELT_DIALOG_ID, {
    title: belt.name,
    width: "fit-content",
    resizable: true,
    position: { my: "center center", at: "center center", of: "svg" }
  });
}

/** Mount the editor in `container`; exported for the shell tests. */
export function mountWorldRegionsPanel(
  controller: AstralShellController,
  bodyId: string,
  container: HTMLElement
): { refresh: () => void; destroy: () => void } {
  const initialModel = controller.getState().system;
  const initialSociety = initialModel?.society;
  const initialMap = initialSociety?.bodies[bodyId]?.regionMap;
  if (!initialModel || !initialSociety || !initialMap) return { refresh() {}, destroy() {} };

  let selected: RegionMapSelection | undefined;
  let currentLayout = layoutRegionMap(initialMap, { width: MAP_WIDTH, height: MAP_HEIGHT });
  let lastRenderedMap: WorldRegionMap | undefined;
  let lastRenderedBg: string | undefined;

  const currentSnapshot = () => {
    const model = controller.getState().system;
    const society = model?.society;
    const body = model?.bodies.find(entry => entry.id === bodyId);
    const bodySociety = society?.bodies[bodyId];
    const map = bodySociety?.regionMap;
    if (!model || !society || !body || !bodySociety || !map) return null;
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
    return { map, body, bodySociety, colors, context, backgroundUrl };
  };

  const renderMap = (snap: NonNullable<ReturnType<typeof currentSnapshot>>) => {
    const mapEl = container.querySelector<HTMLElement>("[data-regions-map]");
    if (!mapEl) return;
    if (snap.map !== lastRenderedMap) {
      currentLayout = layoutRegionMap(snap.map, { width: MAP_WIDTH, height: MAP_HEIGHT });
      lastRenderedMap = snap.map;
    }
    lastRenderedBg = snap.backgroundUrl;
    mapEl.innerHTML = renderRegionMapSvg(snap.map, currentLayout, {
      mode: "terrain",
      colors: snap.colors,
      selected,
      backgroundUrl: snap.backgroundUrl
    });
  };

  const render = () => {
    const snap = currentSnapshot();
    if (!snap) return;
    renderMap(snap);
    const infoEl = container.querySelector<HTMLElement>("[data-regions-info]");
    const tableEl = container.querySelector<HTMLElement>("[data-regions-table]");
    if (infoEl) infoEl.innerHTML = bodyInfoHtml(snap.body, snap.bodySociety, snap.map);
    if (tableEl) tableEl.innerHTML = regionTableHtml(snap.map, snap.context);

    const biasPct = Math.round((snap.bodySociety.landBias ?? snap.map.landBias ?? DEFAULT_REGION_LAND_BIAS) * 100);
    const biasInput = container.querySelector<HTMLInputElement>("[data-region-land-bias]");
    const biasLabel = container.querySelector<HTMLElement>("[data-region-land-bias-value]");
    if (biasInput) biasInput.value = String(biasPct);
    if (biasLabel) biasLabel.textContent = `${biasPct}%`;
  };

  const onClick = (event: Event) => {
    const target = event.target as HTMLElement;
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
    selected = burgId ? { kind: "burg", id: burgId } : undefined;
    const regionId = selected ? undefined : regionAt(currentLayout, pointX, pointY);
    if (regionId) selected = { kind: "region", id: regionId };
    const snap = currentSnapshot();
    if (snap) renderMap(snap);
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
      render();
      return;
    }
    if (target.dataset.regionBurgs !== undefined) {
      const val = (target as HTMLInputElement).valueAsNumber;
      if (Number.isFinite(val)) controller.setSystemBodyRegion(bodyId, { burgs: Math.max(0, Math.round(val)) });
      render();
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

    const current = controller.getState().system?.society?.bodies[bodyId];
    if (!current?.regionMap) return;
    const next = structuredClone(current.regionMap);
    const burgId = target.dataset.burgId;
    if (burgId && target.dataset.regionBurgName !== undefined) {
      const burg = next.burgs.find(entry => entry.id === burgId);
      if (!burg) return;
      burg.name = target.value.trim() || burg.name;
      controller.setSystemBodyRegion(bodyId, { regionMap: next });
      render();
      return;
    }

    const regionId = target.dataset.regionId;
    const field = target.dataset.regionField;
    if (!regionId || !field) return;
    const region = next.regions.find(entry => entry.id === regionId);
    if (!region) return;
    if (field === "name") {
      const value = target.value.trim();
      if (value) region.name = value;
      else delete region.name;
    } else if (field === "terrain") {
      region.terrain = target.value as RegionTerrain;
    } else if (field === "suitability") {
      const value = Number(target.value);
      if (Number.isFinite(value)) region.suitability = Math.max(0, Math.min(100, Math.round(value)));
    } else if (field === "area") {
      const value = Number(target.value);
      if (Number.isFinite(value)) region.areaKm2 = Math.max(0, Math.round(value));
    } else if (field === "populationShare") {
      const value = Number(target.value);
      if (!Number.isFinite(value)) return;
      controller.setSystemRegionPopulationShare(bodyId, regionId, Math.min(1, Math.max(0, value / 100)));
      render();
      return;
    } else if (field === "culture") {
      if (target.value) region.cultureId = target.value;
      else delete region.cultureId;
    } else if (field === "state") {
      if (target.value) region.stateId = target.value;
      else delete region.stateId;
    }
    controller.setSystemBodyRegion(bodyId, { regionMap: next });
    render();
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

function bodyStatsHtml(body: CelestialBody): string {
  const astro = body.astro;
  const radiusKm = typeof astro.radius === "number" ? (astro.radius < 500 ? astro.radius * 1000 : astro.radius) : null;
  const days = body.orbit.periodDays ? ` (${Math.round(body.orbit.periodDays).toLocaleString()} d)` : "";
  const orbitText = `${body.orbit.semiMajorAxisAU.toFixed(2)} AU${days}`;
  const radiusText = radiusKm ? `${Math.round(radiusKm).toLocaleString()} km` : "—";
  const hiColor = astro.HI === 1 ? "#22c55e" : astro.HI === 2 ? "#eab308" : astro.HI === 3 ? "#f97316" : "#ef4444";
  return /* html */ `<div class="astral-regions__title">${escapeHtml(body.name)}</div>
    <div class="astral-caption">${escapeHtml(archetypeLabel(body))} · ${escapeHtml(orbitText)} · ${escapeHtml(radiusText)}</div>
    <div class="astral-caption">${escapeHtml(astro.atmosphere)} · ${astro.g} g · ${astro.tempC} °C (${escapeHtml(astro.temp)})</div>
    <div class="astral-caption"><span class="astral-regions__dot" style="background:${hiColor}"></span>HI ${astro.HI} — ${escapeHtml(astro.description)}</div>`;
}

function bodyInfoHtml(body: CelestialBody, bodySociety: BodySociety, map: WorldRegionMap): string {
  const people = bodySociety.population ?? map.regions.reduce((sum, region) => sum + region.population, 0);
  return `${bodyStatsHtml(body)}
    <div class="astral-caption">${map.regions.length} regions · ${map.burgs.length} burgs · ${map.states.length} states · ${si(people)} people</div>`;
}

function giantMapSvg(body: CelestialBody): string {
  const width = MAP_WIDTH;
  const height = MAP_HEIGHT;
  const layout = layoutRegionMap(
    {
      bodyId: body.id,
      seed: body.id,
      detail: "sector",
      regions: [],
      burgs: [],
      cultures: [],
      states: [],
      routes: [],
      measured: false
    },
    { width, height }
  );
  const cacheKey = `${body.id}:${gasGiantVariantFor(body)}`;
  let url = giantMapCache.get(cacheKey);
  if (url === undefined) {
    const texture = paintGasGiantEquirect(body.id, gasGiantVariantFor(body), 512);
    const projected = projectEquirectToNaturalEarth1(texture, width, height, {
      centerLonDeg: layout.centerLonDeg
    });
    url = canvasToPngDataUrl(projected);
    giantMapCache.set(cacheKey, url);
  }
  const clipId = `giant-map-${body.id.replace(/[^A-Za-z0-9_-]/g, "-")}`;
  const backdrop = url
    ? `<image class="astral-regions__bg" href="${escapeHtml(url)}" x="0" y="0" width="${width}" height="${height}" preserveAspectRatio="none" />`
    : "";
  return /* html */ `<svg class="astral-regions__svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="${escapeHtml(
    body.name
  )}">
    <defs><clipPath id="${clipId}"><path d="${layout.spherePath}" /></clipPath></defs>
    <path class="astral-regions__disk" d="${layout.spherePath}" />
    <g clip-path="url(#${clipId})">
      ${backdrop}
      <path class="astral-regions__graticule" d="${layout.graticulePath}" />
    </g>
    <path class="astral-regions__rim" d="${layout.spherePath}" />
  </svg>`;
}

function beltCell(model: SystemModel, beltId: string): ChartCell | undefined {
  const layout = buildChartLayout(model, new Map(), "horizontal", 960, 560);
  return layout.cells.find(cell => cell.kind === "belt" && cell.id === beltId);
}

function beltMapSvg(belt: Belt, cell: ChartCell | undefined): string {
  const regions = cell?.belt?.regions ?? [];
  if (!regions.length) return fallbackBeltMapSvg(belt);
  const points = regions.flatMap(region => region.polygon);
  const xs = points.map(point => point.x);
  const ys = points.map(point => point.y);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  const width = Math.max(1, Math.max(...xs) - minX);
  const height = Math.max(1, Math.max(...ys) - minY);
  const pad = Math.max(width, height) * 0.06;
  const territories = regions
    .map(
      region =>
        `<path class="astral-regions__territory" d="M ${region.polygon
          .map(point => `${point.x.toFixed(1)},${point.y.toFixed(1)}`)
          .join(" L ")} Z" fill="${region.fill}" fill-opacity="0.24" />`
    )
    .join("");
  const asteroids = regions
    .flatMap(region => region.asteroids)
    .map(
      asteroid =>
        `<polygon class="astral-regions__asteroid" points="${asteroid.polygon
          .map(point => `${point.x.toFixed(1)},${point.y.toFixed(1)}`)
          .join(" ")}" fill="${asteroid.shade}" />`
    )
    .join("");
  return /* html */ `<svg class="astral-regions__svg" viewBox="${(minX - pad).toFixed(1)} ${(minY - pad).toFixed(
    1
  )} ${(width + pad * 2).toFixed(1)} ${(height + pad * 2).toFixed(1)}" role="img" aria-label="${escapeHtml(belt.name)}">
    <rect class="astral-regions__space" x="${(minX - pad).toFixed(1)}" y="${(minY - pad).toFixed(
      1
    )}" width="${(width + pad * 2).toFixed(1)}" height="${(height + pad * 2).toFixed(1)}" rx="12" />
    ${territories}
    ${asteroids}
  </svg>`;
}

function fallbackBeltMapSvg(belt: Belt): string {
  const rng = createRng(`belt-map:${belt.id}`);
  const shades = ["#64748b", "#71717a", "#78716c", "#57534e", "#6b7280"] as const;
  const width = 560;
  const height = 360;
  const asteroids = Array.from({ length: rng.int(9, 15) }, (_, index) => {
    const cx = rng.range(40, width - 40);
    const cy = rng.range(40, height - 40);
    const radius = rng.range(8, 22);
    const sides = rng.int(5, 8);
    const points = Array.from({ length: sides }, (_, pointIndex) => {
      const angle = (pointIndex / sides) * Math.PI * 2 + rng.range(-0.2, 0.2);
      const distance = radius * rng.range(0.65, 1);
      return `${(cx + Math.cos(angle) * distance).toFixed(1)},${(cy + Math.sin(angle) * distance).toFixed(1)}`;
    }).join(" ");
    return `<polygon class="astral-regions__asteroid" points="${points}" fill="${shades[index % shades.length]}" />`;
  }).join("");
  return /* html */ `<svg class="astral-regions__svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="${escapeHtml(
    belt.name
  )}">
    <rect class="astral-regions__space" x="0" y="0" width="${width}" height="${height}" rx="12" />
    ${asteroids}
  </svg>`;
}

function beltInfoHtml(model: SystemModel, belt: Belt): string {
  const society = model.society?.belts[belt.id];
  const composition = belt.composition ?? "silicate";
  const density = belt.density ?? "moderate";
  const polities = society?.polities ?? [];
  const holdings = polities.length
    ? `<div class="astral-caption">${polities
        .map(
          polity =>
            `<span class="astral-regions__polity"><span class="astral-regions__dot" style="background:${escapeHtml(
              polity.color
            )}"></span>${escapeHtml(polity.name)}</span>`
        )
        .join(" · ")}</div>`
    : "";
  return /* html */ `<div class="astral-regions__title">${escapeHtml(belt.name)}</div>
    <div class="astral-caption">Asteroid Belt · ${belt.innerAU.toFixed(2)}–${belt.outerAU.toFixed(2)} AU</div>
    <div class="astral-caption">${escapeHtml(composition)} · ${escapeHtml(density)} density</div>
    <div class="astral-caption">${si(society?.population ?? 0)} people</div>
    ${holdings}`;
}

function beltRegionTableHtml(model: SystemModel, belt: Belt, cell: ChartCell | undefined): string {
  const regions = cell?.belt?.regions ?? [];
  if (!regions.length) return `<div class="astral-caption">No sectors for this belt.</div>`;
  const claims = cell?.belt?.claims ?? [];
  const shares = normalizedShares(regions.map(region => region.asteroids.length));
  const people = allocateShares(model.society?.belts[belt.id]?.population ?? 0, shares);
  const header = [
    ["region", "Region"],
    ["asteroids", "Asteroids"],
    ["claim", "Claim"],
    ["people", "People"],
    ["share", "% Pop"]
  ]
    .map(([key, label]) => `<div data-col="${key}"><span>${label}</span></div>`)
    .join("");
  const rows = regions
    .map((region, index) => {
      const claim = claims.length ? claims[index % claims.length] : undefined;
      return /* html */ `<div class="states">
        <div>Sector ${index + 1}</div>
        <div>${region.asteroids.length}</div>
        <div>${
          claim
            ? `<span class="astral-regions__polity"><span class="astral-regions__dot" style="background:${escapeHtml(
                claim.color
              )}"></span>${escapeHtml(claim.name)}</span>`
            : "Unclaimed"
        }</div>
        <div>${si(people[index] ?? 0)}</div>
        <div>${((shares[index] ?? 0) * 100).toFixed(1)}%</div>
      </div>`;
    })
    .join("");
  return /* html */ `<div class="astral-caption">Belt sectors</div>
    <div class="table" style="--table-columns: minmax(7em, 1.2fr) 5em minmax(7em, 1fr) 6em 5em">
      <div class="header">${header}</div>
      ${rows}
    </div>`;
}

function regionTableHtml(map: WorldRegionMap, context: PanelContext): string {
  if (!map.regions.length) return `<div class="astral-caption">No regions for this world.</div>`;
  const header = REGION_COLUMNS.map(column => `<div data-col="${column.key}"><span>${column.label}</span></div>`).join(
    ""
  );
  return /* html */ `<div class="table" style="--table-columns: ${REGION_TRACKS}">
      <div class="header">${header}</div>
      ${map.regions.map(region => regionRowHtml(map, context, region)).join("")}
    </div>`;
}

function regionRowHtml(map: WorldRegionMap, context: PanelContext, region: WorldRegion): string {
  const burg = region.burgId ? map.burgs.find(entry => entry.id === region.burgId) : undefined;
  return /* html */ `<div class="states" data-region-row="${escapeHtml(region.id)}">
      <div data-col="name"><input type="text" data-region-id="${escapeHtml(
        region.id
      )}" data-region-field="name" value="${escapeHtml(region.name ?? "")}" placeholder="${escapeHtml(region.id)}" /></div>
      <div data-col="terrain"><select data-region-id="${escapeHtml(region.id)}" data-region-field="terrain">${TERRAINS.map(
        terrain => `<option value="${terrain}"${terrain === region.terrain ? " selected" : ""}>${terrain}</option>`
      ).join("")}</select></div>
      <div data-col="suitability"><input type="number" min="0" max="100" step="1" data-region-id="${escapeHtml(
        region.id
      )}" data-region-field="suitability" value="${region.suitability}" /></div>
      <div data-col="area"><input type="number" min="0" step="1" data-region-id="${escapeHtml(
        region.id
      )}" data-region-field="area" value="${Math.round(region.areaKm2)}" /></div>
      <div data-col="population">${si(region.population)}</div>
      <div data-col="populationShare"><input type="number" min="0" max="100" step="0.1" data-region-id="${escapeHtml(
        region.id
      )}" data-region-field="populationShare" value="${((region.populationShare ?? 0) * 100).toFixed(1)}" /></div>
      <div data-col="culture">${ownerSelect("culture", region.cultureId, context, region.id)}</div>
      <div data-col="state">${ownerSelect("state", region.stateId, context, region.id)}</div>
      <div data-col="burg">${
        burg
          ? `<input type="text" data-region-burg-name data-burg-id="${escapeHtml(burg.id)}" value="${escapeHtml(
              burg.name
            )}" />`
          : `<span class="astral-caption">—</span>`
      }</div>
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
  return `<select ${attr} data-region-id="${escapeHtml(regionId)}" data-region-field="${kind}"><option value="">Frontier</option>${ids
    .map(
      entry =>
        `<option value="${escapeHtml(entry)}"${entry === id ? " selected" : ""}>${escapeHtml(names.get(entry) ?? entry)}</option>`
    )
    .join("")}</select>`;
}
