import { isLandable, type SystemModel } from "@/bridge/system/system-model";
import { ALIGNMENTS, type Alignment } from "@/data/culture-traits";
import { CULTURE_TYPES, type CultureType } from "@/data/culture-types";
import { hohmannTransfer, type SystemRoute } from "@/model/system/system-routes";
import type {
  BeltSociety,
  BodySociety,
  SystemCultureRecord,
  SystemPolityKind,
  SystemPolityRecord
} from "@/model/system/system-society";
import { Dialog } from "@/ui/dialog/dialog";
import { escapeHtml } from "@/utils/string-utils";
import type { AstralShellController, ShellState } from "../shell-state";

const POLITY_KINDS: readonly SystemPolityKind[] = ["nation", "house", "charter", "freehold", "syndicate", "possession"];

const CULTURE_COLORS = ["#38bdf8", "#f97316", "#a855f7", "#22c55e", "#eab308", "#ec4899", "#14b8a6"];

function bodyLabelMap(model: SystemModel): Map<string, string> {
  return new Map(model.bodies.map(b => [b.id, b.name]));
}

function bodyOptionsHtml(model: SystemModel, selectedId: string): string {
  return model.bodies
    .map(
      b => `<option value="${escapeHtml(b.id)}"${b.id === selectedId ? " selected" : ""}>${escapeHtml(b.name)}</option>`
    )
    .join("");
}

function openSystemEditorDialog(
  controller: AstralShellController,
  options: {
    id: string;
    title: string;
    width: number;
    render: (state: ShellState) => string;
    bind: (el: HTMLElement, withSuppress: (fn: () => void) => void, rerender: () => void) => void;
  }
): void {
  Dialog.destroy(options.id);
  const el = document.createElement("div");
  el.id = options.id;
  el.className = "dialog stable astral-sys-editor";
  let host = document.getElementById("dialogs");
  if (!host) {
    host = document.createElement("div");
    host.id = "dialogs";
    document.body.append(host);
  }
  host.append(el);

  let suppress = false;
  const withSuppress = (fn: () => void) => {
    suppress = true;
    try {
      fn();
    } finally {
      suppress = false;
    }
  };

  const render = (state: ShellState = controller.getState()) => {
    if (!state.system) {
      el.innerHTML = `<div class="astral-caption">Open a star system to use this editor.</div>`;
      return;
    }
    el.innerHTML = options.render(state);
  };

  render();
  options.bind(el, withSuppress, () => render());

  const unsub = controller.subscribe(state => {
    if (suppress) return;
    if (!state.system) {
      Dialog.close(options.id);
      return;
    }
    render(state);
  });

  Dialog.open(options.id, {
    title: options.title,
    width: options.width,
    resizable: true,
    position: { my: "center", at: "center", of: window },
    onClose: () => {
      unsub();
      Dialog.destroy(options.id);
    }
  });
}

