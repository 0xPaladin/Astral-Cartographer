// The Living World inspector: click-to-inspect cards, the villain scheme god view and
// the sandbox interventions. Mounted inside the action plan editor (living-action-plan.md phase 4).
import { Controllers } from "@/controllers";
import { ACTION_DEFS, DIE_SIDES } from "@/data/character-actions";
import { ALIGNMENT_COLORS } from "@/data/culture-traits";
import { figureArchetype, figureDisciplines, HERO_ARCHETYPES, pendingPathLevel } from "@/data/hero-archetypes";
import { activeAspects } from "@/data/hero-aspects";
import { HERO_DISCIPLINES } from "@/data/hero-disciplines";
import { HERO_INJURY_LABELS, heroTemperamentTags, injuryIsActive } from "@/data/hero-vitals";
import { CIV_IMPROVEMENT_BY_ID } from "@/data/living-civ-improvements";
import { SOVEREIGN_DEVELOPMENT } from "@/data/living-eras";
import { PROJECT_BY_ID, projectName } from "@/data/living-projects";
import { getTroubleDef } from "@/data/living-troubles";
import { currentContent } from "@/data/roster-store";
import { Accounts } from "@/model/economy/accounts";
import { DEAL_KINDS, Deals } from "@/model/economy/deals";
import { Output } from "@/model/economy/output";
import { Prosperity } from "@/model/economy/prosperity";
import { Pack } from "@/model/graph/pack-generator";
import { canReadUpstreamEconomy } from "@/model/physical/living-faction-economy";
import { figureLevel, Living } from "@/model/physical/living-generator";
import { ensureHeroSheet } from "@/model/physical/living-heroes";
import { stateStashSummary } from "@/model/physical/living-stash";
import { Factions } from "@/model/political/factions-generator";
import { Military } from "@/model/political/military-generator";
import { Stability } from "@/model/political/stability";
import { Development } from "@/model/society/development-generator";
import { getCellPoint } from "@/model/story/journeys/journey-places";
import { Schemes } from "@/model/story/schemes-generator";
import { formatPrice, getMoneySymbol } from "@/model/units";
import type { HistoricalFigure } from "@/types/history";
import type {
  FiscalLock,
  HeroDoctrine,
  HeroGuildState,
  MissionTag,
  ProvinceSimState,
  StatePolitySim
} from "@/types/living";
import type { Scheme } from "@/types/schemes";
import { dialogState } from "@/ui/dialog/state";
import { zoomTo } from "@/ui/map/zoom";
import { renderSchemeCard } from "@/ui/schemes-card";
import { escapeHtml, getPointer } from "@/utils";
import { t } from "@/utils/i18n";

export type Selection =
  | { kind: "state"; id: number }
  | { kind: "burg"; id: number }
  | { kind: "province"; id: number }
  | { kind: "cell"; id: number }
  | { kind: "figure"; id: number }
  | { kind: "marker"; id: number };

const HERO_DOCTRINE_LABELS: Record<HeroDoctrine, string> = {
  hunt_troubles: "Troubles",
  hunt_lairs: "Lairs",
  excavate: "Excavate",
  support: "Support",
  patrol: "Patrol",
  manual: "Manual"
};

const STYLES = /* css */ `
  #livingInspector { font-family: var(--sans-serif); font-size: 0.85em; color: #1f2328; }
  #livingInspector .livingInspectorTabs { display: flex; gap: 0.25em; margin-bottom: 0.35em; }
  #livingInspector .livingInspectorTabs button { font-size: 0.85em; padding: 0.15em 0.5em; cursor: pointer; }
  #livingInspector .livingInspectorTabs button.pressed { background: #5e4fa2; color: #fff; }
  #livingInspector .livingInspectorClose { float: right; border: none; background: transparent; cursor: pointer; font-size: 1em; line-height: 1; padding: 0.1em 0.3em; color: #555; }
  #livingInspector .livingInspectorTitle { display: block; font-size: 1.08em; font-weight: bold; margin-bottom: 0.3em; padding: 0; border: none; background: transparent; color: #3d2f7a; text-align: left; cursor: pointer; }
  #livingInspector button.livingInspectorTitle { text-decoration: underline; }
  #livingInspector .livingSection { margin-top: 0.55em; padding-top: 0.45em; border-top: 1px solid rgba(0, 0, 0, 0.1); }
  #livingInspector .livingSectionTitle, #livingInspector .livingGodTitle { font-weight: bold; font-size: 0.92em; margin-bottom: 0.25em; color: #333; }
  #livingInspector .livingGodTitle { margin-top: 0.6em; }
  #livingInspector .livingMuted, #livingInspector .livingPlaceholder { color: #666; font-size: 0.9em; }
  #livingInspector .livingTraits { color: #555; font-size: 0.88em; font-style: italic; }
  #livingInspector .livingPoolVitals { display: flex; flex-wrap: wrap; gap: 0.25em; margin-top: 0.2em; }
  #livingInspector .livingChipRows { display: flex; flex-direction: column; gap: 0.25em; margin-top: 0.2em; }
  #livingInspector .livingChipRow { display: flex; flex-wrap: nowrap; gap: 0.25em; min-width: 0; }
  #livingInspector .livingChipRow .livingCivChip { flex: 0 0 auto; white-space: nowrap; }
  #livingInspector .livingCivChip { display: inline-block; padding: 0.15em 0.4em; border: 1px solid rgba(0, 0, 0, 0.18); border-radius: 3px; background: #fff; font-size: 0.85em; cursor: pointer; }
  #livingInspector .livingButtons { display: flex; flex-wrap: wrap; gap: 0.25em; margin-top: 0.25em; }
  #livingInspector .livingButtons button { font-size: 0.85em; padding: 0.2em 0.45em; cursor: pointer; }
  #livingInspector .livingLinkBtn { border: none; background: transparent; padding: 0; color: #3d5a99; text-decoration: underline; cursor: pointer; font-size: inherit; text-align: left; }
  #livingInspector .livingCapacityRow, #livingInspector .livingMeterRow { display: flex; align-items: center; justify-content: space-between; gap: 0.4em; margin-top: 0.2em; }
  #livingInspector .livingBar { flex: 1; height: 6px; border-radius: 3px; background: rgba(0, 0, 0, 0.12); overflow: hidden; }
  #livingInspector .livingBar > i { display: block; height: 100%; background: #5e4fa2; }
  #livingInspector .livingBar.danger > i { background: #a33d3d; }
  #livingInspector .livingBadge { display: inline-block; padding: 0.05em 0.35em; border-radius: 3px; color: #fff; font-size: 0.8em; }
  #livingInspector ul { margin: 0.2em 0 0; padding-left: 1.1em; }
`;

interface InspectorHooks {
  /** a god-mode intervention changed the world: the host refreshes itself */
  onChange: () => void;
  /** a one-line result to show the user */
  onMessage: (message: string) => void;
}

let panel: HTMLElement | null = null;
let hooks: InspectorHooks | null = null;
let selected: Selection | null = null;
let showSchemes = false;
let lastFitTarget: { label: string; tags: MissionTag[] } | null = null;

function mount(target: HTMLElement, inspectorHooks: InspectorHooks): void {
  panel = target;
  hooks = inspectorHooks;
  if (!document.getElementById("livingInspectorStyles")) {
    document.head.insertAdjacentHTML("beforeend", `<style id="livingInspectorStyles">${STYLES}</style>`);
  }
  panel.style.display = "block";
  renderInspector();
}

function unmount(): void {
  detachMapSelection();
  panel = null;
  hooks = null;
  selected = null;
  showSchemes = false;
  lastFitTarget = null;
}

function isOpen(): boolean {
  return panel !== null;
}

function changed(): void {
  hooks?.onChange();
}

function setStatus(message: string): void {
  hooks?.onMessage(message);
}

/** Select an entity (used by the map, the editor's rows and the native editors). */
function select(kind: Selection["kind"], id: number): void {
  if (kind === "state") selectState(id);
  else if (kind === "burg") selectBurg(id);
  else if (kind === "province") selectProvince(id);
  else if (kind === "marker") selectMarker(id);
  else {
    showSchemes = false;
    selected = { kind, id } as Selection;
    renderInspector();
  }
}

function handleMapClick(event: MouseEvent): void {
  if (!panel) return;
  const viewbox = document.getElementById("viewbox") as SVGElement | null;
  if (viewbox) onMapClick(viewbox, event);
}

function attachMapSelection(): void {
  const target = document.getElementById("map") ?? document.getElementById("viewbox");
  target?.removeEventListener("click", handleMapClick);
  target?.addEventListener("click", handleMapClick);
}

function detachMapSelection(): void {
  document.getElementById("map")?.removeEventListener("click", handleMapClick);
  document.getElementById("viewbox")?.removeEventListener("click", handleMapClick);
}

function onMapClick(svg: SVGElement, event: MouseEvent): void {
  const [x, y] = getPointer(event, svg);
  const cell = Pack.findCell(x, y);
  if (cell === undefined || cell < 0) return;

  const burgId = pack.cells.burg?.[cell] ?? 0;
  if (burgId) {
    selectBurg(burgId);
    return;
  }

  if (event.altKey) {
    selectCell(cell);
    return;
  }

  const stateId = pack.cells.state?.[cell] ?? 0;
  if (stateId) {
    selectState(stateId);
    return;
  }

  const marker = (pack.markers ?? []).find(entry => entry?.cell === cell);
  if (marker) {
    selectMarker(marker.i);
    return;
  }

  selectCell(cell); // unowned land and water: inspect the cell itself
}

