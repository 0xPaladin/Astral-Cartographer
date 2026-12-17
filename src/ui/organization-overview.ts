import { ALIGNMENTS } from "@/data/culture-traits";
import { resolveOrganizationArchetypeDisplay, resolveOrganizationCategories } from "@/data/settings";
import { factionCategoryLabel } from "@/data/settings/terms";
import { Living } from "@/model/physical/living-generator";
import { FACTION_SCALES } from "@/model/political/faction-scale";
import { factionDowntimeMetrics } from "@/model/political/factions-generator";
import { formatPrice } from "@/model/units";
import type { Faction, FactionAllegiance, FactionCategory, FactionYieldBreakdown } from "@/types/factions";
import type { EditorColumn } from "@/ui/dialog/table";
import { t } from "@/utils/i18n";
import { capitalize, escapeHtml } from "@/utils/string-utils";

export const ORGANIZATION_OVERVIEW_COL_WIDTH = "6.5em";

export function organizationOverviewColumns(includeParent = false): EditorColumn<Faction>[] {
  const cols: EditorColumn<Faction>[] = [
    { key: "locate", width: "1.4em", permanent: true, sortBy: f => f.i, sortType: "number" },
    { key: "color", width: "1.4em", permanent: true, sortBy: f => f.color || "", sortType: "alpha" },
    {
      key: "name",
      label: t("Organization"),
      width: ORGANIZATION_OVERVIEW_COL_WIDTH,
      permanent: true,
      sortBy: f => f.name || "",
      sortType: "alpha"
    },
    { key: "icon", width: "1.8em", sortBy: f => f.type || "", sortType: "alpha" },
    {
      key: "category",
      label: t("Category"),
      width: ORGANIZATION_OVERVIEW_COL_WIDTH,
      sortBy: f => f.category || "",
      sortType: "alpha"
    },
    {
      key: "allegiance",
      label: t("Allegiance"),
      width: ORGANIZATION_OVERVIEW_COL_WIDTH,
      sortBy: f => f.allegiance || "",
      sortType: "alpha"
    },
    {
      key: "alignment",
      label: t("Alignment"),
      width: ORGANIZATION_OVERVIEW_COL_WIDTH,
      sortBy: f => f.alignment || "",
      sortType: "alpha"
    },
    {
      key: "hq",
      label: t("HQ"),
      width: ORGANIZATION_OVERVIEW_COL_WIDTH,
      sortBy: f => (f.hq.burgId ? pack.burgs?.[f.hq.burgId]?.name || "" : `Cell ${f.hq.cell}`),
      sortType: "alpha"
    },
    {
      key: "outposts",
      label: t("Branches"),
      width: ORGANIZATION_OVERVIEW_COL_WIDTH,
      sortBy: f => f.outposts?.length || 0,
      sortType: "number"
    },
    {
      key: "scale",
      label: t("Scale"),
      width: ORGANIZATION_OVERVIEW_COL_WIDTH,
      tip: t("Multiplier for staff, buildings and gp"),
      sortBy: f => factionDowntimeMetrics(f).scale,
      sortType: "number"
    },
    {
      key: "headcount",
      label: t("Staff"),
      width: ORGANIZATION_OVERVIEW_COL_WIDTH,
      sortBy: f => factionDowntimeMetrics(f).headcount,
      sortType: "number"
    },
    {
      key: "buildings",
      label: t("Buildings"),
      width: ORGANIZATION_OVERVIEW_COL_WIDTH,
      sortBy: f => Living.getFactionYieldBreakdown(f).buildingCount,
      sortType: "number"
    },
    {
      key: "rooms",
      label: t("Rooms"),
      width: ORGANIZATION_OVERVIEW_COL_WIDTH,
      sortBy: f => Living.getFactionYieldBreakdown(f).roomCount,
      sortType: "number"
    },
    {
      key: "capitalGp",
      label: t("Treasury"),
      width: ORGANIZATION_OVERVIEW_COL_WIDTH,
      sortBy: f => f.capital?.gp ?? f.treasury ?? 0,
      sortType: "number"
    },
    {
      key: "income",
      label: t("Take 10 / d"),
      width: ORGANIZATION_OVERVIEW_COL_WIDTH,
      tip: t("Pathfinder 1e Downtime net daily gp taking 10 (after manager wages)"),
      sortBy: f => Living.getFactionYieldBreakdown(f).dailyIncome,
      sortType: "number"
    },
    {
      key: "corruption",
      label: t("Corruption"),
      width: ORGANIZATION_OVERVIEW_COL_WIDTH,
      tip: t("User-tracked internal corruption (%)"),
      sortBy: f => Living.getFactionYieldBreakdown(f).corruption,
      sortType: "number"
    },
    {
      key: "stability",
      label: t("Stability"),
      width: ORGANIZATION_OVERVIEW_COL_WIDTH,
      tip: t("User-tracked organizational stability (%)"),
      sortBy: f => Living.getFactionYieldBreakdown(f).stability,
      sortType: "number"
    }
  ];
  if (includeParent) {
    cols.push({
      key: "parent",
      label: t("Parent"),
      width: ORGANIZATION_OVERVIEW_COL_WIDTH,
      sortBy: f => f.parentFactionId ?? -1,
      sortType: "number"
    });
  }
  cols.push(
    { key: "details", width: "1.4em", sortBy: f => f.i, sortType: "number" },
    { key: "remove", width: "1.4em", permanent: true, sortBy: f => f.i, sortType: "number" }
  );
  return cols;
}

