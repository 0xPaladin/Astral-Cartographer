// Enter and leave the Astral view: swap the layer profile and, when available, the chart style
import Alea from "alea";
import { Controllers } from "@/controllers";
import { ASTRAL_DEFAULT_PRESET, ASTRAL_PRESETS } from "@/data/astral-layers";
import { ANOMALY_DIVIDER, readingOf, resolveAstralLegend } from "@/data/astral-markers";
import { ASTRAL_CULTURE_SETS } from "@/data/culture-sets";
import { ASTRAL_ERAS, clampDevelopment, DEFAULT_ERAS, type Era, isSameEraList } from "@/data/development";
import { isAstralBase } from "@/data/name-bases";
import { getPfBuilding, PF_BUILDINGS_CATALOG } from "@/data/pathfinder-downtime";
import { assignAstralStateRoster } from "@/data/roster-content";
import { getSettingDevelopment, getSettingEras, getSettingPack } from "@/data/settings";
import { buildingName } from "@/data/settings/terms";
import { Goods } from "@/model/economy/goods-generator";
import { Production } from "@/model/economy/production-generator";
import { Icons } from "@/model/icons";
import { Options } from "@/model/options/options-model";
import type { OptionsData } from "@/model/options/options-schema";
import { pickFor, sectorWordFor } from "@/model/physical/astral-naming";
import { Burgs } from "@/model/political/burgs-generator";
import { FACTION_SECTOR_SCALE, FACTION_WORLD_SCALE } from "@/model/political/faction-scale";
import { generateFactionName, nodeBuildings, syncFactionState } from "@/model/political/factions-generator";
import { Military, type Regiment } from "@/model/political/military-generator";
import {
  getAstralMilitaryUnits,
  getDefaultMilitaryUnits,
  isAstralMilitaryUnits,
  upgradeAstralUnits
} from "@/model/political/military-units";
import { Provinces } from "@/model/political/provinces-generator";
import { States, type TariffRule } from "@/model/political/states-generator";
import { classifyAstralRegime, Development } from "@/model/society/development-generator";
import { Names } from "@/model/society/names-generator";
import { Layers, type LayersState } from "@/renderers/layers";
import { applyPerformanceSettings, setHaloOwnedByBorders } from "@/renderers/performance";
import { is3dView, isAstralView, returnToAstralSector, setAstralView } from "@/renderers/view-mode";
import { StylePresetsService } from "@/services/style-presets";
import type { Good } from "@/types/economy";
import type { MilitaryUnit } from "@/types/military";
import type { DowntimeScale } from "@/types/pathfinder-downtime";
import type { StylesData } from "@/types/styles";
import { refreshEditors } from "@/ui/dialog/dialog-helpers";
import { invokeActiveZooming } from "@/ui/map/zoom";
import { tip } from "@/ui/tooltips";
import { capitalize, findEl } from "@/utils";
import { createRng } from "@/utils/rng";

const PROFILE_KEY = "fmg-astral-previous-profile";
const POLITICAL_LAYERS = [
  "borders",
  "burgIcons",
  "ice",
  "labels",
  "lakes",
  "rivers",
  "routes",
  "scaleBar",
  "states",
  "vignette"
];

const ASTRAL_BASE_DEVELOPMENT: Record<string, number> = {
  VRARC: 98,
  TRKCL: 96,
  TRKSY: 94,
  VRSOL: 94,
  VRACN: 92,
  TRKDM: 92,
  VRELY: 91,
  TRKCO: 90,
  TRKLG: 90,
  VRECH: 90,
  VRCRY: 88,
  GRMVE: 88,
  TRKTE: 86,
  TRKSK: 86,
  GRMCH: 86,
  TRKDR: 84,
  VRHEG: 84,
  TRKMR: 82,
  VRMIG: 82,
  VRGRY: 82,
  TRKHN: 80,
  GRMCA: 80,
  VRHUI: 80,
  GRMCS: 78,
  VRXOT: 78,
  GRMIR: 74,
  TRKCN: 64,
  VRONE: 90,
  VRFRN: 68,
  GRMCO: 62,
  GRMGO: 62,
  GRMRN: 52,
  GRMGS: 32,
  GRMSW: 26
};

