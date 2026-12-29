import { getSettingEras, getSettingPack } from "@/data/settings";
import { systemHookFor } from "@/model/astral/system-hooks";
import { DEAL_KINDS } from "@/model/economy/deals";
import type { OptionsData } from "@/model/options/options-schema";
import type { Moon, Planet } from "@/model/physical/astral-system/planet";
import { Emblems } from "@/model/political/emblems-generator";
import { Provinces } from "@/model/political/provinces-generator";
import type { Culture } from "@/model/society/cultures-generator";
import { worldTagsFor } from "@/model/story/world-tags";
import { policyFromState, profileFromState } from "@/model/system/system-stats";
import type { PackedGraph } from "@/types/packed-graph";
import type { OriginBurgEconomy, OriginGoodFlow, OriginGoodRecord, SystemOriginContext } from "@/types/planetary";
import { getSectorColor } from "@/utils/color-utils";
import type { BodySociety, SystemCultureRecord, SystemPolityRecord, SystemSociety } from "./system-society";

type CelestialBody = Planet | Moon;

export interface PlanetarySocietyContext {
  bodySociety?: BodySociety;
  systemSociety?: SystemSociety;
}

const WILDLANDS_CULTURE = {
  i: 0,
  name: "Wildlands",
  base: "ENGLI",
  origins: [null],
  shield: "round",
  type: "Generic",
  tags: []
} as unknown as Culture;

const POLITY_FORM_LABELS: Record<SystemPolityRecord["kind"], string> = {
  nation: "Commonwealth",
  house: "Principality",
  charter: "Charter",
  freehold: "Freehold",
  syndicate: "Syndicate",
  possession: "Possession"
};

/** What a regime decision needs from the sector origin: no clone, no economy snapshot. */
export type SystemOriginSummary = Pick<SystemOriginContext, "isCapital" | "port">;

/** The light origin facts the regime resolver reads; a full context is only made when a system is opened. */
export function systemOriginSummary(pack: PackedGraph, burgId: number): SystemOriginSummary | undefined {
  const burg = pack?.burgs?.[burgId];
  if (!burg) return undefined;
  return { isCapital: Boolean(burg.capital), port: burg.port || 0 };
}

/** Extract sector polity, culture, province and religion context from a parent star system burg */
export function extractSystemOriginContext(pack: PackedGraph, burgId: number): SystemOriginContext | undefined {
  if (!pack?.burgs?.[burgId]) return undefined;
  const burg = pack.burgs[burgId];
  const cell = burg.cell;
  const cultureId = burg.culture ?? 0;
  const stateId = burg.state ?? 0;
  const culture = cultureId && pack.cultures?.[cultureId] ? structuredClone(pack.cultures[cultureId]) : undefined;
  const state = stateId && pack.states?.[stateId] ? structuredClone(pack.states[stateId]) : undefined;
  const provinceId = pack.cells?.province?.[cell] ?? 0;
  const province = pack.provinces?.[provinceId] ? structuredClone(pack.provinces[provinceId]) : undefined;
  const religionId = pack.cells?.religion?.[cell] ?? 0;
  const religion = pack.religions?.[religionId] ? structuredClone(pack.religions[religionId]) : undefined;

  const minorityCultures: Culture[] = [];
  if (pack.cultures && state?.i) {
    const stateBurgs = pack.burgs.filter(b => b?.i && !b.removed && b.state === state.i && b.culture !== burg.culture);
    for (const sb of stateBurgs) {
      if (!sb.culture) continue;
      const mc = pack.cultures[sb.culture];
      if (mc && !minorityCultures.some(c => c.i === mc.i)) {
        minorityCultures.push(structuredClone(mc));
        if (minorityCultures.length >= 2) break;
      }
    }
  }

  const hookId = systemHookFor(burgId, pack)?.id;
  const tagIds = worldTagsFor(burgId, pack)?.ids;

  return {
    burgId,
    burgName: burg.name || "System",
    population: burg.population || 0,
    isCapital: Boolean(burg.capital),
    port: burg.port || 0,
    culture,
    minorityCultures,
    state,
    province,
    religion,
    ...(burg.product !== undefined ? { product: burg.product } : {}),
    ...(burg.treasury !== undefined ? { treasury: burg.treasury } : {}),
    ...(hookId ? { systemHook: hookId } : {}),
    ...(tagIds?.length ? { worldTags: [...tagIds] } : {}),
    ...snapshotStats(pack, state?.i ?? 0),
    ...snapshotBurgEconomy(pack, burgId)
  };
}