function bindOverlayClicks(): void {
  const overlay = document.getElementById("livingOverlay");
  if (!overlay || overlay.getAttribute("data-bound") === "1") return;
  overlay.setAttribute("data-bound", "1");
  overlay.addEventListener("click", overlayClick);
}

function overlayClick(event: Event): void {
  const target = event.target as Element | null;
  const popupElement = target?.closest?.(".livingPopup") as HTMLElement | null;
  if (!popupElement) return;

  event.stopPropagation();
  event.preventDefault();
  const markerId = Number(popupElement.getAttribute("data-marker-id") ?? 0);
  if (markerId) selectMarker(markerId);
}

function rememberTarget(label: string | undefined, tags: MissionTag[] | undefined): void {
  if (!label || !tags?.length) return;
  lastFitTarget = { label, tags };
}

/** Hostile/clandestine faction with an HQ in a province (threat pressure). */
function hostileFactionInProvince(provinceId: number): import("@/types/factions").Faction | null {
  const candidates = Factions.active().filter(f => {
    if (f.allegiance !== "hostile" && f.allegiance !== "clandestine") return false;
    return provIdOfFaction(f) === provinceId;
  });
  candidates.sort((a, b) => (b.military?.[0]?.a ?? 0) - (a.military?.[0]?.a ?? 0));
  return candidates[0] ?? null;
}

/** Province a faction HQ sits in. */
function provIdOfFaction(faction: import("@/types/factions").Faction): number | undefined {
  return (
    faction.hq.provinceId ??
    (faction.hq.burgId ? pack.cells.province?.[pack.burgs?.[faction.hq.burgId]?.cell ?? 0] : undefined) ??
    pack.cells?.province?.[faction.hq.cell]
  );
}

function rememberProvinceTarget(provinceId: number): void {
  const living = Living.getState();
  const province = pack.provinces?.[provinceId];
  const pSim = living.provinces?.[provinceId];
  if (!province?.i || !pSim) return;
  if (pSim.trouble) rememberTarget(`Fit for ${pSim.trouble.name}`, ["combat", "trouble"]);
  else {
    const threat = hostileFactionInProvince(provinceId);
    if (threat) {
      const marker = threat.hq.markerId !== undefined ? pack.markers?.[threat.hq.markerId] : undefined;
      rememberTarget(
        `Fit for ${threat.name}`,
        marker && ["ruins", "dungeon", "cave", "battlefields"].includes(marker.type ?? "")
          ? ["ruin", "wild"]
          : ["combat", "lair"]
      );
    }
  }
}

function selectMarker(markerId: number): void {
  const marker = (pack.markers ?? []).find(entry => entry?.i === markerId);
  if (marker) rememberTarget(`Fit for ${marker.name ?? "the site"}`, ["ruin", "wild"]);
  showSchemes = false;
  selected = { kind: "marker", id: markerId };
  renderInspector();
}

function selectState(stateId: number): void {
  const province = (pack.provinces ?? []).find(p => {
    if (!p?.i || p.removed || p.state !== stateId) return false;
    const sim = Living.getState().provinces?.[p.i];
    return Boolean(sim?.trouble || hostileFactionInProvince(p.i));
  });
  if (province) rememberProvinceTarget(province.i);
  showSchemes = false;
  selected = { kind: "state", id: stateId };
  renderInspector();
}

function selectBurg(burgId: number): void {
  const provId = pack.burgs?.[burgId]?.cell !== undefined ? pack.cells?.province?.[pack.burgs[burgId].cell] : 0;
  if (provId && (Stability.getProvince(provId)?.stability ?? 1) < 0.4) {
    rememberTarget("Fit for unrest", ["social", "order"]);
  }
  showSchemes = false;
  selected = { kind: "burg", id: burgId };
  renderInspector();
}

function selectProvince(provinceId: number): void {
  rememberProvinceTarget(provinceId);
  showSchemes = false;
  selected = { kind: "province", id: provinceId };
  renderInspector();
}

function selectCell(cellId: number): void {
  showSchemes = false;
  selected = { kind: "cell", id: cellId };
  renderInspector();
}

function toggleSchemes(): void {
  showSchemes = !showSchemes;
  if (showSchemes) selected = null;
  renderInspector();
}

function validateSelection(): void {
  if (!selected) return;
  const current = selected;
  const alive =
    current.kind === "state"
      ? Boolean(pack.states[current.id] && !pack.states[current.id].removed)
      : current.kind === "burg"
        ? Boolean(pack.burgs[current.id] && !pack.burgs[current.id].removed)
        : current.kind === "province"
          ? Boolean(pack.provinces?.[current.id] && !pack.provinces[current.id].removed)
          : current.kind === "cell"
            ? Boolean(pack.cells.i?.includes(current.id))
            : current.kind === "marker"
              ? (pack.markers ?? []).some(marker => marker?.i === current.id)
              : Boolean(pack.history?.figures?.some(figure => figure.i === current.id));
  if (!alive) selected = null;
}

function renderInspector(): void {
  if (!panel) return;

  const tabs = `<div class="livingInspectorTabs">
    <button type="button" data-inspector="tab-entity"${showSchemes ? "" : ' class="pressed"'}>${t("Inspector")}</button>
    <button type="button" data-inspector="tab-schemes"${showSchemes ? ' class="pressed"' : ""}>🗡 ${t("Villain Schemes")}</button>
    <button type="button" class="livingInspectorClose" data-inspector="clear" title="${t("Clear selection")}">✕</button>
  </div>`;

  const body = showSchemes
    ? renderSchemesCard()
    : selected
      ? selected.kind === "state"
        ? renderStateCard(selected.id)
        : selected.kind === "burg"
          ? renderBurgCard(selected.id)
          : selected.kind === "province"
            ? renderProvinceCard(selected.id)
            : selected.kind === "cell"
              ? renderCellCard(selected.id)
              : selected.kind === "marker"
                ? renderMarkerCard(selected.id)
                : renderFigureCard(selected.id)
      : `<div class="livingPlaceholder">${t("Click a state, burg, hero or landmark on the map to inspect it.")}</div>`;

  panel.innerHTML = `${tabs}${body}`;
  bindInspectorButtons(panel);
}

function renderMarkerCard(markerId: number): string {
  const marker = (pack.markers ?? []).find(entry => entry?.i === markerId);
  if (!marker) return `<div class="livingPlaceholder">${t("This landmark is gone.")}</div>`;

  return /* html */ `
    <div class="livingInspectorTitle">${escapeHtml(marker.name ?? t("Landmark"))}</div>
    <div class="livingMuted">${escapeHtml(marker.type.replaceAll("-", " "))} · ${t("cell")} ${marker.cell}${
      marker.chronicle ? ` · ${t("chronicle site")}` : ""
    }</div>
    ${lastFitTarget ? `<div class="livingMuted">${escapeHtml(lastFitTarget.label)}</div>` : ""}`;
}

function actionDice(figure: HistoricalFigure): string {
  const hero = ensureHeroSheet(figure);
  return Object.values(ACTION_DEFS)
    .map(def => ({ label: def.label, die: hero.actions[def.id] }))
    .sort((a, b) => DIE_SIDES[b.die] - DIE_SIDES[a.die])
    .slice(0, 3)
    .map(entry => `${entry.label} ${entry.die}`)
    .join(" · ");
}

function disciplineChips(figure: HistoricalFigure): string {
  return figureDisciplines(figure)
    .map(id => `<span class="livingDiscipline">${escapeHtml(HERO_DISCIPLINES[id]?.name ?? id)}</span>`)
    .join("");
}

function renderPathChoices(figure: HistoricalFigure, figureId: number): string {
  if (figure.death !== undefined || (figure.progression?.pendingChoices ?? 0) <= 0) return "";

  const level = pendingPathLevel(figure);
  const choice = HERO_ARCHETYPES[figureArchetype(figure).id].paths.find(entry => entry.level === level);
  if (!choice) return "";

  return `<div class="livingSection">
    <div class="livingSectionTitle">${t("Choose a path")} (${t("level")} ${level})</div>
    <div class="livingButtons">${choice.options
      .map(
        option =>
          `<button type="button" data-guild="choose-path" data-figure="${figureId}" data-path="${option.id}">${escapeHtml(option.name)} <span class="livingMuted">${escapeHtml(option.note)}</span></button>`
      )
      .join("")}</div>
  </div>`;
}

function vitalBar(label: string, value: number, max: number): string {
  const pct = max > 0 ? Math.max(0, Math.min(100, (value / max) * 100)) : 0;
  return `<div class="livingVital"><span>${label}</span><span>${value}/${max}</span><div class="livingBar"><i style="width:${pct}%"></i></div></div>`;
}

