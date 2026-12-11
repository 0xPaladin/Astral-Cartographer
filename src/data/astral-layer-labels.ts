// The Layers tab buttons shown in Astral view. Standard labels stay in layer-labels.ts
import type { LayerId } from "@/renderers/layers";
import type { LayerButton } from "./layer-labels";

export const ASTRAL_LAYER_TOGGLES = new Map<LayerId, LayerButton>([
  ["starDensity", { label: "<u>P</u>opulation", shortcut: "KeyP" }],
  ["dustDensity", { label: "G<u>r</u>avity Shoals", shortcut: "KeyR" }],
  ["lakes", { label: "<u>N</u>ebulae", shortcut: "KeyN" }],
  ["rivers", { label: "<u>C</u>urrents", shortcut: "KeyC" }],
  ["systems", { label: "S<u>y</u>stems", shortcut: "KeyY" }],
  ["vessels", { label: "Megaships" }],
  ["states", { label: "<u>E</u>mpires" }],
  ["provinces", { label: "<u>S</u>ectors", shortcut: "KeyS" }],
  ["borders", { label: "<u>B</u>orders", shortcut: "KeyB" }],
  ["zones", { label: "<u>Z</u>ones", shortcut: "KeyZ" }],
  ["routes", { label: "<u>H</u>yperlanes", shortcut: "KeyH" }],
  ["networks", { label: "Netw<u>o</u>rks", shortcut: "KeyO" }],
  ["goods", { label: "Cargo" }],
  ["markets", { label: "<u>M</u>arkets", shortcut: "KeyM" }],
  ["military", { label: "Military" }],
  ["factions", { label: "Factions" }],
  ["characters", { label: "Characters" }],
  ["markers", { label: "<u>A</u>nomalies", shortcut: "KeyA" }],
  ["labels", { label: "<u>L</u>abels", shortcut: "KeyL" }],
  ["coordinates", { label: "Sensor <u>G</u>rid", shortcut: "KeyG" }],
  ["scaleBar", { label: "Scale Bar", shortcut: "Slash", hint: "/ (slash sign)" }]
]);