/** Open the System Cultures dialog to add, rename, recolor, or tune cultures in the active system. */
export function openSystemCulturesEditor(controller: AstralShellController): void {
  openSystemEditorDialog(controller, {
    id: "astralSystemCulturesEditor",
    title: "System Cultures",
    width: 560,
    render: state => {
      const model = state.system!;
      const cultures = model.society?.cultures ?? [];
      if (!cultures.length) {
        return `<div class="astral-caption">No cultures generated for this system yet.</div>`;
      }
      const rows = cultures
        .map(c => {
          const canDelete = cultures.length > 1;
          return /* html */ `<div class="astral-sys-editor__item" data-culture-row="${escapeHtml(c.id)}">
            <div class="astral-row">
              <input type="color" class="astral-sys-editor__color" data-culture-field="color" data-id="${escapeHtml(c.id)}" value="${escapeHtml(c.color)}" title="Culture color" />
              <input type="text" class="astral-control" data-culture-field="name" data-id="${escapeHtml(c.id)}" value="${escapeHtml(c.name)}" />
              <button type="button" class="astral-btn" data-culture-remove="${escapeHtml(c.id)}"${canDelete ? "" : " disabled"} title="Remove culture">×</button>
            </div>
            <div class="astral-sys-editor__grid">
              <select class="astral-control" data-culture-field="homeBodyId" data-id="${escapeHtml(c.id)}" title="Home world">
                ${bodyOptionsHtml(model, c.homeBodyId)}
              </select>
              <select class="astral-control" data-culture-field="type" data-id="${escapeHtml(c.id)}" title="Culture type">
                ${CULTURE_TYPES.map(t => `<option value="${t}"${t === c.type ? " selected" : ""}>${t}</option>`).join("")}
              </select>
              <select class="astral-control" data-culture-field="alignment" data-id="${escapeHtml(c.id)}" title="Alignment">
                ${ALIGNMENTS.map(a => `<option value="${a}"${a === c.alignment ? " selected" : ""}>${a}</option>`).join("")}
              </select>
              <input type="number" class="astral-number" min="0" max="100" step="1" data-culture-field="development" data-id="${escapeHtml(c.id)}" value="${Math.round(c.development)}" title="Development (0-100)" />
            </div>
          </div>`;
        })
        .join("");
      return /* html */ `
        <div class="astral-sys-editor__list">${rows}</div>
        <div class="astral-row">
          <button type="button" class="astral-btn astral-btn--primary" data-action="culture-add">+ Add Culture</button>
          <button type="button" class="astral-btn" data-action="society-reset">Reset Society</button>
        </div>
      `;
    },
    bind: (el, withSuppress) => {
      const updateCulture = (id: string, patch: Partial<SystemCultureRecord>, keepFocus: boolean) => {
        const cultures = controller.getState().system?.society?.cultures;
        if (!cultures) return;
        const next = cultures.map(c => (c.id === id ? { ...c, ...patch } : c));
        if (keepFocus) withSuppress(() => controller.setSystemCultures(next));
        else controller.setSystemCultures(next);
      };

      el.addEventListener("input", event => {
        const target = event.target as HTMLInputElement;
        const id = target.dataset.id;
        const field = target.dataset.cultureField;
        if (!id || !field) return;
        if (field === "name" || field === "color") {
          updateCulture(id, { [field]: target.value }, true);
        } else if (field === "development" && Number.isFinite(target.valueAsNumber)) {
          const dev = Math.min(100, Math.max(0, Math.round(target.valueAsNumber)));
          updateCulture(id, { development: dev }, true);
        }
      });

      el.addEventListener("change", event => {
        const target = event.target as HTMLSelectElement | HTMLInputElement;
        const id = target.dataset.id;
        const field = target.dataset.cultureField;
        if (!id || !field) return;
        if (field === "homeBodyId") updateCulture(id, { homeBodyId: target.value }, false);
        else if (field === "type") updateCulture(id, { type: target.value as CultureType }, false);
        else if (field === "alignment") updateCulture(id, { alignment: target.value as Alignment }, false);
      });

      el.addEventListener("click", event => {
        const target = (event.target as HTMLElement).closest<HTMLButtonElement>("button");
        if (!target) return;
        if (target.dataset.cultureRemove) {
          const cultures = controller.getState().system?.society?.cultures;
          if (!cultures || cultures.length <= 1) return;
          controller.setSystemCultures(cultures.filter(c => c.id !== target.dataset.cultureRemove));
          return;
        }
        if (target.dataset.action === "culture-add") {
          const model = controller.getState().system;
          const cultures = model?.society?.cultures;
          if (!model || !cultures) return;
          const idx = cultures.length + 1;
          const next: SystemCultureRecord = {
            id: `sys-cult-${Date.now().toString(36)}-${idx}`,
            name: `Culture ${idx}`,
            base: cultures[0]?.base ?? "Terran",
            color: CULTURE_COLORS[idx % CULTURE_COLORS.length]!,
            type: "Generic",
            alignment: "neutral",
            values: [],
            development: cultures[0]?.development ?? 50,
            shield: cultures[0]?.shield ?? "heater",
            homeBodyId: model.homeworldId
          };
          controller.setSystemCultures([...cultures, next]);
          return;
        }
        if (target.dataset.action === "society-reset") {
          controller.rerollSystemSociety();
        }
      });
    }
  });
}