function renderVitals(figureId: number, state: HeroGuildState | undefined): string {
  if (!state) return "";
  const temperament = heroTemperamentTags(state.temperament)
    .map(tag => `<span class="livingDiscipline">${escapeHtml(tag)}</span>`)
    .join("");
  const injuries = state.injuries
    .filter(injury => injuryIsActive(injury, Living.getState().tick))
    .map(injury => {
      const label = HERO_INJURY_LABELS[injury.kind];
      return `<span class="livingDiscipline injury">${escapeHtml(label)}${
        injury.untilTick === undefined ? ` · ${t("until treated")}` : ""
      }</span>`;
    })
    .join("");
  const down =
    state.downUntilTick !== undefined && state.downUntilTick > Living.getState().tick
      ? `<div class="livingMuted dangerText">${t("Downed until tick")} ${state.downUntilTick}</div>`
      : "";
  const doctrineButtons = `<div class="livingButtons">${(Object.keys(HERO_DOCTRINE_LABELS) as HeroDoctrine[])
    .map(
      doctrine =>
        `<button type="button" class="livingDiscipline${state.doctrine === doctrine ? " pressed" : ""}" data-guild="hero-doctrine" data-figure="${figureId}" data-doctrine="${doctrine}" title="${t("Set this hero's doctrine")}">${HERO_DOCTRINE_LABELS[doctrine]}</button>`
    )
    .join(
      ""
    )}<button type="button" class="livingDiscipline${state.push ? " pressed" : ""}" data-guild="toggle-push" data-figure="${figureId}" title="${t("Spend Stamina on harder checks")}">${t("Push")}: ${state.push ? "On" : "Off"}</button></div>`;

  return `<div class="livingSection">
    <div class="livingSectionTitle">${t("Vitals")}</div>
    <div class="livingPoolVitals">
      ${vitalBar(t("Resolve"), state.resolve, state.maxResolve)}
      ${vitalBar(t("Stamina"), state.stamina, state.maxStamina)}
    </div>
    <div class="livingChips">${temperament}${injuries}</div>
    ${down}
    <div class="livingMuted">${t("Doctrine")}: ${HERO_DOCTRINE_LABELS[state.doctrine]}</div>
    ${doctrineButtons}
  </div>`;
}

function renderFigureCard(figureId: number): string {
  const living = Living.getState();
  const figure = pack.history?.figures?.find(entry => entry.i === figureId);
  if (!figure) return `<div class="livingPlaceholder">${t("This figure has passed from the chronicle.")}</div>`;

  const year = options.map?.lore?.calendar?.year ?? 1000;
  const age = Math.max(0, year - figure.birth);
  const level = figureLevel(figure.xp ?? 0);
  const isHero = Boolean(figure.hero);
  const heroState = isHero ? Living.getHeroState?.(figureId) : undefined;
  const isDown = heroState?.downUntilTick !== undefined && heroState.downUntilTick > living.tick;
  const culture = pack.cultures?.[figure.culture]?.name;
  const alignment = figure.alignment
    ? `<span class="livingBadge" style="background:${ALIGNMENT_COLORS[figure.alignment]}">${figure.alignment}</span>`
    : "";
  const virtues = (figure.virtues ?? []).map(escapeHtml).join(", ");
  const vices = (figure.vices ?? []).map(escapeHtml).join(", ");
  const traits = [virtues, vices].filter(Boolean).join(" · ");
  const archetype = figureArchetype(figure);
  const archetypeBadge = `<span class="livingBadge" style="background:#5e4fa2">${archetype.icon} ${archetype.name}</span>`;
  const aspects = activeAspects(figure);
  const aspectNotes = [aspects.virtue?.note, aspects.vice?.note]
    .filter((note): note is string => Boolean(note))
    .map(note => `<div class="livingMuted">${escapeHtml(note)}</div>`)
    .join("");
  const skills = `<div class="livingMuted">${t("Top actions")}: ${actionDice(figure)}</div>`;

  let status = `<div class="livingMuted">${t("Free agent")}</div>`;
  if (figure.death !== undefined) status = `<div class="livingMuted">${t("Died")} ${figure.death}</div>`;
  else if (isDown)
    status = `<div class="livingMuted dangerText">${t("Downed until tick")} ${heroState!.downUntilTick}</div>`;
  else if (isHero) status = `<div class="livingMuted">${t("Living hero")}</div>`;

  return /* html */ `
    <div class="livingInspectorTitle">${escapeHtml(figure.name)}</div>
    <div class="livingRuler">
      <span class="livingAge">${t("age")} ${age}</span>
      ${alignment}
      ${archetypeBadge}
    </div>
    ${culture ? `<div class="livingMuted">${escapeHtml(culture)}</div>` : ""}
    ${traits ? `<div class="livingTraits">${traits}</div>` : ""}
    <div class="livingSection">
      <div class="livingSectionTitle">${t("Identity")}</div>
      <div class="livingChips">${disciplineChips(figure)}</div>
      ${aspectNotes || `<div class="livingMuted">${escapeHtml(archetype.temperament)}</div>`}
    </div>
    ${renderVitals(figureId, heroState)}
    <div class="livingSection">
      <div class="livingSectionTitle">${t("Progression")}</div>
      <div>${t("Level")} ${level} <span class="livingMuted">· ${figure.xp ?? 0} xp</span></div>
      ${skills}
      ${status}
    </div>
    ${renderPathChoices(figure, figureId)}`;
}

function renderStateCard(stateId: number): string {
  const living = Living.getState();
  const state = pack.states[stateId];
  const sSim = living.states[stateId];
  if (!state?.i || state.removed || !sSim) return `<div class="livingPlaceholder">${t("This state is gone.")}</div>`;

  const year = options.map?.lore?.calendar?.year ?? 1000;
  const ruler = pack.history?.figures?.find(figure => figure.i === sSim.rulerId);
  const age = ruler ? Math.max(0, year - ruler.birth) : undefined;
  const hasFactions = (pack.provinces ?? []).some(
    p => p?.i && !p.removed && p.state === stateId && hostileFactionInProvince(p.i)
  );
  const hasAscendableFaction = Factions.active().some(
    f =>
      f.sovereignAmbition &&
      (f.allegiance === "hostile" || f.allegiance === "clandestine") &&
      (f.seasonsActive ?? 0) >= 8 &&
      (pack.cells.development?.[f.hq.cell] ?? 0) >= SOVEREIGN_DEVELOPMENT &&
      (() => {
        const provId = provIdOfFaction(f);
        return provId !== undefined && pack.provinces?.[provId]?.state === stateId;
      })()
  );
  const canSpawnStateFaction = (pack.provinces ?? []).some(
    p => p?.i && !p.removed && p.state === stateId && !hostileFactionInProvince(p.i)
  );

  return /* html */ `
    <button type="button" class="livingInspectorTitle" data-open="states" data-id="${stateId}" title="${t("States editor")}">${escapeHtml(state.fullName ?? state.name ?? t("State"))}</button>
    ${renderRuler(ruler, age)}
    ${renderFiscal(stateId)}
    ${renderProjects(stateId)}
    ${renderUpstreamState(stateId)}
    ${renderAgenda(sSim, living)}
    ${renderStateNav(stateId)}
    ${renderSuppressionTargets(stateId, sSim)}
    <div class="livingSection">
      <div class="livingSectionTitle">${t("Issues & Crises")}</div>
      ${
        [
          renderStateInstability(stateId),
          renderProvincesFactions(stateId),
          renderProvincesTroubles(stateId),
          renderClaims(sSim),
          renderGrudges(sSim)
        ]
          .filter(Boolean)
          .join("") || `<div class="livingMuted">${t("None")}</div>`
      }
    </div>
    <div class="livingGodTitle">${t("Sandbox God Mode")}</div>
    <div class="livingButtons">
      <button type="button" data-god="spark" data-state="${stateId}">${t("Spark Rebellion")}</button>
      <button type="button" data-god="smite" data-state="${stateId}">${t("Smite Ruler")}</button>
      <button type="button" data-god="war" data-state="${stateId}">${t("Force War")}</button>
      ${hasFactions ? `<button type="button" data-god="assault-state-faction" data-state="${stateId}">${t("Assault Faction")}</button>` : ""}
      ${hasFactions ? `<button type="button" data-god="delve-state-faction" data-state="${stateId}">${t("Send Adventurers")}</button>` : ""}
      ${hasAscendableFaction ? `<button type="button" data-god="ascend-state-faction" data-state="${stateId}">${t("Ascend Faction")}</button>` : ""}
      ${hasFactions ? `<button type="button" data-god="smite-state-faction" data-state="${stateId}">${t("Smite Faction")}</button>` : ""}
      ${canSpawnStateFaction ? `<button type="button" data-god="spawn-state-faction" data-state="${stateId}">${t("Spawn Faction")}</button>` : ""}
    </div>`;
}

function renderSchemesCard(): string {
  const schemes = [...Schemes.ensureSchemes()].sort((a, b) => {
    const rank = (scheme: Scheme) => (scheme.status === "active" ? 0 : scheme.status === "collapsed" ? 1 : 2);
    return rank(a) - rank(b) || a.i - b.i;
  });
  if (!schemes.length) {
    return `<div class="livingInspectorTitle">${t("Villain Schemes")}</div><div class="livingPlaceholder">${t("No mastermind has risen yet.")}</div>`;
  }

  const active = schemes.filter(scheme => scheme.status === "active").length;
  return `<div class="livingInspectorTitle">${t("Villain Schemes")}</div>
    <div class="livingMuted">${active} ${t("active")} · ${schemes.length - active} ${t("closed")} · ${t("god view")}</div>
    ${schemes.map(renderSchemeCard).join("")}`;
}

function renderRuler(ruler: HistoricalFigure | undefined, _age?: number): string {
  if (!ruler)
    return `<div class="livingSection"><div class="livingSectionTitle">${t("Ruler")}</div><span class="livingMuted">${t("No ruler")}</span></div>`;

  const culture = pack.cultures?.[ruler.culture]?.name;
  const alignment = ruler.alignment
    ? `<span class="livingBadge" style="background:${ALIGNMENT_COLORS[ruler.alignment]}">${ruler.alignment}</span>`
    : "";
  const virtues = (ruler.virtues ?? []).map(escapeHtml).join(", ");
  const vices = (ruler.vices ?? []).map(escapeHtml).join(", ");
  const traits = [virtues, vices].filter(Boolean).join(" · ");

  return /* html */ `
    <div class="livingSection">
      <div class="livingSectionTitle">${t("Ruler")}: <span>${escapeHtml(ruler.name)}</span> (${escapeHtml(culture)}) ${alignment}</div>
      ${traits ? `<div class="livingTraits">${traits}</div>` : ""}
    </div>`;
}

const percent = (value: number | null | undefined): string => (value == null ? "—" : `${Math.round(value * 100)}%`);

const FISCAL_LINES: readonly [FiscalLock, string, string][] = [
  ["pollTax", "👥", "Poll tax"],
  ["salesTax", "🧾", "Sales tax"],
  ["corruption", "🤝", "Corruption"],
  ["court", "👑", "Court"],
  ["administration", "🖋️", "Administration"],
  ["infrastructure", "🏗️", "Infrastructure"],
  ["military", "⚔️", "Military"]
];

/** Two fixed rows: taxes and corruption above, the spending lines below */
const FISCAL_ROWS = [FISCAL_LINES.slice(0, 3), FISCAL_LINES.slice(3)];

/** The ruler's fiscal target against the real budget, with pin buttons. */
function renderFiscal(stateId: number): string {
  const policy = Living.fiscalPolicy?.(stateId);
  if (!policy) return "";

  const chip = ([line, icon, label]: readonly [FiscalLock, string, string]) => {
    const locked = policy.locks.includes(line);
    const current = policy.current[line];
    const target = policy.target[line];
    const isTax = line === "salesTax" || line === "pollTax";
    const format = (value: number) => (isTax ? `${Math.round(value * 1000) / 10}%` : `${Math.round(value)}%`);
    const title = `${label}: ${Math.round(current)} → ${Math.round(target)} (${t("drift")} ${policy.stride}/${t("spring")}). ${t("Click to pin or unpin")}.`;
    return `<button type="button" class="livingCivChip" data-god="fiscal-lock" data-state="${stateId}" data-line="${line}" title="${escapeHtml(title)}"${locked ? ' style="outline:1px solid #c4a000;"' : ""}>${icon} ${format(current)}→${format(target)}${locked ? " 🔒" : ""}</button>`;
  };
  const rows = FISCAL_ROWS.map(row => `<div class="livingChipRow">${row.map(chip).join("")}</div>`).join("");

  return `<div class="livingSection">
    <div class="livingSectionTitle">${t("Fiscal policy")} <span class="livingMuted">· ${t("ruler's target, drifting")} ${policy.stride}/${t("spring")}</span></div>
    <div class="livingChipRows">${rows}</div>
  </div>`;
}

/** The works under construction and the daily lines they pay. */
function renderProjects(stateId: number): string {
  const living = Living.getState();
  const sSim = living.states[stateId];
  if (!sSim) return "";
  const active = sSim.project;
  const built = (living.projects ?? []).filter(project => project.stateId === stateId);
  if (!active && built.length === 0) return "";

  const targetName = (scale: string, targetId: number) => {
    if (scale === "state") return pack.states[stateId]?.name ?? "";
    if (scale === "province") return pack.provinces?.[targetId]?.name ?? `Province ${targetId}`;
    return pack.burgs?.[targetId]?.name ?? `Burg ${targetId}`;
  };

  const activeDef = active ? PROJECT_BY_ID[active.id] : undefined;
  const activeName = activeDef ? projectName(activeDef) : (active?.id.replace(/_/g, " ") ?? "");
  const activeRow = active
    ? `<div class="livingMuted">🏗️ ${escapeHtml(activeName)} · ${escapeHtml(
        targetName(active.scale, active.targetId)
      )} · ${active.turnsLeft} ${t("seasons left")}</div>`
    : "";
  const rows = built
    .slice(-8)
    .map(project => {
      const line = project.line ? ` +${project.line.value}/day` : "";
      return `<span class="livingCivChip" title="${escapeHtml(project.name)}${escapeHtml(line)}">🏛️ ${escapeHtml(
        project.name
      )}${line}</span>`;
    })
    .join("");

  return `<div class="livingSection">
    <div class="livingSectionTitle">${t("Public works")}${built.length ? ` <span class="livingMuted">· ${built.length}</span>` : ""}</div>
    ${activeRow}
    <div class="livingPoolVitals">${rows}</div>
  </div>`;
}

/** The era a development level falls in, as the upstream schema names it */
function eraOf(level: number): string {
  return options.map.eras?.length ? Development.getEra(level) : "";
}

/** The upstream economy behind the state, its court's books and its forces' upkeep. */
function renderUpstreamState(stateId: number): string {
  const readable = canReadUpstreamEconomy();
  const prosperity = readable ? Accounts.ofState(stateId)?.prosperity : undefined;
  const stability = readable ? Stability.get(stateId)?.stability : undefined;
  const development =
    pack.cells.h && pack.cells.development ? Development.getAverages(pack.cells.state)[stateId] : undefined;
  const upkeep = Military.getUpkeep(stateId);
  const battle = Military.getLivingBattleUpkeep(stateId);
  const state = pack.states[stateId];
  const rulerId = pack.history?.living?.states?.[stateId]?.rulerId;
  const ruler =
    rulerId === undefined
      ? undefined
      : pack.history?.figures?.find(figure => figure.i === rulerId && !figure.removed && figure.death === undefined);
  const stash = state ? stateStashSummary(state, ruler, pack.cultures?.[state.culture ?? 0]?.values ?? []) : null;
  const stashChip =
    stash?.hasStash && stash.value > 0
      ? `<span class="livingCivChip" title="${escapeHtml(
          t("Stash: {{nature}}, about {{months}} months of surplus. Not spending money", {
            nature: t(stash.nature),
            months: stash.months.toFixed(1)
          })
        )}">${formatPrice(stash.value)} ${t("stash")}${stash.months > 0 ? ` · ${Math.round(stash.months)} mo` : ""}</span>`
      : "";
  if (prosperity == null && stability == null && development == null && upkeep === 1 && !stashChip) return "";
  const era = development == null ? "" : eraOf(development);

  const treasury = `<button type="button" class="livingCivChip" data-open="budget" data-id="${stateId}" title="${t("Open the state budget")}">${getMoneySymbol("🪙")} ${Math.round(Number(pack.states[stateId]?.economy?.treasury ?? 0))} ${t("treasury")}</button>`;
  const developmentChip =
    development == null
      ? ""
      : `<span class="livingCivChip" title="${t("Mean development and era")}">🧪 ${Math.round(development)}${era ? ` · ${escapeHtml(era)}` : ""}</span>`;

  const rows = [
    [
      treasury,
      stashChip,
      prosperity == null
        ? ""
        : `<button type="button" class="livingCivChip" data-open="economy" data-id="${stateId}" title="${t("Open the state's economy")}">🏙️ ${percent(prosperity)} ${t("prosperity")}</button>`,
      stability == null
        ? ""
        : `<button type="button" class="livingCivChip" data-open="stability" data-id="${stateId}" title="${t("Open the stability overview")}">⚖️ ${percent(stability)} ${t("stability")}</button>`
    ],
    [
      `<span class="livingCivChip" title="${t("Military upkeep share and its battle multiplier")}">⚔️ ${percent(upkeep)} ${t("upkeep")} · ×${battle.toFixed(2)}</span>`,
      developmentChip
    ]
  ]
    .map(row => `<div class="livingChipRow">${row.filter(Boolean).join("")}</div>`)
    .join("");

  return `<div class="livingSection">
    <div class="livingSectionTitle">${t("Upstream economy")}</div>
    <div class="livingChipRows">${rows}</div>
  </div>`;
}