const ASTRAL_NAME_BASES = [
  "TRKCO",
  "TRKTE",
  "TRKCN",
  "TRKSY",
  "TRKLG",
  "TRKSK",
  "TRKHN",
  "TRKDR",
  "TRKMR",
  "TRKDM",
  "TRKCL",
  "GRMCO",
  "GRMGO",
  "GRMIR",
  "GRMCH",
  "GRMVE",
  "GRMCS",
  "GRMGS",
  "GRMSW",
  "GRMRN",
  "GRMCA",
  "VRARC",
  "VRACN",
  "VRELY",
  "VRSOL",
  "VRHEG",
  "VRMIG",
  "VRHUI",
  "VRCRY",
  "VRECH",
  "VRGRY",
  "VRXOT",
  "VRFRN",
  "VRONE"
];

interface BurgSnapshot {
  i: number;
  name?: string;
}

interface StateSnapshot {
  i: number;
  name: string;
  form?: string;
  formName?: string;
  fullName?: string;
  label?: string;
  tariffs?: TariffRule[];
  rosterId?: string;
  alert?: number;
  military?: Regiment[];
}

interface ProvinceSnapshot {
  i: number;
  name: string;
  formName?: string;
  fullName?: string;
}

interface MarkerSnapshot {
  i: number;
  name: string;
  icon: string;
  note?: string;
}

interface FactionSnapshot {
  i: number;
  name: string;
  scale?: DowntimeScale;
  hqBuildingName?: string;
  outpostBuildingNames?: Array<string | undefined>;
}

interface StoredProfile {
  stylePreset: string;
  styled: boolean;
  layers: LayersState;
}

interface Profile extends StoredProfile {
  styles: StylesData;
  extents?: string;
  burgs?: BurgSnapshot[];
  states?: StateSnapshot[];
  provinces?: ProvinceSnapshot[];
  goods?: Good[];
  cellsGood?: Uint16Array;
  markers?: MarkerSnapshot[];
  factions?: FactionSnapshot[];
  eras?: Era[];
  cellsDevelopment?: Uint8Array;
  culturesDevelopment?: { i: number; development?: number }[];
  militaryUnits?: MilitaryUnit[];
  moneyUnit?: string;
}

let profile: Profile | null = null;
let transition = 0;

function getAstralBaseForCulture(cultureId: number): string {
  const culture = pack?.cultures?.[cultureId];
  if (culture?.base && isAstralBase(Names.getNameBase(culture.base))) {
    return culture.base;
  }
  return ASTRAL_NAME_BASES[(cultureId || 1) % ASTRAL_NAME_BASES.length];
}

function generateAstralBurgName(burg: { i: number; culture?: number }): string {
  const baseId = getAstralBaseForCulture(burg.culture ?? 0);
  const rng = Alea(`${options?.map?.seed ?? ""}/astral/burg/name/${burg.i}`);
  const oldRandom = Math.random;
  Math.random = rng;
  let name = "Alpha";
  try {
    name = Names.getBase(baseId);
  } finally {
    Math.random = oldRandom;
  }
  return name && name !== "ERROR" ? name : "Alpha";
}

