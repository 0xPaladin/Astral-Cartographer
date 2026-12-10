import type { SystemPick } from "@/bridge/globe-stage";
import { archetypeLabel } from "@/bridge/system/system-look";
import { listSystemNodes } from "@/bridge/system/system-nodes";
import { ViewportModeBridge } from "@/bridge/viewport-mode-bridge";
import { Controllers } from "@/controllers";
import { peopleOf, starClassFor } from "@/model/physical/astral-naming";
import { starTypeData } from "@/model/physical/astral-system/astrophysics";
import type { Belt } from "@/model/physical/astral-system/system";
import { Burgs } from "@/model/political/burgs-generator";
import { worldTagsFor, worldTagsHtml } from "@/model/story/world-tags";
import type { CelestialBody } from "@/model/system/solar-system";
import { usesSystemEconomy } from "@/model/system/system-economy";
import type { SystemStructure } from "@/model/system/system-structures";
import { si } from "@/utils/number-utils";
import { escapeHtml } from "@/utils/string-utils";
import "./shell.css";
import {
  type AstralShellController,
  astralShell,
  type InspectedPick,
  type ShellState,
  type ShellTabId,
  type ViewScaleLevel
} from "./shell-state";
import { mountPlayHud } from "./story/play-hud";
import { StoryPlayController } from "./story/play-session";
import { mountStoryStudio, type StoryStudioHandle } from "./story/studio-panel";
import { createCreateTab, type TabPanelHandle } from "./tabs/create-tab";
import { createEditorsTab } from "./tabs/editors-tab";
import { createLayersTab } from "./tabs/layers-tab";
import { openRegionEconomy, openRegionGoods, openRegionMarkets } from "./tabs/region-economy";
import { openSystemBeltsEditor, openSystemStructuresEditor } from "./tabs/system-editors";
import { openWorldRegions } from "./tabs/world-regions";

export interface MountedShell {
  root: HTMLElement;
  viewport: HTMLElement;
  controller: AstralShellController;
  play: StoryPlayController;
  studio: StoryStudioHandle;
  dispose: () => void;
}

function formatBodyInspectorHtml(body: CelestialBody, controller: AstralShellController): string {
  const astro = body.astro;
  const radiusKm = typeof astro.radius === "number" ? (astro.radius < 500 ? astro.radius * 1000 : astro.radius) : null;
  const system = controller.getState().system;
  const parentBody =
    body.kind === "moon" && body.parentId ? system?.bodies.find(b => b.id === body.parentId) : undefined;
  const parentRadiusKm =
    parentBody && typeof parentBody.astro.radius === "number"
      ? parentBody.astro.radius < 500
        ? parentBody.astro.radius * 1000
        : parentBody.astro.radius
      : null;
  const days = body.orbit.periodDays ? ` (${Math.round(body.orbit.periodDays).toLocaleString()} d)` : "";
  const orbitText =
    body.kind === "moon"
      ? `${parentRadiusKm ? `${Math.round(body.orbit.semiMajorAxisAU * parentRadiusKm).toLocaleString()} km` : "—"}${days}`
      : `${body.orbit.semiMajorAxisAU.toFixed(2)} AU${days}`;
  const radiusText = radiusKm ? `${Math.round(radiusKm).toLocaleString()} km` : "—";

  const giant = body.archetype === "gas_giant" || (astro.kind === "planet" && astro.subtype === "Neptune-like");
  const bodySociety = !giant && system?.society ? system.society.bodies[body.id] : undefined;
  const topPolities = bodySociety?.polities.slice(0, 2) ?? [];
  const politiesLine = topPolities.length
    ? `<div class="astral-inspector__line" data-role="body-society">${topPolities
        .map(
          p =>
            `<span class="astral-inspector__polity"><span class="astral-inspector__dot" style="background:${escapeHtml(p.color)}"></span>${escapeHtml(p.name)}</span>`
        )
        .join(" · ")}</div>`
    : "";

  const regionMap = bodySociety?.regionMap;
  const regionsLine = regionMap
    ? `<div class="astral-inspector__line" data-role="body-regions"><button type="button" class="astral-inspector__link" data-open-regions="${body.id}" title="Edit regions">${regionMap.regions.length} regions · ${regionMap.burgs.length} burgs · ${regionMap.states.length} states</button></div>`
    : "";
  const systemEconomy = Boolean(system?.society && usesSystemEconomy(system.society.regime));
  const economyLine =
    regionMap && !systemEconomy
      ? `<div class="astral-inspector__line astral-inspector__economy">
        <button type="button" class="astral-inspector__link" data-region-goods="${body.id}">Goods</button>
        <span>·</span>
        <button type="button" class="astral-inspector__link" data-region-markets="${body.id}">Markets</button>
        <span>·</span>
        <button type="button" class="astral-inspector__link" data-region-economy="${body.id}">Economy</button>
      </div>`
      : "";

  const hiColor = astro.HI === 1 ? "#22c55e" : astro.HI === 2 ? "#eab308" : astro.HI === 3 ? "#f97316" : "#ef4444";
  const pinned = controller.isPinned(body.id);
  const canPin = controller.canPinBody(body.id);
  const pinAction = giant
    ? ""
    : `<button type="button" class="astral-btn astral-btn--ghost" data-pin-body="${body.id}"${canPin ? "" : " disabled"} title="${
        canPin ? "Save this world's full snapshot into the sector file" : "Open the world first, then pin it"
      }">${pinned ? "Pinned" : "Pin"}</button>`;
  const actions = giant ? `<div class="astral-caption">No solid surface</div>` : "";
  const editWorld = giant
    ? ""
    : `<button type="button" class="astral-btn astral-btn--icon astral-inspector__globe" data-open-body="${body.id}" title="Edit world" aria-label="Edit world"><i class="icon-globe"></i></button>`;

  return /* html */ `
    <div class="astral-inspector__head">
      <div class="astral-inspector__title-row">
        <div class="astral-inspector__title">${escapeHtml(body.name)}</div>
        ${editWorld}
      </div>
      ${pinAction}
    </div>
    <div class="astral-inspector__line">${escapeHtml(archetypeLabel(body))} · ${orbitText} · ${radiusText}</div>
    <div class="astral-inspector__line">${escapeHtml(astro.atmosphere)} · ${astro.g} g · ${astro.tempC} °C (${escapeHtml(astro.temp)})</div>
    <div class="astral-inspector__line"><span class="astral-inspector__dot" style="background:${hiColor}"></span>HI ${astro.HI} — ${escapeHtml(astro.description)}</div>
    ${politiesLine}
    ${regionsLine}
    ${economyLine}
    ${actions}
  `;
}