/** A burg's trade this run: what it sold less what it bought */
function burgTradeBalance(burgId: number): number {
  let balance = 0;
  for (const deal of pack.deals ?? []) {
    if (deal[0] !== burgId) continue;
    const value = Deals.getGoodsValue(deal);
    balance += deal[3] === DEAL_KINDS.sale ? value : -value;
  }
  return balance;
}

/** A city's upstream prosperity and trade balance. */
function renderUpstreamBurg(burgId: number): string {
  if (!canReadUpstreamEconomy()) return "";
  const prosperity = Prosperity.getBurg(burgId)?.prosperity;
  const balance = burgTradeBalance(burgId);
  if (prosperity == null && !balance) return "";

  const trade = balance
    ? `<span class="livingCivChip" title="${t("What the burg sold less what it bought in the last run")}">${balance > 0 ? "▲" : "▼"} ${Math.abs(Math.round(balance))} ${t("trade")}</span>`
    : "";
  return `<div class="livingSection">
    <div class="livingSectionTitle">${t("Upstream economy")}</div>
    <div class="livingPoolVitals">
      <button type="button" class="livingCivChip" data-open="burg-economy" data-id="${burgId}" title="${t("Open the burg's economy")}">🏙️ ${percent(prosperity)} ${t("prosperity")}</button>
      ${trade}
    </div>
  </div>`;
}