function applyAstralNames(): void {
  if (!pack?.burgs || !pack?.states) return;

  for (const burg of pack.burgs) {
    if (!burg?.i || burg.removed) continue;
    const base = Names.getNameBase(pack.cultures?.[burg.culture ?? 0]?.base);
    if (!isAstralBase(base)) {
      const astralName = generateAstralBurgName(burg);
      Burgs.rename(burg.i, astralName);
    }
  }

  for (const state of pack.states) {
    if (!state?.i || state.removed || !state.name) continue;
    const capital = state.capital ? pack.burgs[state.capital] : undefined;
    const culture = state.culture ?? 0;
    const astralBaseId = getAstralBaseForCulture(culture);
    const astralBase = Names.getNameBase(astralBaseId);
    const polityWords = astralBase?.groups?.polities?.filter(w => !/\bof\b/i.test(w)) ?? [
      "United Federation",
      "Galactic Union",
      "Core Worlds",
      "Star League",
      "Hegemony",
      "Dominion",
      "Commonwealth"
    ];
    const word = pickFor(polityWords, capital?.name || state.name) ?? "Federation";

    if (capital?.name && state.name !== capital.name) {
      States.rename(state.i, capital.name);
    }
    States.setForm(state.i, word);
  }

  for (const province of pack.provinces ?? []) {
    if (!province?.i || province.removed || !province.name) continue;
    const culture = pack.burgs?.[province.burg]?.culture ?? 0;
    const word = sectorWordFor(province.name, culture) ?? "Sector";
    Provinces.setForm(province.i, word);
  }

  Layers.draw("labels");
}

function applyAstralDevelopment(): void {
  if (!pack?.cells) return;
  const settingId = options.generation?.setting;
  const band = getSettingDevelopment(settingId);
  // Astral view is a sci-fi lens even on a fantasy setting, so it falls back to the astral ladder
  const settingEras = band ? getSettingEras(settingId) : Development.getAstralEras();
  if (
    isSameEraList(options.map.eras, DEFAULT_ERAS) ||
    isSameEraList(options.map.eras, ASTRAL_ERAS) ||
    isSameEraList(options.map.eras, settingEras)
  ) {
    options.map.eras = settingEras;
  }

  const astralSet = (ASTRAL_CULTURE_SETS as readonly string[]).includes(options.map.cultures?.set ?? "");
  if (pack.cultures) {
    // a non-astral set entering Astral is remapped to a space-faring base; an astral set keeps its own levels
    for (const culture of pack.cultures) {
      if (!culture?.i || culture.removed) continue;
      let level = culture.development ?? 0;
      if (!astralSet && level < 48) level = ASTRAL_BASE_DEVELOPMENT[getAstralBaseForCulture(culture.i)] ?? 64;
      if (!astralSet) culture.development = band ? clampDevelopment(level, band.min, band.max) : level;
    }
  }
  Development.generateAstral();
}

function applyAstralMoneyUnit(): void {
  const money = options.map?.units?.money;
  if (!money || (money.unit && money.unit !== "uncia")) return;
  const cultures = (pack?.cultures ?? []).filter(c => c.i && !c.removed);
  const postScarcityCount = cultures.filter(c => classifyAstralRegime(c) === "postScarcity").length;
  money.unit = cultures.length > 0 && postScarcityCount > cultures.length / 2 ? "exajoule" : "credit";
}

function applyAstralGoods(): void {
  if (!pack?.cells) return;
  const hasCurrentAstral =
    Goods.isAstralCatalogue() &&
    options.map.goods.some(good => good.tags?.includes("domestic")) &&
    new Set(options.map.goods.map(good => good.name)).size === options.map.goods.length;
  if (!hasCurrentAstral) {
    const previousIds = (options.map.goods ?? []).map(good => good.i);
    Goods.switchToAstralGoods();
    States.pruneTariffs({ goods: previousIds.filter(id => !Goods.get(id)) });
    Goods.generate();
    Production.regenerate();
    Layers.draw("markets", "goods", "trade");
  }
}

