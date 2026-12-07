import type { OrogenPaletteId, OrogenPhysicalLayer, OrogenSeason } from "@/bridge/orogen-layer-painter";
import type { ChartToggles } from "@/bridge/system/system-chart-layout";
import { ASTRAL_LAYER_TOGGLES } from "@/data/astral-layer-labels";
import { ASTRAL_PRESETS } from "@/data/astral-layers";
import { peopleOf, starClassFor } from "@/model/physical/astral-naming";
import { hookLabelFor } from "@/model/story/dossier";
import type { LayerId, Layers } from "@/renderers/layers";
import { formatBytes, si } from "@/utils/number-utils";
import { escapeHtml } from "@/utils/string-utils";
import type { AstralShellController, SectorStylePresetId, ShellState } from "../shell-state";
import type { TabPanelHandle } from "./create-tab";

const PALETTE_OPTIONS: Array<{ id: OrogenPaletteId; label: string }> = [
  { id: "relief", label: "Relief" },
  { id: "natural", label: "Natural Earth" },
  { id: "topographic", label: "Topographic" },
  { id: "swiss", label: "Swiss" },
  { id: "satellite", label: "Satellite Palette" },
  { id: "etopo", label: "ETOPO" },
  { id: "antique", label: "Antique Atlas" },
  { id: "grey", label: "Monochrome" }
];

const PHYSICAL_LAYERS: Array<{ id: OrogenPhysicalLayer; label: string }> = [
  { id: "satellite", label: "Satellite" },
  { id: "heightmap", label: "Heightmap" },
  { id: "koppen", label: "Köppen Climate" },
  { id: "temperature", label: "Temperature" },
  { id: "rain", label: "Precipitation" },
  { id: "wind", label: "Winds & Pressure" },
  { id: "currents", label: "Ocean Currents" },
  { id: "geoRocks", label: "Surface Rocks" },
  { id: "geoDeposits", label: "Mineral Deposits" },
  { id: "farmLand", label: "Farmland" },
  { id: "farmSoil", label: "Soil Fertility" }
];

const SEASONAL_LAYERS = new Set<OrogenPhysicalLayer>(["satellite", "temperature", "rain", "wind", "currents"]);

const DEPOSIT_PICKS: Array<{ id: string; label: string }> = [
  { id: "all", label: "All Metals" },
  { id: "m.gold", label: "Gold" },
  { id: "m.copper", label: "Copper" },
  { id: "m.iron", label: "Iron" },
  { id: "m.tin", label: "Tin" },
  { id: "coal", label: "Coal" },
  { id: "m.oilGas", label: "Oil & Gas" },
  { id: "salt", label: "Salt" },
  { id: "kimberlite", label: "Diamonds" }
];

const FMG_OVERLAY_LAYERS: Array<{ id: LayerId; label: string }> = [
  { id: "states", label: "States" },
  { id: "borders", label: "Borders" },
  { id: "provinces", label: "Provinces" },
  { id: "cultures", label: "Cultures" },
  { id: "religions", label: "Religions" },
  { id: "routes", label: "Routes" },
  { id: "burgIcons", label: "Burgs" },
  { id: "labels", label: "Labels" },
  { id: "military", label: "Military" },
  { id: "markers", label: "Markers" },
  { id: "zones", label: "Zones" },
  { id: "factions", label: "Factions" }
];

const STAR_SWATCH: Record<string, string> = {
  O: "#9bb0ff",
  B: "#aabfff",
  A: "#cad7ff",
  F: "#f8f7ff",
  G: "#fff4ea",
  K: "#ffd2a1",
  M: "#ffcc6f"
};

function stripMnemonicTags(label: string): string {
  return label.replace(/<\/?u>/g, "");
}