/** A cell's development, prosperity, improvement, deposit and rural output. */
function renderCellCard(cellId: number): string {
  const living = Living.getState();
  const stateId = pack.cells.state?.[cellId] ?? 0;
  const provinceId = pack.cells.province?.[cellId] ?? 0;
  const burgId = pack.cells.burg?.[cellId] ?? 0;
  const biome = pack.biomes?.[pack.cells.biome?.[cellId] ?? 0]?.name;
  const level = pack.cells.h && pack.cells.development ? Development.ofCell(cellId) : undefined;
  const prosperity = pack.cells.prosperity?.[cellId];
  const depositId = Number(pack.cells.good?.[cellId] ?? 0);
  const deposit = depositId ? options.map.goods?.find(good => good.i === depositId)?.name : undefined;
  const cellSim = living.cells?.[cellId];
  const improvement = cellSim?.improvement
    ? (CIV_IMPROVEMENT_BY_ID[cellSim.improvement]?.name ?? cellSim.improvement)
    : undefined;

  let output = "";
  if (canReadUpstreamEconomy() && pack.cells.development) {
    try {
      const produced = Output.ofCell(cellId);
      output = Object.entries(produced)
        .sort((a, b) => Number(b[1]) - Number(a[1]))
        .slice(0, 4)
        .map(([goodId, units]) => {
          const good = options.map.goods?.find(entry => entry.i === Number(goodId));
          return `${escapeHtml(good?.name ?? goodId)} ${Math.round(Number(units) * 10) / 10}`;
        })
        .join(" · ");
    } catch {
      output = ""; // a stripped pack cannot price rural produce
    }
  }

  const state = stateId ? pack.states?.[stateId] : undefined;
  const province = provinceId ? pack.provinces?.[provinceId] : undefined;
  const burg = burgId ? pack.burgs?.[burgId] : undefined;

  return /* html */ `
    <div class="livingInspectorTitle">${t("Cell")} ${cellId}</div>
    <div class="livingMuted">${escapeHtml(biome ?? t("Unclaimed land"))}${state?.i ? ` · ${escapeHtml(state.name ?? "")}` : ` · ${t("wildlands")}`}</div>
    <div class="livingSection">
      <div class="livingMuted">
        ${level == null ? t("No development") : `${Math.round(level)} ${t("development")}${eraOf(level) ? ` · ${escapeHtml(eraOf(level))}` : ""}`}
        ${prosperity == null ? "" : ` · ${prosperity}% ${t("prosperity")}`}
      </div>
      <div class="livingMuted">
        ${deposit ? `${t("Deposit")}: ${escapeHtml(deposit)}` : t("No deposit")}${improvement ? ` · ${escapeHtml(improvement)}` : ""}${cellSim?.pillaged ? ` · ${t("pillaged")}` : ""}
      </div>
      ${output ? `<div class="livingMuted">${t("Output")}: ${output}</div>` : ""}
    </div>
    <div class="livingSection">
      <div class="livingSectionTitle">${t("Held by")}</div>
      <div class="livingCapacityRow" title="${t("Click to zoom to the cell")}">
        <span>${escapeHtml(state?.name ?? t("Wildlands"))}${province?.i ? ` · ${escapeHtml(province.name ?? t("Province"))}` : ""}${burg?.i ? ` · ${escapeHtml(burg.name ?? t("Burg"))}` : ""}</span>
        <button type="button" class="livingLinkBtn" data-zoom-cell="${cellId}">${t("Zoom")}</button>
      </div>
    </div>`;
}

const INSTABILITY_TOP = 55; // percent, the band where rebellions start

/** Provinces with low enough stability to matter, with their rebellion age */
function renderStateInstability(stateId: number): string {
  const living = Living.getState();
  const owned = (pack.provinces ?? []).filter(p => p?.i && !p.removed && p.state === stateId);

  const rows = owned
    .map(p => {
      const stability = (Stability.getProvince(p.i)?.stability ?? 0) * 100;
      if (stability > INSTABILITY_TOP) return "";
      const stab = Math.round(stability);
      const rebellion = living.provinces?.[p.i]?.rebellion;
      const fire = rebellion ? ` 🔥[${rebellion.seasonsActive}]` : "";
      const rebellionTip = rebellion ? ` · ${t("Rebellion")}: ${rebellion.name}` : "";
      return `<div class="livingCapacityRow" title="${escapeHtml(p.name ?? t("Province"))}: ${t("stability")} ${stab}%${escapeHtml(rebellionTip)}">
        <span>⚠️ ${escapeHtml(p.name ?? t("Province"))}${fire}</span>
        <span class="livingMuted">${stab}%</span>
      </div>`;
    })
    .filter(Boolean)
    .join("");

  return rows ? `<div class="livingSectionTitle">${t("Instability")}</div>${rows}` : "";
}

function renderStateNav(stateId: number): string {
  return `<div class="livingSection"><div class="livingSectionTitle">${t("Manage")}</div>
    <div class="livingButtons" style="margin-top: 0.35em;">
      <button type="button" data-open="provinces" data-id="${stateId}">${t("Provinces")}</button>
      <button type="button" data-open="burgs" data-id="${stateId}">${t("Burgs")}</button>
      <button type="button" data-open="regiments" data-id="${stateId}">${t("Regiments")}</button>
    </div></div>`;
}

function renderAgenda(sSim: StatePolitySim, living?: ReturnType<typeof Living.getState>): string {
  const agenda = sSim.agenda;
  if (!agenda)
    return `<div class="livingSection"><div class="livingSectionTitle">${t("Agenda")}</div><span class="livingMuted">${t("No active agenda")}</span></div>`;

  if (agenda.kind === "suppress_faction") {
    const factionId = agenda.targetFactionId;
    const faction = factionId !== undefined ? pack.factions?.[factionId] : undefined;
    const burg = agenda.targetBurgId !== undefined ? pack.burgs[agenda.targetBurgId] : undefined;
    const node =
      faction && burg
        ? faction.hq?.burgId === burg.i && !faction.hq.pillaged
          ? faction.hq
          : (faction.outposts ?? []).find(outpost => outpost.burgId === burg.i && !outpost.pillaged)
        : faction?.hq && !faction.hq.pillaged && !faction.hq.burgId
          ? faction.hq
          : undefined;
    const influence =
      node !== undefined ? ("tier" in node ? node.influence : (node.influence ?? undefined)) : undefined;
    const tick = living?.tick ?? 0;
    const stalled = agenda.stallUntilTick !== undefined && agenda.stallUntilTick > tick;
    const wilderness = agenda.targetCell !== undefined && !burg;
    const location = burg?.name ?? (wilderness ? t("the wildlands") : t("a burg"));
    return /* html */ `
    <div class="livingSection">
      <div class="livingSectionTitle">${t("Agenda")}</div>
      <div>${t("Suppressing")} ${escapeHtml(faction?.name ?? t("a faction"))} ${t("in")} ${escapeHtml(location)}</div>
      <div class="livingMuted">${t("Influence")} ${influence !== undefined ? `${Math.round(influence)}%` : "—"}${stalled ? ` · ${t("stalled")}` : ""}${wilderness ? ` · ${t("wilderness stronghold")}` : ""}</div>
    </div>`;
  }

  const ratio = agenda.required > 0 ? Math.min(100, Math.round((agenda.progress / agenda.required) * 100)) : 0;
  return /* html */ `
    <div class="livingSection">
      <div class="livingSectionTitle">${t("Agenda")}</div>
      <div>${escapeHtml(agenda.label)} <span class="livingMuted">${agenda.progress} / ${agenda.required}</span></div>
      <div class="livingBar"><i style="width:${ratio}%"></i></div>
    </div>`;
}

function renderSuppressionTargets(stateId: number, sSim: StatePolitySim): string {
  const targets = Living.eligibleFactionSuppressionTargets?.(stateId) ?? [];
  const suppressing = sSim.agenda?.kind === "suppress_faction";
  if (targets.length === 0 && !suppressing) return "";
  const rows = targets
    .map(target => {
      const influence = "tier" in target.node ? target.node.influence : (target.node.influence ?? undefined);
      const location = target.burg?.name ?? t("the wildlands");
      const wildernessTag = target.wilderness ? ` · ${t("wilderness (military only)")}` : "";
      return `<li>
        <span class="livingMuted">${escapeHtml(target.faction.name)} · ${escapeHtml(location)}${escapeHtml(wildernessTag)} · ${t("Influence")} ${influence !== undefined ? `${Math.round(influence)}%` : "—"}</span>
        ${suppressing && sSim.agenda?.targetFactionId === target.faction.i ? `<span class="livingMuted"> (${t("suppressing")})</span>` : `<button type="button" data-guild="suppress-faction" data-state="${stateId}" data-faction="${target.faction.i}">${t("Suppress faction")}</button>`}
      </li>`;
    })
    .join("");
  return `<div class="livingSection">
    <div class="livingSectionTitle">${t("Suppression")}</div>
    ${rows ? `<ul>${rows}</ul>` : `<span class="livingMuted">${t("No eligible local factions")}</span>`}
  </div>`;
}