function applyAstralMilitary(): void {
  if (!pack?.states || !pack?.cells) return;
  const defaults = getAstralMilitaryUnits();
  const units = options.map.military?.units;
  if (!isAstralMilitaryUnits(units)) {
    options.map.military.units = defaults;
  } else {
    // Older Astral maps keep their custom units but gain any new doctrine branches and ship classes.
    const present = new Set(units.map(unit => unit.name));
    for (const unit of defaults) if (!present.has(unit.name)) units.push(unit);
    upgradeAstralUnits(units, defaults);
  }
  for (const state of pack.states) {
    if (!state.i || state.removed) continue;
    state.rosterId = assignAstralStateRoster(state, pack.cultures ?? []);
  }
  Military.generate();
  if (Layers.state.active.includes("military")) Layers.draw("military");
}

function applyAstralMarkers(): void {
  if (!pack?.markers) return;
  const settingId = typeof options === "undefined" ? undefined : options?.generation?.setting;
  if (getSettingPack(settingId).sciFi) {
    Layers.draw("markers");
    return;
  }
  for (const marker of pack.markers) {
    const reading = readingOf(marker.type, settingId);
    if (!reading || marker.hidden) continue;
    const legend = resolveAstralLegend(marker.type, `${marker.i}|${marker.name ?? ""}`, settingId);
    if (legend && !marker.note?.includes(ANOMALY_DIVIDER)) {
      const original = marker.note ? `${ANOMALY_DIVIDER}${marker.note}` : "";
      marker.note = `${legend}${original}`;
    }
    marker.icon = Icons.reference(reading.icon);
    marker.name = capitalize(reading.reading);
  }
  Layers.draw("markers");
}

function applyAstralFactions(): void {
  if (!pack?.factions) return;
  const seed = options?.map?.seed ?? "astral-factions";
  for (const faction of pack.factions) {
    if (!faction?.i || faction.removed) continue;
    faction.scale = FACTION_SECTOR_SCALE;
    syncFactionState(faction);
    const renameBld = (b?: { name: string; templateId?: string }) => {
      if (!b?.templateId) return;
      const tpl = getPfBuilding(b.templateId) ?? PF_BUILDINGS_CATALOG.guildhall;
      if (tpl) b.name = buildingName(tpl.id, tpl.name);
    };
    renameBld(faction.hq?.building);
    for (const op of faction.outposts ?? []) renameBld(op.building);
    if (faction.lock) continue;
    const hqBurgName = faction.hq?.burgId ? pack.burgs?.[faction.hq.burgId]?.name : undefined;
    const hqMarkerName = faction.hq?.markerId !== undefined ? pack.markers?.[faction.hq.markerId]?.name : undefined;
    const rng = createRng(`${seed}/astral/faction/${faction.i}`);
    faction.name = generateFactionName(
      faction.category,
      faction.type,
      faction.culture,
      hqBurgName,
      hqMarkerName,
      rng,
      true
    );
  }
  if (Layers.state.active.includes("factions")) Layers.draw("factions");
}