export interface OrganizationRowOptions {
  rowId?: string;
  dataAttrs?: string;
  parentHtml?: string;
  extraActionsHtml?: string;
  detailsTip?: string;
  removeTip?: string;
  settingId?: string;
  categoryOptions?: readonly FactionCategory[];
}

/** The shared organization overview row HTML used at Sector and System scale. */
export function renderOrganizationOverviewRow(
  faction: Faction,
  breakdown: FactionYieldBreakdown,
  options: OrganizationRowOptions = {}
): string {
  const hqName = faction.hq.burgId
    ? (pack.burgs?.[faction.hq.burgId]?.name ?? `Burg ${faction.hq.burgId}`)
    : faction.hq.markerId !== undefined
      ? ((pack.markers?.[faction.hq.markerId] as { legend?: string; name?: string } | undefined)?.legend ??
        pack.markers?.[faction.hq.markerId]?.name ??
        `Marker ${faction.hq.markerId}`)
      : `Cell ${faction.hq.cell}`;

  const baseCategories = options.categoryOptions ?? resolveOrganizationCategories(options.settingId);
  const categories = baseCategories.includes(faction.category) ? baseCategories : [...baseCategories, faction.category];
  const archetype = resolveOrganizationArchetypeDisplay(faction.type, options.settingId);
  const icon = faction.icon || archetype?.icon || "⚔️";
  const iconTip = archetype ? `${archetype.name} — ${t("Change icon")}` : t("Change icon");
  const allegiances: FactionAllegiance[] = ["state_arm", "chartered", "autonomous", "clandestine", "hostile"];
  const catOptions = categories
    .map(
      c =>
        `<option value="${c}" ${faction.category === c ? "selected" : ""}>${escapeHtml(factionCategoryLabel(c, options.settingId))}</option>`
    )
    .join("");
  const allgOptions = allegiances
    .map(a => `<option value="${a}" ${faction.allegiance === a ? "selected" : ""}>${capitalize(a)}</option>`)
    .join("");
  const alignmentOptions = ALIGNMENTS.map(
    a => `<option value="${a}" ${faction.alignment === a ? "selected" : ""}>${capitalize(a)}</option>`
  ).join("");

  const gp = faction.capital?.gp ?? faction.treasury ?? 0;
  const corruptionPct = Math.round(breakdown.corruption);
  const stabilityPct = Math.round(breakdown.stability * 100);
  const note = faction.note?.replace(/\s+/g, " ").trim();
  const noteExcerpt = note ? ` — ${note.slice(0, 60)}${note.length > 60 ? "…" : ""}` : "";
  const rowId = options.rowId ?? `factionRow-${faction.i}`;
  const stabilityTone = stabilityPct >= 70 ? "positive" : stabilityPct < 40 ? "negative" : "";
  const detailsTip = options.detailsTip ?? t("Manage branches, teams and buildings");
  const removeTip = options.removeTip ?? t("Remove faction");

  return /* html */ `
    <div id="${escapeHtml(rowId)}" class="states" data-id="${faction.i}" ${options.dataAttrs ?? ""}>
      <div data-col="locate" class="pointer icon-dot-circled" data-action="locate" data-tip="${t("Locate HQ on map")}"></div>
      <fill-box fill="${faction.color}" data-col="color" data-action="color" data-tip="${t("Change color")}"></fill-box>
      <input class="name" value="${escapeHtml(faction.name)}" data-col="name" data-action="rename" data-tip="${t("Click to rename")}" />
      <span data-col="icon" class="pointer" data-action="icon" data-tip="${escapeHtml(iconTip)}" style="text-align: center; font-size: 1.1em;">${escapeHtml(icon)}</span>
      <select data-col="category" data-action="category">${catOptions}</select>
      <select data-col="allegiance" data-action="allegiance">${allgOptions}</select>
      <select data-col="alignment" data-action="alignment">${alignmentOptions}</select>
      <span data-col="hq" class="pointer" data-action="locate" data-tip="${t("Click to zoom to HQ")}${escapeHtml(noteExcerpt)}" style="text-decoration: underline;">${escapeHtml(hqName)}</span>
      <span data-col="outposts" class="badge pointer" data-action="outposts" data-tip="${detailsTip}">${faction.outposts?.length || 0}</span>
      <select data-col="scale" data-action="scale" data-tip="${t("Multiplier for staff, buildings and gp")}">${FACTION_SCALES.map(step => `<option value="${step}" ${step === breakdown.scale ? "selected" : ""}>${step}×</option>`).join("")}</select>
      <span data-col="headcount" style="text-align: center;" data-tip="${t("Scaled personnel ({{scale}}×) across {{n}} buildings", { scale: breakdown.scale, n: breakdown.buildingCount })}">${breakdown.headcount}</span>
      <span data-col="buildings" style="text-align: center;">${breakdown.buildingCount}</span>
      <span data-col="rooms" style="text-align: center;">${breakdown.roomCount}</span>
      <span data-col="capitalGp" style="text-align: center;">${formatPrice(gp)}</span>
      <span data-col="income" class="${breakdown.dailyIncome >= 0 ? "positive" : "negative"}" style="text-align: center;">${formatPrice(breakdown.dailyIncome)}</span>
      <span data-col="corruption" style="text-align: center;"><input type="number" class="factionCorruptionInput" data-action="corruption" min="0" max="100" step="1" value="${corruptionPct}" style="width: 3.4em; text-align: right;" />%</span>
      <span data-col="stability" class="${stabilityTone}" style="text-align: center;"><input type="number" class="factionStabilityInput" data-action="stability" min="0" max="100" step="1" value="${stabilityPct}" style="width: 3.4em; text-align: right;" />%</span>
      ${options.parentHtml !== undefined ? `<span data-col="parent">${options.parentHtml}</span>` : ""}
      ${
        options.extraActionsHtml
          ? `<div data-col="details" style="display:flex;align-items:center;gap:2px;"><span class="pointer icon-pencil" data-action="details" data-tip="${escapeHtml(detailsTip)}"></span>${options.extraActionsHtml}</div>`
          : `<div data-col="details" class="pointer icon-pencil" data-action="details" data-tip="${escapeHtml(detailsTip)}"></div>`
      }
      <div data-col="remove" class="pointer icon-trash" data-action="remove" data-tip="${escapeHtml(removeTip)}"></div>
    </div>
  `;
}
