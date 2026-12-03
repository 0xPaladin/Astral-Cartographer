import type { OrogenPaletteId, OrogenPhysicalLayer, OrogenSeason } from "@/bridge/orogen-layer-painter";
import type { LayerId, Layers } from "@/renderers/layers";
import type { AstralShellController, ShellState } from "../shell-state";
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
  { id: "terrain", label: "Terrain Relief" },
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

const VIEW_FLAGS: Array<{ id: "water" | "byRegime" | "grid"; label: string }> = [
  { id: "water", label: "Rivers & Lakes" },
  { id: "byRegime", label: "Color Rivers by Regime" },
  { id: "grid", label: "Lat/Lon Graticule" }
];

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

export function createLayersTab(controller: AstralShellController): TabPanelHandle {
  const root = document.createElement("div");
  root.className = "astral-tabs__panel";
  root.dataset.panel = "layers";

  root.innerHTML = /* html */ `
    <div class="astral-segmented astral-segmented--fill" role="group" aria-label="Viewport mode">
      <button type="button" class="astral-btn astral-btn--ghost astral-segmented__option" data-mode="globe3d">3D Globe</button>
      <button type="button" class="astral-btn astral-btn--ghost astral-segmented__option" data-mode="map2d">2D Map</button>
    </div>

    <div class="astral-section">
      <div class="astral-caption">Physical World (Orogen V2)</div>
      <div class="astral-chip-grid" data-group="physical">
        ${PHYSICAL_LAYERS.map(
          layer =>
            `<button type="button" class="astral-btn astral-chip" data-phys="${layer.id}">${layer.label}</button>`
        ).join("")}
      </div>

      <div class="astral-chip-grid">
        ${VIEW_FLAGS.map(
          flag => `<button type="button" class="astral-btn astral-chip" data-flag="${flag.id}">${flag.label}</button>`
        ).join("")}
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

    <div class="astral-section">
      <div class="astral-caption">Civilization &amp; RPG Overlays (FMG)</div>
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

    <div class="astral-section">
      <div class="astral-caption">Globe &amp; Display</div>
      <div class="astral-field">
        <label class="astral-field__label">Terrain Palette</label>
        <select class="astral-control" data-bind="palette">
          ${PALETTE_OPTIONS.map(p => `<option value="${p.id}">${p.label}</option>`).join("")}
        </select>
      </div>
      <label class="astral-check astral-row">
        <span>Hillshade Relief</span>
        <input type="checkbox" class="astral-check__input" data-bind="shaded" />
      </label>
      <label class="astral-check astral-row">
        <span>Satellite Clouds (3D)</span>
        <input type="checkbox" class="astral-check__input" data-bind="cloudsEnabled" />
      </label>
      <label class="astral-check astral-row">
        <span>Auto-Rotate Globe</span>
        <input type="checkbox" class="astral-check__input" data-bind="autoRotate" />
      </label>
    </div>
  `;

  root.querySelectorAll<HTMLButtonElement>("[data-phys]").forEach(btn => {
    btn.addEventListener("click", () => {
      controller.setPhysicalLayerId(btn.dataset.phys as OrogenPhysicalLayer);
    });
  });

  root.querySelectorAll<HTMLButtonElement>("[data-flag]").forEach(btn => {
    btn.addEventListener("click", () => {
      const painter = controller.getState().painter;
      if (btn.dataset.flag === "water") controller.setPhysicalLayer({ water: !painter.water });
      else if (btn.dataset.flag === "byRegime") controller.setPhysicalLayer({ byRegime: !painter.byRegime });
      else controller.setPhysicalLayer({ grid: !painter.grid });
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

  const shadedCheck = root.querySelector<HTMLInputElement>('[data-bind="shaded"]')!;
  shadedCheck.addEventListener("change", () => {
    controller.setPhysicalLayer({ shaded: shadedCheck.checked });
  });

  const cloudsCheck = root.querySelector<HTMLInputElement>('[data-bind="cloudsEnabled"]')!;
  cloudsCheck.addEventListener("change", () => {
    controller.setCloudsEnabled(cloudsCheck.checked);
  });

  const rotateCheck = root.querySelector<HTMLInputElement>('[data-bind="autoRotate"]')!;
  rotateCheck.addEventListener("change", () => {
    controller.setAutoRotate(rotateCheck.checked);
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

  const seasonBox = root.querySelector<HTMLElement>('[data-role="season-box"]')!;
  const depositBox = root.querySelector<HTMLElement>('[data-role="deposit-box"]')!;

  const sync = (state: ShellState) => {
    root.querySelectorAll<HTMLButtonElement>("[data-phys]").forEach(btn => {
      btn.classList.toggle("astral-chip--active", btn.dataset.phys === state.painter.layer);
    });

    root.querySelectorAll<HTMLButtonElement>("[data-flag]").forEach(btn => {
      const flag = btn.dataset.flag;
      const on =
        flag === "water" ? state.painter.water : flag === "byRegime" ? state.painter.byRegime : state.painter.grid;
      btn.classList.toggle("astral-chip--active", on);
    });

    seasonBox.hidden = !SEASONAL_LAYERS.has(state.painter.layer);
    root.querySelectorAll<HTMLButtonElement>("[data-season]").forEach(btn => {
      btn.classList.toggle("astral-segmented__option--active", btn.dataset.season === state.painter.season);
    });

    depositBox.hidden = state.painter.layer !== "geoDeposits";
    depositSelect.value = state.painter.depositPick;
    paletteSelect.value = state.painter.palette;
    shadedCheck.checked = state.painter.shaded;
    cloudsCheck.checked = state.cloudsEnabled;
    rotateCheck.checked = state.autoRotate;

    opacitySlider.value = String(state.overlayOpacity);
    if (document.activeElement !== opacityNumber) opacityNumber.value = opacitySlider.value;

    root.querySelectorAll<HTMLButtonElement>("[data-fmg-layer]").forEach(btn => {
      const id = btn.dataset.fmgLayer as LayerId;
      const registry = (globalThis as { Layers?: typeof Layers }).Layers;
      const on = Boolean(registry?.has(id) && registry.isOn(id));
      btn.classList.toggle("astral-chip--active", on);
    });
  };

  return { element: root, sync };
}
