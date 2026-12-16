import { Pack } from "@/model/graph/pack-generator";
import { setFormationHomeport, stationFormation } from "@/model/political/astral-forces";
import { Layers } from "@/renderers/layers";
import { t } from "@/utils/i18n";
import { escapeHtml } from "@/utils/string-utils";

export type FormationLocationRole = "home" | "station";

export function systemSelectHtml(
  stateId: number,
  formationId: number,
  role: FormationLocationRole,
  selectedId: number
): string {
  const systems: { i: number; name: string }[] = [];
  for (const burg of pack.burgs ?? []) {
    if (burg?.i && !burg.removed && burg.state === stateId)
      systems.push({ i: burg.i, name: burg.name ?? `#${burg.i}` });
  }
  systems.sort((a, b) => a.name.localeCompare(b.name) || a.i - b.i);
  if (!systems.some(system => system.i === selectedId)) {
    systems.unshift({ i: selectedId, name: pack.burgs?.[selectedId]?.name ?? `#${selectedId}` });
  }
  const options = systems
    .map(
      system =>
        `<option value="${system.i}" ${system.i === selectedId ? "selected" : ""}>${escapeHtml(system.name)}</option>`
    )
    .join("");
  const label = role === "home" ? t("Homeport") : t("Station");
  return `<select class="formationLocation" data-location="${role}" data-state="${stateId}" data-formation="${formationId}" aria-label="${escapeHtml(label)}" style="max-width:10em">${options}</select>`;
}

export function setFormationLocation(
  stateId: number,
  formationId: number,
  role: FormationLocationRole,
  systemId: number
): void {
  if (role === "home") setFormationHomeport(stateId, formationId, systemId);
  else stationFormation(stateId, formationId, systemId);
  Pack.markChanged();
  Layers.draw("military");
}
