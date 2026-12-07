import type { SystemPick } from "@/bridge/globe-stage";
import { archetypeLabel } from "@/bridge/system/system-look";
import type { SystemModel } from "@/bridge/system/system-model";
import { ViewportModeBridge } from "@/bridge/viewport-mode-bridge";
import { Controllers } from "@/controllers";
import { getSettingDevelopment, getSettingEras, getSettingPack } from "@/data/settings";
import { peopleOf, starClassFor } from "@/model/physical/astral-naming";
import { buildDossier, dossierSalt, keepDossier, keptDossier, rerollDossier } from "@/model/story/dossier";
import type { CelestialBody } from "@/model/system/solar-system";
import type { BodySettlementRole, BodySociety, ResolvedSystemRegime } from "@/model/system/system-society";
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
import { createCreateTab, type TabPanelHandle } from "./tabs/create-tab";
import { createEditorsTab } from "./tabs/editors-tab";
import { createLayersTab } from "./tabs/layers-tab";

export interface MountedShell {
  root: HTMLElement;
  viewport: HTMLElement;
  controller: AstralShellController;
  dispose: () => void;
}

const ROLE_LABELS: Record<BodySettlementRole, string> = {
  cradle: "Cradle World",
  colony_multi: "Major Colony",
  charter: "Charter Frontier",
  native_romantic: "Planetary Romance",
  outpost: "Outpost",
  ruins: "Shattered Ruins"
};

const REGIME_LABELS: Record<ResolvedSystemRegime, string> = {
  nearFuture: "Near-Future",
  swordAndPlanet: "Sword & Planet",
  sectorColony: "Sector Imperial",
  shattered: "Shattered"
};

function formatBodySocietyHtml(system: SystemModel, bodySociety: BodySociety): string {
  const society = system.society;
  if (!society) return "";
  const cultureMap = new Map(society.cultures.map(c => [c.id, c]));
  const bodyMap = new Map(system.bodies.map(b => [b.id, b.name]));

  const cultureItems = bodySociety.cultures.slice(0, 3).map(share => {
    const rec = cultureMap.get(share.cultureId);
    if (!rec) return "";
    const parent = rec.parentCultureId ? cultureMap.get(rec.parentCultureId) : undefined;
    const lineage = parent ? ` (from ${parent.name})` : "";
    const floorTag = rec.belowFloor ? " [low-tech]" : "";
    return `${rec.name}${lineage}${floorTag}`;
  });
  const extraCultures = bodySociety.cultures.length > 3 ? ` +${bodySociety.cultures.length - 3}` : "";
  const culturesText = cultureItems.filter(Boolean).join(", ") + extraCultures || "None";

  const polityItems = bodySociety.polities.slice(0, 3).map(p => {
    const origin = p.originBodyId !== bodySociety.bodyId ? bodyMap.get(p.originBodyId) : undefined;
    return origin ? `${p.name} (${origin})` : p.name;
  });
  const extraPolities = bodySociety.polities.length > 3 ? ` +${bodySociety.polities.length - 3}` : "";
  const politiesText =
    polityItems.length > 0
      ? polityItems.join(", ") + extraPolities
      : bodySociety.targetStates > 0
        ? `${bodySociety.targetStates} local polities`
        : "Unclaimed frontier";

  const pack = getSettingPack(society.settingId);
  const eras = getSettingEras(society.settingId);
  const band = getSettingDevelopment(society.settingId);
  const eraRange =
    eras.length > 1 ? `${eras[0]!.name} → ${eras[eras.length - 1]!.name}` : (eras[0]?.name ?? pack.label);
  const bandText = band ? `${eraRange} (${band.min}–${band.max})` : eraRange;

  return /* html */ `
    <div class="astral-inspector__dossier" data-role="body-society">
      <div class="astral-caption">${escapeHtml(ROLE_LABELS[bodySociety.role])} · ${escapeHtml(REGIME_LABELS[society.regime])}</div>
      <div class="astral-inspector__grid">
        <span class="astral-inspector__key">Cultures</span><span>${escapeHtml(culturesText)}</span>
        <span class="astral-inspector__key">Polities</span><span>${escapeHtml(politiesText)}</span>
        <span class="astral-inspector__key">Dev Band</span><span>${escapeHtml(bandText)}</span>
      </div>
    </div>
  `;
}

