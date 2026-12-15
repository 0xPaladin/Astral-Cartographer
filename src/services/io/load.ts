import { editJournal } from "@/bridge/edit-journal";
import { extractScriptWorkspaceFromMapLines, notifyLoadedScriptWorkspace } from "@/bridge/scripting/script-persistence";
import { extractStoryBundleFromMapLines, notifyLoadedStoryBundle } from "@/bridge/story-persistence";
import { extractAstralEnvelopeFromMapLines, notifyLoadedAstralEnvelope } from "@/bridge/world-persistence";
import { Controllers } from "@/controllers";
import { assignStateRoster } from "@/data/roster-content";
import { Goods } from "@/model/economy/goods-generator";
import { Markets } from "@/model/economy/markets-generator";
import { Routes } from "@/model/economy/routes-generator";
import { GraphOverride } from "@/model/graph/graph-override";
import { Grid } from "@/model/graph/grid-generator";
import { Pack } from "@/model/graph/pack-generator";
import { Icons } from "@/model/icons";
import { mapHistory, registerMap } from "@/model/map-history";
import { Options } from "@/model/options/options-model";
import { Features } from "@/model/physical/features-generator";
import { HeightmapGenerator } from "@/model/physical/heightmap-generator";
import { defineFactionArmyAlias } from "@/model/political/faction-armies";
import { NameBases } from "@/model/society/names/name-bases";
import { Names } from "@/model/society/names-generator";
import { Journeys } from "@/model/story/journeys/journeys-generator";
import { Styles } from "@/model/styles/styles";
import { applyVignetteOptions } from "@/renderers/draw-vignette";
import { zonesFilter } from "@/renderers/draw-zones";
import { Hatches } from "@/renderers/hatches";
import { HeightmapColorSchemes } from "@/renderers/heightmap/heightmap-color-schemes";
import { Layers } from "@/renderers/layers";
import { applyPerformanceSettings } from "@/renderers/performance";
import { TradeAnimation } from "@/renderers/trade-animation";
import { undraw } from "@/renderers/undraw";
import { Services } from "@/services";
import { declareFont, fonts } from "@/services/fonts";
import { BrowserSaves } from "@/services/io/browser-saves";
import { MapRepair } from "@/services/io/map-repair";
import { focusOn, generateMapOnLoad } from "@/services/url-params";
import {
  ASTRAL_VERSION,
  clearCache,
  compareVersions,
  isValidVersion,
  MAP_VERSION,
  parseMapVersion
} from "@/services/versioning";
import { App } from "@/ui/app-commands";
import { Dialog } from "@/ui/dialog/dialog";
import { fitMapToScreen } from "@/ui/map/canvas";
import { applyDefaultViewboxEvents } from "@/ui/map/viewbox-events";
import { invokeActiveZooming, resetZoom } from "@/ui/map/zoom";
import { clearMainTip, tip } from "@/ui/tooltips";
import { link, parseError } from "@/utils/common-utils";
import { sentences, t } from "@/utils/i18n";
import { log } from "@/utils/logger";
import { ensureEl } from "@/utils/node-utils";
import { rn } from "@/utils/number-utils";
import { safeParseJSON } from "@/utils/string-utils";
import { FIRST_SNAPSHOT_RECORD, HISTORY_RECORD, parseHistory } from "./epochs-format";
import { decodeCells } from "./record-encoding";

/** Load the most recent browser save, quick or auto */
async function quickLoad(): Promise<void> {
  const latest = await BrowserSaves.latest();
  if (latest) return loadFromBrowser(latest.id);
  tip(t("No map stored. Save map to browser storage first"), true, "error", 2000);
  log.error("No map stored");
}

async function loadFromBrowser(id: string): Promise<void> {
  const blob = await BrowserSaves.read(id);
  if (blob) loadMapPrompt(blob);
}

async function loadFromDropbox(): Promise<void> {
  const mapPath = ensureEl<HTMLInputElement>("loadFromDropboxSelect").value;

  log.info("Loading map from Dropbox:", mapPath);
  const blob = await Services.Cloud.load(mapPath);
  uploadMap(blob);
}

