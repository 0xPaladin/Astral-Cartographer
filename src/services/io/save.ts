// Save the whole .map project to storage, machine or cloud

import { serializeCurrentScriptRecord } from "@/bridge/scripting/script-persistence";
import { serializeCurrentStoryRecord } from "@/bridge/story-persistence";
import { serializeCurrentAstralRecord } from "@/bridge/world-persistence";
import { GraphOverride } from "@/model/graph/graph-override";
import { mapHistory } from "@/model/map-history";

import { Notes } from "@/model/story/notes";
import { Layers } from "@/renderers/layers";
import { Services } from "@/services";
import { getUsedFonts } from "@/services/fonts";
import { getFileName } from "@/services/io/file-name";
import { savedMessage } from "@/services/platform";
import { VERSION } from "@/services/versioning";
import { Dialog } from "@/ui/dialog/dialog";
import { tip } from "@/ui/tooltips";
import { link, parseError } from "@/utils/common-utils";
import { isElectron } from "@/utils/environment";
import { sentences, t } from "@/utils/i18n";
import { log } from "@/utils/logger";
import { rn } from "@/utils/number-utils";
import { serializeHistory } from "./epochs-format";
import { encodeCells } from "./record-encoding";
import { type SaveOutcome, saveToFileSystem } from "./save-to-file";

type Writer = () => Promise<void>;

const toStorage = (): Promise<void> =>
  save(async () => {
    await writeToStorage(prepareMapData(), "quick");
    tip(t("Map is saved to the browser storage"), false, "success");
    void navigator.storage?.persist?.(); // ask the browser not to evict the saves; asked on a user gesture only
  });
const toMachine = (overwrite = false, viewOnly = false): Promise<void> =>
  save(() => writeToMachine(overwrite, viewOnly));
const toDropbox = (viewOnly = false): Promise<void> =>
  save(() => writeToDropbox(prepareMapData(viewOnly), mapFileName(viewOnly)));

// a view-only copy never takes the editable file's name
const mapFileName = (viewOnly: boolean): string => `${getFileName()}${viewOnly ? " view" : ""}.map`;

async function save(write: Writer): Promise<void> {
  if (options.app.mode)
    return tip(t("Map cannot be saved in EDIT mode, please complete the edit and retry"), false, "error");
  if (options.map.viewOnly) return tip(t("The map is in view-only mode and cannot be saved"), false, "warn");
  Dialog.closeAll(undefined, { keepMessages: true }); // save may be asked from a message

  try {
    await write();
  } catch (error) {
    log.error(error);
    const saveError = error instanceof Error ? error : new Error(String(error));
    Dialog.message({
      message: /* html */ `${t(
        "An error occurred while saving the map. If the issue persists, please copy the message below and report it on {{- github}}.",
        { github: link("https://github.com/Azgaar/Fantasy-Map-Generator/issues", "GitHub") }
      )} <p id="errorBox">${parseError(saveError)}</p>`,
      title: t("Saving error"),
      width: "28em",
      buttons: [
        {
          label: t("Retry"),
          onClick: () => {
            save(write);
          }
        },
        { label: t("Close") }
      ]
    });
  }
}