function renderPolityRow(
  scope: "body" | "belt",
  targetId: string,
  polity: SystemPolityRecord,
  cultures: SystemCultureRecord[]
): string {
  const pct = Math.round(polity.share * 100);
  const cultOpts = cultures
    .map(
      c =>
        `<option value="${escapeHtml(c.id)}"${c.id === polity.cultureId ? " selected" : ""}>${escapeHtml(c.name)}</option>`
    )
    .join("");
  const kindOpts = POLITY_KINDS.map(
    k => `<option value="${k}"${k === polity.kind ? " selected" : ""}>${k}</option>`
  ).join("");
  return /* html */ `<div class="astral-sys-editor__grid" data-polity-row="${escapeHtml(polity.id)}">
    <input type="text" class="astral-control" data-polity-scope="${scope}" data-target="${escapeHtml(targetId)}" data-polity-id="${escapeHtml(polity.id)}" data-polity-field="name" value="${escapeHtml(polity.name)}" />
    <select class="astral-control" data-polity-scope="${scope}" data-target="${escapeHtml(targetId)}" data-polity-id="${escapeHtml(polity.id)}" data-polity-field="kind">${kindOpts}</select>
    <select class="astral-control" data-polity-scope="${scope}" data-target="${escapeHtml(targetId)}" data-polity-id="${escapeHtml(polity.id)}" data-polity-field="cultureId">${cultOpts}</select>
    <div class="astral-row">
      <input type="number" class="astral-number" min="1" max="100" step="1" data-polity-scope="${scope}" data-target="${escapeHtml(targetId)}" data-polity-id="${escapeHtml(polity.id)}" data-polity-field="sharePct" value="${pct}" title="Claimed land share (%)" />
      <button type="button" class="astral-btn" data-polity-remove="${escapeHtml(polity.id)}" data-polity-scope="${scope}" data-target="${escapeHtml(targetId)}" title="Remove claim">×</button>
    </div>
  </div>`;
}

