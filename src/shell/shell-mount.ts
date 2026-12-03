import type { GlobePickResult } from "@/bridge/globe-stage";
import { ViewportModeBridge } from "@/bridge/viewport-mode-bridge";
import { Controllers } from "@/controllers";
import "./shell.css";
import { type AstralShellController, astralShell, type ShellState, type ShellTabId } from "./shell-state";
import { createCreateTab, type TabPanelHandle } from "./tabs/create-tab";
import { createEditorsTab } from "./tabs/editors-tab";
import { createLayersTab } from "./tabs/layers-tab";

export interface MountedShell {
  root: HTMLElement;
  viewport: HTMLElement;
  controller: AstralShellController;
  dispose: () => void;
}

function formatInspectorHtml(pick: GlobePickResult): string {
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
    <header class="astral-panel astral-topbar">
      <div class="astral-topbar__brand">
        <span class="astral-topbar__dot"></span>
        <span>Astral Cartographer</span>
        <span class="astral-topbar__world" data-role="world-title">No planet</span>
      </div>

      <div class="astral-segmented" role="group" aria-label="Viewport mode">
        <button
          type="button"
          data-mode="globe3d"
          class="astral-btn astral-btn--ghost astral-segmented__option astral-segmented__option--active"
        >3D Globe</button>
        <button
          type="button"
          data-mode="map2d"
          class="astral-btn astral-btn--ghost astral-segmented__option"
        >2D Map</button>
      </div>

      <div class="astral-topbar__actions">
        <button type="button" class="astral-btn" data-io="save">Save</button>
        <button type="button" class="astral-btn" data-io="load">Load</button>
        <button type="button" class="astral-btn" data-io="export">Export</button>
        <button type="button" class="astral-btn" data-io="search" title="Search (Space)">Search</button>
      </div>
    </header>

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
      <div class="astral-drawer__body" data-role="tab-body"></div>
    </aside>

    <section id="astral-inspector" class="astral-panel astral-inspector" hidden></section>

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

  const triggerBtn = root.querySelector<HTMLButtonElement>("#astral-drawer-trigger")!;
  const drawerEl = root.querySelector<HTMLElement>("#astral-drawer")!;
  const hideBtn = root.querySelector<HTMLButtonElement>("#astral-drawer-hide")!;
  const inspectorEl = root.querySelector<HTMLElement>("#astral-inspector")!;
  const modalEl = root.querySelector<HTMLElement>(".astral-modal")!;
  const modalStepEl = root.querySelector<HTMLElement>('[data-role="progress-step"]')!;
  const modalPctEl = root.querySelector<HTMLElement>('[data-role="progress-pct"]')!;
  const modalFillEl = root.querySelector<HTMLElement>('[data-role="progress-fill"]')!;
  const worldTitleEl = root.querySelector<HTMLElement>('[data-role="world-title"]')!;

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
      controller.setDrawerOpen(false);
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

    worldTitleEl.textContent = state.world
      ? `${state.spec.seed} · ${state.world.spec.quality}`
      : `${state.spec.seed} (pending)`;

    if (state.inspectedPick) {
      inspectorEl.hidden = false;
      inspectorEl.innerHTML = formatInspectorHtml(state.inspectedPick);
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
