import type { SystemPick } from "@/bridge/globe-stage";
import { archetypeLabel } from "@/bridge/system/system-look";
import { ViewportModeBridge } from "@/bridge/viewport-mode-bridge";
import { Controllers } from "@/controllers";
import type { CelestialBody } from "@/model/system/solar-system";
import { escapeHtml } from "@/utils/string-utils";
import "./shell.css";
import {
  type AstralShellController,
  astralShell,
  type InspectedPick,
  type ShellState,
  type ShellTabId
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

function formatBodyInspectorHtml(body: CelestialBody, controller: AstralShellController): string {
  const astro = body.astro;
  const radiusKm = typeof astro.radius === "number" ? (astro.radius < 500 ? astro.radius * 1000 : astro.radius) : null;
  const orbit =
    body.kind === "planet"
      ? `${body.orbit.semiMajorAxisAU.toFixed(2)} AU${body.orbit.periodDays ? ` · ${Math.round(body.orbit.periodDays).toLocaleString()} d` : ""}`
      : `moon of ${body.parentId ?? "a planet"}`;
  const moons = astro.kind === "planet" ? astro.moons.length : 0;
  const giant = body.archetype === "gas_giant" || (astro.kind === "planet" && astro.subtype === "Neptune-like");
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
    ${actions}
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
          controller.setInspectedPick(pick);
          void controller.openBody(pick.body.id);
          return;
        }
        controller.setInspectedPick(pick);
      },
      onSurveyProgress: (done, total) => controller.setSurveyProgress(done, total),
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
      <span class="astral-breadcrumb__where" data-role="breadcrumb-where">Solar System</span>
      <span class="astral-breadcrumb__name" data-role="breadcrumb-name"></span>
      <button type="button" class="astral-btn astral-breadcrumb__action" data-action="system-return">◀ Return to planet</button>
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
  const breadcrumbWhereEl = root.querySelector<HTMLElement>('[data-role="breadcrumb-where"]')!;
  const breadcrumbNameEl = root.querySelector<HTMLElement>('[data-role="breadcrumb-name"]')!;
  const breadcrumbActionEl = root.querySelector<HTMLButtonElement>('[data-action="system-return"]')!;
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
    if (state.viewLevel === "system") controller.returnToPlanet();
    else if (state.system) void controller.openBody(state.system.homeworldId);
  });

  inspectorEl.addEventListener("click", event => {
    const target = event.target as HTMLElement;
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

  const sync = (state: ShellState) => {
    drawerEl.hidden = !state.drawerOpen;
    triggerBtn.hidden = state.drawerOpen;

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
      !inSystem && Boolean(state.system && state.activeBodyId && state.activeBodyId !== state.system.homeworldId);
    breadcrumbEl.hidden = !inSystem && !offHome;
    if (!breadcrumbEl.hidden && state.system) {
      const activeId = state.activeBodyId ?? state.system.homeworldId;
      const active = state.system.bodies.find(body => body.id === activeId);
      breadcrumbWhereEl.textContent = inSystem ? "Solar System" : "World";
      breadcrumbNameEl.textContent = active?.name ?? "";
      breadcrumbActionEl.textContent = inSystem ? "◀ Return to planet" : "◀ Homeworld";
    }

    const selectedBody = state.selectedBodyId
      ? state.system?.bodies.find(body => body.id === state.selectedBodyId)
      : undefined;
    const pick: InspectedPick | null =
      state.inspectedPick ??
      (selectedBody ? ({ kind: "body", body: selectedBody, clientX: 0, clientY: 0 } as SystemPick) : null);
    if (pick) {
      inspectorEl.hidden = false;
      inspectorEl.innerHTML = formatInspectorHtml(pick, controller);
    } else {
      inspectorEl.hidden = true;
    }

    if (state.generating) {
      modalEl.hidden = false;
      modalStepEl.textContent = state.progress?.label ?? "Generating planet...";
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
      bridge?.dispose();
      root.remove();
      document.body.classList.remove("astral-shell-active");
    }
  };
}
