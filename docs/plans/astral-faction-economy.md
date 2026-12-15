# Plan — Astral Faction Economy: A Micro-System with a Host Lease

**Status:** Slices 1–7 delivered; faction simplification phases 1–5 delivered
**Branch:** `astral-factions-characters`
**Goal:** Give non-market factions and organizations the same local-first accounting as systems: their
people produce capacity, their buildings and forces consume it, their net accumulates in a reserve, and
their activity lands on the host system as automatic adjustment lines.

**Scope:** Living World factions on Astral non-market worlds. Market factions keep the credit ledger.
Burg Pathfinder organizations remain the separate downtime subsystem. Fantasy, Sword & Planet and every
market polity are unchanged.

**Companions:** [astral-system-economy.md](astral-system-economy.md),
[astral-economy-modes.md](astral-economy-modes.md), [system-population.md](system-population.md),
[astral-faction-simplification.md](astral-faction-simplification.md)

---

## 1. Why factions need the same model

The current faction ledger is a state budget in miniature:

- `hostAllocation()` reads `state.economy.command.effective`, which is now a **polity budget priority**,
  not a local system allocation.
- Commercial income reads burg product and market turnover in credits.
- Underworld income reads `state.economy.pocketed`, which is zero for command states.
- Host presence writes `burg.adjustments`, which `SystemEconomy` ignores for non-market systems.
- Assets, projects and starting treasuries are priced in credits.

The result is that a non-market faction is only cosmetically converted to influence. It does not produce
where it operates, does not pay local upkeep, and does not affect the system it lives in.

A faction should instead be a **micro-system with a host lease**:

```
crew
  × productivity (category, crew mix, leadership, development)
  = gross capacity/day

gross
  − faction friction (reach, secrecy, hostility)
  = distributable capacity

distributable
  − upkeep (buildings, forces, administration, court, corruption)
  = net capacity

net + reserve
  = capacity reserve

If distributable < upkeep:
  shortage = upkeep − distributable
  assets degrade, influence falls, unrest rises
```

---

## 2. Locked decisions

1. **One unit.** Non-market factions use the same capacity unit as systems. Influence remains a 0–100
   stat and is not currency.
2. **Embedded by default.** Commercial, religious, political and adventuring factions are **embedded**:
   they organize a slice of the host system's people and output. Their gross is capped by a share of the
   host system's gross.
3. **External when martial or hostile.** Martial factions and any hostile faction are **external**: they
   bring their own economy and are not capped by the host's gross.
4. **Local-first bookkeeping.** A faction pays its own buildings, forces, administration, court and
   corruption before it banks a net. A deficit is a shortage with unrest, not debt.
5. **Host effects are derived.** A faction's production mix writes named capacity, upkeep, unrest,
   stability and access lines onto the host system. No stored credit adjustments for non-market systems.
6. **Market is unchanged.** Market factions keep revenue lines, the four expense buckets, corruption,
   charters and `burg.adjustments` exactly as they are today.
7. **Burg Pathfinder organizations are out of scope.** Their `gp/goods/influence/labor/magic` capital pool
   is the downtime subsystem. A later bridge may read faction capacity, but it is not converted here.
8. **Mixed factions are per-node.** A command HQ with market outposts keeps a capacity reserve and a
   credit reserve; each node uses its host system's mode.

---

## 3. The faction ledger

`FactionLedger` mirrors `SystemEconomyLedger`:

| Field | Meaning |
|---|---|
| `mode` | `command` or `post-scarcity`; `null` ledger for market factions |
| `posture` | `embedded` or `external` |
| `people` | raw staff + guards |
| `effectiveCrew` | weighted economic crew |
| `staff`, `guards` | headcount components |
| `output` | normalized output mix |
| `gross` | capacity produced a day |
| `frictionRate`, `friction` | reach, secrecy and hostility before upkeep |
| `distributable` | `gross − friction` |
| `upkeep` | buildings, forces, administration, court, corruption, total |
| `upkeepPaid` | what the distributable actually covers |
| `shortage` | unpaid upkeep; never negative net |
| `net` | distributable left after upkeep |
| `reserve` | capacity reserve at the start of the period |
| `reserveAfterSeason` | reserve plus a season of net |
| `unrest` | internal cohesion pressure, 0..1 |
| `nodes` | per-node gross, friction and distributable |

