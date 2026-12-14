import {
  listPolityEconomyProfiles,
  resetPolityEconomyProfiles,
  setPolityEconomyProfile
} from "@/model/economy/polity-profiles";
import { Csv } from "@/services/io/csv";
import type { PolityEconomyProfile, PolityEconomyProfileValues } from "@/types/economy";
import { Dialog } from "@/ui/dialog/dialog";
import { bindColumnSorting } from "@/ui/dialog/sorting";
import {
  type EditorColumn,
  initColumnVisibility,
  initEditorTable,
  renderEditorHeader,
  type TableView
} from "@/ui/dialog/table";
import { t } from "@/utils/i18n";
import { ensureEl } from "@/utils/node-utils";
import { escapeHtml } from "@/utils/string-utils";

const dialogId = "empireSizeProfiles";

const columns: EditorColumn<PolityEconomyProfile>[] = [
  {
    key: "profile",
    label: t("Profile"),
    width: "8em",
    permanent: true,
    sortBy: profile => profile.name,
    sortType: "alpha"
  },
  {
    key: "adminFriction",
    label: t("Admin friction"),
    width: "7.5em",
    tip: t("Local reach, corruption and administration friction, 0–1"),
    sortBy: profile => profile.adminFriction,
    sortType: "number"
  },
  {
    key: "empireSizeThreshold",
    label: t("Size threshold"),
    width: "7.5em",
    tip: t("Empire size at which overhead starts"),
    sortBy: profile => profile.empireSizeThreshold,
    sortType: "number"
  },
  {
    key: "empireSizeRate",
    label: t("Size overhead"),
    width: "7em",
    tip: t("Overhead added per point of empire size above the threshold"),
    sortBy: profile => profile.empireSizeRate,
    sortType: "number"
  },
  {
    key: "unrestMultiplier",
    label: t("Unrest"),
    width: "6em",
    tip: t("Multiplier on local unrest from shortage and size"),
    sortBy: profile => profile.unrestMultiplier,
    sortType: "number"
  },
  {
    key: "needsFloor",
    label: t("Needs floor"),
    width: "7em",
    tip: t("Minimum needs coverage used for access, 0–1"),
    sortBy: profile => profile.needsFloor,
    sortType: "number"
  },
  {
    key: "accessFloor",
    label: t("Access floor"),
    width: "7em",
    tip: t("Minimum access used for stability, 0–1"),
    sortBy: profile => profile.accessFloor,
    sortType: "number"
  }
];

const table = initEditorTable<PolityEconomyProfile>({
  dialogId,
  getData: listPolityEconomyProfiles,
  onUpdate: renderRows
});

/** Open the editable Empire Size profile table. Changes save to the current map immediately. */
export function openEmpireSizeProfilesEditor(): void {
  Dialog.destroy(dialogId);
  ensureEl("dialogs").insertAdjacentHTML(
    "beforeend",
    /* html */ `<div id="${dialogId}" class="dialog stable editorDialog" style="width: fit-content">
      <div class="table" data-type="absolute">
        ${renderEditorHeader({ dialogId, columns })}
        <div id="${dialogId}Rows"></div>
      </div>
      <div class="totalLine" style="display:flex; gap:1em; align-items:center; margin-top:4px;">
        <span>${t("Non-market Astral governance profiles. Changes are saved with this map.")}</span>
      </div>
      <div class="editorToolbar" style="display:flex; gap:0.3em; margin-top:4px;">
        <button id="${dialogId}Refresh" type="button" class="icon-cw" data-tip="${t("Refresh")}"></button>
        <button id="${dialogId}Reset" type="button" class="icon-ccw" data-tip="${t("Reset to defaults")}"></button>
        <button id="${dialogId}Export" type="button" class="icon-download" data-tip="${t("Save data as a CSV file")}"></button>
      </div>
    </div>`
  );

  bindColumnSorting(dialogId, table.reset);
  initColumnVisibility({ dialogId, columns });
  ensureEl(`${dialogId}Refresh`).addEventListener("click", table.reset);
  ensureEl(`${dialogId}Reset`).addEventListener("click", () => {
    resetPolityEconomyProfiles();
    table.reset();
  });
  ensureEl(`${dialogId}Export`).addEventListener("click", exportCsv);
  ensureEl(`${dialogId}Rows`).addEventListener("change", handleChange);

  table.reset();
  Dialog.open(dialogId, {
    title: t("Empire Size Profiles"),
    width: "fit-content",
    onClose: () => Dialog.destroy(dialogId)
  });
}

function renderRows(view: TableView<PolityEconomyProfile>): void {
  const rows = ensureEl(`${dialogId}Rows`);
  rows.innerHTML = view.rows.map(profileRow).join("");
}

function profileRow(profile: PolityEconomyProfile): string {
  return /* html */ `<div class="states" data-profile="${profile.id}">
    <div data-col="profile"><b>${escapeHtml(profile.name)}</b></div>
    ${numberCell(profile.id, "adminFriction", profile.adminFriction, 0, 1, 0.01)}
    ${numberCell(profile.id, "empireSizeThreshold", profile.empireSizeThreshold, 0, 10000, 1)}
    ${numberCell(profile.id, "empireSizeRate", profile.empireSizeRate, 0, 1, 0.001)}
    ${numberCell(profile.id, "unrestMultiplier", profile.unrestMultiplier, 0, 10, 0.05)}
    ${numberCell(profile.id, "needsFloor", profile.needsFloor, 0, 1, 0.01)}
    ${numberCell(profile.id, "accessFloor", profile.accessFloor, 0, 1, 0.01)}
  </div>`;
}

function numberCell(
  profileId: string,
  key: keyof PolityEconomyProfileValues,
  value: number,
  min: number,
  max: number,
  step: number
): string {
  return `<input data-col="${key}" data-profile="${profileId}" type="number" min="${min}" max="${max}" step="${step}" value="${value}" style="width: 5.5em; text-align: right;" />`;
}

function handleChange(event: Event): void {
  const input = (event.target as HTMLElement).closest<HTMLInputElement>("input[data-profile]");
  if (!input) return;
  const profileId = input.dataset.profile;
  const key = input.dataset.col as keyof PolityEconomyProfileValues | undefined;
  const value = input.valueAsNumber;
  if (!profileId || !key || !Number.isFinite(value)) {
    table.reset();
    return;
  }
  setPolityEconomyProfile(profileId, { [key]: value });
}

function exportCsv(): void {
  const rows = listPolityEconomyProfiles().map(profile => [
    profile.name,
    profile.adminFriction,
    profile.empireSizeThreshold,
    profile.empireSizeRate,
    profile.unrestMultiplier,
    profile.needsFloor,
    profile.accessFloor
  ]);
  Csv.download(
    "Empire_Size_Profiles",
    columns.map(column => column.label ?? column.key),
    rows
  );
}
