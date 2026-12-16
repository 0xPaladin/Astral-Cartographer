# Plan — Faction Simplification: Crews and Buildings Only

**Status:** Phases 1–5 delivered
**Branch:** `astral-factions-characters`
**Goal:** Remove the duplicated faction layers. A faction node has **crews** (Pathfinder teams) and one
**building** (Pathfinder `BurgBuilding` with rooms). Those two layers are the only source of faction
people, production, upkeep and host effects.

**Scope:** Living World factions. The market credit economy keeps its existing shape until the legacy
asset/regiment UI is removed; the non-market capacity ledger already reads only crews and building rooms.

**Companions:** [astral-faction-economy.md](astral-faction-economy.md),
[astral-system-economy.md](astral-system-economy.md), [faction-personnel.md](faction-personnel.md)

---

## 1. The duplication

A faction node currently carries:

| Layer | Data | Duplicate of |
|---|---|---|
| Assets | `node.assets: string[]` | building template/rooms |
| Civ buildings | `node.sim.civBuildings: string[]` | assets |
| Pathfinder building | `node.building: BurgBuilding` | assets |
| Sim buildings | `node.sim.buildings: BurgBuilding[]` | building |
| Teams | `node.teams: BurgTeamInstance[]` | personnel |
| Personnel extras | `node.personnel.extraStaff/extraGuards` | teams |
| Regiments | `faction.military: Regiment[]` | martial teams |

Only two should survive:

```
node.teams      — the people: civil crews and martial crews
node.building   — the facility: Pathfinder template + rooms
```

Everything else is derived, migrated once, or deleted.

---

## 2. Locked decisions

1. **Pathfinder building wins.** `node.building` and its rooms are the only facility model. Asset
   strings, `sim.civBuildings` on faction nodes, and `sim.buildings` are migrated or dropped.
2. **Crews win.** `node.teams` is the only people model. `personnel.extraStaff/extraGuards` is a legacy
   fallback until migration creates equivalent teams.
3. **Regiments are derived.** `faction.military` stops being stored data. A faction army is generated from
   its martial teams when a battle or muster needs one.
4. **Projects become building work.** Asset projects are replaced by room/building construction. Until
   that lands, legacy asset projects do not feed the capacity ledger.
5. **Market is unchanged until cleanup.** The credit ledger still reads its legacy income streams while
   the UI and battle layers are retired.

---

## 3. The canonical node economy

### 3.1 Crews

`factionNodeCrew()` reads `node.teams` and returns staff, guards, effective crew and output mix. Category
affinity, `earningsBonus` and the team's `earningsTypes` set the weight. Guards count at `0.8`.

Legacy nodes with no teams fall back to `personnel.extraStaff/extraGuards` at weight `1.0` until the
migration writes teams.

### 3.2 Building rooms

`node.building.rooms` is the only facility input. Each room is a `PfRoomDef`:

```
buildingUpkeep = 0.02 + 0.01 × roomCount
buildingYield  = 0.02 + 0.03 × roomCount
roomWeight     = 0.6 + 0.1 × earningsBonus
roomMix        = earningsTypes mapped to trade/goods/influence/admin/knowledge/service
```

A node with no building contributes no building upkeep or yield.

### 3.3 Gross and upkeep

```
gross      = effectiveCrew × FACTION_OUTPUT_PER_HEAD × productivity + buildingYield
friction   = gross × frictionRate
upkeep     = buildings + forces + administration + court + corruption
net        = max(0, distributable − upkeep)
shortage   = max(0, upkeep − distributable)
```

`forces` is `guards × FACTION_GUARD_UPKEEP`. Regiments are not a separate upkeep line.

---

## 4. Migration map

| Legacy | New |
|---|---|
| `node.assets` | building template from `ASSET_TO_PF_BUILDING`, plus its template rooms |
| `node.sim.civBuildings` on faction nodes | dropped after the building exists |
| `node.sim.buildings` | dropped after the canonical building exists |
| `personnel.extraStaff` | `laborers` team at the same scale, or a generic `staff` crew |
| `personnel.extraGuards` | `guards` team at the same scale |
| `faction.military` | martial teams by unit category: infantry → `soldiers`, cavalry → `cavalry`, archers → `archers` |
| `faction.project.assetId` | building/room construction entry |
| `faction.projectQueue` | building/room queue |