function renderClaims(sSim: StatePolitySim): string {
  const claims = sSim.claims
    .map(claim => {
      const burg = pack.burgs[claim.burgId];
      if (!burg?.i || burg.removed) return "";
      const holder = pack.states[claim.heldByStateId];
      const name = burg.name ?? t("Burg");
      const holderName = holder?.name ?? t("no one");
      const text = `${name} - ${t("held by")} ${holderName} ${t("since")} ${claim.lostYear}`;
      return `<li><button type="button" class="livingLinkBtn" data-zoom-burg="${burg.i}" title="${t("Zoom to")} ${escapeHtml(name)}">${escapeHtml(text)}</button></li>`;
    })
    .filter(Boolean);

  return claims.length > 0
    ? `<div class="livingSectionTitle">${t("Casus belli")}</div><ul>${claims.join("")}</ul>`
    : "";
}

function renderGrudges(sSim: StatePolitySim): string {
  if (sSim.grudges.length === 0) return "";

  const rows = sSim.grudges
    .slice(-4)
    .map(grudge => `<li>${escapeHtml(grudge.summary)} <span class="livingMuted">(${grudge.weight})</span></li>`)
    .join("");
  return `<div class="livingSectionTitle">${t("Grudges")}</div><ul>${rows}</ul>`;
}

function renderProvinceCard(provinceId: number): string {
  const living = Living.getState();
  const province = pack.provinces?.[provinceId];
  const pSim = living.provinces?.[provinceId];
  if (!province?.i || province.removed || !pSim)
    return `<div class="livingPlaceholder">${t("This province is gone.")}</div>`;

  const stateId = province.state ?? 0;
  const state = stateId ? pack.states[stateId] : undefined;
  const trouble = pSim.trouble;
  const tDef = trouble ? getTroubleDef(trouble.id) : undefined;
  const threat = hostileFactionInProvince(provinceId);
  const threatCapable = Boolean(threat?.sovereignAmbition);
  const cell = trouble?.cell ?? threat?.hq.cell ?? province.center ?? 0;

  const stabPct = Math.round((Stability.getProvince(provinceId)?.stability ?? 0) * 100);
  const rebellion = pSim.rebellion;
  const seasons = (count: number) => (count === 1 ? t("season") : t("seasons"));
  return /* html */ `
    <button type="button" class="livingInspectorTitle" data-open="province" data-id="${provinceId}">${t("Provinces Editor")}</button>
    <div class="livingMuted">${escapeHtml(state?.name ?? t("Unclaimed"))} · ${t("stability")} ${stabPct}%</div>
    ${
      rebellion
        ? `<div style="margin-top:0.3em;color:#a33d3d;"><strong>${t("Rebellion")}:</strong> 🔥 ${escapeHtml(rebellion.name)} (${rebellion.seasonsActive} ${seasons(rebellion.seasonsActive)})</div>`
        : ""
    }
    ${
      trouble && tDef
        ? `<div style="margin-top:0.3em;color:${trouble.severity === "drain" ? "#a33d3d" : "#666"};"><strong>${t("Trouble")}:</strong> ${escapeHtml(trouble.name || tDef.name)} (${trouble.severity === "drain" ? t("Drain") : t("Flavor")})</div>
           <div class="livingMuted">${escapeHtml(tDef.description)}</div>`
        : `<div class="livingMuted" style="margin-top:0.2em;">${t("No active trouble")}</div>`
    }
    ${
      threat
        ? `<div style="margin-top:0.3em;color:#8b0000;"><strong>${t("Faction")}:</strong> ${escapeHtml(threat.name)} (${escapeHtml(threat.allegiance)}) ${threatCapable ? `<span class="livingBadge" style="background:#5e3c6e">${escapeHtml(threat.stateForm ?? t("State-Capable"))}</span>` : ""}</div>
           <div class="livingMuted">${t("Raid")}: ${threat.raidThreshold ?? 6}+, ${(threat.military ?? []).reduce((sum, r) => sum + (r.a ?? 0), 0)} ${t("fighters")}${threat.hq.fortified ? `, ${t("fortified")}` : ""}${threat.raidPending ? `, ${t("raid imminent")}` : ""}</div>`
        : `<div class="livingMuted" style="margin-top:0.2em;">${t("No dangerous faction")}</div>`
    }
    <div class="livingGodTitle">${t("Sandbox God Mode")}</div>
    <div class="livingButtons">
      ${
        trouble
          ? `<button type="button" data-god="quell-trouble" data-province="${provinceId}">${t("Quell Trouble")}</button>`
          : `<button type="button" data-god="spawn-trouble" data-province="${provinceId}">${t("Spawn Trouble")}</button>`
      }
      ${
        threat
          ? `${stateId ? `<button type="button" data-god="assault-faction" data-state="${stateId}" data-province="${provinceId}">${t("Assault Faction")}</button>` : ""}
             ${stateId ? `<button type="button" data-god="delve-faction" data-state="${stateId}" data-province="${provinceId}">${t("Send Adventurers")}</button>` : ""}
             ${threatCapable ? `<button type="button" data-god="ascend-faction" data-province="${provinceId}">${t("Ascend Faction")}</button>` : ""}
             <button type="button" data-god="smite-faction" data-province="${provinceId}">${t("Smite Faction")}</button>`
          : `<button type="button" data-god="spawn-faction" data-province="${provinceId}">${t("Spawn Faction")}</button>`
      }
    </div>
    <button type="button" data-zoom-cell="${cell}" class="livingLinkBtn">${t("Zoom")}</button>`;
}

function renderProvincesTroubles(stateId: number): string {
  const living = Living.getState();
  const state = pack.states[stateId];
  const lines = (state?.economy?.simAdjustments ?? []).filter(line => line.name.startsWith(`${t("Trouble")}: `));
  const owned = (pack.provinces ?? []).filter(p => p?.i && !p.removed && p.state === stateId);
  const troubled = owned
    .map(p => ({ province: p, pSim: living.provinces?.[p.i] }))
    .filter((entry): entry is { province: (typeof pack.provinces)[number]; pSim: ProvinceSimState } =>
      Boolean(entry.pSim?.trouble)
    );

  if (troubled.length === 0) return "";

  const rows = troubled
    .map(({ province, pSim }) => {
      const trouble = pSim.trouble!;
      const def = getTroubleDef(trouble.id);
      const name = trouble.name || def.name;
      const cell = trouble.cell || province.center || (province.burg ? pack.burgs[province.burg]?.cell : 0);
      const drain = lines.find(line => line.name.includes(province.name ?? ""))?.value;
      const text = `${province.name ?? t("Province")}, ${name} (${trouble.severity === "drain" ? t("Drain") : t("Flavor")})${drain ? ` · ${drain}/day` : ""}`;
      return `<li><button type="button" class="livingLinkBtn" data-zoom-cell="${cell}" title="${t("Zoom to")} ${escapeHtml(name)}">${escapeHtml(text)}</button></li>`;
    })
    .join("");
  return `<div class="livingSectionTitle">${t("Troubles")}</div><ul>${rows}</ul>`;
}

function renderProvincesFactions(stateId: number): string {
  const owned = (pack.provinces ?? []).filter(p => p?.i && !p.removed && p.state === stateId);
  const threatened = owned
    .map(p => ({ province: p, threat: hostileFactionInProvince(p.i) }))
    .filter((entry): entry is { province: (typeof pack.provinces)[number]; threat: NonNullable<typeof entry.threat> } =>
      Boolean(entry.threat)
    );

  if (threatened.length === 0) return "";

  const rows = threatened
    .map(({ province, threat }) => {
      const name = threat.name;
      const cell = threat.hq.cell || province.center || (province.burg ? pack.burgs[province.burg]?.cell : 0);
      const men = (threat.military ?? []).reduce((s, r) => s + (r.a ?? 0), 0);
      const text = `${province.name ?? t("Province")}, ${name} [${threat.allegiance}]`;
      const burgAttr = threat.hq.burgId ? ` data-zoom-burg="${threat.hq.burgId}"` : "";
      const badge = threat.sovereignAmbition
        ? ` <span class="livingBadge" style="background:#5e3c6e">${escapeHtml(threat.stateForm ?? t("State-Capable"))}</span>`
        : "";
      return `<li><button type="button" class="livingLinkBtn" data-zoom-cell="${cell}"${burgAttr} title="${t("Zoom to")} ${escapeHtml(name)}">${escapeHtml(text)}</button>${badge} <span class="livingMuted">${men} ${t("fighters")}</span></li>`;
    })
    .join("");
  return `<div class="livingSectionTitle">${t("Dangerous factions")}</div><ul>${rows}</ul>`;
}