function reverseAstralState(previous: Profile | null): void {
  if (!pack) return;

  if (previous?.burgs) {
    for (const b of previous.burgs) {
      const burg = pack.burgs[b.i];
      if (burg) {
        burg.name = b.name;
        if (burg.label?.text !== undefined) burg.label.text = b.name ?? "";
      }
    }
  }

  if (previous?.states) {
    for (const s of previous.states) {
      const state = pack.states[s.i];
      if (state) {
        state.name = s.name;
        state.form = s.form;
        if (s.formName) state.formName = s.formName;
        else delete state.formName;
        state.fullName = s.fullName;
        if (state.label?.text !== undefined && s.label !== undefined) {
          state.label.text = s.label;
        }
        if (state.economy && s.tariffs !== undefined) {
          state.economy.tariffs = structuredClone(s.tariffs);
        }
        state.rosterId = s.rosterId;
        if (s.alert !== undefined) state.alert = s.alert;
        if (s.military !== undefined) state.military = structuredClone(s.military);
      }
    }
  }

  // Astral commands and formations are generated on entry; never carry them into fantasy mode.
  for (const state of pack.states ?? []) {
    if (!state?.i || state.removed) continue;
    delete state.theaters;
    delete state.formations;
  }

  if (previous?.provinces) {
    for (const p of previous.provinces) {
      const province = pack.provinces[p.i];
      if (province) {
        province.name = p.name;
        province.formName = p.formName ?? "";
        province.fullName = p.fullName ?? p.name;
      }
    }
  }
  Layers.draw("labels");

  if (previous?.eras) {
    options.map.eras = structuredClone(previous.eras);
  } else if (
    isSameEraList(options.map.eras, ASTRAL_ERAS) ||
    isSameEraList(options.map.eras, getSettingEras(options.generation?.setting))
  ) {
    options.map.eras = Development.getDefaultEras();
  }

  if (previous?.culturesDevelopment && pack.cultures) {
    for (const entry of previous.culturesDevelopment) {
      const culture = pack.cultures[entry.i];
      if (culture) culture.development = entry.development;
    }
  }

  if (previous?.cellsDevelopment && pack.cells) {
    pack.cells.development = new Uint8Array(previous.cellsDevelopment);
  }

  if (previous?.goods && previous?.cellsGood) {
    options.map.goods = structuredClone(previous.goods);
    pack.cells.good = new Uint16Array(previous.cellsGood);
    Goods.sync();
    Production.regenerate();
    Layers.draw("markets", "goods", "trade");
  } else if (Goods.isAstralCatalogue()) {
    Goods.restoreDefaults();
    Goods.generate();
    Production.regenerate();
    Layers.draw("markets", "goods", "trade");
  }

  if (previous?.militaryUnits) {
    options.map.military.units = structuredClone(previous.militaryUnits);
    if (Layers.state.active.includes("military")) Layers.draw("military");
  } else if (isAstralMilitaryUnits(options.map.military?.units)) {
    options.map.military.units = getDefaultMilitaryUnits();
    for (const state of pack.states ?? []) {
      if (state.i && !state.removed) delete state.rosterId;
    }
    Military.generate();
    if (Layers.state.active.includes("military")) Layers.draw("military");
  }

  if (previous?.markers) {
    for (const m of previous.markers) {
      const marker = pack.markers?.find(entry => entry.i === m.i);
      if (marker) {
        marker.name = m.name;
        marker.icon = m.icon;
        if (m.note !== undefined) marker.note = m.note;
        else delete marker.note;
      }
    }
  } else {
    for (const marker of pack.markers ?? []) {
      if (marker.note?.includes(ANOMALY_DIVIDER)) {
        marker.note = marker.note.split(ANOMALY_DIVIDER)[1];
      }
    }
  }
  Layers.draw("markers");

  if (previous?.factions && pack.factions) {
    for (const snap of previous.factions) {
      const faction = pack.factions.find(entry => entry?.i === snap.i);
      if (!faction) continue;
      faction.name = snap.name;
      faction.scale = snap.scale ?? FACTION_WORLD_SCALE;
      const hqBld = faction.hq ? nodeBuildings(faction.hq)[0] : undefined;
      if (snap.hqBuildingName && hqBld) hqBld.name = snap.hqBuildingName;
      if (snap.outpostBuildingNames) {
        (faction.outposts ?? []).forEach((op, idx) => {
          const prevName = snap.outpostBuildingNames?.[idx];
          const opBld = nodeBuildings(op)[0];
          if (prevName && opBld) opBld.name = prevName;
        });
      }
    }
    if (Layers.state.active.includes("factions")) Layers.draw("factions");
  }

  const money = options.map?.units?.money;
  if (money) {
    if (previous?.moneyUnit !== undefined) {
      money.unit = previous.moneyUnit;
    } else if (["credit", "energy credit", "exajoule", "quantum"].includes(money.unit)) {
      money.unit = "uncia";
    }
  }

  refreshEditors();
}