function formatSystemBurgInspectorHtml(burgId: number): string {
  if (typeof pack === "undefined" || !pack?.burgs?.[burgId] || pack.burgs[burgId]!.removed) return "";
  const burg = pack.burgs[burgId]!;
  const { class: starClass, name: starClassName } = starClassFor(burg);
  const starColor =
    (typeof styles !== "undefined"
      ? styles?.systems?.groups?.[starClass as keyof typeof styles.systems.groups]?.attrs?.fill
      : undefined) ??
    starTypeData[starClass]?.color ??
    "#fff3c4";
  const stateObj = pack.states?.[burg.state ?? 0];
  const empireName = stateObj?.fullName || stateObj?.name || "Independent";
  const provinceId = pack.cells?.province?.[burg.cell];
  const sectorObj = provinceId ? pack.provinces?.[provinceId] : undefined;
  const sectorName = sectorObj?.fullName || sectorObj?.name || "";
  const cultureName = pack.cultures?.[burg.culture ?? 0]?.name || "Unknown";
  const tags = worldTagsFor(burgId);
  const tagsHtml = tags
    ? `<div class="astral-inspector__tags">
        <div class="astral-inspector__tags-head">
          <button type="button" class="astral-fold__toggle" data-tags-toggle aria-expanded="false">
            <span class="astral-caption">Tags · ${escapeHtml(tags.tags[0].name)} · ${escapeHtml(tags.tags[1].name)}</span>
            <span class="astral-fold__chevron" aria-hidden="true">▾</span>
          </button>
          <span class="astral-inspector__tags-actions">
            <button
              type="button"
              class="astral-btn astral-btn--icon"
              data-tags-action="roll"
              data-tags-burg="${burgId}"
              title="Roll a new pair of world tags for this system"
            ><i class="icon-cw"></i></button>
          </span>
        </div>
        <div class="astral-inspector__tags-body" data-tags-body hidden>${worldTagsHtml(tags.tags)}</div>
      </div>`
    : "";

  const features: string[] = [];
  if (burg.capital) features.push("Core World");
  if (burg.port) features.push("Shipyard");
  if (burg.citadel) features.push("Bastion");
  if (burg.walls) features.push("Shielding");
  if (burg.plaza) features.push("Civic Core");
  if (burg.temple) features.push("Shrine");
  if (burg.shanty) features.push("Drift");
  if (burg.spaceGate) features.push("Space Gate");
  if (burg.waystation === 1) features.push("Waystation");
  else if (burg.waystation === 2) features.push("Derelict Waystation");

  return /* html */ `
    <div class="astral-inspector__head">
      <div class="astral-inspector__title-row">
        <span class="astral-inspector__dot" style="background:${escapeHtml(starColor)}" title="${escapeHtml(starClass)}-class ${escapeHtml(starClassName)}"></span>
        <div class="astral-inspector__title">${escapeHtml(burg.name ?? `System ${burgId}`)}</div>
      </div>
      <div class="astral-inspector__actions">
        <button type="button" class="astral-btn astral-btn--icon astral-inspector__globe" data-enter-system="${burgId}" title="Enter System" aria-label="Enter System"><i class="icon-search"></i></button>
        <button type="button" class="astral-btn astral-btn--icon astral-inspector__globe" data-edit-system="${burgId}" title="System Editor" aria-label="System Editor"><i class="icon-pencil"></i></button>
      </div>
    </div>
    <div class="astral-inspector__grid">
      <span class="astral-inspector__key">Empire</span><span>${escapeHtml(empireName)}</span>
      ${sectorName ? `<span class="astral-inspector__key">Sector</span><span>${escapeHtml(sectorName)}</span>` : ""}
      <span class="astral-inspector__key">People</span><span>${escapeHtml(cultureName)}</span>
      <span class="astral-inspector__key">Population</span><span>${si(peopleOf(burg))}</span>
      ${features.length ? `<span class="astral-inspector__key">Facilities</span><span>${escapeHtml(features.join(", "))}</span>` : ""}
    </div>
    ${tagsHtml}
  `;
}