async function createSharableDropboxLink(): Promise<void> {
  const mapFile = (document.querySelector("#loadFromDropbox select") as HTMLSelectElement).value;
  const sharableLink = ensureEl("sharableLink");
  const sharableLinkContainer = ensureEl("sharableLinkContainer");

  try {
    const previewLink = await Services.Cloud.getLink(mapFile);
    const directLink = previewLink.replace("www.dropbox.com", "dl.dropboxusercontent.com"); // DL allows CORS
    const finalLink = `${location.origin}${location.pathname}?maplink=${directLink}`;

    sharableLink.textContent = `${finalLink.slice(0, 45)}...`;
    sharableLink.setAttribute("href", finalLink);
    sharableLinkContainer.style.display = "block";
  } catch (error) {
    log.error(error);
    return tip(t("Dropbox API error. Can not create link."), true, "error", 2000);
  }
}

function loadMapPrompt(blob: Blob): void {
  const current = mapHistory.at(-1);
  const workingTime = current ? (Date.now() - current.registeredAt) / 60000 : 0; // minutes
  if (workingTime < 5) {
    loadLastSavedMap();
    return;
  }

  Dialog.confirm({
    title: t("Load saved map"),
    message: `${t("Are you sure you want to load saved map?")}<br>${t("All unsaved changes made to the current map will be lost")}`,
    confirm: t("Load"),
    onConfirm: loadLastSavedMap
  });

  function loadLastSavedMap() {
    log.warn("Load last saved map");
    try {
      uploadMap(blob);
    } catch (error) {
      log.error(error);
      tip(t("Cannot load last saved map"), true, "error", 2000);
    }
  }
}

async function loadMapFromURL(maplink: string, random?: boolean): Promise<void> {
  const controller = new AbortController();
  const TIMEOUT = 120000; // 120 seconds
  const timeoutId = setTimeout(() => controller.abort(), TIMEOUT);

  try {
    const url = decodeURIComponent(maplink);
    const response = await fetch(url, { method: "GET", mode: "cors", signal: controller.signal });
    if (!response.ok) throw new Error("Cannot load map from URL");

    const blob = await response.blob();
    uploadMap(blob);
  } catch (error) {
    const message =
      (error as Error)?.name === "AbortError"
        ? t("Cannot load map from URL: request timed out")
        : (error as Error).message;
    showUploadErrorMessage(message, maplink, random);
    if (random) generateMapOnLoad();
  } finally {
    clearTimeout(timeoutId);
  }
}

function showUploadErrorMessage(error: string, maplink: string, random?: boolean): void {
  log.error(error);
  const source = link(maplink, t("link provided"));
  Dialog.message({
    message: random
      ? sentences(
          t("Cannot load map from the {{- source}}", { source }),
          t("A new random map is generated"),
          t("Please ensure the linked file is reachable and CORS is allowed on server side")
        )
      : sentences(
          t("Cannot load map from the {{- source}}", { source }),
          t("Please ensure the linked file is reachable and CORS is allowed on server side")
        ),
    title: t("Loading error"),
    width: "32em",
    buttons: [
      {
        label: t("Clear cache"),
        onClick: () => {
          clearCache();
          return false;
        }
      },
      { label: t("OK") }
    ]
  });
}

let uploadTimeStart = 0;

