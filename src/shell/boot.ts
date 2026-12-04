import "@/app";
import { syncOptionInputs } from "@/app/chrome/tabs/options-tab";
import { hideLoading } from "@/app/loading";
import { initShell, warnIfServerless } from "@/app/shell";
import { Controllers } from "@/controllers";
import { Options } from "@/model/options/options-model";
import { setViewportSize } from "@/renderers/viewport/viewport";
import { stashCallbackToken } from "@/services/assistant/azgaar-server/auth";
import { initiateAutosave } from "@/services/autosave";
import { declareDefaultFonts } from "@/services/fonts";
import { adoptLegacyIconSlots } from "@/services/io/styles-legacy";
import { registerServiceWorker } from "@/services/platform";
import { applyDefaultViewboxEvents } from "@/ui/map/viewbox-events";
import { mountAstralShell } from "./shell-mount";
import { astralShell } from "./shell-state";

/** Boot the Sector-first Astral Cartographer studio shell (`Sector ▸ System ▸ World`). */
export async function bootAstral(): Promise<void> {
  stashCallbackToken();
  registerServiceWorker();
  initShell();
  declareDefaultFonts();

  Options.restore();
  await Options.restoreIcons();
  await Controllers.AstralMode.hydrate();
  adoptLegacyIconSlots(options.map.military.units);
  syncOptionInputs();
  setViewportSize(options.map.graph.width, options.map.graph.height);
  applyDefaultViewboxEvents();

  if (warnIfServerless()) return;
  hideLoading();

  mountAstralShell(astralShell);
  initiateAutosave();

  // Boot onto the 2D Star Sector chart with the astral style preset; Orogen V2 bakes on demand.
  await astralShell.generateSector();
}
