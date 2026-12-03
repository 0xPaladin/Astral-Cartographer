import type { OrogenPaletteId } from "@/bridge/orogen-layer-painter";
import type { OrogenQuality } from "@/bridge/orogen-spec";
import { type AstralShellController, type ShellState, WORLD_PRESETS, type WorldPresetId } from "../shell-state";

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

export interface TabPanelHandle {
  element: HTMLElement;
  sync: (state: ShellState) => void;
}

export function createCreateTab(controller: AstralShellController): TabPanelHandle {
  const root = document.createElement("div");
  root.dataset.panel = "create";

  root.innerHTML = /* html */ `
    <div class="astral-section">
      <div class="astral-caption">Planet Generation (Orogen V2)</div>
      <div class="astral-field">
        <label class="astral-field__label">Seed</label>
        <div class="astral-row">
          <input type="text" class="astral-control" data-bind="seed" placeholder="World seed..." />
          <button type="button" class="astral-btn" data-action="random-seed" title="Randomize seed">🎲</button>
        </div>
      </div>
      <div class="astral-field">
        <label class="astral-field__label">World Preset</label>
        <select class="astral-control" data-bind="preset">
          ${Object.entries(WORLD_PRESETS)
            .map(([id, p]) => `<option value="${id}">${p.label}</option>`)
            .join("")}
        </select>
      </div>
      <div class="astral-field">
        <label class="astral-field__label">Detail Quality</label>
        <select class="astral-control" data-bind="quality">
          <option value="fast">Fast (40K cells)</option>
          <option value="balanced">Balanced (100K cells)</option>
          <option value="high">High (204K cells)</option>
        </select>
      </div>
      <div class="astral-field">
        <label class="astral-field__label">Tectonic Plates <span class="astral-value" data-val="plates">80</span></label>
        <input type="range" class="astral-range" data-bind="plates" min="4" max="120" step="1" />
      </div>
      <div class="astral-field">
        <label class="astral-field__label">Land Coverage <span class="astral-value" data-val="landCoverage">30%</span></label>
        <input type="range" class="astral-range" data-bind="landCoverage" min="0.08" max="0.75" step="0.01" />
      </div>
      <div class="astral-field">
        <label class="astral-field__label">Global Temp Forcing <span class="astral-value" data-val="greenhouseWm2">0 W/m²</span></label>
        <input type="range" class="astral-range" data-bind="greenhouseWm2" min="-24" max="24" step="2" />
      </div>
      <div class="astral-field">
        <label class="astral-field__label">Precipitation Scale <span class="astral-value" data-val="precipScale">100%</span></label>
        <input type="range" class="astral-range" data-bind="precipScale" min="0.5" max="1.5" step="0.05" />
      </div>
      <button type="button" class="astral-btn astral-btn--primary astral-btn--block" data-action="generate-world">Generate World</button>
      <div class="astral-progress" data-role="progress" hidden>
        <div class="astral-row">
          <span data-role="progress-label">Generating...</span>
          <span class="astral-value" data-role="progress-pct">0%</span>
        </div>
        <div class="astral-progress__track">
          <div class="astral-progress__fill" data-role="progress-fill" style="width: 0%"></div>
        </div>
      </div>
      <div class="astral-alert astral-alert--error" data-role="error" hidden></div>
    </div>

    <div class="astral-section">
      <div class="astral-caption">Civilization &amp; RPG (FMG)</div>
      <div class="astral-field">
        <label class="astral-field__label">Cultures <span class="astral-value" data-val="cultures">12</span></label>
        <input type="range" class="astral-range" data-bind="cultures" min="1" max="40" step="1" />
      </div>
      <div class="astral-field">
        <label class="astral-field__label">States <span class="astral-value" data-val="states">20</span></label>
        <input type="range" class="astral-range" data-bind="states" min="0" max="60" step="1" />
      </div>
      <div class="astral-field">
        <label class="astral-field__label">Religions <span class="astral-value" data-val="religions">7</span></label>
        <input type="range" class="astral-range" data-bind="religions" min="0" max="25" step="1" />
      </div>
      <label class="astral-check astral-row">
        <span>Living World Simulation</span>
        <input type="checkbox" class="astral-check__input" data-bind="livingWorld" />
      </label>
      <button type="button" class="astral-btn" data-action="regen-civ">Regenerate Civilization Only</button>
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

  const el = <T extends HTMLElement>(sel: string) => root.querySelector<T>(sel)!;

  const seedInput = el<HTMLInputElement>('[data-bind="seed"]');
  const presetSelect = el<HTMLSelectElement>('[data-bind="preset"]');
  const qualitySelect = el<HTMLSelectElement>('[data-bind="quality"]');
  const platesInput = el<HTMLInputElement>('[data-bind="plates"]');
  const landInput = el<HTMLInputElement>('[data-bind="landCoverage"]');
  const tempInput = el<HTMLInputElement>('[data-bind="greenhouseWm2"]');
  const precipInput = el<HTMLInputElement>('[data-bind="precipScale"]');
  const culturesInput = el<HTMLInputElement>('[data-bind="cultures"]');
  const statesInput = el<HTMLInputElement>('[data-bind="states"]');
  const religionsInput = el<HTMLInputElement>('[data-bind="religions"]');
  const livingInput = el<HTMLInputElement>('[data-bind="livingWorld"]');
  const paletteSelect = el<HTMLSelectElement>('[data-bind="palette"]');
  const shadedInput = el<HTMLInputElement>('[data-bind="shaded"]');
  const cloudsInput = el<HTMLInputElement>('[data-bind="cloudsEnabled"]');
  const rotateInput = el<HTMLInputElement>('[data-bind="autoRotate"]');
  const genBtn = el<HTMLButtonElement>('[data-action="generate-world"]');
  const regenCivBtn = el<HTMLButtonElement>('[data-action="regen-civ"]');

  seedInput.addEventListener("change", () => {
    const val = seedInput.value.trim();
    if (val) controller.updateSpec({ seed: val });
  });
  el<HTMLButtonElement>('[data-action="random-seed"]').addEventListener("click", () => {
    controller.randomizeSeed();
  });
  presetSelect.addEventListener("change", () => {
    controller.setPreset(presetSelect.value as WorldPresetId);
  });
  qualitySelect.addEventListener("change", () => {
    controller.updateSpec({ quality: qualitySelect.value as OrogenQuality });
  });
  platesInput.addEventListener("input", () => {
    controller.updateSpec({ plates: { count: Number(platesInput.value) } });
  });
  landInput.addEventListener("input", () => {
    controller.updateSpec({ plates: { landCoverage: Number(landInput.value) } });
  });
  tempInput.addEventListener("input", () => {
    controller.updateSpec({ climate: { greenhouseWm2: Number(tempInput.value) } });
  });
  precipInput.addEventListener("input", () => {
    controller.updateSpec({ climate: { precipScale: Number(precipInput.value) } });
  });
  culturesInput.addEventListener("input", () => {
    controller.updateCivilizationOptions({ cultures: Number(culturesInput.value) });
  });
  statesInput.addEventListener("input", () => {
    controller.updateCivilizationOptions({ states: Number(statesInput.value) });
  });
  religionsInput.addEventListener("input", () => {
    controller.updateCivilizationOptions({ religions: Number(religionsInput.value) });
  });
  livingInput.addEventListener("change", () => {
    controller.updateCivilizationOptions({ livingWorld: livingInput.checked });
  });
  paletteSelect.addEventListener("change", () => {
    controller.setPalette(paletteSelect.value as OrogenPaletteId);
  });
  shadedInput.addEventListener("change", () => {
    controller.setPhysicalLayer({ shaded: shadedInput.checked });
  });
  cloudsInput.addEventListener("change", () => {
    controller.setCloudsEnabled(cloudsInput.checked);
  });
  rotateInput.addEventListener("change", () => {
    controller.setAutoRotate(rotateInput.checked);
  });
  genBtn.addEventListener("click", () => {
    void controller.generateWorld();
  });
  regenCivBtn.addEventListener("click", () => {
    void controller.regenerateCivilization();
  });

  const sync = (state: ShellState) => {
    if (document.activeElement !== seedInput) seedInput.value = state.spec.seed;
    presetSelect.value = state.preset;
    qualitySelect.value = state.spec.quality;
    platesInput.value = String(state.spec.plates.count);
    landInput.value = String(state.spec.plates.landCoverage);
    tempInput.value = String(state.spec.climate.greenhouseWm2);
    precipInput.value = String(state.spec.climate.precipScale);
    culturesInput.value = String(state.civCultures);
    statesInput.value = String(state.civStates);
    religionsInput.value = String(state.civReligions);
    livingInput.checked = state.livingWorld;
    paletteSelect.value = state.painter.palette;
    shadedInput.checked = state.painter.shaded;
    cloudsInput.checked = state.cloudsEnabled;
    rotateInput.checked = state.autoRotate;

    el('[data-val="plates"]').textContent = String(state.spec.plates.count);
    el('[data-val="landCoverage"]').textContent = `${Math.round(state.spec.plates.landCoverage * 100)}%`;
    const g = state.spec.climate.greenhouseWm2;
    el('[data-val="greenhouseWm2"]').textContent = `${g > 0 ? "+" : ""}${g} W/m²`;
    el('[data-val="precipScale"]').textContent = `${Math.round(state.spec.climate.precipScale * 100)}%`;
    el('[data-val="cultures"]').textContent = String(state.civCultures);
    el('[data-val="states"]').textContent = String(state.civStates);
    el('[data-val="religions"]').textContent = String(state.civReligions);

    genBtn.disabled = state.generating;
    genBtn.textContent = state.generating ? "Building Planet..." : "Generate World";
    regenCivBtn.disabled = state.generating || !state.world;

    const progressBox = el('[data-role="progress"]');
    if (state.generating && state.progress) {
      progressBox.hidden = false;
      el('[data-role="progress-label"]').textContent = state.progress.label;
      el('[data-role="progress-pct"]').textContent = `${state.progress.pct}%`;
      el('[data-role="progress-fill"]').style.width = `${state.progress.pct}%`;
    } else {
      progressBox.hidden = true;
    }

    const errorBox = el('[data-role="error"]');
    if (state.error) {
      errorBox.hidden = false;
      errorBox.textContent = state.error;
    } else {
      errorBox.hidden = true;
    }
  };

  return { element: root, sync };
}