function renderBurgCard(burgId: number): string {
  const living = Living.getState();
  const burg = pack.burgs[burgId];
  const bSim = living.burgs[burgId];
  if (!burg?.i || burg.removed || !bSim) return `<div class="livingPlaceholder">${t("This burg is gone.")}</div>`;

  const stateId = burg.state ?? 0;
  const state = stateId ? pack.states[stateId] : undefined;
  const owner = state && !state.removed ? state.name : t("Free Burg");
  const building = bSim.construction ? currentBuildingName(bSim.construction.buildingId) : t("No construction");

  const provId = pack.cells.province?.[burg.cell] ?? 0;
  const province = provId ? pack.provinces?.[provId] : undefined;
  const pSim = provId ? living.provinces?.[provId] : undefined;
  const trouble = pSim?.trouble;
  const tDef = trouble ? getTroubleDef(trouble.id) : undefined;
  const threat = provId ? hostileFactionInProvince(provId) : null;
  const threatCapable = Boolean(threat?.sovereignAmbition);

  const provStab = provId ? Math.round((Stability.getProvince(provId)?.stability ?? 0) * 100) : 0;
  const rebellion = pSim?.rebellion;
  const seasons = (count: number) => (count === 1 ? t("season") : t("seasons"));
  return /* html */ `
    <div class="livingInspectorTitle">${escapeHtml(burg.name ?? t("Burg"))}</div>
    <div class="livingMuted">${escapeHtml(owner ?? "")} · ${t("tier")} ${bSim.baseTier} · pop ${burg.population ?? 0}</div>
    ${renderUpstreamBurg(burgId)}
    <div class="livingSection">
      <div class="livingSectionTitle">${t("Asset")}</div>
      <div>${escapeHtml(building)}</div>
      ${bSim.construction ? `<div class="livingMuted">${bSim.construction.turnsLeft} ${t("turns left")}</div>` : ""}
      <div class="livingMuted">${bSim.buildings.length} ${t("standing structures")}</div>
    </div>
    ${
      province && pSim
        ? `<div class="livingSection">
            <div class="livingSectionTitle">${t("Province")}: ${escapeHtml(province.name ?? t("Province"))}</div>
            <div class="livingMuted">${t("Stability")} ${provStab}%</div>
            ${
              rebellion
                ? `<div style="margin-top:0.3em;color:#a33d3d;"><strong>${t("Rebellion")}:</strong> 🔥 ${escapeHtml(rebellion.name)} (${rebellion.seasonsActive} ${seasons(rebellion.seasonsActive)})</div>`
                : ""
            }
            ${
              trouble && tDef
                ? `<div style="margin-top:0.3em;color:${trouble.severity === "drain" ? "#a33d3d" : "#666"};"><strong>${t("Trouble")}:</strong> ${escapeHtml(trouble.name || tDef.name)} (${trouble.severity === "drain" ? t("Drain") : t("Flavor")})</div>
                   <div class="livingMuted">${escapeHtml(tDef.description)}</div>`
                : `<div class="livingMuted" style="margin-top:0.2em;">${t("No active trouble")}</div>`
            }
            ${
              threat
                ? `<div style="margin-top:0.3em;color:#8b0000;"><strong>${t("Faction")}:</strong> ${escapeHtml(threat.name)} (${escapeHtml(threat.allegiance)}) ${threatCapable ? `<span class="livingBadge" style="background:#5e3c6e">${escapeHtml(threat.stateForm ?? t("State-Capable"))}</span>` : ""}</div>
                   <div class="livingMuted">${t("Raid")}: ${threat.raidThreshold ?? 6}+, ${(threat.military ?? []).reduce((sum, r) => sum + (r.a ?? 0), 0)} ${t("fighters")}${threat.hq.fortified ? `, ${t("fortified")}` : ""}${threat.raidPending ? `, ${t("raid imminent")}` : ""}</div>`
                : `<div class="livingMuted" style="margin-top:0.2em;">${t("No dangerous faction")}</div>`
            }
          </div>`
        : ""
    }
    <div class="livingButtons">
      <button type="button" data-open="burg" data-id="${burgId}">${t("Burg Editor")}</button>
      ${stateId ? `<button type="button" data-open="regiments" data-id="${stateId}">${t("Regiments")}</button>` : ""}
    </div>
    <div class="livingGodTitle">${t("Sandbox God Mode")}</div>
    <div class="livingButtons">
      ${stateId ? `<button type="button" data-god="spark" data-state="${stateId}" data-burg="${burgId}">${t("Spark Rebellion")}</button>` : ""}
      <button type="button" data-god="pacify" data-burg="${burgId}">${t("Pacify Unrest")}</button>
      <button type="button" data-god="complete" data-burg="${burgId}">${t("Complete Asset")}</button>
      ${
        provId && trouble
          ? `<button type="button" data-god="quell-trouble" data-province="${provId}">${t("Quell Trouble")}</button>`
          : provId
            ? `<button type="button" data-god="spawn-trouble" data-province="${provId}">${t("Spawn Trouble")}</button>`
            : ""
      }
      ${
        provId && threat
          ? `${stateId ? `<button type="button" data-god="assault-faction" data-state="${stateId}" data-province="${provId}">${t("Assault Faction")}</button>` : ""}
             ${stateId ? `<button type="button" data-god="delve-faction" data-state="${stateId}" data-province="${provId}">${t("Send Adventurers")}</button>` : ""}
             ${threatCapable ? `<button type="button" data-god="ascend-faction" data-province="${provId}" data-burg="${burgId}">${t("Ascend Faction")}</button>` : ""}
             <button type="button" data-god="smite-faction" data-province="${provId}">${t("Smite Faction")}</button>`
          : provId
            ? `<button type="button" data-god="spawn-faction" data-province="${provId}">${t("Spawn Faction")}</button>`
            : ""
      }
    </div>`;
}

function currentBuildingName(buildingId: string): string {
  return currentContent().content.buildings.find(building => building.id === buildingId)?.name ?? buildingId;
}

function zoomToLocation(cell?: number, burgId?: number): void {
  if (burgId && pack.burgs[burgId]) {
    const burg = pack.burgs[burgId];
    if (Number.isFinite(burg.x) && Number.isFinite(burg.y)) {
      zoomTo(burg.x, burg.y, 8, 1000);
      return;
    }
    if (burg.cell !== undefined) {
      const point = getCellPoint(burg.cell);
      if (point) {
        zoomTo(point[0], point[1], 8, 1000);
        return;
      }
    }
  }
  if (cell !== undefined && Number.isFinite(cell)) {
    const point = getCellPoint(cell);
    if (point) {
      zoomTo(point[0], point[1], 8, 1000);
      return;
    }
  }
}

function zoomToState(stateId: number): void {
  const state = pack.states[stateId];
  if (!state || state.removed) return;
  if (state.pole) {
    zoomTo(state.pole[0], state.pole[1], 4, 1500);
    return;
  }
  if (state.capital && pack.burgs[state.capital]) {
    const burg = pack.burgs[state.capital];
    if (Number.isFinite(burg.x) && Number.isFinite(burg.y)) {
      zoomTo(burg.x, burg.y, 6, 1500);
      return;
    }
    if (burg.cell !== undefined) {
      const pt = getCellPoint(burg.cell);
      if (pt) {
        zoomTo(pt[0], pt[1], 6, 1500);
        return;
      }
    }
  }
  if (state.center !== undefined) {
    const pt = getCellPoint(state.center);
    if (pt) {
      zoomTo(pt[0], pt[1], 4, 1500);
      return;
    }
    const p = pack.cells.p?.[state.center];
    if (p) zoomTo(p[0], p[1], 4, 1500);
  }
}

function bindInspectorButtons(host: HTMLElement): void {
  for (const tab of host.querySelectorAll<HTMLElement>(
    "[data-inspector='tab-entity'], [data-inspector='tab-schemes']"
  )) {
    tab.addEventListener("click", toggleSchemes);
  }
  host.querySelector<HTMLElement>("[data-inspector='clear']")?.addEventListener("click", () => {
    selected = null;
    showSchemes = false;
    renderInspector();
  });

  for (const button of host.querySelectorAll<HTMLElement>("[data-zoom-cell], [data-zoom-burg]")) {
    button.addEventListener("click", () => {
      const cell = Number(button.dataset.zoomCell ?? Number.NaN);
      const burgId = Number(button.dataset.zoomBurg ?? 0);
      zoomToLocation(Number.isFinite(cell) ? cell : undefined, burgId || undefined);
    });
  }

  for (const row of host.querySelectorAll<HTMLElement>(".livingCapacityRow, .livingMeterRow")) {
    row.addEventListener("click", () => {
      const text = row.getAttribute("title");
      if (text) setStatus(text);
    });
  }

  for (const button of host.querySelectorAll<HTMLElement>("[data-open]")) {
    button.addEventListener("click", () => {
      const id = Number(button.dataset.id ?? 0);
      switch (button.dataset.open) {
        case "states":
        case "state": {
          const state = pack.states[id];
          if (state && !state.removed) {
            dialogState.set("statesEditor", "filters", { search: state.name });
          }
          void Controllers.StatesEditor.open();
          break;
        }
        case "provinces": {
          dialogState.set("provincesEditor", "filters", { stateId: id, search: "" });
          void Controllers.ProvincesEditor.open();
          break;
        }
        case "economy":
          void Controllers.EconomyOverview.open("state", id);
          break;
        case "burg-economy":
          void Controllers.BurgEconomyOverview.open(id);
          break;
        case "stability":
          void Controllers.StabilityOverview.open(id);
          break;
        case "budget":
          void Controllers.StateBudgetEditor.open(id);
          break;
        case "burgs":
          void Controllers.BurgsOverview.open({ stateId: id });
          break;
        case "burg":
          void Controllers.BurgEditor.open(id);
          break;
        case "province":
          void Controllers.ProvincesEditor.open();
          break;
        case "regiments":
          void Controllers.RegimentsOverview.open(id);
          break;
        case "figure":
          void Controllers.CharactersEditor.openDetails(id);
          break;
      }
    });
  }

  for (const button of host.querySelectorAll<HTMLElement>("[data-god]")) {
    button.addEventListener("click", () => runIntervention(button));
  }

  for (const button of host.querySelectorAll<HTMLElement>("[data-guild]")) {
    button.addEventListener("click", () => runHeroCommand(button));
  }
}