/** Open the System Polities & Claims dialog to edit claims, patron cultures, and belt syndicates. */
export function openSystemPolitiesEditor(controller: AstralShellController): void {
  openSystemEditorDialog(controller, {
    id: "astralSystemPolitiesEditor",
    title: "System Polities & Claims",
    width: 620,
    render: state => {
      const model = state.system!;
      const society = model.society;
      if (!society) return `<div class="astral-caption">No system society generated yet.</div>`;

      const bodySections = model.bodies
        .filter(b => isLandable(b) || (society.bodies[b.id]?.polities.length ?? 0) > 0)
        .map(body => {
          const bSoc = society.bodies[body.id];
          if (!bSoc) return "";
          const claimed = Math.round(bSoc.polities.reduce((s, p) => s + p.share, 0) * 100);
          return /* html */ `<div class="astral-sys-editor__item">
            <div class="astral-row">
              <strong>${escapeHtml(body.name)} <span class="astral-caption">(${claimed}% claimed)</span></strong>
              <button type="button" class="astral-btn" data-polity-add="body" data-target="${escapeHtml(body.id)}">+ Add Claim</button>
            </div>
            ${
              bSoc.polities.length
                ? bSoc.polities.map(p => renderPolityRow("body", body.id, p, society.cultures)).join("")
                : `<div class="astral-caption">Unclaimed world.</div>`
            }
          </div>`;
        })
        .join("");

      const beltSections = model.belts
        .map(belt => {
          const beltSoc = society.belts[belt.id] ?? { beltId: belt.id, polities: [] };
          const claimed = Math.round(beltSoc.polities.reduce((s, p) => s + p.share, 0) * 100);
          return /* html */ `<div class="astral-sys-editor__item">
            <div class="astral-row">
              <strong>${escapeHtml(belt.name)} <span class="astral-caption">(Belt · ${claimed}% claimed)</span></strong>
              <button type="button" class="astral-btn" data-polity-add="belt" data-target="${escapeHtml(belt.id)}">+ Add Syndicate</button>
            </div>
            ${
              beltSoc.polities.length
                ? beltSoc.polities.map(p => renderPolityRow("belt", belt.id, p, society.cultures)).join("")
                : `<div class="astral-caption">Wild / unclaimed belt.</div>`
            }
          </div>`;
        })
        .join("");

      return /* html */ `<div class="astral-sys-editor__list">${bodySections}${beltSections}</div>`;
    },
    bind: (el, withSuppress) => {
      const mutatePolities = (
        scope: "body" | "belt",
        targetId: string,
        fn: (list: SystemPolityRecord[], cultures: SystemCultureRecord[]) => SystemPolityRecord[],
        keepFocus: boolean
      ) => {
        const society = controller.getState().system?.society;
        if (!society) return;
        const apply = () => {
          if (scope === "body") {
            const current = society.bodies[targetId];
            if (!current) return;
            const nextList = fn(current.polities, society.cultures);
            const updated: BodySociety = { ...current, polities: nextList };
            controller.setSystemPolities({ bodies: { [targetId]: updated } });
          } else {
            const current = society.belts[targetId] ?? { beltId: targetId, polities: [] };
            const nextList = fn(current.polities, society.cultures);
            const updated: BeltSociety = { beltId: targetId, polities: nextList };
            controller.setSystemPolities({ belts: { [targetId]: updated } });
          }
        };
        if (keepFocus) withSuppress(apply);
        else apply();
      };

      const updateField = (target: HTMLInputElement | HTMLSelectElement, keepFocus: boolean) => {
        const scope = target.dataset.polityScope as "body" | "belt" | undefined;
        const targetId = target.dataset.target;
        const polityId = target.dataset.polityId;
        const field = target.dataset.polityField;
        if (!scope || !targetId || !polityId || !field) return;
        mutatePolities(
          scope,
          targetId,
          (list, cultures) =>
            list.map(p => {
              if (p.id !== polityId) return p;
              if (field === "name") return { ...p, name: target.value };
              if (field === "kind") return { ...p, kind: target.value as SystemPolityKind };
              if (field === "cultureId") {
                const cult = cultures.find(c => c.id === target.value);
                return cult ? { ...p, cultureId: cult.id, originBodyId: cult.homeBodyId, color: cult.color } : p;
              }
              if (field === "sharePct") {
                const raw = (target as HTMLInputElement).valueAsNumber;
                if (!Number.isFinite(raw)) return p;
                return { ...p, share: Math.min(1, Math.max(0.01, Math.round(raw) / 100)) };
              }
              return p;
            }),
          keepFocus
        );
      };

      el.addEventListener("input", event => {
        const target = event.target as HTMLInputElement;
        if (target.dataset.polityField === "name" || target.dataset.polityField === "sharePct") {
          updateField(target, true);
        }
      });

      el.addEventListener("change", event => {
        const target = event.target as HTMLSelectElement;
        if (target.dataset.polityField === "kind" || target.dataset.polityField === "cultureId") {
          updateField(target, false);
        }
      });

      el.addEventListener("click", event => {
        const btn = (event.target as HTMLElement).closest<HTMLButtonElement>("button");
        if (!btn) return;
        if (btn.dataset.polityRemove && btn.dataset.polityScope && btn.dataset.target) {
          const removeId = btn.dataset.polityRemove;
          mutatePolities(
            btn.dataset.polityScope as "body" | "belt",
            btn.dataset.target,
            list => list.filter(p => p.id !== removeId),
            false
          );
          return;
        }
        if (btn.dataset.polityAdd && btn.dataset.target) {
          const scope = btn.dataset.polityAdd as "body" | "belt";
          const targetId = btn.dataset.target;
          mutatePolities(
            scope,
            targetId,
            (list, cultures) => {
              const cult = cultures[0];
              if (!cult) return list;
              const next: SystemPolityRecord = {
                id: `pol-${targetId}-${Date.now().toString(36)}`,
                name: scope === "belt" ? `${cult.name} Syndicate` : `${cult.name} Charter`,
                kind: scope === "belt" ? "syndicate" : "charter",
                cultureId: cult.id,
                originBodyId: cult.homeBodyId,
                share: 0.2,
                color: cult.color
              };
              return [...list, next];
            },
            false
          );
        }
      });
    }
  });
}

