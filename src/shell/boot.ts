import "@/app";
import { syncOptionInputs } from "@/app/chrome/tabs/options-tab";
import { hideLoading } from "@/app/loading";
import { initShell, warnIfServerless } from "@/app/shell";
import { Controllers } from "@/controllers";
import { Options } from "@/model/options/options-model";
import { NameBases } from "@/model/society/names/name-bases";
import { setViewportSize } from "@/renderers/viewport/viewport";
import { stashCallbackToken } from "@/services/assistant/azgaar-server/auth";
import { initiateAutosave } from "@/services/autosave";
import { declareDefaultFonts } from "@/services/fonts";
import { adoptLegacyIconSlots } from "@/services/io/styles-legacy";
import { registerServiceWorker } from "@/services/platform";
import { applyDefaultViewboxEvents } from "@/ui/map/viewbox-events";
import { mountAstralShell } from "./shell-mount";
import { astralShell, preloadSectorGenerationModules } from "./shell-state";

/** Boot the Sector-first Astral Cartographer studio shell (`Sector ▸ System ▸ World`). */
export async function bootAstral(): Promise<void> {
  stashCallbackToken();
  registerServiceWorker();
  initShell();
  declareDefaultFonts();

  Options.restore();
  preloadSectorGenerationModules();
  await Promise.all([
    NameBases.loadAll(), // the Sector shell generates its own map: every base must be readable before it does
    Options.restoreIcons(),
    Controllers.AstralMode.hydrate()
  ]);
  adoptLegacyIconSlots(options.map.military.units);
  syncOptionInputs();
  setViewportSize(options.map.graph.width, options.map.graph.height);
  applyDefaultViewboxEvents();

  if (warnIfServerless()) return;
  document.body.classList.add("astral-boot-loading");

  mountAstralShell(astralShell);
  initiateAutosave();

  // Let the browser paint at least one star frame before synchronous generation runs.
  await new Promise<void>(resolve =>
    typeof requestAnimationFrame === "function" ? requestAnimationFrame(() => resolve()) : resolve()
  );

  // Boot onto the 2D Star Sector chart; only reveal the map once generation and rendering finish.
  try {
    await astralShell.generateSector();
  } finally {
    document.body.classList.add("astral-boot-fading");
    document.body.classList.remove("astral-boot-loading");
    hideLoading(450);
    setTimeout(() => {
      document.body.classList.remove("astral-boot-fading");
      document.getElementById("loading")?.setAttribute("data-done", "1");
    }, 480);
  }
}
