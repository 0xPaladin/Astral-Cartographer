import type { OrogenPhysicalLayer, OrogenSeason } from "@/bridge/orogen-layer-painter";
import type { LayerId, Layers } from "@/renderers/layers";
import type { AstralShellController, ShellState } from "../shell-state";
import type { TabPanelHandle } from "./create-tab";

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
  root.dataset.panel = "layers";

  root.innerHTML = /* html */ `
    <div class="astral-section">
      <div class="astral-caption">Physical World (Orogen V2)</div>
      <div class="astral-chip-grid" data-group="physical">
        ${PHYSICAL_LAYERS.map(
          layer =>
            `<button type="button" class="astral-btn astral-chip" data-phys="${layer.id}">${layer.label}</button>`
        ).join("")}
      </div>

      <div class="astral-field" data-role="season-box" hidden>
        <label class="astral-field__label">Season</label>
        <div class="astral-segmented" data-group="season">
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

      <label class="astral-check astral-row">
        <span>Rivers &amp; Lakes</span>
        <input type="checkbox" class="astral-check__input" data-bind="water" />
      </label>
      <label class="astral-check astral-row">
        <span>Color Rivers by Regime</span>
        <input type="checkbox" class="astral-check__input" data-bind="byRegime" />
      </label>
      <label class="astral-check astral-row">
        <span>Lat/Lon Graticule</span>
        <input type="checkbox" class="astral-check__input" data-bind="grid" />
      </label>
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
        <label class="astral-field__label">Overlay Opacity <span class="astral-value" data-val="opacity">78%</span></label>
        <input type="range" class="astral-range" data-bind="overlayOpacity" min="0" max="1" step="0.05" />
      </div>
      <div class="astral-row">
        <button type="button" class="astral-btn" data-action="overlays-on">Default Overlays</button>
        <button type="button" class="astral-btn" data-action="overlays-off">Clear Overlays</button>
      </div>
    </div>
  `;

  root.querySelectorAll<HTMLButtonElement>("[data-phys]").forEach(btn => {
    btn.addEventListener("click", () => {
      controller.setPhysicalLayerId(btn.dataset.phys as OrogenPhysicalLayer);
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

  const waterCheck = root.querySelector<HTMLInputElement>('[data-bind="water"]')!;
  waterCheck.addEventListener("change", () => {
    controller.setPhysicalLayer({ water: waterCheck.checked });
  });

  const regimeCheck = root.querySelector<HTMLInputElement>('[data-bind="byRegime"]')!;
  regimeCheck.addEventListener("change", () => {
    controller.setPhysicalLayer({ byRegime: regimeCheck.checked });
  });

  const gridCheck = root.querySelector<HTMLInputElement>('[data-bind="grid"]')!;
  gridCheck.addEventListener("change", () => {
    controller.setPhysicalLayer({ grid: gridCheck.checked });
  });

  root.querySelectorAll<HTMLButtonElement>("[data-fmg-layer]").forEach(btn => {
    btn.addEventListener("click", () => {
      controller.toggleFmgLayer(btn.dataset.fmgLayer as LayerId);
    });
  });

  const opacitySlider = root.querySelector<HTMLInputElement>('[data-bind="overlayOpacity"]')!;
  opacitySlider.addEventListener("input", () => {
    controller.setOverlayOpacity(Number(opacitySlider.value));
  });

  root.querySelector<HTMLButtonElement>('[data-action="overlays-on"]')!.addEventListener("click", () => {
    controller.setFmgOverlaysVisible(true);
  });
  root.querySelector<HTMLButtonElement>('[data-action="overlays-off"]')!.addEventListener("click", () => {
    controller.setFmgOverlaysVisible(false);
  });

  const seasonBox = root.querySelector<HTMLElement>('[data-role="season-box"]')!;
  const depositBox = root.querySelector<HTMLElement>('[data-role="deposit-box"]')!;
  const opacityVal = root.querySelector<HTMLElement>('[data-val="opacity"]')!;

  const sync = (state: ShellState) => {
    root.querySelectorAll<HTMLButtonElement>("[data-phys]").forEach(btn => {
      btn.classList.toggle("astral-chip--active", btn.dataset.phys === state.painter.layer);
    });

    seasonBox.hidden = !SEASONAL_LAYERS.has(state.painter.layer);
    root.querySelectorAll<HTMLButtonElement>("[data-season]").forEach(btn => {
      btn.classList.toggle("astral-segmented__option--active", btn.dataset.season === state.painter.season);
    });

    depositBox.hidden = state.painter.layer !== "geoDeposits";
    depositSelect.value = state.painter.depositPick;

    waterCheck.checked = state.painter.water;
    regimeCheck.checked = state.painter.byRegime;
    gridCheck.checked = state.painter.grid;

    opacitySlider.value = String(state.overlayOpacity);
    opacityVal.textContent = `${Math.round(state.overlayOpacity * 100)}%`;

    root.querySelectorAll<HTMLButtonElement>("[data-fmg-layer]").forEach(btn => {
      const id = btn.dataset.fmgLayer as LayerId;
      const registry = (globalThis as { Layers?: typeof Layers }).Layers;
      const on = Boolean(registry?.has(id) && registry.isOn(id));
      btn.classList.toggle("astral-chip--active", on);
    });
  };

  return { element: root, sync };
}