const goodKey = (name: string): string =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

/** Copy the burg's economy down so the system never reads the sector economy again. */
function snapshotBurgEconomy(pack: PackedGraph, burgId: number): Pick<SystemOriginContext, "economy"> {
  const burg = pack.burgs?.[burgId];
  if (!burg) return {};
  const goods = typeof options !== "undefined" ? (options.map.goods ?? []) : [];
  if (!goods.length) return {};
  const byId = new Map(goods.map(good => [good.i, good]));
  const cells = pack.cells;
  const ownGood = cells?.good ? cells.good[burg.cell] : 0;

  const records = new Map<string, OriginGoodRecord>();
  const idByKey = new Map<string, number>();
  const local = new Set<string>();
  const recordFor = (goodId: number): OriginGoodRecord | undefined => {
    const good = byId.get(goodId);
    if (!good) return undefined;
    const key = goodKey(good.name) || `good-${goodId}`;
    let record = records.get(key);
    if (!record) {
      idByKey.set(key, goodId);
      record = {
        key,
        name: good.name,
        unit: good.unit || "unit",
        kind: good.recipes?.length ? "manufactured" : "raw",
        tags: [...(good.tags ?? [])],
        value: good.value ?? 1,
        icon: good.icon || "goods-wood",
        color: good.color || "#94a3b8",
        flow: "LOCAL",
        produced: 0,
        bought: 0,
        sold: 0,
        ...(good.demandCoverage ? { demand: { ...good.demandCoverage } } : {})
      };
      records.set(key, record);
    }
    return record;
  };

  for (const [goodId, units] of burg.production ?? []) {
    if (units <= 0) continue;
    const record = recordFor(goodId);
    if (!record) continue;
    record.produced += units;
    if (goodId === ownGood) local.add(record.key);
  }

  for (const [dealBurg, , goodId, kind, units] of pack.deals ?? []) {
    if (dealBurg !== burgId || units <= 0) continue;
    const record = recordFor(goodId);
    if (!record) continue;
    if (kind === DEAL_KINDS.input || kind === DEAL_KINDS.demand) record.bought += units;
    else if (kind === DEAL_KINDS.sale) record.sold += units;
  }
  if (!records.size) return {};

  const market = pack.markets?.find(entry => entry.i === pack.cells?.market?.[burg.cell]);
  for (const record of records.values()) {
    const quote = market?.goods[idByKey.get(record.key) ?? -1];
    if (quote) {
      record.price = quote.price;
      record.stock = quote.stock;
    } else if (typeof record.value === "number") {
      record.price = record.value;
    }
    if (record.produced > 0) record.flow = local.has(record.key) ? "LOCAL" : "MFG";
    else if (record.bought > 0 && record.bought >= record.sold) record.flow = "BUY";
    else if (record.sold > 0) record.flow = "SELL";
  }

  const deposits = new Map<string, { count: number; biomes: Record<number, number> }>();
  for (const cellId of cells?.i ?? []) {
    const goodId = cells?.good?.[cellId];
    if (!goodId) continue;
    const good = byId.get(goodId);
    if (!good) continue;
    const key = goodKey(good.name) || `good-${goodId}`;
    let entry = deposits.get(key);
    if (!entry) {
      entry = { count: 0, biomes: {} };
      deposits.set(key, entry);
    }
    entry.count += 1;
    const biome = cells?.biome?.[cellId] ?? 0;
    entry.biomes[biome] = (entry.biomes[biome] ?? 0) + 1;
  }
  for (const [key, entry] of deposits) {
    const record = records.get(key);
    if (!record) continue;
    record.deposits = entry.count;
    record.depositBiomes = entry.biomes;
  }

  const flowRank: Record<OriginGoodFlow, number> = { MFG: 0, LOCAL: 1, BUY: 2, SELL: 3 };
  const list = [...records.values()]
    .filter(record => record.produced > 0 || record.bought > 0 || record.sold > 0)
    .sort((a, b) => flowRank[a.flow] - flowRank[b.flow] || a.name.localeCompare(b.name));
  if (!list.length) return {};
  const economy: OriginBurgEconomy = {
    burgId,
    burgName: burg.name || "System",
    goods: list
  };
  return { economy };
}