function formatPolitiesLine(polities: ReadonlyArray<{ name: string; color: string }>): string {
  const topPolities = polities.slice(0, 2);
  if (!topPolities.length) return "";
  return `<div class="astral-inspector__line" data-role="body-society">${topPolities
    .map(
      p =>
        `<span class="astral-inspector__polity"><span class="astral-inspector__dot" style="background:${escapeHtml(p.color)}"></span>${escapeHtml(p.name)}</span>`
    )
    .join(" · ")}</div>`;
}

function formatBeltInspectorHtml(belt: Belt, controller: AstralShellController): string {
  const system = controller.getState().system;
  const polities = system?.society?.belts[belt.id]?.polities ?? [];
  const composition = belt.composition ?? "silicate";
  const density = belt.density ?? "moderate";
  return /* html */ `
    <div class="astral-inspector__head">
      <div class="astral-inspector__title">${escapeHtml(belt.name)}</div>
    </div>
    <div class="astral-inspector__line">Asteroid Belt · ${belt.innerAU.toFixed(2)}–${belt.outerAU.toFixed(2)} AU</div>
    <div class="astral-inspector__line">${escapeHtml(composition)} · ${escapeHtml(density)} density</div>
    ${formatPolitiesLine(polities)}
    <div class="astral-row">
      <button type="button" class="astral-btn astral-btn--primary astral-btn--block" data-open-belts-editor>Edit Belts</button>
    </div>
  `;
}

function formatStructureInspectorHtml(structure: SystemStructure, controller: AstralShellController): string {
  const system = controller.getState().system;
  const polities = system?.society?.structures?.[structure.id]?.polities ?? [];
  const anchor = structure.anchor;
  const anchorText =
    anchor.type === "star"
      ? `Star · ${anchor.orbitAU.toFixed(2)} AU`
      : anchor.type === "body"
        ? `Orbiting ${system?.bodies.find(b => b.id === anchor.parentId)?.name ?? anchor.parentId} (${anchor.zone})`
        : `In ${system?.belts.find(b => b.id === anchor.beltId)?.name ?? anchor.beltId}`;
  const kindLabel =
    structure.kind === "station"
      ? `Station · ${structure.role.replace("_", " ")}`
      : structure.kind === "orbital"
        ? `Culture Orbital · ${Math.round(structure.widthKm).toLocaleString()} km wide`
        : structure.kind === "ringworld"
          ? `Ringworld · ${Math.round(structure.widthKm).toLocaleString()} km wide`
          : `Dyson ${structure.variant} · ${structure.completionPct}%`;
  const envLine =
    structure.kind === "orbital" || structure.kind === "ringworld"
      ? `<div class="astral-inspector__line">${escapeHtml(structure.atmosphere)} · ${structure.hydrographics}% hydro · HI ${structure.HI}</div>`
      : "";
  return /* html */ `
    <div class="astral-inspector__head">
      <div class="astral-inspector__title">${escapeHtml(structure.name)}</div>
    </div>
    <div class="astral-inspector__line">${escapeHtml(kindLabel)} · ${escapeHtml(structure.status)}</div>
    <div class="astral-inspector__line">${escapeHtml(anchorText)}</div>
    ${envLine}
    ${formatPolitiesLine(polities)}
    <div class="astral-row">
      <button type="button" class="astral-btn astral-btn--primary astral-btn--block" data-open-structures-editor>Edit Structures</button>
    </div>
  `;
}

function formatInspectorHtml(pick: InspectedPick, controller: AstralShellController): string {
  if (pick.kind === "body") return formatBodyInspectorHtml(pick.body, controller);
  if (pick.kind === "belt") return formatBeltInspectorHtml(pick.belt, controller);
  if (pick.kind === "structure") return formatStructureInspectorHtml(pick.structure, controller);
  const { orogen } = pick;
  const latStr = `${Math.abs(pick.latDeg).toFixed(1)}°${pick.latDeg >= 0 ? "N" : "S"}`;
  const lonStr = `${Math.abs(pick.lonDeg).toFixed(1)}°${pick.lonDeg >= 0 ? "E" : "W"}`;

  const stateName = pick.stateId && pack?.states?.[pick.stateId] ? pack.states[pick.stateId]!.name : "Unclaimed";
  const cultureName = pick.cultureId && pack?.cultures?.[pick.cultureId] ? pack.cultures[pick.cultureId]!.name : "None";
  const burgName = pick.burgId && pack?.burgs?.[pick.burgId] ? pack.burgs[pick.burgId]!.name : null;

  const depositSummary = orogen.deposits.length
    ? orogen.deposits
        .slice(0, 3)
        .map(d => d.name)
        .join(", ")
    : "None";

  return /* html */ `
    <div class="astral-caption">${latStr}, ${lonStr} · ${orogen.elevationM.toLocaleString()} m</div>
    <div class="astral-inspector__grid">
      <span class="astral-inspector__key">Climate</span><span>${orogen.koppenCode} — ${orogen.koppenName}</span>
      <span class="astral-inspector__key">Geology</span><span>${orogen.rockName}</span>
      ${orogen.soilDescription ? `<span class="astral-inspector__key">Soil</span><span>${orogen.soilDescription}</span>` : ""}
      <span class="astral-inspector__key">Deposits</span><span>${depositSummary}</span>
      <span class="astral-inspector__key">Realm</span><span>${stateName}</span>
      <span class="astral-inspector__key">Culture</span><span>${cultureName}</span>
      ${burgName ? `<span class="astral-inspector__key">Settlement</span><span>${burgName}</span>` : ""}
    </div>
  `;
}

