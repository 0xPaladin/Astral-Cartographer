import type { OrogenQuality } from "@/bridge/orogen-spec";
import { type AstralShellController, type ShellState, WORLD_PRESETS, type WorldPresetId } from "../shell-state";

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
        <input type="text" class="astral-control" data-bind="seed" placeholder="World seed..." />
        <button type="button" class="astral-btn" data-action="random-seed" title="Randomize seed">🎲</button>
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
    </div>

    <div class="astral-section">
      <div class="astral-caption">Civilization (FMG)</div>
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

    <button type="button" class="astral-btn astral-btn--primary astral-btn--block" data-action="generate-world">Generate World</button>
    <div class="astral-alert astral-alert--error" data-role="error" hidden></div>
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
