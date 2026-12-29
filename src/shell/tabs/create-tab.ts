import { type OrogenQuality, type OrogenTerrainDetail, simulationParams, terrainParams } from "@/bridge/orogen-spec";
import { isLandable } from "@/bridge/system/system-model";
import { CULTURE_SETS } from "@/data/culture-sets";
import { getPointsNumber } from "@/data/graph-density";
import { PREMISE_PRESETS, type PremiseRules, type PremiseZoneRule, presetForRules } from "@/data/premises";
import { SETTING_PACKS } from "@/data/settings";
import {
  type CoreWorldsOption,
  defaultSystemCultureSetForRegime,
  type SystemCultureRegime
} from "@/model/system/system-society";
import type { PlanetaryArchetype } from "@/types/planetary";
import {
  type AstralShellController,
  SECTOR_SHAPES,
  type SectorShapeId,
  type ShellState,
  WORLD_PRESETS,
  type WorldPresetId
} from "../shell-state";

const QUALITY_ORDER: OrogenQuality[] = ["preview", "fast", "balanced", "high"];
const TERRAIN_ORDER: OrogenTerrainDetail[] = ["preview", "fast", "balanced", "high"];

const UPSCALE_LABELS: Record<OrogenQuality, string> = {
  preview: "Preview (10k)",
  fast: "Upscale → Fast (40k)",
  balanced: "Upscale → Balanced (100k)",
  high: "Upscale → High (204k)"
};

const SYSTEM_REGIME_LABELS: Record<string, string> = {
  nearFuture: "Near Future",
  swordAndPlanet: "Sword and Planet",
  sectorColony: "Sector Imperial",
  shattered: "Remnant"
};

const PLANET_TYPES: Array<{ id: PlanetaryArchetype; label: string }> = [
  { id: "terran", label: "Earth-like (Orogen V2)" },
  { id: "martian", label: "Martian" },
  { id: "lunar", label: "Lunar" },
  { id: "icy_moon", label: "Icy Moon" },
  { id: "titan", label: "Titan / Hydrocarbon" },
  { id: "volcanic", label: "Volcanic" }
];

export interface TabPanelHandle {
  element: HTMLElement;
  sync: (state: ShellState) => void;
}