/** Snapshot the active sector state's stats; a cloned or inactive pack has no readable economy. */
function snapshotStats(pack: PackedGraph, stateId: number): Pick<SystemOriginContext, "profile" | "policy"> {
  if (!stateId || typeof globalThis.pack === "undefined" || globalThis.pack !== pack) return {};
  const profile = profileFromState(stateId, "sector");
  const policy = policyFromState(stateId);
  return { ...(profile ? { profile } : {}), ...(policy ? { policy } : {}) };
}

/** Pre-configure generation options to bind to system society or sector culture context. */
export function preparePlanetaryGenerationConfig(
  config: OptionsData,
  body: CelestialBody,
  originContext?: SystemOriginContext,
  societyContext?: PlanetarySocietyContext
): void {
  config.map.politicalModel = "standard";
  const { bodySociety, systemSociety } = societyContext ?? {};
  if (bodySociety) {
    if (systemSociety?.settingId) {
      const settingPack = getSettingPack(systemSociety.settingId);
      config.generation.setting = settingPack.id;
      const cultureSet = systemSociety.cultureSet ?? settingPack.cultureSet;
      if (cultureSet) {
        config.generation.cultures.set = cultureSet;
        config.map.cultures.set = cultureSet;
      }
      config.map.eras = getSettingEras(settingPack.id);
    }

    if (bodySociety.role === "ruins" || bodySociety.effectiveHI >= 5 || (bodySociety.population ?? 0) <= 0) {
      config.generation.cultures.limit = bodySociety.role === "ruins" ? 0 : bodySociety.cultures.length;
      config.generation.states.limit = 0;
      config.generation.burgs.limit = 0;
      config.generation.religions.limit = 0;
      config.generation.provinces.ratio = 100;
      return;
    }

    config.generation.cultures.limit = Math.max(1, bodySociety.cultures.length);
    config.generation.states.limit = bodySociety.targetStates;
    config.generation.burgs.limit = bodySociety.targetBurgs;
    config.generation.states.freeBurgs = bodySociety.role === "native_romantic" ? 1 : 0;
    config.generation.states.growthRate =
      bodySociety.role === "cradle" ? 3.0 : bodySociety.role === "native_romantic" ? 2.4 : 1.6;
    config.generation.provinces.ratio = bodySociety.targetStates > 3 ? 25 : 100;
    config.generation.religions.limit =
      bodySociety.role === "cradle" || bodySociety.role === "native_romantic"
        ? Math.max(2, Math.min(config.generation.religions.limit || 4, Math.ceil(bodySociety.cultures.length * 0.75)))
        : 0;
    return;
  }

  const culturesCount = originContext?.minorityCultures?.length ? 1 + originContext.minorityCultures.length : 1;
  config.generation.cultures.limit = culturesCount;

  if (body.HI === 5) {
    config.generation.states.limit = 0;
    config.generation.burgs.limit = 0;
  } else if (body.HI === 3 || body.HI === 4 || body.kind === "moon") {
    config.generation.states.limit = 1;
    config.generation.burgs.limit = Math.min(config.generation.burgs.limit, 12);
    config.generation.states.growthRate = 1.5;
    config.generation.states.freeBurgs = 0;
  } else {
    const allowMultipleSubStates = Boolean(originContext?.isCapital && (originContext?.population ?? 0) > 40);
    config.generation.states.limit = allowMultipleSubStates ? 2 : 1;
    config.generation.states.growthRate = 3.0;
    config.generation.states.freeBurgs = 0;
  }

  config.generation.provinces.ratio = 100;
  config.generation.religions.limit = 0;
}

function buildSeededCulture(record: SystemCultureRecord, index: number, share: number, dialectNote?: string): Culture {
  return {
    i: index,
    lock: true,
    name: record.name,
    base: record.base,
    shield: record.shield || "round",
    color: record.color || getSectorColor("#4a86e8", index - 1),
    type: record.type || "Generic",
    ancestry: record.ancestry,
    alignment: record.alignment,
    values: [...record.values],
    development: record.development,
    code: record.name.slice(0, 3).toUpperCase(),
    origins: [0],
    expansionism: Math.max(0.6, +(share * 2.2).toFixed(1)),
    tags: dialectNote ? [dialectNote] : []
  } as Culture;
}