The ledger is computed by `computeFactionLedger(faction)` in
`src/model/physical/living-faction-economy.ts` and exposed as `FactionYieldBreakdown.ledger`. Market
factions return `null`.

---

## 4. Production

### 4.1 Effective crew

```
crewWeight = (0.6 + 0.1 × earningsBonus) × categoryAffinity
categoryAffinity = mean affinity over the team's earnings types

effectiveCrew = Σ staff × crewWeight
              + Σ guards × crewWeight × FACTION_GUARD_OUTPUT_WEIGHT
```

`factionNodeCrew()` reads Pathfinder teams. A legacy node with no teams falls back to its stored
`personnel.extraStaff`/`extraGuards` until migration writes teams. Faction `scale` (10 on world maps,
1000 on Astral) turns a five-person team into 50 or 5,000 people without a second population model.
Assets no longer provide crew.

Affinity matrix:

| Category | gp | goods | labor | influence | magic |
|---|---:|---:|---:|---:|---:|
| commercial | 1.0 | 0.8 | 0.5 | 0.6 | 0.2 |
| underworld | 1.0 | 0.7 | 0.4 | 0.8 | 0.2 |
| martial | 0.4 | 0.3 | 1.0 | 0.6 | 0.2 |
| religious | 0.4 | 0.3 | 0.4 | 1.0 | 1.0 |
| political | 0.6 | 0.3 | 0.5 | 1.0 | 0.3 |
| adventuring | 0.5 | 0.4 | 0.6 | 0.7 | 0.5 |

Guards count at `0.8` of a staff member's output: their value is security, which the host effects in §7
make real. Asset crews count at `0.8`, and extra personnel count at `1.0`.

### 4.2 Output mix

Every node also produces a normalized `FactionOutputMix`:

```
mix = normalize(categoryBaseMix + Σ crewMix × effectiveCrew + Σ roomMix × roomWeight)
```

The ledger exposes it as `FactionLedger.output` and `FactionNodeLedger.output`. Slice 2 computes and
tests it; slice 4 turns it into host lines.

### 4.3 Gross

```
productivity = FACTION_PRODUCTIVITY[category]
gross = effectiveCrew × FACTION_OUTPUT_PER_HEAD × productivity
      + building room yield
```

First-pass anchors:

| Category | Productivity |
|---|---:|
| commercial | 1.2 |
| underworld | 1.0 |
| martial | 0.9 |
| religious | 1.0 |
| political | 1.1 |
| adventuring | 0.8 |

`FACTION_OUTPUT_PER_HEAD = 0.00005` — one capacity a day per 20,000 effective crew. A 6,000-person
faction produces about 0.36 capacity a day; a 50,000-person sector faction about 3.0.

### 4.4 Embedded cap

An embedded faction cannot claim more than half of its host system's gross:

```
cap = hostSystem.gross × FACTION_MAX_EMBEDDED_SHARE / nodesInThatSystem
gross = min(effectiveCrew × FACTION_OUTPUT_PER_HEAD × productivity, cap)
```

The cap keeps a small faction in a small settlement from outproducing the settlement. External factions
ignore it. A burg-less node has no host system, so its raw gross is used.

---

## 5. Friction and upkeep

### 5.1 Friction

```
frictionRate = min(
  FACTION_MAX_FRICTION,
  FACTION_FRICTION_BASE
    + FACTION_REACH_RATE × remoteness
    + FACTION_SECRECY_RATE × secrecy
    + FACTION_HOSTILE_FRICTION × hostile
)
friction = gross × frictionRate
```

First-pass values: base `0.05`, reach `0.25`, secrecy `0.15`, hostile `0.10`, cap `0.60`.

### 5.2 Upkeep

```
buildings      = 0.02 + 0.01 × building room count
forces         = guards × 0.00005
administration = (staff × 0.000002 + distributable × 0.04) × sizeFactor
court          = distributable × courtRate[category]
corruption     = gross × corruptionRate / 100
sizeFactor     = 1 + 0.15 × log10(max(1, nodeCount))
```

- Court is 5% for religious and political factions, 1–2% otherwise.
- Corruption starts from the existing category base (8–16), shifts by alignment, and is clamped 4–30.
- Regiment upkeep reads the roster's `capacityCost` per AER block: `(hp ÷ 1000) × Σ capacity pools`,
  divided by the season. A unit without a capacity cost loads nothing.

### 5.3 Payment order

```
upkeepPaid = min(upkeep.total, distributable)
shortage   = max(0, upkeep.total − distributable)
net        = max(0, distributable − upkeep.total)
```

