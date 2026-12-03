// Astral-Cartographer: Unified Orogen V2 + Azgaar's Fantasy Map Generator (MIT License)

import { readStoredOptions } from "@/model/options/options-storage";
import { resolveLanguage } from "@/services/language";
import { Catalog, t } from "@/utils/i18n";
import { log } from "@/utils/logger";

async function start(): Promise<void> {
  const { app } = readStoredOptions() as { app?: { language?: unknown } };
  const language = resolveLanguage(app?.language);
  document.documentElement.lang = language;
  await Catalog.load(language).catch(error => log.error("Interface strings failed to load", error));
  document.title = t("Astral Cartographer");

  const useLegacy = new URLSearchParams(window.location.search).get("legacy") === "1";
  const boot = useLegacy ? (await import("./app")).boot : (await import("./shell/boot")).bootAstral;

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else void boot();
}

void start();