function renderSectorSystems(search: string, state: ShellState): string {
  if (typeof pack === "undefined" || !pack?.burgs?.length) {
    return `<li class="astral-caption">Generate a star sector to list its systems.</li>`;
  }
  const needle = search.trim().toLowerCase();
  const matches = pack.burgs.filter(burg => {
    if (!burg?.i || burg.removed) return false;
    if (!needle) return true;
    const { class: starClass } = starClassFor(burg);
    const empire = pack.states?.[burg.state ?? 0]?.name ?? "";
    const text = `${burg.name ?? ""} ${starClass} ${empire}`.toLowerCase();
    return text.includes(needle);
  });
  if (!matches.length) {
    return `<li class="astral-caption">No star systems match “${escapeHtml(search)}”.</li>`;
  }
  return matches
    .slice(0, 200)
    .map(burg => {
      const { class: starClass } = starClassFor(burg);
      const empire = pack.states?.[burg.state ?? 0]?.name || "Independent";
      const active = burg.i === state.selectedSystemBurgId || burg.i === state.activeSystemBurgId;
      const swatch = STAR_SWATCH[starClass] ?? "#fff4ea";
      const badge = burg.capital ? "Core" : burg.port ? "Shipyard" : "";
      const hook = hookLabelFor(burg.i);
      const badges = [
        badge ? `<span class="astral-body-list__badge">${badge}</span>` : "",
        hook ? `<span class="astral-body-list__badge astral-body-list__badge--hook">${escapeHtml(hook)}</span>` : ""
      ].join("");
      return /* html */ `<li>
        <button type="button" class="astral-body-list__row${active ? " astral-body-list__row--active" : ""}" data-sector-burg="${burg.i}">
          <span class="astral-body-list__swatch" style="background:${swatch}"></span>
          <span class="astral-body-list__text">
            <span class="astral-body-list__name">${escapeHtml(burg.name ?? `System ${burg.i}`)}</span>
            <span class="astral-body-list__meta">${escapeHtml(starClass)}-class · ${escapeHtml(empire)} · ${si(peopleOf(burg))}</span>
          </span>
          ${badges ? `<span class="astral-body-list__badges">${badges}</span>` : ""}
        </button>
      </li>`;
    })
    .join("");
}