Buildings, forces, administration, court and corruption are paid in that order. A shortage is local.

---

## 6. Reserve and unrest

The reserve is `faction.capacityReserve`, a new optional field. It is not `treasury`: market factions keep
credits in `treasury`, non-market factions keep capacity in `capacityReserve`. A mixed faction may hold
both. A loaded faction without a reserve seeds it from its legacy influence treasury (1:1, the documented
credit/capacity bridge) and clears the credit balance; market factions keep `treasury` untouched.

```
reserveAfterSeason = reserve + net × 90
```

Unrest starts from a small base, adds shortage share, node count, corruption, secrecy and hostile
pressure:

```
unrest = clamp(
  0.05
    + 0.6 × shortageShare
    + 0.05 × log10(max(1, nodeCount))
    + corruptionRate / 200
    + secrecy × 0.1
    + hostile × 0.1,
  0,
  1
)
```

High unrest should later degrade assets, lower influence and raise raid/defection risk. Slice 1 only
reports it.

---

## 7. Host impact: output mix → automatic lines

Every faction has an output mix derived from its category, crews and building rooms:

```
mix = normalize(categoryBaseMix + Σ crewMix × effectiveCrew + Σ roomMix × roomWeight)
```

The ledger carries the normalized mix as `FactionLedger.output`; each node carries its own
`FactionNodeLedger.output`.

First-pass mixes:

| Category | Base mix |
|---|---|
| commercial | trade, goods |
| underworld | extraction, service |
| martial | security, goods |
| religious | influence, service |
| political | influence, admin |
| adventuring | service, knowledge |

Crew and room contributions:

- Soldiers, guards, mercenaries → `security`
- Priests, mages, altars → `influence`, `knowledge`
- Craftspeople, workstations → `goods`
- Bureaucrats, offices → `admin`
- Cutpurses, robbers, secret rooms → `extraction`
- Rangers, adventurers, common rooms → `service`
- Trade rooms, storefronts → `trade`

Host lines then follow the mix:

```
host.capacity  = localSpend − claim + gross × (trade + goods − extraction) × rate
host.unrest    = gross × (extraction − security) × rate
host.stability = gross × (influence + service) × rate
host.access    = gross × influence × rate
host.friction  = −gross × trade × rate
```

where `claim = gross × claimRate[category]` and `localSpend = upkeepPaid × localSpendShare[category]`.
Local spending is capped by what the faction actually paid, so a shortage cannot inflate the host line. A
hostile faction adds a claim premium and a coercion unrest term. Stored `hostAdjustments.gold` and
`.stability` become extra capacity/stability lines on non-market nodes.

- **Commercial** — adds trade throughput and lowers friction; keeps a cut.
- **Underworld** — claims a large share, adds unrest, subtracts capacity and stability.
- **Martial, friendly** — security: lowers unrest, adds stability, small capacity cost.
- **Martial, hostile** — extraction and coercion: large capacity drain and unrest.
- **Religious, chartered** — influence: stability and access, small capacity cost.
- **Religious, clandestine** — influence for members, unrest for everyone else.
- **Political** — admin and influence: lowers corruption, adds stability, costs capacity.
- **Adventuring** — service: lowers unrest, adds stability, small cost.

The lines are derived, not stored. Non-market systems read a `FactionEffects` registry during
`SystemEconomy` computation and render the lines the way `burg.adjustments` renders market lines. Market
systems keep `burg.adjustments`.

**Accounting rule:** the host line is the faction's net local effect, not its whole gross. A self-contained
faction that spends locally has a small host effect; an extractive faction has a negative one. The UI shows
the components (production, local spending, claim, extraction) so the result is legible.

---

## 8. Assets, projects and charters

### 8.1 Assets

`FactionAssetDef` gains a non-market block:

```ts
capacityCost?: number;
capacityUpkeep?: number;
yields?: {
  capacity?: number;
  influence?: number;
  secrecy?: number;
  development?: number;
  militaryCap?: number;
};
burgImpact?: {
  capacity?: number;
  upkeep?: number;
  unrest?: number;
  stability?: number;
  access?: number;
};
```

Market keeps `cost`, `yields.gold` and `burgImpact.gold`. Non-market uses the capacity fields. Every
catalog asset now authors its capacity cost, upkeep, yield and host impact. Custom civ buildings fall
back to tier defaults: cost `0.5 / 1.2 / 2.5`, upkeep `0.02 / 0.05 / 0.12`, yield `0.03 / 0.06 / 0.12`.