function formatBodyInspectorHtml(body: CelestialBody, controller: AstralShellController): string {
  const astro = body.astro;
  const radiusKm = typeof astro.radius === "number" ? (astro.radius < 500 ? astro.radius * 1000 : astro.radius) : null;
  const orbit =
    body.kind === "planet"
      ? `${body.orbit.semiMajorAxisAU.toFixed(2)} AU${body.orbit.periodDays ? ` · ${Math.round(body.orbit.periodDays).toLocaleString()} d` : ""}`
      : `moon of ${body.parentId ?? "a planet"}`;
  const moons = astro.kind === "planet" ? astro.moons.length : 0;
  const giant = body.archetype === "gas_giant" || (astro.kind === "planet" && astro.subtype === "Neptune-like");
  const system = controller.getState().system;
  const bodySociety = !giant && system?.society ? system.society.bodies[body.id] : undefined;
  const societyHtml = system && bodySociety ? formatBodySocietyHtml(system, bodySociety) : "";
  const pinned = controller.isPinned(body.id);
  const canPin = controller.canPinBody(body.id);
  const pinAction = giant
    ? ""
    : `<button type="button" class="astral-btn" data-pin-body="${body.id}"${canPin ? "" : " disabled"} title="${
        canPin ? "Save this world's full snapshot into the sector file" : "Open the world first, then pin it"
      }">${pinned ? "Unpin" : "Pin to sector"}</button>`;
  const actions = giant
    ? `<div class="astral-caption">No solid surface</div>`
    : `<div class="astral-row">
        <button type="button" class="astral-btn astral-btn--primary astral-btn--block" data-open-body="${body.id}">Open world</button>
        ${body.archetype === "terran" ? "" : `<button type="button" class="astral-btn" data-terraform-body="${body.id}">Terraform</button>`}
      </div>
      ${pinAction ? `<div class="astral-row">${pinAction}</div>` : ""}`;

  return /* html */ `
    <div class="astral-caption">${escapeHtml(archetypeLabel(body))} · ${body.kind === "moon" ? "Moon" : "Planet"}</div>
    <div class="astral-inspector__title">${escapeHtml(body.name)}</div>
    <div class="astral-inspector__grid astral-inspector__grid--body">
      <span class="astral-inspector__key">Orbit</span><span>${orbit}</span>
      <span class="astral-inspector__key">Radius</span><span>${radiusKm ? `${Math.round(radiusKm).toLocaleString()} km` : "—"}</span>
      <span class="astral-inspector__key">Gravity</span><span>${astro.g} g</span>
      <span class="astral-inspector__key">Surface</span><span>${astro.tempC} °C · ${astro.temp}</span>
      <span class="astral-inspector__key">Atmosphere</span><span>${astro.atmosphere}</span>
      <span class="astral-inspector__key">Water</span><span>${astro.hydrographics}%</span>
      <span class="astral-inspector__key">Habitability</span><span>HI ${astro.HI} — ${astro.description}</span>
      ${moons ? `<span class="astral-inspector__key">Moons</span><span>${moons}</span>` : ""}
    </div>
    ${societyHtml}
    ${actions}
  `;
}

function formatSystemBurgInspectorHtml(burgId: number): string {
  if (typeof pack === "undefined" || !pack?.burgs?.[burgId] || pack.burgs[burgId]!.removed) return "";
  const burg = pack.burgs[burgId]!;
  const { class: starClass, name: starClassName } = starClassFor(burg);
  const stateObj = pack.states?.[burg.state ?? 0];
  const empireName = stateObj?.fullName || stateObj?.name || "Independent";
  const provinceId = pack.cells?.province?.[burg.cell];
  const sectorObj = provinceId ? pack.provinces?.[provinceId] : undefined;
  const sectorName = sectorObj?.fullName || sectorObj?.name || "";
  const cultureName = pack.cultures?.[burg.culture ?? 0]?.name || "Unknown";
  const dossier = buildDossier(burgId, dossierSalt(burgId));
  const kept = keptDossier(burgId) !== null;
  const dossierHtml = dossier
    ? `<div class="astral-inspector__dossier">
        <div class="astral-inspector__dossier-head">
          <button type="button" class="astral-fold__toggle" data-dossier-toggle aria-expanded="false">
            <span class="astral-caption">Dossier${kept ? " · Kept" : ""}</span>
            <span class="astral-fold__chevron" aria-hidden="true">▾</span>
          </button>
          <span class="astral-inspector__dossier-actions">
            <button
              type="button"
              class="astral-btn astral-btn--icon"
              data-dossier-action="reroll"
              data-dossier-burg="${burgId}"
              title="Generate a new dossier from this system's chart facts"
            ><i class="icon-cw"></i></button>
            <button
              type="button"
              class="astral-btn astral-btn--icon"
              data-dossier-action="keep"
              data-dossier-burg="${burgId}"
              title="${kept ? "This dossier is kept in the system's notes" : "Keep this dossier in the system's notes"}"
            ><i class="icon-${kept ? "lock" : "lock-open"}"></i></button>
          </span>
        </div>
        <div class="astral-inspector__dossier-body" data-dossier-body hidden>${dossier.html}</div>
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
    <div class="astral-caption">Star System · ${escapeHtml(starClass)}-class ${escapeHtml(starClassName)}</div>
    <div class="astral-inspector__title">${escapeHtml(burg.name ?? `System ${burgId}`)}</div>
    <div class="astral-inspector__grid">
      <span class="astral-inspector__key">Empire</span><span>${escapeHtml(empireName)}</span>
      ${sectorName ? `<span class="astral-inspector__key">Sector</span><span>${escapeHtml(sectorName)}</span>` : ""}
      <span class="astral-inspector__key">People</span><span>${escapeHtml(cultureName)}</span>
      <span class="astral-inspector__key">Population</span><span>${si(peopleOf(burg))}</span>
      ${features.length ? `<span class="astral-inspector__key">Facilities</span><span>${escapeHtml(features.join(", "))}</span>` : ""}
    </div>
    <div class="astral-row astral-row--split">
      <button type="button" class="astral-btn astral-btn--primary" data-enter-system="${burgId}">Enter System</button>
      <button type="button" class="astral-btn" data-edit-system="${burgId}">System Editor</button>
    </div>
    ${dossierHtml}
  `;
}