/** Open the System Routes dialog to inspect, add, edit kind, remove, or reset delta-V lanes. */
export function openSystemRoutesEditor(controller: AstralShellController): void {
  openSystemEditorDialog(controller, {
    id: "astralSystemRoutesEditor",
    title: "System Routes (Delta-V Lanes)",
    width: 540,
    render: state => {
      const model = state.system!;
      const names = bodyLabelMap(model);
      const firstId = model.bodies[0]?.id ?? "";
      const secondId = model.bodies[1]?.id ?? firstId;
      const rows = model.routes
        .map(route => {
          const from = names.get(route.fromBodyId) ?? route.fromBodyId;
          const to = names.get(route.toBodyId) ?? route.toBodyId;
          return /* html */ `<div class="astral-sys-editor__item">
            <div class="astral-row">
              <strong>${escapeHtml(from)} ↔ ${escapeHtml(to)}</strong>
              <div class="astral-row">
                <select class="astral-control" data-route-id="${escapeHtml(route.id)}">
                  <option value="trunk"${route.kind === "trunk" ? " selected" : ""}>Trunk</option>
                  <option value="feeder"${route.kind === "feeder" ? " selected" : ""}>Feeder</option>
                </select>
                <button type="button" class="astral-btn" data-route-remove="${escapeHtml(route.id)}" title="Remove route">×</button>
              </div>
            </div>
            <div class="astral-caption">${route.deltaVMs} m/s · ${route.transferDays}d transit · ${route.synodicDays}d window</div>
          </div>`;
        })
        .join("");

      return /* html */ `
        <div class="astral-sys-editor__grid">
          <select class="astral-control" data-role="route-from">${bodyOptionsHtml(model, firstId)}</select>
          <select class="astral-control" data-role="route-to">${bodyOptionsHtml(model, secondId)}</select>
          <select class="astral-control" data-role="route-kind">
            <option value="trunk">Trunk</option>
            <option value="feeder" selected>Feeder</option>
          </select>
          <button type="button" class="astral-btn astral-btn--primary" data-action="route-add">+ Add Route</button>
        </div>
        <div class="astral-sys-editor__list">
          ${rows || `<div class="astral-caption">No delta-V lanes defined.</div>`}
        </div>
        <div class="astral-row">
          <button type="button" class="astral-btn" data-action="routes-reset">Reset Auto Lanes</button>
        </div>
      `;
    },
    bind: el => {
      el.addEventListener("change", event => {
        const select = event.target as HTMLSelectElement;
        const routeId = select.dataset.routeId;
        const model = controller.getState().system;
        if (!routeId || !model) return;
        const next: SystemRoute[] = model.routes.map(r =>
          r.id === routeId ? { ...r, kind: select.value as "trunk" | "feeder" } : r
        );
        controller.setSystemRoutes(next);
      });

      el.addEventListener("click", event => {
        const btn = (event.target as HTMLElement).closest<HTMLButtonElement>("button");
        const model = controller.getState().system;
        if (!btn || !model) return;
        if (btn.dataset.routeRemove) {
          controller.setSystemRoutes(model.routes.filter(r => r.id !== btn.dataset.routeRemove));
          return;
        }
        if (btn.dataset.action === "route-add") {
          const fromId = el.querySelector<HTMLSelectElement>('[data-role="route-from"]')?.value;
          const toId = el.querySelector<HTMLSelectElement>('[data-role="route-to"]')?.value;
          const kind = (el.querySelector<HTMLSelectElement>('[data-role="route-kind"]')?.value ?? "feeder") as
            | "trunk"
            | "feeder";
          if (!fromId || !toId || fromId === toId) return;
          const duplicate = model.routes.some(
            r => (r.fromBodyId === fromId && r.toBodyId === toId) || (r.fromBodyId === toId && r.toBodyId === fromId)
          );
          if (duplicate) return;
          const fromBody = model.bodies.find(b => b.id === fromId);
          const toBody = model.bodies.find(b => b.id === toId);
          if (!fromBody || !toBody) return;
          const stats = hohmannTransfer(
            fromBody.orbit.semiMajorAxisAU,
            toBody.orbit.semiMajorAxisAU,
            model.star?.primary.mass ?? 1
          );
          const lane: SystemRoute = {
            id: `lane-${fromId}-${toId}`,
            fromBodyId: fromId,
            toBodyId: toId,
            kind,
            ...stats
          };
          controller.setSystemRoutes([...model.routes, lane]);
          return;
        }
        if (btn.dataset.action === "routes-reset") {
          controller.setSystemRoutes(null);
        }
      });
    }
  });
}

