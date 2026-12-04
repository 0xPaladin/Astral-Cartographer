import { type OrogenQuality, type OrogenTerrainDetail, simulationParams, terrainParams } from "@/bridge/orogen-spec";
import { CULTURE_SETS } from "@/data/culture-sets";
import { getPointsNumber } from "@/data/graph-density";
import { type AstralShellController, type ShellState, WORLD_PRESETS, type WorldPresetId } from "../shell-state";

const QUALITY_ORDER: OrogenQuality[] = ["fast", "balanced", "high"];
const TERRAIN_ORDER: OrogenTerrainDetail[] = ["fast", "balanced", "high"];

export interface TabPanelHandle {
  element: HTMLElement;
  sync: (state: ShellState) => void;
}

export function createCreateTab(controller: AstralShellController): TabPanelHandle {
  const root = document.createElement("div");
  root.className = "astral-tabs__panel";
  root.dataset.panel = "create";

  root.innerHTML = /* html */ `
    <div class="astral-section astral-fold">
      <button type="button" class="astral-fold__toggle" aria-expanded="true">
        <span class="astral-caption">Planet Generation (Orogen V2)</span>
        <span class="astral-fold__chevron" aria-hidden="true">▾</span>
      </button>
      <div class="astral-fold__body">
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
          <label class="astral-field__label">World Detail</label>
          <input type="range" class="astral-range" data-bind="quality" min="0" max="2" step="1" />
          <input type="number" class="astral-number" data-number="quality" readonly aria-label="Simulation cells" />
        </div>
        <div class="astral-field">
          <label class="astral-field__label">Terrain Detail</label>
          <input type="range" class="astral-range" data-bind="terrainDetail" min="0" max="2" step="1" />
          <input
            type="number"
            class="astral-number"
            data-number="terrainDetail"
            readonly
            aria-label="Terrain cells"
          />
        </div>
        <div class="astral-field">
          <label class="astral-field__label">Tectonic Plates</label>
          <input type="range" class="astral-range" data-bind="plates" min="4" max="120" step="1" />
          <input type="number" class="astral-number" data-number="plates" min="4" max="120" step="1" />
        </div>
        <div class="astral-field">
          <label class="astral-field__label">Continents</label>
          <input type="range" class="astral-range" data-bind="continents" min="1" max="10" step="1" />
          <input type="number" class="astral-number" data-number="continents" min="1" max="10" step="1" />
        </div>
        <div class="astral-field">
          <label class="astral-field__label">Continent Size Variety</label>
          <input type="range" class="astral-range" data-bind="continentSizeVariety" min="0" max="1" step="0.01" />
          <input type="number" class="astral-number" data-number="continentSizeVariety" min="0" max="1" step="0.01" />
        </div>
        <div class="astral-field">
          <label class="astral-field__label">Irregularity</label>
          <input type="range" class="astral-range" data-bind="irregularity" min="0" max="1" step="0.01" />
          <input type="number" class="astral-number" data-number="irregularity" min="0" max="1" step="0.01" />
        </div>
        <div class="astral-field">
          <label class="astral-field__label">Roughness</label>
          <input type="range" class="astral-range" data-bind="roughness" min="0" max="0.5" step="0.01" />
          <input type="number" class="astral-number" data-number="roughness" min="0" max="0.5" step="0.01" />
        </div>
        <div class="astral-field">
          <label class="astral-field__label">Land Coverage</label>
          <input type="range" class="astral-range" data-bind="landCoverage" min="0.05" max="0.95" step="0.01" />
          <input type="number" class="astral-number" data-number="landCoverage" min="0.05" max="0.95" step="0.01" />
        </div>
        <div class="astral-field">
          <label class="astral-field__label">Global Temp Forcing</label>
          <input type="range" class="astral-range" data-bind="greenhouseWm2" min="-30" max="30" step="1" />
          <input type="number" class="astral-number" data-number="greenhouseWm2" min="-30" max="30" step="1" />
        </div>
        <div class="astral-field">
          <label class="astral-field__label">Precipitation Scale</label>
          <input type="range" class="astral-range" data-bind="precipScale" min="0.5" max="1.5" step="0.05" />
          <input type="number" class="astral-number" data-number="precipScale" min="0.5" max="1.5" step="0.05" />
        </div>
      </div>
    </div>

    <div class="astral-section astral-fold">
      <button type="button" class="astral-fold__toggle" aria-expanded="true">
        <span class="astral-caption">Civilization (FMG)</span>
        <span class="astral-fold__chevron" aria-hidden="true">▾</span>
      </button>
      <div class="astral-fold__body">
        <div class="astral-field">
          <label class="astral-field__label"># Cells</label>
          <input type="range" class="astral-range" data-bind="cells" min="1" max="13" step="1" />
          <input type="number" class="astral-number" data-number="cells" readonly aria-label="Cells" />
        </div>
        <div class="astral-field">
          <label class="astral-field__label">Culture Set</label>
          <select class="astral-control" data-bind="cultureSet">
            ${Object.entries(CULTURE_SETS)
              .map(([id, set]) => `<option value="${id}">${set.name}</option>`)
              .join("")}
          </select>
        </div>
        <div class="astral-field">
          <label class="astral-field__label">Cultures</label>
          <input type="range" class="astral-range" data-bind="cultures" min="1" max="40" step="1" />
          <input type="number" class="astral-number" data-number="cultures" min="1" max="40" step="1" />
        </div>
        <div class="astral-field">
          <label class="astral-field__label">States</label>
          <input type="range" class="astral-range" data-bind="states" min="0" max="60" step="1" />
          <input type="number" class="astral-number" data-number="states" min="0" max="60" step="1" />
        </div>
        <div class="astral-field">
          <label class="astral-field__label">Religions</label>
          <input type="range" class="astral-range" data-bind="religions" min="0" max="25" step="1" />
          <input type="number" class="astral-number" data-number="religions" min="0" max="25" step="1" />
        </div>
        <div class="astral-field">
          <label class="astral-field__label">Free Burgs</label>
          <input type="range" class="astral-range" data-bind="freeBurgs" min="0" max="100" step="1" />
          <input type="number" class="astral-number" data-number="freeBurgs" min="0" max="100" step="1" />
        </div>
        <div class="astral-field">
          <label class="astral-field__label">Provinces Ratio</label>
          <input type="range" class="astral-range" data-bind="provincesRatio" min="0" max="100" step="1" />
          <input type="number" class="astral-number" data-number="provincesRatio" min="0" max="100" step="1" />
        </div>
        <div class="astral-field">
          <label class="astral-field__label">Size Variety</label>
          <input type="range" class="astral-range" data-bind="sizeVariety" min="0" max="10" step="0.1" />
          <input type="number" class="astral-number" data-number="sizeVariety" min="0" max="10" step="0.1" />
        </div>
        <div class="astral-field">
          <label class="astral-field__label">Burgs</label>
          <input type="range" class="astral-range" data-bind="burgs" min="50" max="5001" step="1" />
          <input type="number" class="astral-number" data-number="burgs" min="50" max="5001" step="1" />
        </div>
        <div class="astral-caption">Realms</div>
        <div class="astral-chip-grid astral-chip-grid--wrap">
          <button type="button" class="astral-btn astral-chip" data-realm="realmSkyBurgs">Sky</button>
          <button type="button" class="astral-btn astral-chip" data-realm="realmUnderdarkBurgs">Underdark</button>
          <button type="button" class="astral-btn astral-chip" data-realm="realmUnderwaterBurgs">Underwater</button>
          <button type="button" class="astral-btn astral-chip" data-realm="realmTitanBurgs">Titans</button>
          <button type="button" class="astral-btn astral-chip" data-realm="realmHordeBurgs">Hordes</button>
        </div>
        <div class="astral-field">
          <label class="astral-field__label">Mobile Wanders</label>
          <input type="range" class="astral-range" data-bind="wanderers" min="0" max="5" step="1" />
          <input type="number" class="astral-number" data-number="wanderers" min="0" max="5" step="1" />
        </div>
        <button type="button" class="astral-btn" data-action="regen-civ">Regenerate Civilization Only</button>
      </div>
    </div>

    <div class="astral-section astral-fold">
      <button type="button" class="astral-fold__toggle" aria-expanded="false">
        <span class="astral-caption">Solar System</span>
        <span class="astral-fold__chevron" aria-hidden="true">▾</span>
      </button>
      <div class="astral-fold__body" hidden>
        <div class="astral-caption">Generated around the current planet; zoom out to see it.</div>
        <div class="astral-field">
          <label class="astral-field__label">System Seed</label>
          <input type="text" class="astral-control" data-bind="systemSeed" placeholder="System seed..." />
          <button type="button" class="astral-btn" data-action="system-seed-random" title="Randomize system seed">🎲</button>
        </div>
        <div class="astral-field">
          <label class="astral-field__label">Star Class</label>
          <select class="astral-control" data-bind="starClass">
            <option value="">Auto (habitable)</option>
            <option value="M">M — red dwarf</option>
            <option value="K">K — orange dwarf</option>
            <option value="G">G — yellow dwarf</option>
            <option value="F">F — white-yellow</option>
            <option value="A">A — white</option>
            <option value="B">B — blue giant</option>
          </select>
        </div>
        <div class="astral-field">
          <label class="astral-field__label">System Name</label>
          <input type="text" class="astral-control" data-bind="systemName" placeholder="Designation..." />
        </div>
        <button type="button" class="astral-btn" data-action="system-reroll">Reroll System</button>
      </div>
    </div>

    <button type="button" class="astral-btn astral-btn--primary astral-btn--block" data-action="generate-world">Generate World</button>
    <div class="astral-alert astral-alert--error" data-role="error" hidden></div>
  `;

  const el = <T extends HTMLElement>(sel: string) => root.querySelector<T>(sel)!;

  /** Keep a slider and its number box in lockstep; both feed the controller with a value clamped to the range */
  const wireSlider = (
    bind: string,
    apply: (value: number) => void,
    read: (state: ShellState) => number
  ): ((state: ShellState) => void) => {
    const range = el<HTMLInputElement>(`[data-bind="${bind}"]`);
    const number = el<HTMLInputElement>(`[data-number="${bind}"]`);
    const clamp = (value: number) => Math.min(Number(range.max), Math.max(Number(range.min), value));
    range.addEventListener("input", () => {
      number.value = range.value;
      apply(Number(range.value));
    });
    number.addEventListener("input", () => {
      const value = number.valueAsNumber;
      if (!Number.isFinite(value)) return;
      range.value = String(clamp(value));
      apply(clamp(value));
    });
    number.addEventListener("change", () => {
      const value = number.valueAsNumber;
      if (Number.isFinite(value)) number.value = String(clamp(value));
    });
    return state => {
      const value = read(state);
      range.value = String(value);
      if (document.activeElement !== number) number.value = String(value);
    };
  };

  const syncSliders = [
    wireSlider(
      "plates",
      v => controller.updateSpec({ plates: { count: v } }),
      s => s.spec.plates.count
    ),
    wireSlider(
      "continents",
      v => controller.updateSpec({ plates: { continents: v } }),
      s => s.spec.plates.continents
    ),
    wireSlider(
      "continentSizeVariety",
      v => controller.updateSpec({ plates: { continentSizeVariety: v } }),
      s => s.spec.plates.continentSizeVariety
    ),
    wireSlider(
      "irregularity",
      v => controller.updateSpec({ plates: { irregularity: v } }),
      s => s.spec.plates.irregularity
    ),
    wireSlider(
      "roughness",
      v => controller.updateSpec({ sculpt: { roughness: v } }),
      s => s.spec.sculpt.roughness
    ),
    wireSlider(
      "landCoverage",
      v => controller.updateSpec({ plates: { landCoverage: v } }),
      s => s.spec.plates.landCoverage
    ),
    wireSlider(
      "greenhouseWm2",
      v => controller.updateSpec({ climate: { greenhouseWm2: v } }),
      s => s.spec.climate.greenhouseWm2
    ),
    wireSlider(
      "precipScale",
      v => controller.updateSpec({ climate: { precipScale: v } }),
      s => s.spec.climate.precipScale
    ),
    wireSlider(
      "cultures",
      v => controller.updateCivilizationOptions({ cultures: v }),
      s => s.civCultures
    ),
    wireSlider(
      "states",
      v => controller.updateCivilizationOptions({ states: v }),
      s => s.civStates
    ),
    wireSlider(
      "religions",
      v => controller.updateCivilizationOptions({ religions: v }),
      s => s.civReligions
    ),
    wireSlider(
      "freeBurgs",
      v => controller.updateCivilizationOptions({ freeBurgs: v }),
      s => s.civFreeBurgs
    ),
    wireSlider(
      "provincesRatio",
      v => controller.updateCivilizationOptions({ provincesRatio: v }),
      s => s.civProvincesRatio
    ),
    wireSlider(
      "sizeVariety",
      v => controller.updateCivilizationOptions({ sizeVariety: v }),
      s => s.civSizeVariety
    ),
    wireSlider(
      "burgs",
      v => controller.updateCivilizationOptions({ burgs: v }),
      s => s.civBurgs
    ),
    wireSlider(
      "wanderers",
      v => controller.updateCivilizationOptions({ wanderers: v }),
      s => s.wanderers
    )
  ];

  const seedInput = el<HTMLInputElement>('[data-bind="seed"]');
  const presetSelect = el<HTMLSelectElement>('[data-bind="preset"]');
  const detailRange = el<HTMLInputElement>('[data-bind="quality"]');
  const detailCells = el<HTMLInputElement>('[data-number="quality"]');
  const terrainRange = el<HTMLInputElement>('[data-bind="terrainDetail"]');
  const terrainCells = el<HTMLInputElement>('[data-number="terrainDetail"]');
  const cultureSetSelect = el<HTMLSelectElement>('[data-bind="cultureSet"]');
  const genBtn = el<HTMLButtonElement>('[data-action="generate-world"]');
  const regenCivBtn = el<HTMLButtonElement>('[data-action="regen-civ"]');
  const systemSeedInput = el<HTMLInputElement>('[data-bind="systemSeed"]');
  const starClassSelect = el<HTMLSelectElement>('[data-bind="starClass"]');
  const systemNameInput = el<HTMLInputElement>('[data-bind="systemName"]');
  const rerollBtn = el<HTMLButtonElement>('[data-action="system-reroll"]');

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
  detailRange.addEventListener("input", () => {
    controller.updateSpec({ quality: QUALITY_ORDER[Number(detailRange.value)] });
  });
  terrainRange.addEventListener("input", () => {
    controller.updateSpec({ terrainDetail: TERRAIN_ORDER[Number(terrainRange.value)] });
  });
  cultureSetSelect.addEventListener("change", () => {
    controller.updateCivilizationOptions({ cultureSet: cultureSetSelect.value });
  });
  genBtn.addEventListener("click", () => {
    void controller.generateWorld();
  });
  regenCivBtn.addEventListener("click", () => {
    void controller.regenerateCivilization();
  });

  el<HTMLButtonElement>('[data-action="system-seed-random"]').addEventListener("click", () => {
    systemSeedInput.value = `Sys-${Math.floor(100000 + Math.random() * 900000)}`;
  });
  rerollBtn.addEventListener("click", () => {
    void controller.rerollSystem({
      systemSeed: systemSeedInput.value.trim() || undefined,
      starClass: starClassSelect.value || undefined,
      name: systemNameInput.value.trim() || undefined
    });
  });
  const cellsRange = el<HTMLInputElement>('[data-bind="cells"]');
  const cellsCount = el<HTMLInputElement>('[data-number="cells"]');
  cellsRange.addEventListener("input", () => {
    controller.updateCivilizationOptions({ density: Number(cellsRange.value) });
  });
  root.querySelectorAll<HTMLButtonElement>("[data-realm]").forEach(btn => {
    btn.addEventListener("click", () => {
      const current = controller.getState();
      const flag = btn.dataset.realm;
      if (flag === "realmSkyBurgs") controller.updateCivilizationOptions({ realmSkyBurgs: !current.realmSkyBurgs });
      else if (flag === "realmUnderdarkBurgs")
        controller.updateCivilizationOptions({ realmUnderdarkBurgs: !current.realmUnderdarkBurgs });
      else if (flag === "realmUnderwaterBurgs")
        controller.updateCivilizationOptions({ realmUnderwaterBurgs: !current.realmUnderwaterBurgs });
      else if (flag === "realmTitanBurgs")
        controller.updateCivilizationOptions({ realmTitanBurgs: !current.realmTitanBurgs });
      else if (flag === "realmHordeBurgs")
        controller.updateCivilizationOptions({ realmHordeBurgs: !current.realmHordeBurgs });
    });
  });

  const sync = (state: ShellState) => {
    if (document.activeElement !== seedInput) seedInput.value = state.spec.seed;
    presetSelect.value = state.preset;
    detailRange.value = String(QUALITY_ORDER.indexOf(state.spec.quality));
    detailCells.value = String(simulationParams(state.spec.quality).meshCells);
    terrainRange.value = String(Math.max(0, TERRAIN_ORDER.indexOf(state.spec.terrainDetail)));
    terrainCells.value = String(terrainParams(state.spec.terrainDetail).terrainCells);
    cellsRange.value = String(state.civDensity);
    cellsCount.value = String(getPointsNumber(state.civDensity));
    cultureSetSelect.value = state.civCultureSet;
    for (const syncSlider of syncSliders) syncSlider(state);
    const realmOn: Record<string, boolean> = {
      realmSkyBurgs: state.realmSkyBurgs,
      realmUnderdarkBurgs: state.realmUnderdarkBurgs,
      realmUnderwaterBurgs: state.realmUnderwaterBurgs,
      realmTitanBurgs: state.realmTitanBurgs,
      realmHordeBurgs: state.realmHordeBurgs
    };
    root.querySelectorAll<HTMLButtonElement>("[data-realm]").forEach(btn => {
      btn.classList.toggle("astral-chip--active", Boolean(realmOn[btn.dataset.realm ?? ""]));
    });

    genBtn.disabled = state.generating;
    genBtn.textContent = state.generating ? "Building Planet..." : "Generate World";
    regenCivBtn.disabled = state.generating || !state.world;

    if (document.activeElement !== systemSeedInput) {
      systemSeedInput.value = state.system?.systemSeed ?? state.spec.seed;
    }
    starClassSelect.value = state.system?.starClass ?? "";
    if (document.activeElement !== systemNameInput) systemNameInput.value = state.system?.name ?? "";
    rerollBtn.disabled = state.generating || !state.world;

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