function uploadMap(file: Blob, callback?: () => void): void {
  if (options.app.mode) {
    callback?.();
    tip(t("Map cannot be loaded in EDIT mode, please complete the edit and retry"), false, "error");
    return;
  }
  uploadTimeStart = performance.now();

  const fileReader = new FileReader();
  fileReader.onloadend = async fileLoadedEvent => {
    if (callback) callback();
    ensureEl("coas").innerHTML = ""; // remove auto-generated emblems

    const result = fileLoadedEvent.target!.result as ArrayBuffer;
    const { mapData, mapVersion } = await parseLoadedResult(result);

    const isInvalid = !mapData || !isValidVersion(mapVersion!) || mapData.length < 10;
    if (isInvalid) return showUploadMessage("invalid", mapData, mapVersion);

    const isUpdated = compareVersions(mapVersion!, MAP_VERSION).isEqual;
    if (isUpdated) return showUploadMessage("updated", mapData, mapVersion);

    const isAncient = compareVersions(mapVersion!, "0.70.0").isOlder;
    if (isAncient) return showUploadMessage("ancient", mapData, mapVersion);

    const isNewer = compareVersions(mapVersion!, MAP_VERSION).isNewer;
    if (isNewer) return showUploadMessage("newer", mapData, mapVersion);

    const isOutdated = compareVersions(mapVersion!, MAP_VERSION).isOlder;
    if (isOutdated) return showUploadMessage("outdated", mapData, mapVersion);
  };

  fileReader.readAsArrayBuffer(file);
}

async function uncompress(compressedData: ArrayBuffer): Promise<Uint8Array | null> {
  try {
    const uncompressedStream = new Blob([compressedData]).stream().pipeThrough(new DecompressionStream("gzip"));
    return new Uint8Array(await new Response(uncompressedStream).arrayBuffer());
  } catch (error) {
    log.error(error);
    return null;
  }
}

async function parseLoadedResult(
  result: ArrayBuffer | Uint8Array
): Promise<{ mapData: string[] | null; mapVersion: string | null }> {
  try {
    const resultAsString = new TextDecoder().decode(result);

    // data can be in FMG internal format or base64 encoded
    const isDelimited = resultAsString.substring(0, 10).includes("|");
    const content = isDelimited ? resultAsString : decodeURIComponent(atob(resultAsString));
    return parseLoadedText(content);
  } catch (error) {
    const uncompressedData = await uncompress(result as ArrayBuffer); // file can be gzip compressed
    if (uncompressedData) return parseLoadedResult(uncompressedData);

    log.error(error);
    return { mapData: null, mapVersion: null };
  }
}

/** Split a decoded `.map` into records, keeping a multi-line SVG record intact. */
function parseLoadedText(content: string): { mapData: string[]; mapVersion: string } {
  // the map record is the outer svg: marker and emblem svgs are nested inside it
  const svgContent = findMapSvg(content);
  let mapData: string[];
  if (content.includes("\r\n")) {
    if (svgContent?.includes("\r\n")) content = content.replace(svgContent, svgContent.replace(/\r\n/g, "\n"));
    mapData = content.split("\r\n"); // split by CRLF
  } else {
    // LF line endings (e.g. from git checkout without CRLF preservation)
    const placeholder = "___SVG_CONTENT_PLACEHOLDER___";
    if (svgContent) {
      content = content.replace(svgContent, placeholder);
      mapData = content.split("\n").map(line => (line === placeholder ? svgContent : line));
    } else {
      mapData = content.split("\n");
    }
  }
  const mapVersion = parseMapVersion(mapData[0].split("|")[0] || mapData[0] || "");
  return { mapData, mapVersion };
}

/** The outer map svg, from its opening tag to the closing tag that matches it. */
function findMapSvg(content: string): string | undefined {
  const start = content.search(/<svg[^>]*\bid="map"/);
  if (start < 0) return undefined;
  const tags = /<\/?svg\b[^>]*>/g;
  tags.lastIndex = start;
  let depth = 0;
  for (let match = tags.exec(content); match; match = tags.exec(content)) {
    depth += match[0].startsWith("</") ? -1 : 1;
    if (depth === 0) return content.slice(start, tags.lastIndex);
  }
  return undefined;
}

/** Load one pinned world's `.map` chunk from a sector file into the live map. */
async function loadSectorChunk(mapText: string): Promise<void> {
  const { mapData, mapVersion } = parseLoadedText(mapText);
  if (!mapData || !isValidVersion(mapVersion) || mapData.length < 10) {
    throw new Error("The sector file has an invalid world snapshot");
  }
  await parseLoadedData(mapData, mapVersion, { quiet: true });
}