/** Open the System Portals dialog to add, rename, pick on chart, or remove portal links. */
export function openSystemPortalsEditor(controller: AstralShellController): void {
  openSystemEditorDialog(controller, {
    id: "astralSystemPortalsEditor",
    title: "System Portals",
    width: 520,
    render: state => {
      const model = state.system!;
      const names = bodyLabelMap(model);
      const firstId = model.bodies[0]?.id ?? "";
      const secondId = model.bodies[1]?.id ?? firstId;
      const rows = model.portals
        .map(portal => {
          const from = names.get(portal.fromBodyId) ?? portal.fromBodyId;
          const to = names.get(portal.toBodyId) ?? portal.toBodyId;
          const fallbackName = `${from} ↔ ${to}`;
          return /* html */ `<div class="astral-sys-editor__item">
            <div class="astral-row">
              <input type="text" class="astral-control" data-portal-rename="${escapeHtml(portal.id)}" value="${escapeHtml(portal.name ?? "")}" placeholder="${escapeHtml(fallbackName)}" />
              <button type="button" class="astral-btn" data-portal-delete="${escapeHtml(portal.id)}" title="Remove portal">×</button>
            </div>
            <div class="astral-caption">${escapeHtml(fallbackName)}</div>
          </div>`;
        })
        .join("");

      return /* html */ `
        <div class="astral-sys-editor__grid">
          <select class="astral-control" data-role="portal-from">${bodyOptionsHtml(model, firstId)}</select>
          <select class="astral-control" data-role="portal-to">${bodyOptionsHtml(model, secondId)}</select>
          <button type="button" class="astral-btn astral-btn--primary" data-action="portal-editor-add">+ Add Portal</button>
          <button type="button" class="astral-btn astral-chip${state.portalPlacing ? " astral-chip--active" : ""}" data-action="portal-editor-pick"${state.mode === "chart2d" ? "" : " disabled"}>Pick on Chart</button>
        </div>
        <div class="astral-sys-editor__list">
          ${rows || `<div class="astral-caption">No portals in this system yet.</div>`}
        </div>
      `;
    },
    bind: (el, withSuppress) => {
      el.addEventListener("input", event => {
        const input = event.target as HTMLInputElement;
        const id = input.dataset.portalRename;
        if (!id) return;
        withSuppress(() => controller.renamePortal(id, input.value));
      });

      el.addEventListener("click", event => {
        const btn = (event.target as HTMLElement).closest<HTMLButtonElement>("button");
        if (!btn) return;
        if (btn.dataset.portalDelete) {
          controller.removePortal(btn.dataset.portalDelete);
          return;
        }
        if (btn.dataset.action === "portal-editor-add") {
          const fromId = el.querySelector<HTMLSelectElement>('[data-role="portal-from"]')?.value;
          const toId = el.querySelector<HTMLSelectElement>('[data-role="portal-to"]')?.value;
          if (fromId && toId) controller.addPortal(fromId, toId);
          return;
        }
        if (btn.dataset.action === "portal-editor-pick") {
          controller.setPortalPlacing(!controller.getState().portalPlacing);
        }
      });
    }
  });
}