function saveProfile(value: StoredProfile): void {
  try {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(value));
  } catch {
    // a full storage only costs the cross-reload fallback
  }
}

function readProfile(): StoredProfile | null {
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    if (!raw) return null;
    const value = JSON.parse(raw) as Partial<StoredProfile>;
    if (typeof value.stylePreset !== "string" || typeof value.styled !== "boolean") return null;
    const layers = value.layers;
    if (!layers || !Array.isArray(layers.order) || !Array.isArray(layers.active)) return null;
    return { stylePreset: value.stylePreset, styled: value.styled, layers };
  } catch {
    return null;
  }
}

function clearProfile(): void {
  try {
    localStorage.removeItem(PROFILE_KEY);
  } catch {
    // nothing to clear
  }
}

function applyLayers(active: readonly string[], order?: string[], render = true): void {
  Layers.restore({ order: order ?? Layers.state.order, active: [...active] });
  if (render) Layers.drawAll();
}

function applyButtonState(astral: boolean): void {
  const viewMode = findEl("viewMode");
  if (!viewMode) return;
  for (const button of viewMode.querySelectorAll("button")) button.classList.remove("pressed");
  findEl(astral ? "viewAstral" : "viewStandard")?.classList.add("pressed");
}

async function applyStyle(styles: unknown, current: number): Promise<void> {
  if (current !== transition) return;
  await Controllers.StylePresetsEditor.applyPreset(styles);
  if (current !== transition) return;
  Layers.drawAll();
  invokeActiveZooming();
  void Controllers.StyleEditor.refresh(true);
}

async function enter(): Promise<void> {
  if (isAstralView()) return;
  if (options.app.mode) return void tip("Finish editing before entering Astral view", false, "error");
  if (is3dView()) await Controllers.View3d.enterStandard();

  const styled = StylePresetsService.isSystem("astral");
  const burgsSnapshot: BurgSnapshot[] = (pack.burgs ?? []).map(b => ({
    i: b.i,
    name: b.name
  }));

  const statesSnapshot: StateSnapshot[] = (pack.states ?? []).map(s => ({
    i: s.i,
    name: s.name,
    form: s.form,
    formName: s.formName,
    fullName: s.fullName,
    label: s.label?.text,
    tariffs: s.economy?.tariffs ? structuredClone(s.economy.tariffs) : undefined,
    rosterId: s.rosterId,
    alert: s.alert,
    military: s.military ? structuredClone(s.military) : undefined
  }));

  const provincesSnapshot: ProvinceSnapshot[] = (pack.provinces ?? []).map(p => ({
    i: p.i,
    name: p.name,
    formName: p.formName,
    fullName: p.fullName
  }));

  const goodsSnapshot = options.map.goods ? structuredClone(options.map.goods) : undefined;
  const cellsGoodSnapshot = pack.cells?.good ? new Uint16Array(pack.cells.good) : undefined;
  const erasSnapshot = options.map.eras ? structuredClone(options.map.eras) : undefined;
  const cellsDevSnapshot = pack.cells?.development ? new Uint8Array(pack.cells.development) : undefined;
  const culturesDevSnapshot = (pack.cultures ?? []).map(c => ({ i: c.i, development: c.development }));
  const militaryUnitsSnapshot = options.map.military?.units ? structuredClone(options.map.military.units) : undefined;

  const markersSnapshot: MarkerSnapshot[] = (pack.markers ?? []).map(m => ({
    i: m.i,
    name: m.name,
    icon: m.icon,
    note: m.note
  }));

  const factionsSnapshot: FactionSnapshot[] = (pack.factions ?? [])
    .filter(f => Boolean(f?.i))
    .map(f => ({
      i: f.i,
      name: f.name,
      scale: f.scale,
      hqBuildingName: f.hq?.building?.name,
      outpostBuildingNames: (f.outposts ?? []).map(op => op.building?.name)
    }));

  const next: Profile = {
    stylePreset: options.map.style.preset,
    styled,
    layers: Layers.state,
    styles: structuredClone(styles),
    extents: options.map.extents,
    burgs: burgsSnapshot,
    states: statesSnapshot,
    provinces: provincesSnapshot,
    goods: goodsSnapshot,
    cellsGood: cellsGoodSnapshot,
    markers: markersSnapshot,
    factions: factionsSnapshot,
    eras: erasSnapshot,
    cellsDevelopment: cellsDevSnapshot,
    culturesDevelopment: culturesDevSnapshot,
    militaryUnits: militaryUnitsSnapshot,
    moneyUnit: options.map?.units?.money?.unit
  };
  profile = next;
  saveProfile({ stylePreset: next.stylePreset, styled: next.styled, layers: next.layers });
  const current = ++transition;

  setAstralView(true);
  setHaloOwnedByBorders(true);
  options.map.astral = true;
  if (styled) options.map.style.preset = "astral";
  Options.persist();
  applyButtonState(true);
  returnToAstralSector();
  // The styled path redraws once after the Astral preset lands; the chain is still drawn if it fails.
  applyLayers(ASTRAL_PRESETS[ASTRAL_DEFAULT_PRESET].layers, undefined, !styled);

  applyAstralNames();
  applyAstralDevelopment();
  applyAstralMoneyUnit();
  applyAstralGoods();
  applyAstralMilitary();
  applyAstralMarkers();
  applyAstralFactions();
  refreshEditors();

  if (!styled) return;
  const loaded = await StylePresetsService.load("astral");
  if (current !== transition || !isAstralView()) return;
  if (loaded.error) {
    tip(`${loaded.error}. Keeping the current style`, false, "error", 8000);
    Layers.drawAll();
  } else await applyStyle(loaded.styles, current);
}