export function createLayersTab(controller: AstralShellController): TabPanelHandle {
  const root = document.createElement("div");
  root.className = "astral-tabs__panel";
  root.dataset.panel = "layers";

  root.innerHTML = /* html */ `
    <div class="astral-tabs__panel" data-scale-panel="sector">
      <div class="astral-section astral-fold">
        <button type="button" class="astral-fold__toggle" aria-expanded="true">
          <span class="astral-caption">Chart Presets &amp; Style</span>
          <span class="astral-fold__chevron" aria-hidden="true">▾</span>
        </button>
        <div class="astral-fold__body">
          <div class="astral-chip-grid">
            ${Object.entries(ASTRAL_PRESETS)
              .map(
                ([id, preset]) =>
                  `<button type="button" class="astral-btn astral-chip" data-sector-preset="${id}">${escapeHtml(preset.name)}</button>`
              )
              .join("")}
          </div>
          <div class="astral-field">
            <label class="astral-field__label">Base Style</label>
            <div class="astral-segmented astral-segmented--fill">
              <button type="button" class="astral-btn astral-btn--ghost astral-segmented__option" data-sector-style="astral">Astral</button>
              <button type="button" class="astral-btn astral-btn--ghost astral-segmented__option" data-sector-style="astralSchematic">Schematic</button>
            </div>
          </div>
        </div>
      </div>

      <div class="astral-section astral-fold">
        <button type="button" class="astral-fold__toggle" aria-expanded="true">
          <span class="astral-caption">Sector Layers</span>
          <span class="astral-fold__chevron" aria-hidden="true">▾</span>
        </button>
        <div class="astral-fold__body">
          <div class="astral-chip-grid" data-group="sector-layers">
            ${Array.from(ASTRAL_LAYER_TOGGLES.entries())
              .map(
                ([id, item]) =>
                  `<button type="button" class="astral-btn astral-chip" data-sector-layer="${id}">${escapeHtml(stripMnemonicTags(item.label))}</button>`
              )
              .join("")}
          </div>
        </div>
      </div>

      <div class="astral-section astral-fold">
        <button type="button" class="astral-fold__toggle" aria-expanded="true">
          <span class="astral-caption">Star Systems</span>
          <span class="astral-fold__chevron" aria-hidden="true">▾</span>
        </button>
        <div class="astral-fold__body">
          <input type="search" class="astral-control" data-bind="sectorSystemSearch" placeholder="Filter star systems..." />
          <ul class="astral-body-list" data-role="sector-systems"></ul>
        </div>
      </div>

      <div class="astral-section">
        <div class="astral-caption" data-role="sector-chart-report" hidden></div>
        <div class="astral-row">
          <button type="button" class="astral-btn astral-btn--primary astral-btn--block" data-action="sector-chart-save">Save Sector</button>
          <button type="button" class="astral-btn" data-action="sector-chart-load">Load Sector</button>
        </div>
        <input type="file" accept=".sector,.gz,.json,application/gzip,application/json" data-role="sector-file" hidden />
      </div>
    </div>

    <div class="astral-caption" data-role="system-annotations" hidden></div>

    <div class="astral-segmented astral-segmented--fill" data-role="viewport-mode-bar" role="group" aria-label="Viewport mode" hidden>
      <button type="button" class="astral-btn astral-btn--ghost astral-segmented__option" data-mode="globe3d">3D Globe</button>
      <button type="button" class="astral-btn astral-btn--ghost astral-segmented__option" data-mode="map2d">2D Map</button>
    </div>

    <div class="astral-section astral-fold" data-role="chart-controls" hidden>
      <button type="button" class="astral-fold__toggle" aria-expanded="true">
        <span class="astral-caption">System Display</span>
        <span class="astral-fold__chevron" aria-hidden="true">▾</span>
      </button>
      <div class="astral-fold__body">
        <div class="astral-chip-grid astral-chip-grid--3">
          <button type="button" class="astral-btn astral-chip" data-chart-toggle="claims">Claims</button>
          <button type="button" class="astral-btn astral-chip" data-chart-toggle="cultures">Cultures</button>
          <button type="button" class="astral-btn astral-chip" data-chart-toggle="patronage">Patronage</button>
          <button type="button" class="astral-btn astral-chip" data-chart-toggle="lineage">Lineage</button>
          <button type="button" class="astral-btn astral-chip" data-chart-toggle="lanes">Lanes</button>
          <button type="button" class="astral-btn astral-chip" data-chart-toggle="moons">Moons</button>
          <button type="button" class="astral-btn astral-chip" data-chart-toggle="orbits">Orbits</button>
          <button type="button" class="astral-btn astral-chip" data-chart-toggle="zones">Zones</button>
          <button type="button" class="astral-btn astral-chip" data-chart-toggle="labels">Labels</button>
        </div>
        <div class="astral-row">
          <button type="button" class="astral-btn astral-chip" data-action="portal-add" title="Click two worlds to link them with a portal">Add portal</button>
          <button type="button" class="astral-btn astral-btn--block" data-action="chart-fit">Fit chart</button>
        </div>
      </div>
    </div>

    <div class="astral-tabs__panel" data-scale-panel="planet" hidden>
      <div class="astral-section astral-fold">
        <button type="button" class="astral-fold__toggle" aria-expanded="true">
          <span class="astral-caption" data-role="phys-section-title">Physical World (Orogen V2)</span>
          <span class="astral-fold__chevron" aria-hidden="true">▾</span>
        </button>
        <div class="astral-fold__body">
          <div class="astral-row" data-role="orogen-layer-row">
            <button type="button" class="astral-btn astral-chip" data-phys="terrain">Terrain Relief</button>
            <select class="astral-control" data-bind="palette" aria-label="Terrain Palette">
              ${PALETTE_OPTIONS.map(p => `<option value="${p.id}">${p.label}</option>`).join("")}
            </select>
          </div>

          <div class="astral-chip-grid" data-role="orogen-layer-grid">
            ${PHYSICAL_LAYERS.map(
              layer =>
                `<button type="button" class="astral-btn astral-chip" data-phys="${layer.id}">${layer.label}</button>`
            ).join("")}
          </div>

          <div class="astral-chip-grid">
            <button type="button" class="astral-btn astral-chip" data-toggle="shaded">Hillshade Relief</button>
            <button type="button" class="astral-btn astral-chip" data-toggle="clouds">Satellite Clouds (3D)</button>
            <button type="button" class="astral-btn astral-chip" data-toggle="rotate">Auto-Rotate Globe</button>
          </div>

          <div class="astral-field" data-role="season-box" hidden>
            <label class="astral-field__label">Season</label>
            <div class="astral-segmented astral-segmented--fill" data-group="season">
              <button type="button" class="astral-btn astral-btn--ghost astral-segmented__option" data-season="year">Year</button>
              <button type="button" class="astral-btn astral-btn--ghost astral-segmented__option" data-season="jan">Jan</button>
              <button type="button" class="astral-btn astral-btn--ghost astral-segmented__option" data-season="jul">Jul</button>
            </div>
          </div>

          <div class="astral-field" data-role="deposit-box" hidden>
            <label class="astral-field__label">Mineral Deposit Filter</label>
            <select class="astral-control" data-bind="depositPick">
              ${DEPOSIT_PICKS.map(d => `<option value="${d.id}">${d.label}</option>`).join("")}
            </select>
          </div>
        </div>
      </div>

      <div class="astral-section astral-fold">
        <button type="button" class="astral-fold__toggle" aria-expanded="true">
          <span class="astral-caption">Civilization &amp; RPG Overlays (FMG)</span>
          <span class="astral-fold__chevron" aria-hidden="true">▾</span>
        </button>
        <div class="astral-fold__body">
          <div class="astral-chip-grid" data-group="fmg">
            ${FMG_OVERLAY_LAYERS.map(
              layer =>
                `<button type="button" class="astral-btn astral-chip" data-fmg-layer="${layer.id}">${layer.label}</button>`
            ).join("")}
          </div>
          <div class="astral-field">
            <label class="astral-field__label">Overlay Opacity</label>
            <input type="range" class="astral-range" data-bind="overlayOpacity" min="0" max="1" step="0.05" />
            <input type="number" class="astral-number" data-number="overlayOpacity" min="0" max="1" step="0.05" />
          </div>
          <div class="astral-row">
            <button type="button" class="astral-btn" data-action="overlays-on">Default Overlays</button>
            <button type="button" class="astral-btn" data-action="overlays-off">Clear Overlays</button>
          </div>
        </div>
      </div>
    </div>
  `;

  root.querySelectorAll<HTMLButtonElement>("[data-sector-preset]").forEach(btn => {
    btn.addEventListener("click", () => {
      if (btn.dataset.sectorPreset) void controller.setSectorPreset(btn.dataset.sectorPreset);
    });
  });

  root.querySelectorAll<HTMLButtonElement>("[data-sector-style]").forEach(btn => {
    btn.addEventListener("click", () => {
      if (btn.dataset.sectorStyle) {
        void controller.setSectorStylePreset(btn.dataset.sectorStyle as SectorStylePresetId);
      }
    });
  });

  root.querySelectorAll<HTMLButtonElement>("[data-sector-layer]").forEach(btn => {
    btn.addEventListener("click", () => {
      if (btn.dataset.sectorLayer) controller.toggleFmgLayer(btn.dataset.sectorLayer as LayerId);
    });
  });

  const sectorSearchInput = root.querySelector<HTMLInputElement>('[data-bind="sectorSystemSearch"]')!;
  const sectorSystemsList = root.querySelector<HTMLElement>('[data-role="sector-systems"]')!;
  sectorSearchInput.addEventListener("input", () => {
    sectorSystemsList.innerHTML = renderSectorSystems(sectorSearchInput.value, controller.getState());
  });
  sectorSystemsList.addEventListener("click", event => {
    const row = (event.target as HTMLElement).closest<HTMLButtonElement>("[data-sector-burg]");
    if (!row?.dataset.sectorBurg) return;
    void controller.enterSystemFromSector(Number(row.dataset.sectorBurg));
  });

  root.querySelectorAll<HTMLButtonElement>("[data-phys]").forEach(btn => {
    btn.addEventListener("click", () => {
      controller.setPhysicalLayerId(btn.dataset.phys as OrogenPhysicalLayer);
    });
  });

  root.querySelectorAll<HTMLButtonElement>("[data-toggle]").forEach(btn => {
    btn.addEventListener("click", () => {
      const state = controller.getState();
      if (btn.dataset.toggle === "shaded") controller.setPhysicalLayer({ shaded: !state.painter.shaded });
      else if (btn.dataset.toggle === "clouds") controller.setCloudsEnabled(!state.cloudsEnabled);
      else controller.setAutoRotate(!state.autoRotate);
    });
  });

  root.querySelectorAll<HTMLButtonElement>("[data-season]").forEach(btn => {
    btn.addEventListener("click", () => {
      controller.setSeason(btn.dataset.season as OrogenSeason);
    });
  });

  const depositSelect = root.querySelector<HTMLSelectElement>('[data-bind="depositPick"]')!;
  depositSelect.addEventListener("change", () => {
    controller.setPhysicalLayer({ depositPick: depositSelect.value });
  });

  const paletteSelect = root.querySelector<HTMLSelectElement>('[data-bind="palette"]')!;
  paletteSelect.addEventListener("change", () => {
    controller.setPalette(paletteSelect.value as OrogenPaletteId);
  });

  const sectorFile = root.querySelector<HTMLInputElement>('[data-role="sector-file"]')!;
  sectorFile.addEventListener("change", () => {
    const file = sectorFile.files?.[0];
    if (file) void controller.importSector(file);
    sectorFile.value = "";
  });
  const chartSaveButton = root.querySelector<HTMLButtonElement>('[data-action="sector-chart-save"]')!;
  const chartLoadButton = root.querySelector<HTMLButtonElement>('[data-action="sector-chart-load"]')!;
  const chartReportEl = root.querySelector<HTMLElement>('[data-role="sector-chart-report"]')!;
  chartSaveButton.addEventListener("click", () => {
    void controller.exportSector();
  });
  chartLoadButton.addEventListener("click", () => {
    sectorFile.value = "";
    sectorFile.click();
  });

  root.querySelectorAll<HTMLButtonElement>("[data-chart-toggle]").forEach(btn => {
    btn.addEventListener("click", () => {
      const key = btn.dataset.chartToggle as keyof ChartToggles;
      controller.setChartToggle({ [key]: !controller.getState().chartToggles[key] });
    });
  });
  root.querySelector<HTMLButtonElement>('[data-action="chart-fit"]')?.addEventListener("click", () => {
    controller.fitChart();
  });
  const portalAddBtn = root.querySelector<HTMLButtonElement>('[data-action="portal-add"]')!;
  portalAddBtn.addEventListener("click", () => {
    controller.setPortalPlacing(!controller.getState().portalPlacing);
  });

  root.querySelectorAll<HTMLButtonElement>("[data-fmg-layer]").forEach(btn => {
    btn.addEventListener("click", () => {
      controller.toggleFmgLayer(btn.dataset.fmgLayer as LayerId);
    });
  });

  const opacitySlider = root.querySelector<HTMLInputElement>('[data-bind="overlayOpacity"]')!;
  const opacityNumber = root.querySelector<HTMLInputElement>('[data-number="overlayOpacity"]')!;
  opacitySlider.addEventListener("input", () => {
    opacityNumber.value = opacitySlider.value;
    controller.setOverlayOpacity(Number(opacitySlider.value));
  });
  opacityNumber.addEventListener("input", () => {
    const value = opacityNumber.valueAsNumber;
    if (!Number.isFinite(value)) return;
    opacitySlider.value = String(value);
    controller.setOverlayOpacity(value);
  });
  opacityNumber.addEventListener("change", () => {
    const value = opacityNumber.valueAsNumber;
    if (Number.isFinite(value)) opacityNumber.value = String(Math.min(1, Math.max(0, value)));
  });

  root.querySelector<HTMLButtonElement>('[data-action="overlays-on"]')!.addEventListener("click", () => {
    controller.setFmgOverlaysVisible(true);
  });
  root.querySelector<HTMLButtonElement>('[data-action="overlays-off"]')!.addEventListener("click", () => {
    controller.setFmgOverlaysVisible(false);
  });

  const sectorPanel = root.querySelector<HTMLElement>('[data-scale-panel="sector"]')!;
  const planetPanel = root.querySelector<HTMLElement>('[data-scale-panel="planet"]')!;
  const viewportModeBar = root.querySelector<HTMLElement>('[data-role="viewport-mode-bar"]')!;
  const chartControls = root.querySelector<HTMLElement>('[data-role="chart-controls"]')!;
  const orogenLayerRow = root.querySelector<HTMLElement>('[data-role="orogen-layer-row"]')!;
  const orogenLayerGrid = root.querySelector<HTMLElement>('[data-role="orogen-layer-grid"]')!;
  const physSectionTitle = root.querySelector<HTMLElement>('[data-role="phys-section-title"]')!;
  const seasonBox = root.querySelector<HTMLElement>('[data-role="season-box"]')!;
  const depositBox = root.querySelector<HTMLElement>('[data-role="deposit-box"]')!;
  const annotationsEl = root.querySelector<HTMLElement>('[data-role="system-annotations"]')!;
  let sectorListSignature = "";

  const sync = (state: ShellState) => {
    const scale = state.viewLevel;
    const chartMode = scale === "system" && state.mode === "chart2d";
    sectorPanel.hidden = scale !== "sector";
    planetPanel.hidden = scale !== "planet";
    viewportModeBar.hidden = scale === "sector";
    chartControls.hidden = !chartMode;

    const modeButtons = [...viewportModeBar.querySelectorAll<HTMLButtonElement>("[data-mode]")];
    const secondary = modeButtons.find(btn => btn.dataset.mode === "map2d" || btn.dataset.mode === "chart2d");
    if (secondary) {
      secondary.dataset.mode = scale === "system" ? "chart2d" : "map2d";
      secondary.textContent = scale === "system" ? "2D Chart" : "2D Map";
    }
    const primary = modeButtons.find(btn => btn.dataset.mode === "globe3d");
    if (primary) primary.textContent = scale === "system" ? "3D Orrery" : "3D Globe";

    root.querySelectorAll<HTMLButtonElement>("[data-chart-toggle]").forEach(btn => {
      const key = btn.dataset.chartToggle as keyof ChartToggles;
      btn.classList.toggle("astral-chip--active", state.chartToggles[key]);
    });
    portalAddBtn.classList.toggle("astral-chip--active", state.portalPlacing);
    portalAddBtn.disabled = state.generating || !state.system;
    portalAddBtn.title = state.portalPlacing
      ? "Placing: click two worlds (click again to cancel)"
      : "Click two worlds to link them with a portal";

    root.querySelectorAll<HTMLButtonElement>("[data-sector-preset]").forEach(btn => {
      btn.classList.toggle("astral-chip--active", btn.dataset.sectorPreset === state.sectorPreset);
    });
    root.querySelectorAll<HTMLButtonElement>("[data-sector-style]").forEach(btn => {
      btn.classList.toggle("astral-segmented__option--active", btn.dataset.sectorStyle === state.sectorStylePreset);
    });
    const registry = (globalThis as { Layers?: typeof Layers }).Layers;
    root.querySelectorAll<HTMLButtonElement>("[data-sector-layer]").forEach(btn => {
      const id = btn.dataset.sectorLayer as LayerId;
      const on = Boolean(registry?.has(id) && registry.isOn(id));
      btn.classList.toggle("astral-chip--active", on);
    });
    if (scale === "sector") {
      const burgCount = typeof pack !== "undefined" && pack?.burgs ? pack.burgs.length : 0;
      const nextSig = [
        state.sectorSeed,
        state.hasSector ? "1" : "0",
        burgCount,
        state.selectedSystemBurgId ?? "",
        state.activeSystemBurgId ?? "",
        sectorSearchInput.value
      ].join("|");
      if (nextSig !== sectorListSignature) {
        sectorListSignature = nextSig;
        sectorSystemsList.innerHTML = renderSectorSystems(sectorSearchInput.value, state);
      }
    }

    chartSaveButton.disabled = state.generating;
    chartLoadButton.disabled = state.generating;
    chartReportEl.hidden = scale !== "sector" || (!state.hasSector && !state.sectorExport);
    if (!chartReportEl.hidden) {
      const saved = state.sectorExport;
      chartReportEl.textContent = saved
        ? `${saved.systems} systems · last save ${formatBytes(saved.bytes)} → ${formatBytes(saved.compressed)}${
            saved.worlds ? ` · ${saved.worlds} snapshots` : ""
          }`
        : "The chart and every visited system are saved in one .sector.gz";
    }

    const luminosity = state.system?.star?.primary.luminosity;
    annotationsEl.hidden = scale === "sector" || !luminosity;
    if (luminosity) {
      const hzIn = (0.95 * Math.sqrt(luminosity)).toFixed(2);
      const hzOut = (1.37 * Math.sqrt(luminosity)).toFixed(2);
      const snow = (2.7 * Math.sqrt(luminosity)).toFixed(2);
      annotationsEl.textContent = `Habitable zone ${hzIn}–${hzOut} AU · snow line ${snow} AU`;
    }

    const isTerran = state.planetType === "terran";
    orogenLayerRow.hidden = !isTerran;
    orogenLayerGrid.hidden = !isTerran;
    physSectionTitle.textContent = isTerran ? "Physical World (Orogen V2)" : "Planetary Globe";

    root.querySelectorAll<HTMLButtonElement>("[data-phys]").forEach(btn => {
      btn.classList.toggle("astral-chip--active", btn.dataset.phys === state.painter.layer);
    });

    root.querySelectorAll<HTMLButtonElement>("[data-toggle]").forEach(btn => {
      const on =
        btn.dataset.toggle === "shaded"
          ? state.painter.shaded
          : btn.dataset.toggle === "clouds"
            ? state.cloudsEnabled
            : state.autoRotate;
      btn.classList.toggle("astral-chip--active", on);
    });

    seasonBox.hidden = !isTerran || !SEASONAL_LAYERS.has(state.painter.layer);
    root.querySelectorAll<HTMLButtonElement>("[data-season]").forEach(btn => {
      btn.classList.toggle("astral-segmented__option--active", btn.dataset.season === state.painter.season);
    });

    depositBox.hidden = !isTerran || state.painter.layer !== "geoDeposits";
    depositSelect.value = state.painter.depositPick;
    paletteSelect.value = state.painter.palette;

    opacitySlider.value = String(state.overlayOpacity);
    if (document.activeElement !== opacityNumber) opacityNumber.value = opacitySlider.value;

    root.querySelectorAll<HTMLButtonElement>("[data-fmg-layer]").forEach(btn => {
      const id = btn.dataset.fmgLayer as LayerId;
      const on = Boolean(registry?.has(id) && registry.isOn(id));
      btn.classList.toggle("astral-chip--active", on);
    });
  };

  return { element: root, sync };
}