function showUploadMessage(type: string, mapData: string[] | null, mapVersion: string | null): void {
  let message = "";
  let title = "";

  if (type === "invalid") {
    message = `${t("The file does not look like a valid save file.")}<br>${t("Please check the data format")}`;
    title = t("Invalid file format");
  } else if (type === "updated") {
    parseLoadedData(mapData!, mapVersion);
    return;
  } else if (type === "ancient") {
    const archive = link("https://github.com/Azgaar/Fantasy-Map-Generator/wiki/Changelog", t("archived version"));
    message = `${t("The map version you are trying to load ({{version}}) is too old and cannot be updated to the current version.", { version: mapVersion })}<br>${t("Please keep using an {{- archive}}", { archive })}`;
    title = t("Ancient file");
  } else if (type === "newer") {
    message = `${t("The map version you are trying to load ({{version}}) is newer than the current version.", { version: mapVersion })}<br>${t("Please load the file in the appropriate version")}`;
    title = t("Newer file");
  } else if (type === "outdated") {
    log.info(`Loading map. Auto-updating from ${mapVersion} to ${MAP_VERSION}`);
    parseLoadedData(mapData!, mapVersion);
    return;
  }

  Dialog.message({
    message: message,
    title,
    buttons: [
      {
        label: t("Clear cache"),
        onClick: () => {
          clearCache();
          return false;
        }
      },
      { label: t("OK") }
    ]
  });
}