### 8.2 Projects

- Non-market projects consume `capacityCost` from net, not the infrastructure bucket.
- A non-market faction banks `ledger.net × 90` into `capacityReserve` each season; an active work draws
  from that reserve until it completes.
- `FACTION_PROJECT_RESERVE` becomes a capacity threshold (`1.0`); a work commits at most half of daily
  net while it runs.
- A mixed faction pays a project from the reserve of its node's mode.

### 8.3 Charters

- Market charter: credits, unchanged.
- Non-market charter: a share of net capacity to the patron, recorded as a positive capacity line on
  the patron's capital system. No credit line.
- Mixed factions pay each market node's charter in credits and each capacity node's charter in capacity.

---

## 9. Mixed-mode factions

Use per-node modes for claims and host effects. The faction keeps:

- `treasury` — credit reserve for market nodes.
- `capacityReserve` — capacity reserve for non-market nodes.

`effectiveFactionMode()` remains the default/UI mode, but each node reads its host system's mode. A project
uses its node's reserve. If both reserves are non-zero, the sheet shows both.

`computeFactionLedger()` covers only the faction's non-market nodes; market nodes keep
`factionUpstreamIncome()` and the legacy `burg.simAdjustments` lines. A season banks the capacity net
(after the charter tithe) into `capacityReserve` and the market share of the day balance into `treasury`.

---

## 10. Simplified bookkeeping

For non-market factions, replace the four-bucket revenue/expense ledger with:

```
Claim · Upkeep (buildings, forces, admin, court, corruption) · Net · Reserve · Unrest · Influence
```

Delete or hide:

- Revenue lines, `spentShare`, `hostProductShare`, `dayBalanceShare`
- The budget/corruption sliders
- Credit-shaped asset costs and `🪙` labels
- The debt/disband special case; shortage and degradation replace it

Keep:

- `gross`, `friction`, `upkeep`, `net`, `shortage`, `reserve`, `unrest`
- `influence`, `prosperity`, `stability` as derived readouts for existing AI and stability code
- The full credit ledger for market factions

The faction sheet should look like a miniature System Capacity dialog. The faction table should gain
**Mode**, **Net** and **Reserve** columns; market factions show the existing income/available figures.

---

## 11. Calibration anchors

| Constant | First pass |
|---|---:|
| `FACTION_OUTPUT_PER_HEAD` | 0.00005 |
| `FACTION_GUARD_OUTPUT_WEIGHT` | 0.8 |
| `FACTION_ASSET_CREW_WEIGHT` | 0.8 |
| `FACTION_MAX_EMBEDDED_SHARE` | 0.5 |
| `FACTION_GUARD_UPKEEP` | 0.00005 |
| `FACTION_ADMIN_UPKEEP` | 0.000002 |
| `FACTION_ADMIN_RATE` | 0.04 |
| `FACTION_SIZE_DRAG` | 0.15 |
| `FACTION_FRICTION_BASE` | 0.05 |
| `FACTION_REACH_RATE` | 0.25 |
| `FACTION_SECRECY_RATE` | 0.15 |
| `FACTION_HOSTILE_FRICTION` | 0.10 |
| `FACTION_MAX_FRICTION` | 0.60 |
| `FACTION_CLAIM_RATE` | commercial `0.35`, underworld `0.65`, martial/religious/political/adventuring `0.55–0.60` |
| `FACTION_HOSTILE_CLAIM` | 0.20 |
| `HOST_EFFECT.hostileUnrest` | 0.20 |
| `FACTION_CAPACITY_PROJECT_RESERVE` | 1 |
| `FACTION_PROJECT_NET_SHARE` | 0.5 |

Target bands (measured on generated-style factions at sector scale):

- A routine commercial faction keeps a positive net margin near a third of gross and adds trade capacity.
- A multi-node political or commercial network approaches break-even and pays a visible admin/size drag.
- An underworld faction is profitable but drains host capacity and raises host unrest.
- A temple runs at a small surplus or break-even, costs a little host capacity and adds stability/access.
- A hostile warband runs a large deficit and a large capacity drain with host unrest, without a credit debt.

---

## 12. Implementation slices

### Slice 1 — Ledger and data model (delivered)