export function createCreateTab(controller: AstralShellController): TabPanelHandle {
  const root = document.createElement("div");
  root.className = "astral-tabs__panel";
  root.dataset.panel = "create";

  root.innerHTML = /* html */ `
    <div class="astral-tabs__panel" data-scale-panel="sector">
      <div class="astral-section astral-fold">
        <button type="button" class="astral-fold__toggle" aria-expanded="true">
          <span class="astral-caption">Star Sector Chart</span>
          <span class="astral-fold__chevron" aria-hidden="true">▾</span>
        </button>
        <div class="astral-fold__body">
          <div class="astral-field">
            <label class="astral-field__label">Sector Seed</label>
            <input type="text" class="astral-control" data-bind="sectorSeed" placeholder="Sector seed..." />
            <button type="button" class="astral-btn" data-action="sector-random-seed" title="Randomize sector seed">🎲</button>
          </div>
          <div class="astral-field">
            <label class="astral-field__label">Sector Shape</label>
            <select class="astral-control" data-bind="sectorShape">
              ${Object.entries(SECTOR_SHAPES)
                .map(([id, shape]) => `<option value="${id}">${shape.label}</option>`)
                .join("")}
            </select>
          </div>
          <div class="astral-field">
            <label class="astral-field__label">Size (px)</label>
            <input type="number" class="astral-number" data-bind="sectorMapWidth" min="240" max="4096" step="10" aria-label="Sector width" />
            <span class="astral-caption" aria-hidden="true">×</span>
            <input type="number" class="astral-number" data-bind="sectorMapHeight" min="135" max="4096" step="10" aria-label="Sector height" />
            <button type="button" class="astral-btn" data-action="sector-reset-size" title="Fit to viewport">Fit</button>
          </div>
          <div class="astral-field">
            <label class="astral-field__label">Scale (ly / px)</label>
            <input type="range" class="astral-range" data-bind="sectorPixelDistance" min="0.01" max="200" step="0.01" />
            <input type="number" class="astral-number" data-number="sectorPixelDistance" min="0.01" max="200" step="0.01" />
          </div>
          <div class="astral-field">
            <label class="astral-field__label" title="Controls precipitation / habitability density across sector biomes">Stellar Density</label>
            <input type="range" class="astral-range" data-bind="sectorStellarDensity" min="0" max="500" step="1" />
            <input type="number" class="astral-number" data-number="sectorStellarDensity" min="0" max="500" step="1" />
          </div>
        </div>
      </div>
    </div>

    <div class="astral-tabs__panel" data-scale-panel="system" hidden>
      <div class="astral-caption" data-role="system-society-summary"></div>
      <div class="astral-section astral-fold">
        <button type="button" class="astral-fold__toggle" aria-expanded="true">
          <span class="astral-caption">Solar System Generation</span>
          <span class="astral-fold__chevron" aria-hidden="true">▾</span>
        </button>
        <div class="astral-fold__body">
          <div class="astral-field">
            <label class="astral-field__label">System Name</label>
            <input type="text" class="astral-control" data-bind="systemName" placeholder="Designation..." />
          </div>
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
          <div class="astral-row">
            <button type="button" class="astral-btn astral-chip" data-action="system-force-habitable">Force Habitable (HI 1)</button>
            <button type="button" class="astral-btn astral-chip" data-action="system-planet-auto">Auto Planets</button>
          </div>
          <div class="astral-field">
            <label class="astral-field__label">Planet Count</label>
            <input type="range" class="astral-range" data-bind="systemPlanetCount" min="0" max="12" step="1" />
            <input type="number" class="astral-number" data-number="systemPlanetCount" min="0" max="12" step="1" />
          </div>
          <div class="astral-field">
            <label class="astral-field__label">Orbit Spacing</label>
            <input type="range" class="astral-range" data-bind="systemOrbitScale" min="0.4" max="2.5" step="0.05" />
            <input type="number" class="astral-number" data-number="systemOrbitScale" min="0.4" max="2.5" step="0.05" />
          </div>
          <div class="astral-field" data-role="orbit-au-box" hidden>
            <label class="astral-field__label" data-role="orbit-au-label">Orbit (AU)</label>
            <input type="range" class="astral-range" data-bind="bodyOrbitAU" min="0.05" max="60" step="0.05" />
            <input type="number" class="astral-number" data-number="bodyOrbitAU" min="0.05" max="60" step="0.05" />
          </div>
          <div class="astral-row">
            <button type="button" class="astral-btn astral-btn--primary astral-btn--block" data-action="system-reroll">Reroll System</button>
          </div>
        </div>
      </div>

      <div class="astral-section astral-fold">
        <button type="button" class="astral-fold__toggle" aria-expanded="true">
          <span class="astral-caption">System Culture & Society</span>
          <span class="astral-fold__chevron" aria-hidden="true">▾</span>
        </button>
        <div class="astral-fold__body">
          <div class="astral-field">
            <label class="astral-field__label">Regime</label>
            <select class="astral-control" data-bind="systemCultureRegime">
              <option value="auto">Auto (from Sector / Preset)</option>
              <option value="nearFuture">Near Future</option>
              <option value="swordAndPlanet">Sword and Planet</option>
              <option value="shattered">Remnant</option>
            </select>
          </div>
          <div class="astral-field">
            <label class="astral-field__label">Culture Set</label>
            <select class="astral-control" data-bind="systemCultureSet">
              ${Object.entries(CULTURE_SETS)
                .map(([id, set]) => `<option value="${id}">${set.name}</option>`)
                .join("")}
            </select>
          </div>
          <div class="astral-field">
            <label class="astral-field__label">Core Worlds</label>
            <div class="astral-segmented astral-segmented--fill">
              <button type="button" class="astral-btn astral-btn--ghost astral-segmented__option" data-system-core="one">One</button>
              <button type="button" class="astral-btn astral-btn--ghost astral-segmented__option" data-system-core="several">Several</button>
              <button type="button" class="astral-btn astral-btn--ghost astral-segmented__option" data-system-core="auto">Auto</button>
            </div>
          </div>
          <div class="astral-row">
            <button type="button" class="astral-btn astral-chip" data-action="system-habitability-boost" title="Uplift dry rocky/inner worlds toward habitable planetary-romance frontiers">Habitability Uplift</button>
            <button type="button" class="astral-btn astral-chip" data-action="system-local-cultures" title="Synthesize diverged local cultures for offworld colonies and frontiers">Local Cultures</button>
          </div>
          <div class="astral-row">
            <button type="button" class="astral-btn astral-btn--block" data-action="system-reroll-society">Reroll Society</button>
          </div>
        </div>
      </div>
    </div>

    <div class="astral-tabs__panel" data-scale-panel="planet" hidden>
      <div class="astral-section astral-fold">
        <button type="button" class="astral-fold__toggle" aria-expanded="true">
          <span class="astral-caption" data-role="world-gen-title">Planet Generation (Orogen V2)</span>
          <span class="astral-fold__chevron" aria-hidden="true">▾</span>
        </button>
        <div class="astral-fold__body">
          <div class="astral-field">
            <label class="astral-field__label">Seed</label>
            <input type="text" class="astral-control" data-bind="seed" placeholder="World seed..." />
            <button type="button" class="astral-btn" data-action="random-seed" title="Randomize seed">🎲</button>
          </div>
          <div class="astral-field">
            <label class="astral-field__label">Planet Type</label>
            <select class="astral-control" data-bind="planetType">
              ${PLANET_TYPES.map(t => `<option value="${t.id}">${t.label}</option>`).join("")}
            </select>
          </div>

          <div class="astral-tabs__panel" data-role="orogen-fields">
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
              <input type="range" class="astral-range" data-bind="quality" min="0" max="3" step="1" />
              <input type="number" class="astral-number" data-number="quality" readonly aria-label="Simulation cells" />
            </div>
            <div class="astral-field">
              <label class="astral-field__label">Terrain Detail</label>
              <input type="range" class="astral-range" data-bind="terrainDetail" min="0" max="3" step="1" />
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

          <div class="astral-tabs__panel" data-role="skin-fields" hidden>
            <div class="astral-field">
              <label class="astral-field__label">Cratering Density</label>
              <input type="range" class="astral-range" data-bind="skinCratering" min="0" max="1" step="0.05" />
              <input type="number" class="astral-number" data-number="skinCratering" min="0" max="1" step="0.05" />
            </div>
            <div class="astral-field">
              <label class="astral-field__label">Surface Liquids / Ice</label>
              <input type="range" class="astral-range" data-bind="skinLiquids" min="0" max="1" step="0.05" />
              <input type="number" class="astral-number" data-number="skinLiquids" min="0" max="1" step="0.05" />
            </div>
          </div>
        </div>
      </div>
    </div>

    <div class="astral-section astral-fold" data-role="civ-section">
      <button type="button" class="astral-fold__toggle" aria-expanded="true">
        <span class="astral-caption" data-role="civ-title">Sector Civilizations</span>
        <span class="astral-fold__chevron" aria-hidden="true">▾</span>
      </button>
      <div class="astral-fold__body">
        <div class="astral-field">
          <label class="astral-field__label"># Cells</label>
          <input type="range" class="astral-range" data-bind="cells" min="1" max="13" step="1" />
          <input type="number" class="astral-number" data-number="cells" readonly aria-label="Cells" />
        </div>
        <div class="astral-field">
          <label class="astral-field__label">Setting</label>
          <select class="astral-control" data-bind="setting">
            ${Object.entries(SETTING_PACKS)
              .map(([id, pack]) => `<option value="${id}">${pack.label}</option>`)
              .join("")}
          </select>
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
          <label class="astral-field__label" data-label="cultures">Species / Cultures</label>
          <input type="range" class="astral-range" data-bind="cultures" min="1" max="40" step="1" />
          <input type="number" class="astral-number" data-number="cultures" min="1" max="40" step="1" />
        </div>
        <div class="astral-field">
          <label class="astral-field__label" data-label="states">States</label>
          <input type="range" class="astral-range" data-bind="states" min="0" max="60" step="1" />
          <input type="number" class="astral-number" data-number="states" min="0" max="60" step="1" />
        </div>
        <div class="astral-field">
          <label class="astral-field__label" data-label="religions">Creeds</label>
          <input type="range" class="astral-range" data-bind="religions" min="0" max="25" step="1" />
          <input type="number" class="astral-number" data-number="religions" min="0" max="25" step="1" />
        </div>
        <div class="astral-field">
          <label class="astral-field__label" data-label="freeBurgs" title="Share of land left unclaimed; cultures and systems fill it, states stop short">Independent Systems</label>
          <input type="range" class="astral-range" data-bind="freeBurgs" min="0" max="100" step="1" />
          <input type="number" class="astral-number" data-number="freeBurgs" min="0" max="100" step="1" />
        </div>
        <div class="astral-field">
          <label class="astral-field__label" data-label="provincesRatio">Galactic Sectors %</label>
          <input type="range" class="astral-range" data-bind="provincesRatio" min="0" max="100" step="1" />
          <input type="number" class="astral-number" data-number="provincesRatio" min="0" max="100" step="1" />
        </div>
        <div class="astral-field">
          <label class="astral-field__label">Size Variety</label>
          <input type="range" class="astral-range" data-bind="sizeVariety" min="0" max="10" step="0.1" />
          <input type="number" class="astral-number" data-number="sizeVariety" min="0" max="10" step="0.1" />
        </div>
        <div class="astral-field">
          <label class="astral-field__label" data-label="burgs">Star Systems</label>
          <input type="range" class="astral-range" data-bind="burgs" min="50" max="5001" step="1" />
          <input type="number" class="astral-number" data-number="burgs" min="50" max="5001" step="1" />
        </div>
        <div class="astral-field" data-role="sector-currents">
          <label
            class="astral-chip"
            title="Rivers act as hyperspace currents: on speeds culture and state expansion along them; off uses pure expansionism"
          >
            <input type="checkbox" class="native" data-bind="sectorCurrents" />
            <span>Hyperspace Currents</span>
          </label>
          <span class="astral-caption">On: currents speed expansion. Off: pure expansionism.</span>
        </div>
        <div class="astral-section astral-fold" data-role="premise-section">
          <button type="button" class="astral-fold__toggle" aria-expanded="false">
            <span class="astral-caption">Premise</span>
            <span class="astral-fold__chevron" aria-hidden="true">▾</span>
          </button>
          <div class="astral-fold__body" hidden>
            <div class="astral-chip-grid astral-chip-grid--wrap" data-role="premise-presets">
              <button type="button" class="astral-btn astral-chip" data-premise-preset="">None</button>
              ${PREMISE_PRESETS.map(
                preset =>
                  `<button type="button" class="astral-btn astral-chip" data-premise-preset="${preset.id}">${preset.label}</button>`
              ).join("")}
            </div>
            <div class="astral-caption" data-role="premise-blurb"></div>
            <div class="astral-row">
              <label class="astral-chip" title="A state's land is one culture"><input type="checkbox" class="native" data-premise-rule="oneCulturePerEmpire"/><span>One culture per state</span></label>
              <label class="astral-chip" title="Every culture seats one state, never two"><input type="checkbox" class="native" data-premise-rule="oneEmpirePerCulture"/><span>One state per culture</span></label>
            </div>
            <div class="astral-field">
              <label class="astral-chip" title="Share of the states at war"><input type="checkbox" class="native" data-premise-on="atWar"/><span>At war</span></label>
              <input type="range" class="astral-range" data-premise-range="atWar" min="0" max="100" step="1" />
              <span class="astral-caption" data-role="premise-atWar">67%</span>
            </div>
            <div class="astral-field">
              <label class="astral-chip" title="One state holds this share of the land"><input type="checkbox" class="native" data-premise-on="dominantPower"/><span>Dominant power</span></label>
              <input type="range" class="astral-range" data-premise-range="dominantPower" min="20" max="50" step="1" />
              <span class="astral-caption" data-role="premise-dominantPower">35%</span>
            </div>
            <div class="astral-field">
              <label class="astral-chip" title="Leave an unclaimed band between powers"><input type="checkbox" class="native" data-premise-on="neutralZone"/><span>Neutral zone</span></label>
              <input type="range" class="astral-range" data-premise-range="neutralZone" min="1" max="5" step="1" />
              <span class="astral-caption" data-role="premise-width">2 cells</span>
              <select class="astral-control" data-premise-zone="between">
                <option value="largest-borders">Largest power and its neighbours</option>
                <option value="largest-pair">The two largest powers</option>
                <option value="every-border">Every border</option>
              </select>
            </div>
          </div>
        </div>
        <div class="astral-tabs__panel" data-role="planet-realms" hidden>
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
        </div>
        <button type="button" class="astral-btn astral-chip" data-action="toggle-living">Living Sector</button>
        <button type="button" class="astral-btn" data-action="regen-civ" hidden>Regenerate Civilization Only</button>
      </div>
    </div>

    <div class="astral-tabs__panel" data-role="sector-actions">
      <button type="button" class="astral-btn astral-btn--primary astral-btn--block" data-action="generate-sector">Generate Sector</button>
      <button type="button" class="astral-btn astral-btn--block" data-action="focus-single-world">Focus on 1 World</button>
    </div>

    <button type="button" class="astral-btn astral-btn--primary astral-btn--block" data-action="generate-world" hidden>Generate World</button>
    <button type="button" class="astral-btn astral-btn--block" data-action="upscale-world" hidden>Upscale → Fast (40k)</button>
    <div class="astral-alert astral-alert--error" data-role="error" hidden></div>
  `;

  const el = <T extends HTMLElement>(sel: string) => root.querySelector<T>(sel)!;

  /** Keep a slider and its number box in lockstep; both feed the controller with a value clamped to the range. */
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

  let activeOrbitTargetId: string | null = null;
  const pickOrbitBody = (state: ShellState) => {
    const model = state.system;
    if (!model) return null;
    if (state.selectedBodyId) {
      const selected = model.bodies.find(b => b.id === state.selectedBodyId && b.kind === "planet");
      if (selected) return selected;
    }
    return (
      model.bodies.find(b => b.id === (state.activeBodyId ?? model.homeworldId) && b.kind === "planet") ??
      model.bodies.find(b => b.kind === "planet") ??
      null
    );
  };

  const syncSliders = [
    wireSlider(
      "sectorPixelDistance",
      v => controller.updateSectorOptions({ pixelDistance: v }),
      s => s.sectorPixelDistance
    ),
    wireSlider(
      "sectorStellarDensity",
      v => controller.updateSectorOptions({ stellarDensity: v }),
      s => s.sectorStellarDensity
    ),
    wireSlider(
      "systemOrbitScale",
      v => controller.updateSystemGenOptions({ orbitScale: v }),
      s => s.systemOrbitScale
    ),
    wireSlider(
      "skinCratering",
      v => controller.updateSkinOptions({ cratering: v }),
      s => s.skinCratering
    ),
    wireSlider(
      "skinLiquids",
      v => controller.updateSkinOptions({ liquids: v }),
      s => s.skinLiquids
    ),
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

  const syncOrbitSlider = wireSlider(
    "bodyOrbitAU",
    v => {
      if (activeOrbitTargetId) controller.setBodyOrbitAU(activeOrbitTargetId, v);
    },
    s => pickOrbitBody(s)?.orbit.semiMajorAxisAU ?? 1
  );

  const sectorPanel = el('[data-scale-panel="sector"]');
  const systemPanel = el('[data-scale-panel="system"]');
  const planetPanel = el('[data-scale-panel="planet"]');
  const sectorActions = el('[data-role="sector-actions"]');
  const civSection = el('[data-role="civ-section"]');
  const sectorCurrentsField = el('[data-role="sector-currents"]');
  const sectorCurrentsToggle = el<HTMLInputElement>('[data-bind="sectorCurrents"]');
  const civTitle = el('[data-role="civ-title"]');
  const planetRealms = el('[data-role="planet-realms"]');
  const orogenFields = el('[data-role="orogen-fields"]');
  const skinFields = el('[data-role="skin-fields"]');
  const worldGenTitle = el('[data-role="world-gen-title"]');
  const orbitAuBox = el('[data-role="orbit-au-box"]');
  const orbitAuLabel = el('[data-role="orbit-au-label"]');

  const sectorSeedInput = el<HTMLInputElement>('[data-bind="sectorSeed"]');
  const sectorShapeSelect = el<HTMLSelectElement>('[data-bind="sectorShape"]');
  const sectorWidthInput = el<HTMLInputElement>('[data-bind="sectorMapWidth"]');
  const sectorHeightInput = el<HTMLInputElement>('[data-bind="sectorMapHeight"]');
  const genSectorBtn = el<HTMLButtonElement>('[data-action="generate-sector"]');
  const focusWorldBtn = el<HTMLButtonElement>('[data-action="focus-single-world"]');

  const seedInput = el<HTMLInputElement>('[data-bind="seed"]');
  const planetTypeSelect = el<HTMLSelectElement>('[data-bind="planetType"]');
  const presetSelect = el<HTMLSelectElement>('[data-bind="preset"]');
  const detailRange = el<HTMLInputElement>('[data-bind="quality"]');
  const detailCells = el<HTMLInputElement>('[data-number="quality"]');
  const terrainRange = el<HTMLInputElement>('[data-bind="terrainDetail"]');
  const terrainCells = el<HTMLInputElement>('[data-number="terrainDetail"]');
  const cultureSetSelect = el<HTMLSelectElement>('[data-bind="cultureSet"]');
  const genBtn = el<HTMLButtonElement>('[data-action="generate-world"]');
  const upscaleBtn = el<HTMLButtonElement>('[data-action="upscale-world"]');
  const regenCivBtn = el<HTMLButtonElement>('[data-action="regen-civ"]');
  const livingBtn = el<HTMLButtonElement>('[data-action="toggle-living"]');

  const systemSeedInput = el<HTMLInputElement>('[data-bind="systemSeed"]');
  const starClassSelect = el<HTMLSelectElement>('[data-bind="starClass"]');
  const systemNameInput = el<HTMLInputElement>('[data-bind="systemName"]');
  const forceHabitableBtn = el<HTMLButtonElement>('[data-action="system-force-habitable"]');
  const planetAutoBtn = el<HTMLButtonElement>('[data-action="system-planet-auto"]');
  const planetCountRange = el<HTMLInputElement>('[data-bind="systemPlanetCount"]');
  const planetCountNumber = el<HTMLInputElement>('[data-number="systemPlanetCount"]');
  const rerollBtn = el<HTMLButtonElement>('[data-action="system-reroll"]');
  const cultureRegimeSelect = el<HTMLSelectElement>('[data-bind="systemCultureRegime"]');
  const systemCultureSetSelect = el<HTMLSelectElement>('[data-bind="systemCultureSet"]');
  const coreWorldsBtns = Array.from(root.querySelectorAll<HTMLButtonElement>("[data-system-core]"));
  const habitabilityBoostBtn = el<HTMLButtonElement>('[data-action="system-habitability-boost"]');
  const localCulturesBtn = el<HTMLButtonElement>('[data-action="system-local-cultures"]');
  const rerollSocietyBtn = el<HTMLButtonElement>('[data-action="system-reroll-society"]');
  const societySummaryEl = el<HTMLElement>('[data-role="system-society-summary"]');

  sectorSeedInput.addEventListener("change", () => {
    const val = sectorSeedInput.value.trim();
    if (val) controller.updateSectorOptions({ seed: val });
  });
  el<HTMLButtonElement>('[data-action="sector-random-seed"]').addEventListener("click", () => {
    controller.randomizeSectorSeed();
  });
  sectorShapeSelect.addEventListener("change", () => {
    controller.updateSectorOptions({ shape: sectorShapeSelect.value as SectorShapeId });
  });
  sectorWidthInput.addEventListener("change", () => {
    if (Number.isFinite(sectorWidthInput.valueAsNumber)) {
      controller.updateSectorOptions({ mapWidth: sectorWidthInput.valueAsNumber });
    }
  });
  sectorHeightInput.addEventListener("change", () => {
    if (Number.isFinite(sectorHeightInput.valueAsNumber)) {
      controller.updateSectorOptions({ mapHeight: sectorHeightInput.valueAsNumber });
    }
  });
  el<HTMLButtonElement>('[data-action="sector-reset-size"]').addEventListener("click", () => {
    if (typeof window === "undefined") return;
    controller.updateSectorOptions({ mapWidth: window.innerWidth, mapHeight: window.innerHeight });
  });
  genSectorBtn.addEventListener("click", () => {
    const patch: { seed?: string; mapWidth?: number; mapHeight?: number } = {};
    const seedVal = sectorSeedInput.value.trim();
    if (seedVal) patch.seed = seedVal;
    if (Number.isFinite(sectorWidthInput.valueAsNumber)) patch.mapWidth = sectorWidthInput.valueAsNumber;
    if (Number.isFinite(sectorHeightInput.valueAsNumber)) patch.mapHeight = sectorHeightInput.valueAsNumber;
    controller.updateSectorOptions(patch);
    void controller.generateSector();
  });
  focusWorldBtn.addEventListener("click", () => {
    void controller.focusOnSingleWorld();
  });

  seedInput.addEventListener("change", () => {
    const val = seedInput.value.trim();
    if (val) controller.updateSpec({ seed: val });
  });
  el<HTMLButtonElement>('[data-action="random-seed"]').addEventListener("click", () => {
    controller.randomizeSeed();
  });
  planetTypeSelect.addEventListener("change", () => {
    controller.setPlanetType(planetTypeSelect.value as PlanetaryArchetype);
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
  const settingSelect = el<HTMLSelectElement>('[data-bind="setting"]');
  settingSelect.addEventListener("change", () => {
    controller.updateCivilizationOptions({ setting: settingSelect.value });
  });
  sectorCurrentsToggle.addEventListener("change", () => {
    controller.updateSectorOptions({ currents: sectorCurrentsToggle.checked });
  });
  genBtn.addEventListener("click", () => {
    void controller.generateWorld();
  });
  upscaleBtn.addEventListener("click", () => {
    void controller.upscaleWorld();
  });
  regenCivBtn.addEventListener("click", () => {
    void controller.regenerateCivilization();
  });
  livingBtn.addEventListener("click", () => {
    controller.updateCivilizationOptions({ livingWorld: !controller.getState().livingWorld });
  });

  el<HTMLButtonElement>('[data-action="system-seed-random"]').addEventListener("click", () => {
    systemSeedInput.value = `Sys-${Math.floor(100000 + Math.random() * 900000)}`;
  });
  forceHabitableBtn.addEventListener("click", () => {
    controller.updateSystemGenOptions({ forceHabitable: !controller.getState().systemForceHabitable });
  });
  planetAutoBtn.addEventListener("click", () => {
    const current = controller.getState().systemPlanetCount;
    controller.updateSystemGenOptions({ planetCount: current === null ? 5 : null });
  });
  planetCountRange.addEventListener("input", () => {
    const count = Number(planetCountRange.value);
    planetCountNumber.value = String(count);
    controller.updateSystemGenOptions({ planetCount: count });
  });
  planetCountNumber.addEventListener("input", () => {
    const val = planetCountNumber.valueAsNumber;
    if (!Number.isFinite(val)) return;
    const clamped = Math.max(0, Math.min(12, Math.round(val)));
    planetCountRange.value = String(clamped);
    controller.updateSystemGenOptions({ planetCount: clamped });
  });
  rerollBtn.addEventListener("click", () => {
    const s = controller.getState();
    void controller.rerollSystem({
      systemSeed: systemSeedInput.value.trim() || undefined,
      starClass: starClassSelect.value || undefined,
      name: systemNameInput.value.trim() || undefined,
      forceHabitable: s.systemForceHabitable,
      planetCount: s.systemPlanetCount,
      orbitScale: s.systemOrbitScale,
      cultureRegime: s.systemCultureRegime,
      habitabilityBoost: s.systemHabitabilityBoost
    });
  });
  cultureRegimeSelect.addEventListener("change", () => {
    const nextRegime = cultureRegimeSelect.value as SystemCultureRegime;
    const s = controller.getState();
    const nextCultureSet =
      nextRegime === "auto"
        ? null
        : defaultSystemCultureSetForRegime(nextRegime, {
            sectorSetting: s.civSetting,
            originContext: s.system?.originContext,
            isSolPreset: s.system?.isSolPreset,
            fallback: s.civCultureSet
          });
    controller.setSystemSocietyOptions({
      cultureRegime: nextRegime,
      cultureSet: nextCultureSet
    });
  });
  systemCultureSetSelect.addEventListener("change", () => {
    controller.setSystemSocietyOptions({
      cultureSet: systemCultureSetSelect.value
    });
  });
  for (const btn of coreWorldsBtns) {
    btn.addEventListener("click", () => {
      controller.setSystemSocietyOptions({ coreWorlds: btn.dataset.systemCore as CoreWorldsOption });
    });
  }
  habitabilityBoostBtn.addEventListener("click", () => {
    const s = controller.getState();
    const current =
      s.system?.society?.habitabilityBoost ?? s.systemHabitabilityBoost ?? s.systemCultureRegime === "swordAndPlanet";
    controller.setSystemSocietyOptions({ habitabilityBoost: !current });
  });
  localCulturesBtn.addEventListener("click", () => {
    const s = controller.getState();
    const current = s.system?.society?.localCultures ?? s.systemLocalCultures;
    controller.setSystemSocietyOptions({ localCultures: !current });
  });
  rerollSocietyBtn.addEventListener("click", () => {
    controller.rerollSystemSociety();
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

  const premisePresetButtons = Array.from(root.querySelectorAll<HTMLButtonElement>("[data-premise-preset]"));
  const premiseRuleInputs = Array.from(root.querySelectorAll<HTMLInputElement>("[data-premise-rule]"));
  const atWarToggle = root.querySelector<HTMLInputElement>('[data-premise-on="atWar"]')!;
  const atWarRange = root.querySelector<HTMLInputElement>('[data-premise-range="atWar"]')!;
  const dominantToggle = root.querySelector<HTMLInputElement>('[data-premise-on="dominantPower"]')!;
  const dominantRange = root.querySelector<HTMLInputElement>('[data-premise-range="dominantPower"]')!;
  const zoneToggle = root.querySelector<HTMLInputElement>('[data-premise-on="neutralZone"]')!;
  const zoneRange = root.querySelector<HTMLInputElement>('[data-premise-range="neutralZone"]')!;
  const zoneSelect = el<HTMLSelectElement>('[data-premise-zone="between"]');
  const premiseBlurb = el<HTMLElement>('[data-role="premise-blurb"]');
  const atWarValue = el<HTMLElement>('[data-role="premise-atWar"]');
  const dominantValue = el<HTMLElement>('[data-role="premise-dominantPower"]');
  const widthValue = el<HTMLElement>('[data-role="premise-width"]');

  const zoneDefault: PremiseZoneRule = {
    between: "largest-borders",
    width: 2,
    systems: "independent",
    development: "border"
  };

  const updatePremise = (change: (rules: PremiseRules) => PremiseRules): void => {
    controller.updateCivilizationOptions({ premise: change(controller.getState().civPremise) });
  };
  const withoutRule = (
    rules: PremiseRules,
    key: "oneCulturePerEmpire" | "oneEmpirePerCulture" | "atWar" | "dominantPower" | "neutralZone"
  ): PremiseRules => {
    const next = { ...rules };
    delete next[key];
    return next;
  };
  const setShare = (rules: PremiseRules, key: "atWar" | "dominantPower", share: number): PremiseRules => ({
    ...rules,
    [key]: { share }
  });
  const setZone = (rules: PremiseRules, patch: Partial<PremiseZoneRule>): PremiseRules => ({
    ...rules,
    neutralZone: { ...zoneDefault, ...rules.neutralZone, ...patch }
  });

  for (const btn of premisePresetButtons) {
    btn.addEventListener("click", () => {
      const preset = PREMISE_PRESETS.find(entry => entry.id === btn.dataset.premisePreset);
      controller.updateCivilizationOptions({ premise: preset ? structuredClone(preset.rules) : {} });
    });
  }
  for (const input of premiseRuleInputs) {
    input.addEventListener("change", () => {
      const key = input.dataset.premiseRule as "oneCulturePerEmpire" | "oneEmpirePerCulture";
      updatePremise(rules => (input.checked ? { ...rules, [key]: true } : withoutRule(rules, key)));
    });
  }
  atWarToggle.addEventListener("change", () => {
    updatePremise(rules =>
      atWarToggle.checked ? { ...rules, atWar: { share: rules.atWar?.share ?? 0.67 } } : withoutRule(rules, "atWar")
    );
  });
  dominantToggle.addEventListener("change", () => {
    updatePremise(rules =>
      dominantToggle.checked
        ? { ...rules, dominantPower: { share: rules.dominantPower?.share ?? 0.35 } }
        : withoutRule(rules, "dominantPower")
    );
  });
  zoneToggle.addEventListener("change", () => {
    updatePremise(rules => (zoneToggle.checked ? setZone(rules, {}) : withoutRule(rules, "neutralZone")));
  });
  atWarRange.addEventListener("input", () => {
    updatePremise(rules => setShare(rules, "atWar", Number(atWarRange.value) / 100));
  });
  dominantRange.addEventListener("input", () => {
    updatePremise(rules => setShare(rules, "dominantPower", Number(dominantRange.value) / 100));
  });
  zoneRange.addEventListener("input", () => {
    updatePremise(rules => setZone(rules, { width: Number(zoneRange.value) }));
  });
  zoneSelect.addEventListener("change", () => {
    updatePremise(rules => setZone(rules, { between: zoneSelect.value as PremiseZoneRule["between"] }));
  });

  const labelBindings = {
    cultures: el('[data-label="cultures"]'),
    states: el('[data-label="states"]'),
    religions: el('[data-label="religions"]'),
    freeBurgs: el('[data-label="freeBurgs"]'),
    provincesRatio: el('[data-label="provincesRatio"]'),
    burgs: el('[data-label="burgs"]')
  };

  const sync = (state: ShellState) => {
    const scale = state.viewLevel;
    sectorPanel.hidden = scale !== "sector";
    systemPanel.hidden = scale !== "system";
    planetPanel.hidden = scale !== "planet";
    sectorActions.hidden = scale !== "sector";
    civSection.hidden = scale === "system";
    genBtn.hidden = scale !== "planet";
    regenCivBtn.hidden = scale !== "planet";
    livingBtn.hidden = scale !== "planet";
    planetRealms.hidden = scale !== "planet";

    const isSector = scale === "sector";
    sectorCurrentsField.hidden = !isSector;
    sectorCurrentsToggle.checked = state.sectorCurrents;
    sectorCurrentsToggle.disabled = state.generating;
    civTitle.textContent = isSector ? "Sector Civilizations" : "Civilization (FMG)";
    labelBindings.cultures.textContent = isSector ? "Species / Cultures" : "Cultures";
    labelBindings.states.textContent = "States";
    labelBindings.religions.textContent = isSector ? "Creeds" : "Religions";
    labelBindings.freeBurgs.textContent = isSector ? "Independent Systems" : "Free Burgs";
    labelBindings.provincesRatio.textContent = isSector ? "Galactic Sectors %" : "Provinces Ratio";
    labelBindings.burgs.textContent = isSector ? "Star Systems" : "Burgs";
    livingBtn.textContent = "Living World";
    livingBtn.classList.toggle("astral-chip--active", state.livingWorld);

    if (document.activeElement !== sectorSeedInput) sectorSeedInput.value = state.sectorSeed;
    sectorShapeSelect.value = state.sectorShape;
    if (document.activeElement !== sectorWidthInput) sectorWidthInput.value = String(state.sectorMapWidth);
    if (document.activeElement !== sectorHeightInput) sectorHeightInput.value = String(state.sectorMapHeight);
    genSectorBtn.disabled = state.generating;
    genSectorBtn.textContent = state.generating ? "Charting Sector..." : "Generate Sector";
    focusWorldBtn.disabled = state.generating;

    if (document.activeElement !== seedInput) seedInput.value = state.spec.seed;
    planetTypeSelect.value = state.planetType;
    const isTerran = state.planetType === "terran";
    orogenFields.hidden = !isTerran;
    skinFields.hidden = isTerran;
    worldGenTitle.textContent = isTerran ? "Planet Generation (Orogen V2)" : "Planetary Surface (Skin)";
    const nextUpscale = controller.nextUpscaleTier(state.spec.quality, state.spec.terrainDetail);
    upscaleBtn.hidden = scale !== "planet" || !isTerran;
    upscaleBtn.disabled = state.generating || !state.world || !nextUpscale;
    upscaleBtn.textContent = nextUpscale ? UPSCALE_LABELS[nextUpscale] : "Max Detail (High 204k)";

    presetSelect.value = state.preset;
    detailRange.value = String(QUALITY_ORDER.indexOf(state.spec.quality));
    detailCells.value = String(simulationParams(state.spec.quality).meshCells);
    terrainRange.value = String(Math.max(0, TERRAIN_ORDER.indexOf(state.spec.terrainDetail)));
    terrainCells.value = String(terrainParams(state.spec.terrainDetail).terrainCells);
    cellsRange.value = String(state.civDensity);
    cellsCount.value = String(getPointsNumber(state.civDensity));
    cultureSetSelect.value = state.civCultureSet;
    settingSelect.value = state.civSetting;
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

    const premise = state.civPremise;
    const preset = presetForRules(premise);
    for (const btn of premisePresetButtons) {
      btn.classList.toggle("astral-chip--active", (btn.dataset.premisePreset ?? "") === (preset?.id ?? ""));
    }
    premiseBlurb.textContent =
      preset?.blurb ?? (Object.keys(premise).length ? "Custom rules." : "Start from a preset, or build a combination.");
    for (const input of premiseRuleInputs) {
      input.checked = Boolean(premise[input.dataset.premiseRule as "oneCulturePerEmpire" | "oneEmpirePerCulture"]);
    }
    const atWar = premise.atWar;
    atWarToggle.checked = Boolean(atWar);
    atWarRange.disabled = !atWar;
    atWarRange.value = String(Math.round((atWar?.share ?? 0.67) * 100));
    atWarValue.textContent = `${Math.round((atWar?.share ?? 0.67) * 100)}%`;

    const dominant = premise.dominantPower;
    dominantToggle.checked = Boolean(dominant);
    dominantRange.disabled = !dominant;
    dominantRange.value = String(Math.round((dominant?.share ?? 0.35) * 100));
    dominantValue.textContent = `${Math.round((dominant?.share ?? 0.35) * 100)}%`;

    const zone = premise.neutralZone;
    zoneToggle.checked = Boolean(zone);
    zoneRange.disabled = !zone;
    zoneSelect.disabled = !zone;
    zoneRange.value = String(zone?.width ?? 2);
    zoneSelect.value = zone?.between ?? "largest-borders";
    widthValue.textContent = `${zone?.width ?? 2} ${(zone?.width ?? 2) === 1 ? "cell" : "cells"}`;

    genBtn.disabled = state.generating;
    genBtn.textContent = state.generating ? "Building Planet..." : "Generate World";
    regenCivBtn.disabled = state.generating || !state.world;

    if (document.activeElement !== systemSeedInput) {
      systemSeedInput.value = state.system?.systemSeed ?? state.spec.seed;
    }
    starClassSelect.value = state.system?.starClass ?? "";
    if (document.activeElement !== systemNameInput) systemNameInput.value = state.system?.name ?? "";
    forceHabitableBtn.classList.toggle("astral-chip--active", state.systemForceHabitable);
    const isAutoPlanets = state.systemPlanetCount === null;
    planetAutoBtn.classList.toggle("astral-chip--active", isAutoPlanets);
    const displayedCount = state.systemPlanetCount ?? state.system?.bodies.filter(b => b.kind === "planet").length ?? 5;
    planetCountRange.value = String(displayedCount);
    if (document.activeElement !== planetCountNumber) planetCountNumber.value = String(displayedCount);
    const orbitBody = pickOrbitBody(state);
    activeOrbitTargetId = orbitBody?.id ?? null;
    orbitAuBox.hidden = !orbitBody;
    if (orbitBody) {
      orbitAuLabel.textContent = `Orbit (AU) — ${orbitBody.name}`;
      syncOrbitSlider(state);
    }
    rerollBtn.disabled = state.generating || (!state.world && !state.system);

    const activeRegimeChoice = state.system?.cultureRegime ?? state.systemCultureRegime;
    cultureRegimeSelect.value = activeRegimeChoice;
    const isAutoRegime = activeRegimeChoice === "auto";
    const defaultCultureSet = defaultSystemCultureSetForRegime(activeRegimeChoice, {
      sectorSetting: state.civSetting,
      originContext: state.system?.originContext,
      isSolPreset: state.system?.isSolPreset,
      fallback: state.civCultureSet
    });
    systemCultureSetSelect.disabled = state.generating || isAutoRegime;
    systemCultureSetSelect.value = isAutoRegime
      ? defaultCultureSet
      : (state.system?.cultureSet ?? state.systemCultureSet ?? defaultCultureSet);
    const activeCoreChoice = state.system?.coreWorlds ?? state.systemCoreWorlds;
    for (const btn of coreWorldsBtns) {
      btn.classList.toggle("astral-segmented__option--active", btn.dataset.systemCore === activeCoreChoice);
      btn.disabled = state.generating || !state.system;
    }
    const boostOn =
      state.system?.society?.habitabilityBoost ??
      state.systemHabitabilityBoost ??
      activeRegimeChoice === "swordAndPlanet";
    habitabilityBoostBtn.classList.toggle("astral-chip--active", Boolean(boostOn));
    const localCulturesOn = state.system?.society?.localCultures ?? state.systemLocalCultures;
    localCulturesBtn.classList.toggle("astral-chip--active", Boolean(localCulturesOn));
    rerollSocietyBtn.disabled = state.generating || !state.system;
    const soc = state.system?.society;
    if (soc) {
      const habitableCount = state.system!.bodies.filter(b => isLandable(b) && b.astro.HI <= 2).length;
      const cradleName = state.system!.bodies.find(b => b.id === soc.cradleBodyId)?.name ?? soc.cradleBodyId;
      societySummaryEl.textContent = `${SYSTEM_REGIME_LABELS[soc.regime] ?? soc.regime} · Cradle: ${cradleName} · ${habitableCount} habitable · ${soc.cultures.length} cultures`;
    } else {
      societySummaryEl.textContent = "Society synthesizes automatically when entering a system.";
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