The migration is idempotent and runs in `auto-update.ts` plus `Factions.add()`.

---

## 5. Phases

### Phase 1 — Economy reads crews and building rooms (delivered)

- `factionNodeCrew()` no longer reads `node.assets`; it reads teams, with legacy extras as fallback.
- Building upkeep and yield come from `node.building.rooms`.
- Building room output contributes to the output mix.
- `faction.military` and asset yields/upkeep are removed from the capacity ledger.
- Tests are updated to use building rooms where they used assets.

### Phase 2 — Generation and migration (delivered)

- `syncFactionState()` seeds `node.building` and `node.teams`; it runs from `Factions.add()`, generation
  and `auto-update.ts`.
- `ensureFactionNodeSim()` no longer copies assets into `sim.civBuildings` and clears the legacy
  `sim.buildings` / `sim.civBuildings` duplicates on every reconcile.
- Legacy assets add one signature room each to `node.building`, idempotently.
- Legacy personnel extras become real crews with a `count`, so headcount is preserved: staff becomes
  the team that fits the organization (driver, cutpurse, soldier, acolyte, bureaucrat, lackey or
  apprentice) and guards become **Security** (`guards`) teams. Extras are cleared after conversion.
- Hidden migration crews are filtered out of the team pickers.

**Remaining:** exact extra removal and asset-field deletion happen with the UI cleanup.

### Phase 3 — UI and projects (delivered)

- The manage dialog now has **HQ & Branches** and the scale-named **Installations & Teams** tab only; the
  Assets and Forces tabs are gone.
- The Installations & Teams tab is two flat tables: one row per team and one row per installation, each
  with an editable **Location** column. Team type, count and output (including **Internal**, which keeps
  the crew out of credit/production) are edited inline; the installation select switches the building and
  the room count opens a resizable **Building Editor** with column show/hide for adding, changing or
  removing rooms. The HQ managers stay below the tables.
- Asset queue controls, asset rows, `formatAssetBenefits`, and all editor imports of the asset catalog
  are removed.
- The overview now shows **Rooms** instead of **Forces**, and both staff and guard columns are read-only
  crew totals.
- Asset construction is replaced by direct building/room construction in the Installations & Teams tab.
- `faction-assets.ts`, `FactionAssetDef` and stored asset projects remain only for legacy market/project
  code; phase 5 deletes them.

### Phase 4 — Battle forces (delivered)

- `FactionArmies` derives one host per active node from its martial teams, mapping team types to the
  faction roster's melee/ranged/cavalry units.
- The derived army is cached by a team signature, so team edits rebuild it and battle mutations keep
  stable regiments within a tick.
- `faction.military` is now a non-enumerable runtime accessor backed by `FactionArmies`; saves no longer
  contain a military array.
- Generation no longer writes a separate garrison. `Factions.add`, `load.ts` and `auto-update.ts` install
  the accessor, replacing any stored legacy army.
- The old `faction.military` reads in movement, battle, siege, raid and muster code work unchanged through
  the accessor. Phase 5 removes the alias and rewrites those reads to `FactionArmies` directly.

### Phase 5 — Cleanup (delivered)

- Deleted `faction-assets.ts`, `FactionAssetDef`, `FactionAssetLocation` and all asset fields on faction
  nodes.
- Removed faction asset projects, project queues, `commissionFactionAsset`, `dequeueFactionProject`,
  `projectDaily` and the faction `build_work` agenda.
- Removed the `military` runtime alias; battle and raid code now calls `FactionArmies` directly.
- Removed `desiredAssets` from archetypes and the asset commission path from market income.
- Updated faction, threat, renderer, save and catalog tests; the full suite covers the simplified model.

---

## 6. Risks

1. **Battle ids.** Regiments are referenced by id across movement and battle state. Deriving them needs
   stable ids per tick and a migration for armies in flight.
2. **Small factions.** A node with no teams and no building would produce nothing. The phase 2 seeding
   must run before the extras fallback is removed.
3. **Rooms are not economic data.** Pathfinder rooms describe downtime capital, not capacity. The room
   weights above are a first-pass bridge; they need calibration once building-era factions are generated.
4. **Market behaviour.** The credit ledger still reads some asset income until phase 3. Do not mix the
   capacity and credit paths while both exist.