- `FactionLedger`, `FactionNodeLedger`, `FactionUpkeep` in `src/types/factions.ts`.
- `capacityReserve?: number` on `Faction`.
- `computeFactionLedger()` and `factionNodePersonnel()` in `living-faction-economy.ts`.
- `FactionYieldBreakdown.ledger` population in `getFactionYieldBreakdown()`.
- Unit tests for market passthrough, embedded cap, external posture, shortage, building upkeep, reserve
  and breakdown exposure.

Slice 1 does not write reserves, apply host effects, or change the faction UI. It gives the rest of the
work a single, tested ledger.

### Slice 2 — Crew production (delivered)

- `crewWeightFor()` weights each team by `earningsBonus` and the category affinity of its
  `earningsTypes`.
- `factionNodeCrew()` returns raw staff/guards, weighted staff/guard output, effective crew and a
  normalized output mix.
- Guards count at `0.8`; extra personnel at `1.0`; building rooms add yield and output weight.
- `FactionOutputKind` and `FactionOutputMix` are in `src/types/factions.ts`; the ledger and every node
  ledger carry the mix.
- Tests cover category affinity, guard weighting, crew/room mix shifts and the existing embedded cap,
  external posture, shortage and reserve behaviour.

### Slice 3 — Assets and projects (delivered, then retired from the ledger)

- Asset capacity pricing and capacity-funded works shipped.
- The capacity ledger no longer reads asset yields/upkeep or regiment costs; crews and building rooms
  are the live economy. See [astral-faction-simplification.md](astral-faction-simplification.md).
- Legacy asset projects and regiment storage remain for market factions until simplification phase 3/4.

### Slice 4 — Host effects (delivered)

- `FactionEffects` stores one local effect per active faction node: capacity, unrest, stability and access.
- `SystemEconomy` applies faction capacity, unrest and access; `Stability` applies province faction
  stability.
- Non-market factions no longer write legacy `burg.simAdjustments` lines; market factions keep them.
- The System Capacity dialog and CSV show the automatic faction lines.

### Slice 5 — UI and CSV (delivered)

- Non-market faction sheet shows gross, friction, upkeep components, net, shortage, reserve, unrest,
  influence, output mix and host impact.
- Market factions keep the Revenue/Expenses sheet.
- The faction table shows Net, Reserve and Unrest; CSV exports gross, friction, upkeep, net, reserve,
  shortage and unrest.
- The overview footer averages capacity net for non-market factions.

### Slice 6 — Charters and mixed mode (delivered)

- Each node reads its host system's mode; market nodes stay on credits and are excluded from the
  capacity ledger.
- A mixed faction keeps both reserves: `capacityReserve` for capacity nodes, `treasury` for market
  nodes.
- A non-market charter pays a share of net capacity; the tithe is a named capacity line on the
  patron's capital system, never a credit line.

### Slice 7 — Calibration and migration (delivered)

- Calibration against generated faction shapes: staff convert to the real crew that fits the organization,
  host effects spend only `upkeepPaid`, claim rates keep commercial trade positive while temples,
  political networks and hostile warbands cost capacity, and hostile coercion adds host unrest.
- A loaded non-market faction seeds `capacityReserve` from its legacy influence treasury (one capacity
  point ≈ one credit at base prices) and clears the credit balance; market factions keep `treasury`.
- Stored `hostAdjustments.gold` and `.stability` become capacity/stability lines on non-market hosts.
- The faction CSV and save round-trip cover `capacityReserve`; a calibration suite pins the target bands.

---

## 13. Risks and open questions

1. **Double counting.** The host line must be the net local effect, not gross plus a separate claim. The
   UI should show the components so the result can be audited.
2. **Small-number precision.** Faction gross can be below 0.01. Ledger fields use four decimals; the UI
   needs a formatter that does not round a viable faction to zero.
3. **Scale mismatch.** `scale` already encodes world versus sector size. If sector factions still feel
   too small or too large, change `FACTION_OUTPUT_PER_HEAD`, not the per-capita system constant.
4. **Mixed-mode complexity.** Per-node modes are more code than a single HQ mode. The first pass may ship
   with HQ mode and a clear warning, but the plan of record is per-node.
5. **Military upkeep.** Regiment upkeep is credit-priced today. The `10:1` bridge is temporary and should
   be replaced when regiments get capacity costs.
6. **Faction AI.** Existing decisions read `prosperity`, `stability` and `dayBalance`. The new ledger
   should expose compatible derived values before the old credit economy is removed from non-market
   factions.