export function mountAstralShell(
  controller: AstralShellController = astralShell,
  options: { mountTarget?: HTMLElement; attachWebGL?: boolean } = {}
): MountedShell {
  const host = options.mountTarget ?? document.body;
  const attachWebGL = options.attachWebGL ?? true;

  document.body.classList.add("astral-shell-active");

  let viewport = document.getElementById("astral-viewport");
  if (!viewport) {
    viewport = document.createElement("div");
    viewport.id = "astral-viewport";
    host.insertBefore(viewport, host.firstChild);
  }
  viewport.classList.add("astral-viewport");

  let bridge: ViewportModeBridge | null = null;
  if (attachWebGL) {
    bridge = new ViewportModeBridge({
      globeContainer: viewport,
      onHover: pick => controller.setInspectedPick(pick),
      onClick: pick => {
        if (pick?.kind === "body") {
          controller.focusBody(pick.body.id);
          return;
        }
        if (pick?.kind === "belt") {
          controller.focusNode(pick.belt.id);
          return;
        }
        if (pick?.kind === "structure") {
          controller.focusNode(pick.structure.id);
          return;
        }
        if (controller.getState().viewLevel === "system" && !pick) {
          controller.setSelectedBody(null);
        }
        controller.setInspectedPick(pick);
      },
      onChartSelect: nodeId => controller.focusNode(nodeId),
      onPortalCreate: (fromBodyId, toBodyId) => controller.addPortal(fromBodyId, toBodyId),
      onPortalClick: portalId => controller.setSelectedPortal(portalId),
      onBackground: () => controller.clearChartSelection(),
      onSurveyProgress: (done, total) => controller.setSurveyProgress(done, total),
      onBodyPreview: (systemSeed, bodyId, canvas, centerLonDeg, previewKey, terrain) =>
        controller.setBodyPreview(systemSeed, bodyId, canvas, centerLonDeg, previewKey, terrain),
      onSystemTime: years => controller.syncSystemTime(years),
      onModeChange: () => {
        // Keep shell state aligned if another trigger changes mode
      }
    });
    controller.attachViewportBridge(bridge);
  }

  const root = document.createElement("div");
  root.id = "astral-shell";
  root.className = "astral-shell";
  root.innerHTML = /* html */ `
    <button
      type="button"
      id="astral-drawer-trigger"
      class="astral-btn astral-btn--floating astral-drawer__trigger"
      aria-label="Open menu"
      title="Open menu (Tab)"
      hidden
    >▸</button>

    <aside id="astral-drawer" class="astral-panel astral-drawer" aria-label="World controls">
      <div class="astral-scalebar" role="navigation" aria-label="Scale level">
        <button type="button" class="astral-btn astral-btn--ghost astral-scalebar__step" data-scale="sector">Sector</button>
        <span class="astral-scalebar__sep" aria-hidden="true">▸</span>
        <button type="button" class="astral-btn astral-btn--ghost astral-scalebar__step" data-scale="system">System</button>
        <span class="astral-scalebar__sep" aria-hidden="true">▸</span>
        <button type="button" class="astral-btn astral-btn--ghost astral-scalebar__step" data-scale="planet">World</button>
      </div>
      <nav class="astral-tabs" role="tablist">
        <button type="button" class="astral-btn astral-btn--ghost astral-tabs__tab" role="tab" data-tab="create">Create</button>
        <button type="button" class="astral-btn astral-btn--ghost astral-tabs__tab" role="tab" data-tab="layers">Display</button>
        <button type="button" class="astral-btn astral-btn--ghost astral-tabs__tab" role="tab" data-tab="editors">Editors</button>
        <button
          type="button"
          id="astral-drawer-hide"
          class="astral-btn astral-btn--ghost astral-drawer__hide"
          aria-label="Collapse menu"
          title="Collapse menu (Tab)"
        >▲</button>
      </nav>
      <div class="astral-actions">
        <button type="button" class="astral-btn" data-io="save">Save</button>
        <button type="button" class="astral-btn" data-io="load">Load</button>
        <button type="button" class="astral-btn" data-io="export">Export</button>
        <button type="button" class="astral-btn" data-io="search" title="Search (Space)">Search</button>
      </div>
      <div class="astral-drawer__body" data-role="tab-body"></div>
    </aside>

    <section id="astral-inspector" class="astral-panel astral-inspector" hidden></section>

    <div id="astral-breadcrumb" class="astral-breadcrumb" hidden>
      <div class="astral-breadcrumb__row">
        <span class="astral-breadcrumb__where" data-role="breadcrumb-where">Solar System</span>
        <span class="astral-breadcrumb__name" data-role="breadcrumb-name"></span>
      </div>
    </div>

    <div class="astral-modal" hidden>
      <div class="astral-panel astral-modal__box">
        <div class="astral-row">
          <span class="astral-modal__step" data-role="progress-step">Generating...</span>
          <span class="astral-value" data-role="progress-pct">0%</span>
        </div>
        <div class="astral-modal__track">
          <div class="astral-modal__fill" data-role="progress-fill" style="width: 0%"></div>
        </div>
      </div>
    </div>

    <div class="astral-modal" data-role="leave-guard" hidden>
      <div class="astral-panel astral-modal__box">
        <span class="astral-modal__step">Keep changes to <span data-role="leave-name"></span>?</span>
        <p class="astral-modal__text">This world changed since it was generated. <strong>Keep</strong> pins a snapshot for the next sector save; <strong>Discard</strong> leaves the saved file unchanged.</p>
        <div class="astral-modal__actions">
          <button type="button" class="astral-btn astral-btn--primary" data-role="leave-keep">Keep &amp; continue</button>
          <button type="button" class="astral-btn" data-role="leave-discard">Discard &amp; continue</button>
          <button type="button" class="astral-btn astral-btn--ghost" data-role="leave-cancel">Cancel</button>
        </div>
      </div>
    </div>
  `;

  host.appendChild(root);

  const tabBody = root.querySelector<HTMLElement>('[data-role="tab-body"]')!;
  const playController = new StoryPlayController(controller);
  const playHud = mountPlayHud(root, controller, playController);
  const storyStudio = mountStoryStudio(root, controller, playController);
  const panels: Record<ShellTabId, TabPanelHandle> = {
    create: createCreateTab(controller),
    layers: createLayersTab(controller),
    editors: createEditorsTab(controller)
  };
  for (const panel of Object.values(panels)) {
    panel.element.hidden = true;
    tabBody.appendChild(panel.element);
  }

  root.querySelectorAll<HTMLButtonElement>(".astral-fold__toggle").forEach(btn => {
    btn.addEventListener("click", () => {
      const body = btn.closest(".astral-fold")?.querySelector<HTMLElement>(".astral-fold__body");
      if (!body) return;
      body.hidden = !body.hidden;
      btn.setAttribute("aria-expanded", String(!body.hidden));
    });
  });

  const triggerBtn = root.querySelector<HTMLButtonElement>("#astral-drawer-trigger")!;
  const drawerEl = root.querySelector<HTMLElement>("#astral-drawer")!;
  const hideBtn = root.querySelector<HTMLButtonElement>("#astral-drawer-hide")!;
  const inspectorEl = root.querySelector<HTMLElement>("#astral-inspector")!;
  const breadcrumbEl = root.querySelector<HTMLElement>("#astral-breadcrumb")!;
  const breadcrumbWhereEl = root.querySelector<HTMLElement>('[data-role="breadcrumb-where"]')!;
  const breadcrumbNameEl = root.querySelector<HTMLElement>('[data-role="breadcrumb-name"]')!;
  const modalEl = root.querySelector<HTMLElement>(".astral-modal")!;
  const modalStepEl = root.querySelector<HTMLElement>('[data-role="progress-step"]')!;
  const modalPctEl = root.querySelector<HTMLElement>('[data-role="progress-pct"]')!;
  const modalFillEl = root.querySelector<HTMLElement>('[data-role="progress-fill"]')!;
  const leaveGuardEl = root.querySelector<HTMLElement>('[data-role="leave-guard"]')!;
  const leaveNameEl = root.querySelector<HTMLElement>('[data-role="leave-name"]')!;

  triggerBtn.addEventListener("click", e => {
    e.stopPropagation();
    controller.setDrawerOpen(true);
  });

  hideBtn.addEventListener("click", e => {
    e.stopPropagation();
    controller.setDrawerOpen(false);
  });

  root.querySelectorAll<HTMLButtonElement>("[data-scale]").forEach(btn => {
    btn.addEventListener("click", () => {
      void controller.setScale(btn.dataset.scale as ViewScaleLevel);
    });
  });

  root.querySelectorAll<HTMLButtonElement>("[data-tab]").forEach(btn => {
    btn.addEventListener("click", () => {
      controller.setTab(btn.dataset.tab as ShellTabId);
    });
  });

  root.querySelectorAll<HTMLButtonElement>("[data-mode]").forEach(btn => {
    btn.addEventListener("click", () => {
      void controller.setMode(btn.dataset.mode as "globe3d" | "map2d");
    });
  });

  inspectorEl.addEventListener("click", event => {
    const target = event.target as HTMLElement;
    const portalAction = target.closest<HTMLButtonElement>("[data-portal-action]");
    if (portalAction?.dataset.portalAction && portalAction.dataset.portalId) {
      const portalId = portalAction.dataset.portalId;
      if (portalAction.dataset.portalAction === "remove") {
        controller.removePortal(portalId);
        return;
      }
      const nameInput = inspectorEl.querySelector<HTMLInputElement>("[data-portal-name]");
      controller.renamePortal(portalId, nameInput?.value ?? "");
      return;
    }
    const tagsAction = target.closest<HTMLButtonElement>("[data-tags-action]");
    if (tagsAction?.dataset.tagsAction === "roll" && tagsAction.dataset.tagsBurg) {
      const burgId = Number(tagsAction.dataset.tagsBurg);
      if (worldTagsFor(burgId)) Burgs.rollWorldTags(burgId);
      controller.setSelectedSystemBurg(burgId); // re-renders the card with the new pair
      // the user was reading it: the refreshed accordion opens instead of collapsing
      const bodyEl = inspectorEl.querySelector<HTMLElement>("[data-tags-body]");
      if (bodyEl) bodyEl.hidden = false;
      inspectorEl.querySelector<HTMLElement>("[data-tags-toggle]")?.setAttribute("aria-expanded", "true");
      return;
    }
    const tagsToggle = target.closest<HTMLElement>("[data-tags-toggle]");
    if (tagsToggle) {
      const bodyEl = tagsToggle.closest(".astral-inspector__tags")?.querySelector<HTMLElement>("[data-tags-body]");
      if (bodyEl) {
        bodyEl.hidden = !bodyEl.hidden;
        tagsToggle.setAttribute("aria-expanded", String(!bodyEl.hidden));
      }
      return;
    }
    const enterSys = target.closest<HTMLButtonElement>("[data-enter-system]");
    if (enterSys?.dataset.enterSystem) {
      // the 2D chart is the default landing view of a system
      void controller.enterSystemFromSector(Number(enterSys.dataset.enterSystem), { mode: "chart2d" });
      return;
    }
    const editSys = target.closest<HTMLButtonElement>("[data-edit-system]");
    if (editSys?.dataset.editSystem) {
      void Controllers.AstralSystemEditor.open(Number(editSys.dataset.editSystem));
      return;
    }
    const openBelts = target.closest<HTMLButtonElement>("[data-open-belts-editor]");
    if (openBelts) {
      openSystemBeltsEditor(controller);
      return;
    }
    const openStructs = target.closest<HTMLButtonElement>("[data-open-structures-editor]");
    if (openStructs) {
      openSystemStructuresEditor(controller);
      return;
    }
    const open = target.closest<HTMLButtonElement>("[data-open-body]");
    if (open?.dataset.openBody) {
      void controller.openBody(open.dataset.openBody);
      return;
    }
    const regions = target.closest<HTMLButtonElement>("[data-open-regions]");
    if (regions?.dataset.openRegions) {
      openWorldRegions(controller, regions.dataset.openRegions);
      return;
    }
    const goods = target.closest<HTMLButtonElement>("[data-region-goods]");
    if (goods?.dataset.regionGoods) {
      openRegionGoods(controller, goods.dataset.regionGoods);
      return;
    }
    const markets = target.closest<HTMLButtonElement>("[data-region-markets]");
    if (markets?.dataset.regionMarkets) {
      openRegionMarkets(controller, markets.dataset.regionMarkets);
      return;
    }
    const economy = target.closest<HTMLButtonElement>("[data-region-economy]");
    if (economy?.dataset.regionEconomy) {
      openRegionEconomy(controller, economy.dataset.regionEconomy);
      return;
    }
    const pin = target.closest<HTMLButtonElement>("[data-pin-body]");
    if (pin?.dataset.pinBody) controller.togglePin(pin.dataset.pinBody);
  });

  root.querySelector<HTMLButtonElement>('[data-role="leave-keep"]')!.addEventListener("click", () => {
    controller.resolveLeave(true);
  });
  root.querySelector<HTMLButtonElement>('[data-role="leave-discard"]')!.addEventListener("click", () => {
    controller.resolveLeave(false);
  });
  root.querySelector<HTMLButtonElement>('[data-role="leave-cancel"]')!.addEventListener("click", () => {
    controller.cancelLeave();
  });

  root.querySelector<HTMLButtonElement>('[data-io="save"]')?.addEventListener("click", () => {
    void import("@/app/chrome/io-panes").then(m => m.showSavePane());
  });
  root.querySelector<HTMLButtonElement>('[data-io="load"]')?.addEventListener("click", () => {
    void import("@/app/chrome/io-panes").then(m => m.showLoadPane());
  });
  root.querySelector<HTMLButtonElement>('[data-io="export"]')?.addEventListener("click", () => {
    void import("@/app/chrome/io-panes").then(m => m.showExportPane());
  });
  root
    .querySelector<HTMLButtonElement>('[data-io="search"]')
    ?.addEventListener("click", () => Controllers.Omnibar.open());

  const onKeyUp = (event: KeyboardEvent) => {
    const tag = (event.target as HTMLElement | null)?.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
    if (event.code === "Tab") {
      event.preventDefault();
      controller.toggleDrawer();
    } else if (event.code === "Escape") {
      if (playController.getState().activeModal) playController.closeModal();
      else if (storyStudio.isOpen()) storyStudio.close();
      else if (controller.getState().leaveGuard) controller.cancelLeave();
      else controller.setDrawerOpen(false);
    }
  };
  document.addEventListener("keyup", onKeyUp);

  const onSystemSelect = (event: Event) => {
    const detail = (event as CustomEvent<{ burgId?: number | null }>).detail;
    controller.setSelectedSystemBurg(detail?.burgId ?? null);
  };
  const onSystemEnter = (event: Event) => {
    const burgId = (event as CustomEvent<{ burgId?: number }>).detail?.burgId;
    if (typeof burgId === "number" && Number.isInteger(burgId)) {
      void controller.enterSystemFromSector(burgId);
    }
  };
  const onSystemPlanet = (event: Event) => {
    const detail = (event as CustomEvent<{ burgId?: number; bodyId?: string }>).detail;
    if (typeof detail?.burgId !== "number" || !Number.isInteger(detail.burgId)) return;
    void controller.enterSystemFromSector(detail.burgId, { mode: "globe3d" }).then(() => {
      if (detail.bodyId && (!controller.getState().world || controller.getState().activeBodyId !== detail.bodyId)) {
        return controller.openBody(detail.bodyId);
      }
      return undefined;
    });
  };
  document.addEventListener("astral:system-select", onSystemSelect);
  document.addEventListener("astral:system-enter", onSystemEnter);
  document.addEventListener("astral:system-planet", onSystemPlanet);

  const onStoryStudioOpen = () => storyStudio.open();
  const onStoryPlayOpen = () => {
    const bundle = controller.getState().storyBundle;
    if (bundle) {
      storyStudio.close();
      void playController.loadBundle(bundle, { mode: "play" });
    }
  };
  document.addEventListener("astral:story-studio-open", onStoryStudioOpen);
  document.addEventListener("astral:story-play-open", onStoryPlayOpen);

  let prevPlayMode = playController.getState().mode;
  let lastAutoCoverBundle: ShellState["storyBundle"] = null;
  let autoLoadingCover = false;

  const sync = (state: ShellState) => {
    if (
      !autoLoadingCover &&
      state.storyBundle &&
      state.storyMode === "cover" &&
      state.storyBundle !== lastAutoCoverBundle &&
      playController.getState().bundle !== state.storyBundle
    ) {
      lastAutoCoverBundle = state.storyBundle;
      autoLoadingCover = true;
      storyStudio.close();
      void playController.loadBundle(state.storyBundle, { mode: "cover" }).finally(() => {
        autoLoadingCover = false;
      });
    }
    const playState = playController.getState();
    const isPlayMode = state.storyMode !== "off";
    const isPlayLocked = Boolean(
      state.storyBundle?.meta.playOnly || state.storyMode === "play" || state.storyMode === "cover"
    );
    const hideDrawerForCover = state.storyMode === "cover";

    drawerEl.hidden = hideDrawerForCover || !state.drawerOpen;
    triggerBtn.hidden = hideDrawerForCover || state.drawerOpen;

    const actionsBar = root.querySelector<HTMLElement>(".astral-actions");
    if (actionsBar) actionsBar.hidden = Boolean(state.storyBundle?.meta.playOnly);

    const scaleBaseLabels: Record<ViewScaleLevel, string> = {
      sector: "Sector",
      system: "System",
      planet: "World"
    };

    root.querySelectorAll<HTMLButtonElement>("[data-scale]").forEach(btn => {
      const scale = btn.dataset.scale as ViewScaleLevel;
      const active = state.viewLevel === scale;
      btn.classList.toggle("astral-scalebar__step--active", active);
      btn.setAttribute("aria-current", active ? "step" : "false");
      const leadCount = isPlayMode ? playState.crossScaleLeads[scale] : 0;
      btn.innerHTML =
        leadCount > 0
          ? `${scaleBaseLabels[scale]}<span class="astral-scalebar__lead">${leadCount}</span>`
          : scaleBaseLabels[scale];
      if (state.generating) {
        btn.disabled = true;
      } else if (scale === "system") {
        const canEnterSystem =
          state.viewLevel !== "sector"
            ? Boolean(state.system || state.world)
            : state.selectedSystemBurgId !== null || state.activeSystemBurgId !== null;
        btn.disabled = !canEnterSystem;
        btn.title = canEnterSystem ? "View 3D Solar System" : "Select a star system on the Sector map first";
      } else if (scale === "planet") {
        btn.disabled = state.viewLevel === "system" && !state.world && !state.system?.homeworldId;
        btn.title = "View Planetary World";
      } else {
        btn.disabled = false;
        btn.title = "View 2D Star Sector";
      }
    });

    const effectiveTab: ShellTabId = isPlayLocked && state.activeTab !== "layers" ? "layers" : state.activeTab;

    root.querySelectorAll<HTMLButtonElement>("[data-tab]").forEach(btn => {
      const tabId = btn.dataset.tab as ShellTabId;
      btn.hidden = isPlayLocked && tabId !== "layers";
      const isActive = tabId === effectiveTab;
      btn.classList.toggle("astral-tabs__tab--active", isActive);
      btn.setAttribute("aria-selected", String(isActive));
    });

    (Object.keys(panels) as ShellTabId[]).forEach(tabId => {
      const panel = panels[tabId];
      panel.element.hidden = tabId !== effectiveTab;
      panel.sync(state);
    });

    root.querySelectorAll<HTMLButtonElement>("[data-mode]").forEach(btn => {
      btn.classList.toggle("astral-segmented__option--active", btn.dataset.mode === state.mode);
    });

    const inSystem = state.viewLevel === "system" && Boolean(state.system);
    const offHome =
      state.viewLevel === "planet" &&
      Boolean(state.system && state.activeBodyId && state.activeBodyId !== state.system.homeworldId);
    const inSectorPlanet = state.viewLevel === "planet" && state.hasSector;
    breadcrumbEl.hidden = !inSystem && !offHome && !inSectorPlanet;
    if (!breadcrumbEl.hidden) {
      const activeId = state.activeBodyId ?? state.system?.homeworldId;
      const active = activeId ? state.system?.bodies.find(body => body.id === activeId) : undefined;
      if (inSystem && state.system) {
        const sysName = state.system.name ?? active?.name ?? "Solar System";
        breadcrumbWhereEl.textContent = "System";
        breadcrumbNameEl.textContent = [state.systemBanner, sysName].filter(Boolean).join(", ");
      } else {
        breadcrumbWhereEl.textContent = active?.kind === "moon" ? "Moon" : "World";
        breadcrumbNameEl.textContent = [state.systemBanner, active?.name ?? state.spec.seed].filter(Boolean).join(", ");
      }
    }

    const selectedId = state.selectedBodyId;
    const selectedBody = selectedId ? state.system?.bodies.find(body => body.id === selectedId) : undefined;
    const selectedBelt =
      selectedId && !selectedBody ? state.system?.belts.find(belt => belt.id === selectedId) : undefined;
    const selectedStructure =
      selectedId && !selectedBody && !selectedBelt
        ? state.system?.structures.find(structure => structure.id === selectedId)
        : undefined;
    const pick: InspectedPick | null =
      state.inspectedPick ??
      (selectedBody
        ? ({ kind: "body", body: selectedBody, clientX: 0, clientY: 0 } as SystemPick)
        : selectedBelt
          ? ({ kind: "belt", belt: selectedBelt, clientX: 0, clientY: 0 } as SystemPick)
          : selectedStructure
            ? ({ kind: "structure", structure: selectedStructure, clientX: 0, clientY: 0 } as SystemPick)
            : null);
    const portal = state.selectedPortalId
      ? state.system?.portals.find(entry => entry.id === state.selectedPortalId)
      : undefined;
    if (isPlayLocked && (state.storyBundle?.declarations.spoilerPolicy.hideRawEntityNotes ?? true)) {
      inspectorEl.hidden = true;
    } else if (portal && state.system) {
      inspectorEl.hidden = false;
      const nodeNames = new Map(listSystemNodes(state.system).map(node => [node.id, node.name]));
      const fromName = nodeNames.get(portal.fromBodyId) ?? portal.fromBodyId;
      const toName = nodeNames.get(portal.toBodyId) ?? portal.toBodyId;
      inspectorEl.innerHTML = `
        <div class="astral-caption">Portal</div>
        <div class="astral-inspector__title">${escapeHtml(portal.name ?? `${fromName} ↔ ${toName}`)}</div>
        <div class="astral-inspector__grid">
          <span class="astral-inspector__key">From</span><span>${escapeHtml(fromName)}</span>
          <span class="astral-inspector__key">To</span><span>${escapeHtml(toName)}</span>
        </div>
        <div class="astral-field">
          <label class="astral-field__label">Name</label>
          <input type="text" class="astral-control" data-portal-name value="${escapeHtml(portal.name ?? "")}" placeholder="Portal name..." />
        </div>
        <div class="astral-row">
          <button type="button" class="astral-btn astral-btn--primary" data-portal-action="rename" data-portal-id="${portal.id}">Rename</button>
          <button type="button" class="astral-btn" data-portal-action="remove" data-portal-id="${portal.id}">Remove</button>
        </div>`;
    } else if (pick) {
      inspectorEl.hidden = false;
      inspectorEl.innerHTML = formatInspectorHtml(pick, controller);
    } else if (state.viewLevel === "sector" && state.selectedSystemBurgId !== null) {
      const systemHtml = formatSystemBurgInspectorHtml(state.selectedSystemBurgId);
      inspectorEl.hidden = !systemHtml;
      inspectorEl.innerHTML = systemHtml;
    } else {
      inspectorEl.hidden = true;
    }

    if (state.generating) {
      modalEl.hidden = false;
      modalStepEl.textContent = state.progress?.label ?? "Loading Engine";
      const pct = state.progress?.pct ?? 0;
      modalPctEl.textContent = `${pct}%`;
      modalFillEl.style.width = `${pct}%`;
    } else {
      modalEl.hidden = true;
    }

    leaveGuardEl.hidden = !state.leaveGuard;
    if (state.leaveGuard) leaveNameEl.textContent = state.leaveGuard.name;
  };

  const unsubscribe = controller.subscribe(sync);
  const unsubscribePlay = playController.subscribe(playState => {
    if (prevPlayMode === "playtest" && playState.mode === "off" && !playState.playOnly) {
      storyStudio.open();
    }
    prevPlayMode = playState.mode;
    sync(controller.getState());
  });
  const unregisterPersistence = controller.registerPersistence();

  return {
    root,
    viewport,
    controller,
    play: playController,
    studio: storyStudio,
    dispose: () => {
      unregisterPersistence();
      unsubscribePlay();
      unsubscribe();
      storyStudio.dispose();
      playHud.dispose();
      playController.dispose();
      document.removeEventListener("keyup", onKeyUp);
      document.removeEventListener("astral:story-studio-open", onStoryStudioOpen);
      document.removeEventListener("astral:story-play-open", onStoryPlayOpen);
      document.removeEventListener("astral:system-select", onSystemSelect);
      document.removeEventListener("astral:system-enter", onSystemEnter);
      document.removeEventListener("astral:system-planet", onSystemPlanet);
      bridge?.dispose();
      root.remove();
      document.body.classList.remove("astral-shell-active", "astral-boot-loading", "astral-boot-fading");
    }
  };
}