/** Pre-seed locked cultures on pack before generation pipeline runs */
export function seedPlanetaryCultures(
  pack: PackedGraph,
  originContext?: SystemOriginContext,
  societyContext?: PlanetarySocietyContext
): void {
  const { bodySociety, systemSociety } = societyContext ?? {};
  if (bodySociety) {
    const cultures: Culture[] = [{ ...WILDLANDS_CULTURE, origins: [null], tags: [] } as Culture];
    if (bodySociety.role === "ruins" || !bodySociety.cultures.length) {
      pack.cultures = cultures;
      return;
    }

    const byId = new Map((systemSociety?.cultures ?? []).map(c => [c.id, c]));
    for (const share of bodySociety.cultures) {
      const record = byId.get(share.cultureId);
      if (!record) continue;
      cultures.push(buildSeededCulture(record, cultures.length, share.share, record.dialectNote));
    }
    if (cultures.length > 1) {
      pack.cultures = cultures;
      return;
    }
  }

  if (!originContext?.culture) return;
  const primary = originContext.culture;
  const cultures: Culture[] = [
    { ...WILDLANDS_CULTURE, origins: [null], tags: [] } as Culture,
    {
      i: 1,
      lock: true,
      name: primary.name,
      base: primary.base,
      shield: primary.shield || "round",
      color: primary.color || "#4a86e8",
      type: primary.type || "Generic",
      ancestry: primary.ancestry,
      alignment: primary.alignment,
      values: primary.values,
      code: primary.code || primary.name.slice(0, 2).toUpperCase(),
      origins: [0],
      tags: primary.tags ? [...primary.tags] : []
    } as Culture
  ];

  if (originContext.minorityCultures?.length) {
    for (let idx = 0; idx < originContext.minorityCultures.length; idx++) {
      const mc = originContext.minorityCultures[idx];
      cultures.push({
        i: 2 + idx,
        lock: true,
        name: mc.name,
        base: mc.base,
        shield: mc.shield || "round",
        color: mc.color || getSectorColor(primary.color || "#4a86e8", idx + 1),
        type: mc.type || "Generic",
        ancestry: mc.ancestry,
        alignment: mc.alignment,
        values: mc.values,
        code: mc.code || mc.name.slice(0, 2).toUpperCase(),
        origins: [0],
        tags: mc.tags ? [...mc.tags] : []
      } as Culture);
    }
  }

  pack.cultures = cultures;
}