async function exit(): Promise<void> {
  if (!isAstralView()) return;
  if (is3dView()) await Controllers.View3d.enterStandard();
  const current = ++transition;
  const previousProfile = profile;
  const stored = readProfile();
  const restoreStyle = previousProfile?.styled ?? stored?.styled ?? StylePresetsService.isSystem("astral");

  setAstralView(false);
  setHaloOwnedByBorders(false);
  options.map.astral = false;
  if (options.map.extents === "astral") {
    options.map.extents = (previousProfile?.extents as OptionsData["map"]["extents"]) ?? "whole";
  }
  options.map.style.preset = previousProfile?.stylePreset ?? stored?.stylePreset ?? "default";
  Options.persist();
  applyButtonState(false);

  if (typeof grid === "undefined" || !grid?.cells) {
    profile = null;
    clearProfile();
    return;
  }

  returnToAstralSector();
  applyLayers(
    previousProfile?.layers.active ?? stored?.layers.active ?? POLITICAL_LAYERS,
    previousProfile?.layers.order ?? stored?.layers.order
  );

  reverseAstralState(previousProfile);

  if (restoreStyle) {
    if (profile) await applyStyle(profile.styles, current);
    else {
      const loaded = await StylePresetsService.load(options.map.style.preset);
      if (current !== transition || isAstralView()) return;
      if (loaded.error) tip(`${loaded.error}. Applying the default style`, false, "error", 8000);
      await applyStyle(loaded.styles, current);
    }
  }

  profile = null;
  clearProfile();
}

const toggle = async (): Promise<void> => (isAstralView() ? exit() : enter());

/** Adopt the persisted mode without re-applying anything: the loaded map already carries its state */
function hydrate(): void {
  const astral = options.map.astral === true;
  setAstralView(astral);
  setHaloOwnedByBorders(astral);
  applyButtonState(astral);
}

// the halo lives on the states layer but is switched by the Borders one, so re-check it on every change
Layers.subscribe(() => applyPerformanceSettings());

window?.addEventListener?.("map:generated", hydrate);

export const AstralMode = { enter, exit, toggle, hydrate };