async function parseLoadedData(
  rawData: string[],
  mapVersion: string | null,
  opts: { quiet?: boolean } = {}
): Promise<void> {
  editJournal.detach();
  let isLogGroupOpen = false;
  const { cleanLines: afterAstral, astral } = extractAstralEnvelopeFromMapLines(rawData);
  const { cleanLines: afterStory, story } = extractStoryBundleFromMapLines(afterAstral);
  const { cleanLines: data, scripts } = extractScriptWorkspaceFromMapLines(afterStory);

  try {
    const isOutdated = compareVersions(mapVersion, MAP_VERSION).isOlder;
    const autoUpdate = isOutdated ? await import("./auto-update") : null; // every migration is gated on an older version

    Dialog.closeAll(undefined, { minimized: true });

    autoUpdate?.migrateLegacySettings(mapVersion!, data);
    const settings = data[1] ? safeParseJSON(data[1]) : null;
    if (!settings) throw new Error("Map settings are missing or malformed");
    Options.applyLoaded(settings);
    if (new URL(window.location.href).searchParams.get("view") === "1") options.map.viewOnly = true;
    App.syncOptionInputs();
    await Controllers.StylePresetsEditor.init(); // the preset row follows the loaded map

    log.group(options.map.seed ? `Loaded Map ${options.map.seed}` : "Loaded Map");
    isLogGroupOpen = true;

    if (data[34]) {
      const usedFonts = JSON.parse(data[34]);
      usedFonts.forEach((usedFont: (typeof fonts)[number]) => {
        const { family: usedFamily, unicodeRange: usedRange, variant: usedVariant } = usedFont;
        const defaultFont = fonts.find(
          ({ family, unicodeRange, variant }) =>
            family === usedFamily && unicodeRange === usedRange && variant === usedVariant
        );
        if (!defaultFont) fonts.push(usedFont);
        declareFont(usedFont);
      });
    }

    undraw(); // the loaded map is drawn from its data into the live svg, as a generated one is
    zonesFilter.type = "all"; // the dropped map's zone types say nothing about the loaded one

    grid = JSON.parse(data[6]);
    Grid.rebuildGraph(grid);
    GraphOverride.clear(); // the loaded world replaces the previous one
    HeightmapGenerator.clearData(); // the generator must not pin the replaced grid
    grid.cells.h = decodeCells(data[7], "u8");
    grid.cells.prec = decodeCells(data[8], "u8");
    grid.cells.f = decodeCells(data[9], "u16");
    grid.cells.t = decodeCells(data[10], "i8");
    grid.cells.temp = decodeCells(data[11], "i8");
    Pack.generate();
    Features.markupPack();
    if (data[3]?.startsWith("[")) {
      type LoadedBiome = (typeof pack.biomes)[number] & {
        cells?: number;
        area?: number;
        rural?: number;
        urban?: number;
      };
      const loadedBiomes: LoadedBiome[] = JSON.parse(data[3]);
      for (const biome of loadedBiomes) {
        delete biome.cells;
        delete biome.area;
        delete biome.rural;
        delete biome.urban;
      }
      pack.biomes = loadedBiomes;
    } else {
      pack.biomes = [];
    }
    pack.features = JSON.parse(data[12]);
    pack.cultures = JSON.parse(data[13]);
    pack.states = JSON.parse(data[14]);
    pack.burgs = JSON.parse(data[15]);
    pack.religions = data[29] ? JSON.parse(data[29]) : ([{ i: 0, name: "No religion" }] as typeof pack.religions);
    pack.provinces = data[30] ? JSON.parse(data[30]) : ([0] as unknown as typeof pack.provinces);
    pack.rivers = data[32] ? JSON.parse(data[32]) : [];
    pack.markers = data[35] ? JSON.parse(data[35]) : [];
    pack.routes = data[37] ? JSON.parse(data[37]) : [];
    pack.zones = data[38] ? JSON.parse(data[38]) : [];
    pack.cells.biome = decodeCells(data[16], "u8");
    pack.cells.burg = decodeCells(data[17], "u16");
    pack.cells.conf = decodeCells(data[18], "u16");
    pack.cells.culture = decodeCells(data[19], "u16");
    pack.cells.fl = decodeCells(data[20], "u16");
    pack.cells.pop = decodeCells(data[21], "f32");
    pack.cells.r = decodeCells(data[22], "u16");
    // data[23] had deprecated cells.road
    pack.cells.s = decodeCells(data[24], "i16"); // old files hold wrapped negatives, which wrap back
    pack.cells.state = decodeCells(data[25], "u16");
    pack.cells.religion = data[26] ? decodeCells(data[26], "u16") : new Uint16Array(pack.cells.i.length);
    pack.cells.province = data[27] ? decodeCells(data[27], "u16") : new Uint16Array(pack.cells.i.length);
    // data[28] had deprecated cells.crossroad
    // data[33] had deprecated rulers, now replaced by pack.measurers
    pack.cells.routes = data[36] ? JSON.parse(data[36]) : {};
    pack.ice = data[39] ? JSON.parse(data[39]) : [];
    pack.cells.good = data[40] ? decodeCells(data[40], "u16") : new Uint16Array(pack.cells.i.length);
    if (data[41]) options.map.goods = JSON.parse(data[41]); // older maps keep goods outside the settings
    pack.markets = data[42] ? JSON.parse(data[42]) : [];
    pack.deals = data[43] ? JSON.parse(data[43]) : [];
    pack.cells.market = data[44] ? decodeCells(data[44], "u16") : new Uint16Array(pack.cells.i.length);
    // legacy fork saves carried the epochs chronicle or factions in records 53/54; shift them past
    // upstream's prosperity/development records so every historical layout lands on the unified one
    if (data[53]?.trim().startsWith("{"))
      data.splice(53, 0, "", "", "", ""); // history@53, snapshots@54+, no legends/factions yet
    else if (data[54]?.trim().startsWith("{"))
      data.splice(54, 0, "", "", ""); // history@54, snapshots@55+, no factions yet
    else if (data[54]?.trim().startsWith("[")) data.splice(54, 0, "", ""); // factions@54, history@55, snapshots@56+
    if (data[54]) pack.cells.prosperity = decodeCells(data[54], "u8"); // auto-update adds it to older maps
    if (data[55]) pack.cells.development = decodeCells(data[55], "u8"); // auto-update adds it to older maps
    pack.measurers = data[46] ? JSON.parse(data[46]) : [];
    pack.addedLabels = data[47] ? JSON.parse(data[47]) : [];
    pack.relief = data[49] ? JSON.parse(data[49]) : [];
    pack.journeys = data[52] ? JSON.parse(data[52]) : [];
    pack.legends = data[53] ? JSON.parse(data[53]) : [];
    pack.factions = data[56] ? JSON.parse(data[56]) : ([{ i: 0 }] as unknown as typeof pack.factions);
    for (const faction of pack.factions ?? []) if (faction?.i) defineFactionArmyAlias(faction);
    pack.history = parseHistory(
      data[HISTORY_RECORD],
      data.slice(FIRST_SNAPSHOT_RECORD),
      pack.cells.i.length,
      reason => {
        ERROR && console.error(`[Data integrity] ${reason}`);
      }
    );

    // slot 31 is a legacy record: auto-update moves it into options.map.nameBases
    await autoUpdate?.resolveVersionConflicts(mapVersion!, data);
    await NameBases.loadUsed();
    Names.reset();

    Hatches.sync();

    const styleRecord = data[48] ? safeParseJSON(data[48]) : undefined; // data[48] should be already migrated by auto-update
    Styles.set(Styles.parse(styleRecord));
    await Controllers.StylePresetsEditor.ensureGroupStyles();

    Icons.syncCustom();

    if (data[50]) Layers.restore(JSON.parse(data[50]));
    if (data[51]) GraphOverride.restore(JSON.parse(data[51]));

    const repairs = MapRepair.repair();

    Goods.sync();
    Markets.sync();
    Routes.sync();
    TradeAnimation.sync();
    Journeys.sync();

    // add custom heightmap color scheme if any
    for (const { scheme } of [
      styles.heightmap.groups.oceanHeights.options,
      styles.heightmap.groups.landHeights.options
    ]) {
      HeightmapColorSchemes.ensure(scheme);
    }

    // legacy maps carry no roster id: assign the deterministic one
    for (const state of pack.states) {
      if (state.i && !state.removed && !state.rosterId) state.rosterId = assignStateRoster(state, pack.cultures);
    }

    Layers.drawAll();
    Styles.writeAll();
    applyVignetteOptions(); // the vignette mask is renderer-owned; its applier shapes it from the store
    applyPerformanceSettings();
    applyDefaultViewboxEvents();
    fitMapToScreen();
    resetZoom(0); // an opened map is shown fitted, whatever window size it was made on
    focusOn();
    invokeActiveZooming();

    log.warn(`TOTAL: ${rn((performance.now() - uploadTimeStart) / 1000, 2)}s`);

    Options.persist(); // the migrations run after the adoption, and they change the map too

    await notifyLoadedAstralEnvelope(astral);
    await notifyLoadedStoryBundle(story);
    await notifyLoadedScriptWorkspace(scripts);

    if (!opts.quiet) {
      const mapCreatedAt = +data[0].split("|")[6] || Date.now();
      registerMap(mapCreatedAt);
      MapRepair.report(repairs);
      const loaded = t("Map is successfully loaded");
      tip(
        options.map.viewOnly ? sentences(loaded, t("It is view-only: editing is disabled")) : loaded,
        true,
        "success",
        7000
      );
    }
  } catch (error) {
    log.error(error);
    clearMainTip();

    Dialog.message({
      message: /* html */ `${t("An error occurred while loading the map. Select a different file to load, generate a new random map or cancel the loading.")}<br>${t("Map version: {{map}}. Generator version: {{generator}}.", { map: mapVersion, generator: ASTRAL_VERSION })}
      <p id="errorBox">${parseError(error as Error)}</p>`,
      title: t("Loading error"),
      buttons: [
        {
          label: t("Clear cache"),
          onClick: () => {
            clearCache();
            return false;
          }
        },
        {
          label: t("Select file"),
          onClick: () => {
            App.pickMapFile();
          }
        },
        {
          label: t("New Map"),
          onClick: () => {
            App.regenerateMap("loading error");
          }
        },
        { label: t("Cancel") }
      ]
    });
  } finally {
    if (isLogGroupOpen) console.groupEnd();
  }
}

export const Load = {
  quickLoad,
  loadFromBrowser,
  loadFromDropbox,
  createSharableDropboxLink,
  loadMapFromURL,
  loadSectorChunk,
  showUploadErrorMessage,
  uploadMap
};