/** Hero-sheet commands (paths, doctrine, push) plus the state suppression command. */
function runHeroCommand(button: HTMLElement): void {
  const stateId = Number(button.dataset.state ?? 0);
  const figureId = Number(button.dataset.figure ?? 0);
  let ok = false;
  let message = "";

  switch (button.dataset.guild) {
    case "suppress-faction": {
      const factionId = Number(button.dataset.faction ?? 0);
      ok = Living.startFactionSuppression(stateId, factionId);
      message = ok
        ? t("The state has begun suppressing the faction.")
        : t("No eligible local faction node to suppress.");
      break;
    }
    case "hero-doctrine": {
      const doctrine = button.dataset.doctrine as HeroDoctrine | undefined;
      if (!doctrine) {
        message = t("The doctrine could not be changed.");
        break;
      }
      ok = Living.setHeroDoctrine(figureId, doctrine);
      message = ok
        ? t("Hero doctrine set to {{doctrine}}.", { doctrine: HERO_DOCTRINE_LABELS[doctrine] })
        : t("The doctrine could not be changed.");
      break;
    }
    case "toggle-push": {
      const state = Living.getHeroState?.(figureId);
      ok = Living.setHeroPush(figureId, !state?.push);
      message = ok
        ? t("Push {{state}} for this hero.", { state: !state?.push ? t("enabled") : t("disabled") })
        : t("The push setting could not be changed.");
      break;
    }
    case "choose-path": {
      ok = Living.chooseHeroPath(figureId, button.dataset.path ?? "");
      message = ok ? t("The hero's path is chosen.") : t("That path choice is not available.");
      break;
    }
    default:
      return;
  }

  changed();
  setStatus(message);
}

function runIntervention(button: HTMLElement): void {
  const stateId = Number(button.dataset.state ?? 0);
  const burgId = Number(button.dataset.burg ?? 0);
  const provId = Number(button.dataset.province ?? 0);
  const schemeId = Number(button.dataset.scheme ?? 0);
  let ok = false;
  let message = "";

  switch (button.dataset.god) {
    case "spark":
      ok = Living.sparkRebellion(stateId, burgId || undefined);
      message = ok ? t("A rebellion has been sparked.") : t("No burg could be stirred to revolt.");
      break;
    case "smite":
      ok = Living.smiteRuler(stateId);
      message = ok ? t("The ruler has been struck down.") : t("There is no living ruler to smite.");
      break;
    case "fiscal-lock": {
      const line = button.dataset.line as FiscalLock | undefined;
      if (!line) {
        message = t("The fiscal line could not be pinned.");
        break;
      }
      ok = Living.toggleFiscalLock(stateId, line);
      message = ok
        ? t("The {{line}} line is pinned; the ruler cannot drift it.", { line })
        : t("The {{line}} line drifts with the ruler again.", { line });
      break;
    }
    case "war":
      ok = Living.forceWar(stateId);
      message = ok ? t("War has been declared.") : t("No rival could be found.");
      break;
    case "pacify":
      ok = Living.pacifyBurg(burgId);
      message = ok ? t("The burg has been pacified.") : t("There is no unrest to pacify.");
      break;
    case "complete":
      ok = Living.completeAsset(burgId);
      message = ok ? t("The asset has been completed.") : t("No asset can be completed here.");
      break;
    case "spawn-trouble": {
      const res = Living.spawnTrouble(provId);
      ok = Boolean(res);
      message = res ? `${t("Named provincial instability")}: ${res.name}.` : t("Failed to assign trouble.");
      break;
    }
    case "quell-trouble":
      ok = Living.quellTrouble(provId);
      message = ok ? t("The provincial trouble has been quelled.") : t("No trouble to quell.");
      break;
    case "spawn-faction": {
      const res = Living.spawnDangerousFaction(provId);
      ok = Boolean(res);
      message = ok ? t("A dangerous faction has taken root in the province.") : t("Failed to spawn faction.");
      break;
    }
    case "smite-faction":
      ok = Living.smiteFaction(provId);
      message = ok ? t("The faction was smitten by divine wrath.") : t("No faction to smite.");
      break;
    case "assault-faction":
      ok = Living.assaultFaction(stateId, provId);
      message = ok
        ? t("The military expedition destroyed the faction!")
        : t("The expedition failed to destroy the faction.");
      break;
    case "delve-faction":
      ok = Living.sendAdventurersToFaction(stateId, provId);
      message = ok
        ? t("The adventuring party vanquished the faction!")
        : t("The adventuring party failed to destroy the faction.");
      break;
    case "ascend-faction": {
      const threat = hostileFactionInProvince(provId);
      const newStateId = threat ? Living.ascendFactionToState(threat.i, burgId || undefined) : null;
      ok = newStateId !== null;
      const newState = newStateId ? pack.states[newStateId] : undefined;
      message = ok
        ? `${t("The faction ascended into")} ${newState?.fullName ?? newState?.name ?? t("a sovereign state")}!`
        : t("This faction cannot form a state.");
      break;
    }
    case "ascend-state-faction": {
      const threat =
        Factions.active().find(
          f => (f.allegiance === "hostile" || f.allegiance === "clandestine") && f.sovereignAmbition
        ) ?? null;
      const provIdForState = threat ? provIdOfFaction(threat) : undefined;
      if (threat && provIdForState) {
        const newStateId = Living.ascendFactionToState(threat.i);
        ok = newStateId !== null;
        const newState = newStateId ? pack.states[newStateId] : undefined;
        const prov = pack.provinces?.[provIdForState];
        message = ok
          ? `${threat.name} ${t("in")} ${prov?.name} ${t("ascended into")} ${newState?.fullName ?? newState?.name ?? t("a sovereign state")}!`
          : `${threat.name} ${t("could not form a state.")}`;
      } else {
        ok = false;
        message = t("No ambitious dangerous faction in the state.");
      }
      break;
    }
    case "spawn-state-faction": {
      const prov = (pack.provinces ?? []).find(
        p => p?.i && !p.removed && p.state === stateId && !hostileFactionInProvince(p.i)
      );
      if (prov) {
        const res = Living.spawnDangerousFaction(prov.i);
        ok = Boolean(res);
        message = ok
          ? `${t("A dangerous faction arose in")} ${prov.name}!`
          : `${t("Failed to spawn faction in")} ${prov.name}.`;
      } else {
        ok = false;
        message = t("All provinces already harbor factions.");
      }
      break;
    }
    case "assault-state-faction": {
      const prov = (pack.provinces ?? []).find(
        p => p?.i && !p.removed && p.state === stateId && hostileFactionInProvince(p.i)
      );
      if (prov) {
        ok = Living.assaultFaction(stateId, prov.i);
        message = ok
          ? `${t("The expedition destroyed the faction in")} ${prov.name}!`
          : `${t("The expedition against the faction in")} ${prov.name} ${t("failed.")}`;
      } else {
        ok = false;
        message = t("No dangerous faction in the state.");
      }
      break;
    }
    case "delve-state-faction": {
      const prov = (pack.provinces ?? []).find(
        p => p?.i && !p.removed && p.state === stateId && hostileFactionInProvince(p.i)
      );
      if (prov) {
        ok = Living.sendAdventurersToFaction(stateId, prov.i);
        message = ok
          ? `${t("The adventuring party vanquished the faction in")} ${prov.name}!`
          : `${t("The adventurers in")} ${prov.name} ${t("failed to destroy the faction.")}`;
      } else {
        ok = false;
        message = t("No dangerous faction in the state.");
      }
      break;
    }
    case "smite-state-faction": {
      const prov = (pack.provinces ?? []).find(
        p => p?.i && !p.removed && p.state === stateId && hostileFactionInProvince(p.i)
      );
      if (prov) {
        ok = Living.smiteFaction(prov.i);
        message = ok
          ? `${t("The faction in")} ${prov.name} ${t("was smitten!")}`
          : `${t("Failed to smite faction in")} ${prov.name}.`;
      } else {
        ok = false;
        message = t("No dangerous faction in the state.");
      }
      break;
    }
    case "scheme-force":
      ok = Living.forceSchemeStep(schemeId);
      message = ok ? t("The active step is forced to completion.") : t("The scheme cannot advance.");
      break;
    case "scheme-expose":
      ok = Living.exposeScheme(schemeId);
      message = ok ? t("The scheme stands exposed.") : t("The scheme is already exposed or closed.");
      break;
    case "scheme-abort":
      ok = Living.abortScheme(schemeId);
      message = ok ? t("The scheme is abandoned.") : t("The scheme cannot be abandoned.");
      break;
    case "scheme-reroll":
      ok = Living.rerollScheme(schemeId);
      message = ok
        ? t("The scheme is re-rolled around its mastermind.")
        : t("No valid mastermind remains for a re-roll.");
      break;
    default:
      return;
  }

  changed();
  setStatus(message);
}

export const LivingInspector = {
  mount,
  unmount,
  isOpen,
  select,
  selectMarker,
  toggleSchemes,
  refresh: (): void => {
    validateSelection();
    renderInspector();
  },
  zoomToState,
  zoomToLocation,
  attachMapSelection,
  detachMapSelection,
  bindOverlayClicks
};