function formatInspectorHtml(pick: InspectedPick, controller: AstralShellController): string {
  if (pick.kind === "body") return formatBodyInspectorHtml(pick.body, controller);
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
        if (controller.getState().viewLevel === "system" && !pick) {
          controller.setSelectedBody(null);
        }
        controller.setInspectedPick(pick);
      },
      onChartSelect: bodyId => controller.setSelectedBody(bodyId),
      onPortalCreate: (fromBodyId, toBodyId) => controller.addPortal(fromBodyId, toBodyId),
      onPortalClick: portalId => controller.setSelectedPortal(portalId),
      onBackground: () => controller.clearChartSelection(),
      onSurveyProgress: (done, total) => controller.setSurveyProgress(done, total),
      onBodyPreview: (systemSeed, bodyId, canvas, centerLonDeg, previewKey) =>
        controller.setBodyPreview(systemSeed, bodyId, canvas, centerLonDeg, previewKey),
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
      <span class="astral-breadcrumb__banner" data-role="breadcrumb-banner" hidden></span>
      <div class="astral-breadcrumb__row">
        <span class="astral-breadcrumb__where" data-role="breadcrumb-where">Solar System</span>
        <span class="astral-breadcrumb__name" data-role="breadcrumb-name"></span>
        <button type="button" class="astral-btn astral-breadcrumb__action" data-action="system-return">◀ Return to planet</button>
        <button type="button" class="astral-btn astral-breadcrumb__action" data-action="sector-return" hidden>◀ Back to Sector</button>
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
  const breadcrumbBannerEl = root.querySelector<HTMLElement>('[data-role="breadcrumb-banner"]')!;
  const breadcrumbWhereEl = root.querySelector<HTMLElement>('[data-role="breadcrumb-where"]')!;
  const breadcrumbNameEl = root.querySelector<HTMLElement>('[data-role="breadcrumb-name"]')!;
  const breadcrumbActionEl = root.querySelector<HTMLButtonElement>('[data-action="system-return"]')!;
  const breadcrumbSectorEl = root.querySelector<HTMLButtonElement>('[data-action="sector-return"]')!;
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

  root.querySelector<HTMLButtonElement>('[data-action="system-return"]')?.addEventListener("click", () => {
    const state = controller.getState();
    if (state.viewLevel === "system") {
      if (state.world) controller.returnToPlanet();
      else if (state.system?.homeworldId) void controller.openBody(state.system.homeworldId);
    } else if (state.system && state.activeBodyId && state.activeBodyId !== state.system.homeworldId) {
      void controller.openBody(state.system.homeworldId);
    } else if (state.system || state.world) {
      void controller.zoomToSystem();
    }
  });

  breadcrumbSectorEl.addEventListener("click", () => {
    void controller.returnToSector();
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
    const dossierAction = target.closest<HTMLButtonElement>("[data-dossier-action]");
    if (dossierAction?.dataset.dossierAction && dossierAction.dataset.dossierBurg) {
      const burgId = Number(dossierAction.dataset.dossierBurg);
      if (dossierAction.dataset.dossierAction === "reroll") rerollDossier(burgId);
      else if (dossierAction.dataset.dossierAction === "keep") keepDossier(burgId);
      controller.setSelectedSystemBurg(burgId); // re-renders the dossier with the new reading
      // the user was reading it: the refreshed accordion opens instead of collapsing
      const bodyEl = inspectorEl.querySelector<HTMLElement>("[data-dossier-body]");
      if (bodyEl) bodyEl.hidden = false;
      inspectorEl.querySelector<HTMLElement>("[data-dossier-toggle]")?.setAttribute("aria-expanded", "true");
      return;
    }
    const dossierToggle = target.closest<HTMLElement>("[data-dossier-toggle]");
    if (dossierToggle) {
      const bodyEl = dossierToggle
        .closest(".astral-inspector__dossier")
        ?.querySelector<HTMLElement>("[data-dossier-body]");
      if (bodyEl) {
        bodyEl.hidden = !bodyEl.hidden;
        dossierToggle.setAttribute("aria-expanded", String(!bodyEl.hidden));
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
    const open = target.closest<HTMLButtonElement>("[data-open-body]");
    if (open?.dataset.openBody) {
      void controller.openBody(open.dataset.openBody);
      return;
    }
    const terraform = target.closest<HTMLButtonElement>("[data-terraform-body]");
    if (terraform?.dataset.terraformBody)
      void controller.openBody(terraform.dataset.terraformBody, { terraform: true });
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
      if (controller.getState().leaveGuard) controller.cancelLeave();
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

  const sync = (state: ShellState) => {
    drawerEl.hidden = !state.drawerOpen;
    triggerBtn.hidden = state.drawerOpen;

    root.querySelectorAll<HTMLButtonElement>("[data-scale]").forEach(btn => {
      const scale = btn.dataset.scale as ViewScaleLevel;
      const active = state.viewLevel === scale;
      btn.classList.toggle("astral-scalebar__step--active", active);
      btn.setAttribute("aria-current", active ? "step" : "false");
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

    root.querySelectorAll<HTMLButtonElement>("[data-tab]").forEach(btn => {
      const isActive = btn.dataset.tab === state.activeTab;
      btn.classList.toggle("astral-tabs__tab--active", isActive);
      btn.setAttribute("aria-selected", String(isActive));
    });

    (Object.keys(panels) as ShellTabId[]).forEach(tabId => {
      const panel = panels[tabId];
      panel.element.hidden = tabId !== state.activeTab;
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
    breadcrumbBannerEl.hidden = !state.systemBanner;
    if (state.systemBanner) breadcrumbBannerEl.textContent = state.systemBanner;
    if (!breadcrumbEl.hidden) {
      const activeId = state.activeBodyId ?? state.system?.homeworldId;
      const active = activeId ? state.system?.bodies.find(body => body.id === activeId) : undefined;
      if (inSystem && state.system) {
        breadcrumbWhereEl.textContent = "System";
        breadcrumbNameEl.textContent = state.system.name ?? active?.name ?? "Solar System";
        breadcrumbActionEl.hidden = !state.world && !state.system.homeworldId;
        breadcrumbActionEl.textContent = state.world ? "◀ Return to planet" : "◀ Open Homeworld";
      } else {
        breadcrumbWhereEl.textContent = active?.kind === "moon" ? "Moon" : "World";
        breadcrumbNameEl.textContent = active?.name ?? state.spec.seed;
        if (offHome) {
          breadcrumbActionEl.hidden = false;
          breadcrumbActionEl.textContent = "◀ Homeworld";
        } else if (state.system) {
          breadcrumbActionEl.hidden = false;
          breadcrumbActionEl.textContent = "Zoom out to System";
        } else {
          breadcrumbActionEl.hidden = true;
        }
      }
      breadcrumbSectorEl.hidden = !state.hasSector;
    }

    const selectedBody = state.selectedBodyId
      ? state.system?.bodies.find(body => body.id === state.selectedBodyId)
      : undefined;
    const pick: InspectedPick | null =
      state.inspectedPick ??
      (selectedBody ? ({ kind: "body", body: selectedBody, clientX: 0, clientY: 0 } as SystemPick) : null);
    const portal = state.selectedPortalId
      ? state.system?.portals.find(entry => entry.id === state.selectedPortalId)
      : undefined;
    if (portal && state.system) {
      inspectorEl.hidden = false;
      const fromName = state.system.bodies.find(body => body.id === portal.fromBodyId)?.name ?? portal.fromBodyId;
      const toName = state.system.bodies.find(body => body.id === portal.toBodyId)?.name ?? portal.toBodyId;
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
  const unregisterPersistence = controller.registerPersistence();

  return {
    root,
    viewport,
    controller,
    dispose: () => {
      unregisterPersistence();
      unsubscribe();
      document.removeEventListener("keyup", onKeyUp);
      document.removeEventListener("astral:system-select", onSystemSelect);
      document.removeEventListener("astral:system-enter", onSystemEnter);
      document.removeEventListener("astral:system-planet", onSystemPlanet);
      bridge?.dispose();
      root.remove();
      document.body.classList.remove("astral-shell-active", "astral-boot-loading", "astral-boot-fading");
    }
  };
}