/** Post-process generated world to bind states to system society / sector polity, elevate provinces and bind religion */
export function applySystemPolityContext(
  pack: PackedGraph,
  body: CelestialBody,
  originContext?: SystemOriginContext,
  societyContext?: PlanetarySocietyContext
): void {
  const { bodySociety, systemSociety } = societyContext ?? {};
  if (bodySociety) {
    const byId = new Map((systemSociety?.cultures ?? []).map(c => [c.id, c]));
    const assigned = bodySociety.cultures.map(s => byId.get(s.cultureId)).filter(Boolean) as SystemCultureRecord[];
    for (let idx = 0; idx < assigned.length; idx += 1) {
      const target = pack.cultures?.[idx + 1];
      const rec = assigned[idx]!;
      if (!target || target.removed) continue;
      target.name = rec.name;
      target.base = rec.base;
      target.shield = rec.shield || target.shield;
      target.color = rec.color || target.color;
      target.ancestry = rec.ancestry;
      target.alignment = rec.alignment;
      target.values = [...rec.values];
      target.development = rec.development;
    }

    const charterStateIndices: number[] = [];
    if (pack.states && pack.states.length > 1) {
      const polities = bodySociety.polities;
      for (let idx = 0; idx < polities.length && idx + 1 < pack.states.length; idx += 1) {
        const state = pack.states[idx + 1];
        const polity = polities[idx]!;
        if (!state || state.removed) continue;
        state.name = polity.name;
        state.formName = POLITY_FORM_LABELS[polity.kind];
        state.fullName =
          originContext?.state && polity.kind === "charter"
            ? `${originContext.state.name} - ${polity.name}`
            : polity.name;
        state.color = polity.color || state.color;
        if (originContext?.state?.coa && polity.kind === "charter") {
          state.coa = Emblems.generate(originContext.state.coa, 0.8, null, state.type);
        }
        if (polity.kind === "charter" && originContext?.state) charterStateIndices.push(state.i);
      }
      for (const a of charterStateIndices) {
        for (const b of charterStateIndices) {
          if (a !== b && pack.states[a]?.diplomacy) pack.states[a]!.diplomacy[b] = "Ally";
        }
      }
    }

    if (pack.provinces && pack.provinces.length <= 1 && pack.burgs?.filter(b => b?.i && !b.removed).length >= 2) {
      Provinces.generate();
    }

    if (originContext?.religion && bodySociety.role !== "cradle" && bodySociety.role !== "native_romantic") {
      bindSectorReligion(pack, originContext.religion);
    }
    return;
  }

  if (!originContext) return;

  if (originContext.culture && pack.cultures?.[1]) {
    const c = pack.cultures[1];
    c.name = originContext.culture.name;
    c.base = originContext.culture.base;
    c.shield = originContext.culture.shield || c.shield;
    c.color = originContext.culture.color || c.color;
    if (originContext.culture.ancestry) c.ancestry = originContext.culture.ancestry;
    if (originContext.culture.alignment) c.alignment = originContext.culture.alignment;
    if (originContext.culture.values) c.values = originContext.culture.values;
    if (originContext.culture.code) c.code = originContext.culture.code;
  }

  const sectorState = originContext.state;
  if (pack.states && pack.states.length > 1) {
    const state1 = pack.states[1];
    if (state1 && !state1.removed) {
      const sectorPolityName = sectorState?.name || originContext.burgName;
      const formName =
        sectorState?.form === "Monarchy"
          ? "Governorate"
          : sectorState?.form === "Theocracy"
            ? "Mission"
            : sectorState?.form === "Republic"
              ? "Administration"
              : "Dominion";

      const bodyName = (body as { name?: string }).name || "Colony";
      state1.name = `${sectorPolityName} Authority`;
      state1.formName = formName;
      state1.fullName = `${sectorPolityName} - ${bodyName} ${formName}`;
      if (sectorState?.color) state1.color = sectorState.color;
      if (sectorState?.coa) {
        state1.coa = Emblems.generate(sectorState.coa, 0.85, null, state1.type);
      }
    }

    for (let i = 2; i < pack.states.length; i++) {
      const subState = pack.states[i];
      if (!subState || subState.removed) continue;
      const capitalBurg = pack.burgs?.[subState.capital];
      const capName = capitalBurg?.name || `District ${i}`;
      subState.name = `${capName} Charter`;
      subState.formName = "Charter";
      subState.fullName = `${capName} Colonial Charter`;
      if (sectorState?.color) {
        subState.color = getSectorColor(sectorState.color, i - 1);
      }
      if (sectorState?.coa) {
        subState.coa = Emblems.generate(sectorState.coa, 0.7, null, subState.type);
      }
      if (subState.diplomacy && state1) {
        subState.diplomacy[1] = "Ally";
        if (state1.diplomacy) state1.diplomacy[subState.i] = "Ally";
      }
    }
  }

  if (pack.provinces && pack.provinces.length <= 1 && pack.burgs?.filter(b => b?.i && !b.removed).length >= 2) {
    Provinces.generate();
  }

  if (originContext.religion) bindSectorReligion(pack, originContext.religion);
}

function bindSectorReligion(pack: PackedGraph, religion: NonNullable<SystemOriginContext["religion"]>): void {
  if (!pack.religions || pack.religions.length <= 1) return;
  const rel1 = pack.religions[1];
  if (rel1 && !rel1.removed) {
    rel1.name = religion.name;
    rel1.type = religion.type || "Organized";
    rel1.form = religion.form || rel1.form;
    rel1.deity = religion.deity || rel1.deity;
    rel1.color = religion.color || rel1.color;
    rel1.code = religion.code || rel1.code;
    rel1.expansion = "global";
    rel1.origins = [0];
  }
  if (!pack.cells?.religion) return;
  for (let cellId = 0; cellId < pack.cells.i.length; cellId++) {
    if (
      pack.cells.h[cellId] >= 20 &&
      pack.cells.culture[cellId] &&
      (!pack.cells.religion[cellId] || pack.cells.religion[cellId] === 0)
    ) {
      pack.cells.religion[cellId] = 1;
    }
  }
}