/** `viewOnly` saves a copy that opens for browsing only */
function prepareMapData(viewOnly = false): string {
  const date = new Date();
  const dateString = `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;
  const license = "File can be loaded in azgaar.github.io/Fantasy-Map-Generator"; // file format text: never translated
  const params = [
    VERSION,
    license,
    dateString,
    options.map.seed,
    options.map.graph.width,
    options.map.graph.height,
    mapHistory.at(-1)?.created ?? Date.now() // the map id: when the map on screen was created
  ].join("|");

  const settings = JSON.stringify(viewOnly ? { ...options.map, viewOnly } : options.map); // the requests and preferences stay out
  const measurers = JSON.stringify(pack.measurers ?? []);
  const journeys = JSON.stringify(pack.journeys ?? []);
  const { json: history, snapshotRecords } = serializeHistory(pack.history, pack.cells.i.length);
  const legends = JSON.stringify(pack.legends);
  const factions = JSON.stringify(pack.factions ?? [{ i: 0 }]);
  const fonts = JSON.stringify(
    getUsedFonts(
      styles,
      Notes.list().map(entry => entry.note)
    )
  );
  const layers = JSON.stringify(Layers.state);
  const graphOverride = JSON.stringify(GraphOverride.state);

  // record 5 is the deprecated SVG snapshot: no current map reads it, so only the empty slot remains
  const serializedSVG = "";

  const { spacing, cellsX, cellsY, boundary, points, features } = grid;
  const gridGeneral = JSON.stringify({ spacing, cellsX, cellsY, boundary, points, features });
  const packFeatures = JSON.stringify(pack.features);
  const biomes = JSON.stringify(pack.biomes);
  const cultures = JSON.stringify(pack.cultures);
  const states = JSON.stringify(pack.states);
  const burgs = JSON.stringify(pack.burgs);
  const religions = JSON.stringify(pack.religions);
  const provinces = JSON.stringify(pack.provinces);
  const rivers = JSON.stringify(pack.rivers);
  const relief = JSON.stringify(pack.relief || []);
  const markers = JSON.stringify(pack.markers);
  const cellRoutes = JSON.stringify(pack.cells.routes);
  const routes = JSON.stringify(pack.routes);
  const zones = JSON.stringify(pack.zones);
  const ice = JSON.stringify(pack.ice);
  const markets = JSON.stringify(pack.markets || []);
  const deals = JSON.stringify(pack.deals || []);
  const labels = JSON.stringify(pack.addedLabels || []);
  const styleData = JSON.stringify(styles);

  // name bases now travel in options.map.nameBases; slot 31 stays for old files
  const namesData = "";

  // round population to save space; float32 in the record already trims the mantissa
  const pop = Float32Array.from(pack.cells.pop, p => rn(p, 4));

  const astralRecord = serializeCurrentAstralRecord();
  const storyRecord = serializeCurrentStoryRecord();
  const scriptRecord = serializeCurrentScriptRecord();

  // data format as below
  const mapData = [
    params,
    settings,
    "", // deprecated separate mapCoordinates, now options.map.geography.coordinates
    biomes,
    "", // deprecated notes array, now a note field on the entity it describes
    serializedSVG, // temporary, see above
    gridGeneral,
    encodeCells(grid.cells.h, "u8"),
    encodeCells(grid.cells.prec, "u8"),
    encodeCells(grid.cells.f, "u16"),
    encodeCells(grid.cells.t, "i8"),
    encodeCells(grid.cells.temp, "i8"),
    packFeatures,
    cultures,
    states,
    burgs,
    encodeCells(pack.cells.biome, "u8"),
    encodeCells(pack.cells.burg, "u16"),
    encodeCells(pack.cells.conf, "u16"),
    encodeCells(pack.cells.culture, "u16"),
    encodeCells(pack.cells.fl, "u16"),
    encodeCells(pop, "f32"),
    encodeCells(pack.cells.r, "u16"),
    [], // deprecated pack.cells.road
    encodeCells(pack.cells.s, "i16"),
    encodeCells(pack.cells.state, "u16"),
    encodeCells(pack.cells.religion, "u16"),
    encodeCells(pack.cells.province, "u16"),
    [], // deprecated pack.cells.crossroad
    religions,
    provinces,
    namesData,
    rivers,
    "", // rulers are deprecated, use pack.measurers instead
    fonts,
    markers,
    cellRoutes,
    routes,
    zones,
    ice,
    encodeCells(pack.cells.good, "u16"),
    "", // deprecated goods, now options.map.goods
    markets,
    deals,
    encodeCells(pack.cells.market, "u16"),
    "", // deprecated custom good icons, now options.map.customIcons
    measurers,
    labels,
    styleData,
    relief,
    layers,
    graphOverride,
    journeys,
    legends,
    encodeCells(pack.cells.prosperity, "u8"), // record 54
    encodeCells(pack.cells.development, "u8"), // record 55
    factions, // record 56
    history, // record 57
    ...snapshotRecords, // records 58 and up: one border snapshot per epoch
    ...(astralRecord ? [astralRecord] : []),
    ...(storyRecord ? [storyRecord] : []),
    ...(scriptRecord ? [scriptRecord] : [])
  ].join("\r\n");
  return mapData;
}

// a quick save has its own slot; autosaves rotate through theirs
async function writeToStorage(mapData: string, kind: "quick" | "auto"): Promise<void> {
  const mapId = mapHistory.at(-1)?.created ?? 0;
  const snapshot = { name: options.map.lore.name, mapId, version: VERSION, data: mapData };
  await (kind === "quick" ? Services.BrowserSaves.writeQuick(snapshot) : Services.BrowserSaves.writeAuto(snapshot));
}

// a view-only copy never becomes the file an overwrite updates: that is the author's editable map
async function writeToMachine(overwrite: boolean, viewOnly: boolean): Promise<void> {
  notifySaveOutcome(await saveToFileSystem(() => prepareMapData(viewOnly), mapFileName(viewOnly), overwrite, viewOnly));
}

export function notifySaveOutcome(outcome: SaveOutcome): void {
  if (outcome.type === "cancelled") return;
  if (outcome.type === "saved") {
    tip(t("Map is saved to “{{file}}”", { file: outcome.filename }), true, "success", 8000);
    return;
  }

  let message = savedMessage(t("Map"));
  if (!isElectron()) {
    const noticeKey = "savePickerFallbackNoticeShown";
    try {
      if (!localStorage.getItem(noticeKey)) {
        message = sentences(
          message,
          t("A save-location picker is unavailable here; your browser's download settings control the location.")
        );
        localStorage.setItem(noticeKey, "true");
      }
    } catch {
      // Storage preferences must never prevent a download.
    }
  }
  tip(message, true, "success", 12000);
}

async function writeToDropbox(mapData: string, filename: string): Promise<void> {
  await Services.Cloud.save(filename, mapData);
  tip(t("Map is saved to your Dropbox"), true, "success", 8000);
}

export const Save = { toStorage, toMachine, toDropbox, prepareMapData, writeToStorage };
