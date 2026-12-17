# Plan — Astral System Economy: Local Upkeep, Net Production and Polity Pools

**Status:** Phase E delivered; phase F (vassals) proposed
**Branch:** `astral-factions-characters`
**Goal:** Replace the current central-allocation command ledger for Astral non-market worlds with a
**system-first** economy: gross production scales with actual system people, each system pays its local
upkeep and friction first, the polity receives the net, and a deficit is a local shortage with unrest
rather than a central transfer.

**Scope:** Astral non-market worlds only. The FMG market economy, fantasy, Sword & Planet and every
market polity stay on the existing model.

**Companions:** [astral-economy-modes.md](astral-economy-modes.md), [system-population.md](system-population.md),
[astral-goods.md](astral-goods.md), [astral-military.md](astral-military.md),
[astral-faction-economy.md](astral-faction-economy.md), [development-economy.md](development-economy.md)

---

## 1. Why the current model is wrong for Astral

The existing command ledger was a useful phase-one bridge, but it has three structural problems:

1. **Production is point-linear, people are point-quadratic.** A system with 10 population points has
   100× the people of a 1-point system (`peopleAtOne × points²`) but only about 10× the workers and
   output. Output per person therefore falls as systems grow.
2. **It still runs the market flow.** The state extracts capacity, allocates it by budget share, and
   `CommandOrders` sends goods back down to systems. That is a market redistribution model, not a
   system-first production model.
3. **It has no local friction or local failure.** Reach, corruption, administration and specialization
   are not paid where they happen; a deficit becomes a polity-wide supply crisis rather than a local
   shortage with local unrest.

The Astral layer should feel closer to Stellaris: each system runs its own books, pays its own upkeep,
and sends its surplus up. The polity is a treasury and a spend pool, not a central planner sending
rations back down.

---

## 2. Locked decisions

1. **Gross production is people × productivity**, not goods value × development/reach/loyalty.
2. **One scalar capacity unit per system.** The scalar is the economic unit; goods remain the physical
   composition and prosperity/equipment layer.
3. **Local shortage only.** A deficit system does not receive free central aid. It suffers a local
   shortage, lower prosperity and stability, and unrest.
4. **Capacity is defined per million people.** `1M people` is the reference unit; a calibration factor
   keeps the numbers usable.
5. **Empire size affects all costs and stability/cohesion**, not raw production.
6. **Vassals are out of scope for this plan.** They come later as a share-of-net contract.
7. **Keep the post-scarcity access floors.** Capacity is still consumed; a nicer government can
   guarantee higher floors, which buys peace and stability.
8. **No changes to the FMG market economy.** Non-market Astral worlds get the new ledger; market worlds
   stay exactly as they are.

---

## 3. The flow

```
System people
  × productivity
  = gross capacity/day

gross
  − reach / corruption / administration friction
  = distributable capacity

distributable
  − local upkeep (population, infrastructure, garrison, station)
  = net capacity sent to the polity

If distributable < local upkeep:
  shortage = local upkeep − distributable
  prosperity ↓, stability ↓, unrest ↑
```

The polity receives **net only**:

```
polity pool = Σ system net
```

The pool pays for fleets, starbases, court, projects, research and other polity-wide costs. It does not
pay routine local upkeep, and it does not send routine allocation back down.

---

## 4. System production

### 4.1 People

Use the setting's actual system population, not the raw point count:

```
people = systemPeopleFor(burg.population)
```

This is the existing `peopleAtOne × points^exponent` scale. The economy now consumes the same people the
UI shows.

### 4.2 Gross capacity

```
CAPACITY_PER_MILLION = 1 // calibration constant
peopleMillions = people / 1_000_000
gross = peopleMillions × productivity
```

`productivity` starts from a base and is shaped by the system:

```
productivity = BASE_PRODUCTIVITY
  × developmentFactor
  × specializationFactor
  × polityProductivityFactor
```

- `BASE_PRODUCTIVITY` is the calibration anchor. Start at `2.0` capacity per million people and tune.
- `developmentFactor = 0.5 + development / 100` (same shape as today, applied to people-scaled gross).
- `specializationFactor` rewards a system for what it actually makes: a modest `0.9–1.2` from the
  system's output mix or share of its top good. It must not become a second full production model.
- `polityProductivityFactor` is optional; prefer to put polity differences in friction and upkeep, not
  gross, so the same people produce the same base amount everywhere.

A 10M system at productivity 2 produces `10 × 2 = 20` capacity/day. A 100M system produces `200`.

### 4.3 Development

Development still matters, but only once: it multiplies gross. It no longer also drives a second
output-value capacity multiplier. High development therefore raises capacity without double-counting the
goods the system makes.

---

## 5. Local friction

Friction is local and is paid before local upkeep. It covers reach, corruption and administration:

```
reachPenalty     = REACH_RATE × remoteness
corruptionPenalty = CORRUPTION_RATE × corruption
adminPenalty     = polityProfile.adminFriction
frictionRate     = min(MAX_FRICTION, reachPenalty + corruptionPenalty + adminPenalty)
friction         = gross × frictionRate
distributable    = max(0, gross − friction)
```

- `remoteness` and `corruption` reuse `Corruption.ofCell`/province data.
- `adminFriction` comes from the polity profile: an Imperium is lean, a Federation is heavier, a
  hive-mind may be leaner in consumer administration but heavier in cohesion.
- `MAX_FRICTION` prevents a remote, corrupt system from becoming entirely unproductive. A first cap
  around `0.65` is reasonable.

Friction is local: it never depends on how many other systems the polity owns. Empire size is a
separate overhead (§8).

---

## 6. Local upkeep and shortage

### 6.1 One scalar

Local upkeep is one capacity number with named components:

```
peopleMillions = people / 1_000_000
sizeFactor = 1 + SIZE_UPKEEP_DRAG × log10(max(1, peopleMillions))

populationUpkeep    = peopleMillions × NEEDS_COST × sizeFactor
infrastructureUpkeep = peopleMillions × INFRASTRUCTURE_UPKEEP × developmentFactor
garrisonUpkeep      = garrisonPower × GARRISON_UPKEEP
stationUpkeep       = stationLoad × STATION_UPKEEP

localUpkeep = populationUpkeep + infrastructureUpkeep + garrisonUpkeep + stationUpkeep
```

- `NEEDS_COST` is `getNeedsCost(options.map.goods)`: the base-value cost of a person's bare needs.
  This keeps local upkeep anchored to the actual goods catalogue.
- `SIZE_UPKEEP_DRAG` makes larger systems pay more per person, so net per person falls with size.
- `garrisonPower` is the local garrison/defence, not the whole fleet.
- `stationLoad` is the local shipyard/bastion/starbase load.

### 6.2 Payment order

```
shortage = max(0, localUpkeep − distributable)
paid     = min(localUpkeep, distributable)
net      = max(0, distributable − localUpkeep)
```

Local upkeep is paid first. Only the remainder is net.

### 6.3 Local allocation in goods

The scalar must remain visible to prosperity and equipment. Replace `CommandOrders` with a **local**
allocator:

- Spend `paid` on the system's local need categories (food, utilities, construction, military, luxury)
  at base value.
- Write `kept` deals for what the system actually consumes.
- Record `consumed` and `covered` for the dialogs.
- If the system cannot cover a need, record a **local shortage** for that category.
- Unspent local budget returns to `net`; an unaffordable need adds to `shortage`.
- No state-level allocation step.

This keeps `Prosperity`, `Accounts`, and equipment reading the same deal log without pretending the
state bought the goods.

### 6.4 Local stockpile

Each system may keep a local stockpile of output:

- Banks `net` up to `LOCAL_STOCKPILE_DAYS × localUpkeep` (start at 30 days), recorded in capacity-equivalent
  output value.
- On a shortage, draw the local stockpile first.
- Surplus above the cap flows to the polity pool.
- The stockpile is stored output, not spare capacity. Unused capacity itself is still lost.

A post-scarcity system keeps a larger local buffer (e.g. 60 days), because its stockpile is strategic.

---

## 7. Shortage, prosperity, stability and unrest

For each system:

```
shortageRatio = shortage / max(localUpkeep, 1)
needsMet = clamp(1 − shortageRatio, 0, 1)
```

`prosperity`/`access` is derived from local needs and the surplus:

```
comfort = max(0, net) / (peopleMillions × NEEDS_COST)   // days of needs left after upkeep
variety = 1 + log1p(max(0, net))                        // a modest proxy; goods remain the real composition
access = accessFromParts(needsMet, comfort, variety, infrastructure, floorNeeds)
access = max(accessFloor, access)
```

The exact comfort/variety proxy is a calibration detail; the important part is that **access is local**,
not centrally allocated.

### 7.1 Unrest

```
shortageUnrest = shortageRatio × UNREST_SCALE
sizeUnrest     = max(0, log10(peopleMillions / REFERENCE_PEOPLE)) × SIZE_UNREST
unrest = clamp((shortageUnrest + sizeUnrest) × polityProfile.unrestMultiplier, 0, 1)
```

- Unrest lowers stability and can feed Living World events.
- It is not a polity-wide debt. A deficit system is a local problem.
- A post-scarcity access floor reduces the **stability** effect of a given shortage, but the resource
  shortage still exists and is still visible.

### 7.2 Post-scarcity floors

Keep the current idea, but make the floor part of the polity profile:

| Polity type | Needs floor | Access floor | Unrest multiplier |
|---|---:|---:|---:|
| Imperium / command | 0.80 | 0.65 | 1.10 |
| Grimdark / command | 0.70 | 0.50 | 1.25 |
| Federation / post-scarcity | 0.90 | 0.80 | 0.85 |
| Union / post-scarcity | 0.95 | 0.85 | 0.75 |
| Hive / post-scarcity | 0.90 | 0.80 | 1.00 |

The floors affect access and stability, not the resource ledger. Capacity is still spent; a floor is a
policy guarantee, not free output. A nicer government buys peace with a higher floor, not with infinite
capacity.

---

## 8. Polity pool and expenses

```
polityGross   = Σ system.gross
polityUpkeep  = Σ system.localUpkeep
polityFriction = Σ system.friction
polityNet     = Σ system.net
```

The polity pool is `polityNet`. It pays:

- fleet upkeep and naval over-cap penalties,
- starbase upkeep and over-cap penalties,
- court/legitimacy,
- public works and projects,
- research/development costs,
- any polity-level stockpile or reserve.

The four budget shares become **spending priorities** for the pool, not an allocation sent down to
systems. If the pool cannot cover a priority:

- fleet readiness/upkeep falls,
- projects delay,
- stability/cohesion suffers,
- the treasury/reserve draws down.

The state does **not** pay routine local upkeep. A system in deficit does not receive a central transfer;
it suffers its local shortage.

---

## 9. Forces and caps

### 9.1 Local garrison

Garrison upkeep is part of local upkeep. A system with more local defence pays more before sending net.

### 9.2 Fleets and starbases

Fleet and starbase upkeep is polity-level, paid from the pool.

Over-cap penalties are steep and progressive:

```
navalOver = max(0, usedNaval / navalCap − 1)
fleetUpkeepMultiplier = 1 + NAVAL_OVERCAP_PENALTY × navalOver²

starbaseOver = max(0, usedStarbases / starbaseCap − 1)
starbaseUpkeepMultiplier = 1 + STARBASE_OVERCAP_PENALTY × starbaseOver²
```

Start with penalties around `1.5–2.0` at 100% over cap, so going over is painful but not instantly fatal.
`Military.getUpkeep` for non-market states reads the polity pool and these multipliers, not a budget
share.

The caps above are provisional. Fleet size in standard hulls, priced from worlds and capacity, is
planned in [astral-fleet-support.md](astral-fleet-support.md).

### 9.3 Equipment

`Military.getEquipped` currently reads goods consumption. Keep that bridge where possible:

- The local allocator writes `kept` deals for military goods and food.
- If a system cannot afford them, its equipment readiness falls.
- If the goods run is later removed for non-market worlds, equipment must move to a readiness scalar.

The first implementation should keep the goods bridge to avoid a second simultaneous rewrite.

---

## 10. Empire size

```
empireSize = systems
  + colonies × COLONY_WEIGHT
  + districts × DISTRICT_WEIGHT
  + peopleMillions × POP_WEIGHT
```

```
overhead = max(0, empireSize − empireSizeThreshold) × empireSizeRate
```

Empire size affects **all** of:

- technology/research cost (`× 1 + overhead`),
- project cost (`× 1 + overhead`),
- edict/policy cost (`× 1 + overhead`),
- stability/cohesion (`− overhead × STABILITY_OVERHEAD`).

It does not reduce raw system production. A large empire keeps its output but pays more to govern,
research and hold together.

Polity profiles set the threshold and rate:

- Imperium: high threshold, low rate.
- Federation: low threshold, higher rate, but higher access floors.
- Hive: high threshold, low cohesion penalty.
- Corporate: low threshold for projects, higher logistics friction.

Provisional starting profile values:

| Profile | `adminFriction` | `empireSizeThreshold` | `empireSizeRate` | `unrestMultiplier` |
|---|---:|---:|---:|---:|
| Imperium | 0.06 | 120 | 0.004 | 1.10 |
| Grimdark | 0.10 | 80 | 0.006 | 1.25 |
| Federation | 0.12 | 90 | 0.006 | 0.85 |
| Union | 0.14 | 100 | 0.005 | 0.75 |
| Hive | 0.08 | 140 | 0.004 | 1.00 |
| Corporate | 0.10 | 70 | 0.007 | 1.05 |

These are starting points for calibration, not locked values.

---

## 11. Data model

### 11.1 New computed ledgers

```ts
export interface SystemEconomyLedger {
  burgId: number;
  stateId: number;
  mode: EconomyMode;
  people: number;
  peopleMillions: number;
  productivity: number;
  gross: number;
  frictionRate: number;
  friction: number;
  distributable: number;
  upkeep: {
    population: number;
    infrastructure: number;
    garrison: number;
    station: number;
    total: number;
  };
  upkeepPaid: number;
  shortage: number;
  net: number;
  stockpile: number;
  access: number;
  unrest: number;
  consumption?: Record<number, number>;
}
```

```ts
export interface PolityEconomyLedger {
  stateId: number;
  mode: EconomyMode;
  gross: number;
  friction: number;
  upkeep: number;
  net: number;
  pool: number;
  spent: number;
  reserve: number;
  empireSize: number;
  overhead: number;
  navalCap: number;
  navalUsed: number;
  starbaseCap: number;
  starbaseUsed: number;
  shortage: number;
}
```

### 11.2 Persistence

- Computed ledgers are cached per run like `CommandLedger`; they are not authoritative save data.
- Persistent local state:
  - `burg.economy.stockpile`
  - `burg.economy.unrest`
- Persistent polity state:
  - `state.economy.polityPool` (or reuse `treasury` for the non-market reserve)
  - `state.economy.reserve`
- Add optional fields with migration in `auto-update.ts`; old saves start at zero stockpile/unrest.

### 11.3 Module layout

| Module | Responsibility |
|---|---|
| `src/model/economy/system-economy.ts` (new) | gross, friction, upkeep, shortage, net, access, unrest |
| `src/model/economy/system-upkeep.ts` (new) | local goods allocation, kept deals, consumption |
| `src/model/economy/polity-economy.ts` (new) | aggregate net, pool, expenses, empire size |
| `command-ledger.ts` | capacity helpers, legacy bridge; eventually deprecated for non-market |
| `command-orders.ts` | replaced by `system-upkeep.ts`; keep a thin compatibility wrapper during migration |
| `production-generator.ts` | run `SystemEconomy.compute()` and `SystemUpkeep.allocateLocal()` after the physical run |
| `prosperity.ts` | local access and post-scarcity floors |
| `military-generator.ts` | local garrison, polity fleet upkeep, caps |
| `living-generator.ts` | bank local/polity reserves, unrest, shortages |
| `economy-overview.ts` | system waterfall and polity pool |

### 11.4 Run order

```
Production.regenerate()
  → physical goods run (market and composition)
  → SystemEconomy.compute()
  → SystemUpkeep.allocateLocal()   // kept deals for local needs
  → PolityEconomy.compute()        // net, pool, caps, empire size
  → Prosperity / Stability / Military read the new ledgers
```

`CommandOrders.allocate()` is no longer called for non-market systems. `StateOrders` and `Taxes.collect`
remain skipped for non-market states.

---

## 12. UI

### 12.1 System Capacity dialog

Replace the current command cards with a waterfall:

```
People            12.4M
Productivity      ×1.8
Gross             22.3
− Friction         3.1
= Distributable   19.2
− Upkeep          12.1
= Net              7.1
```

Then:

- local stockpile and shortage,
- access and unrest,
- local upkeep components,
- what the system imported / lacked,
- post-scarcity floor if any.

### 12.2 Polity view

- Net contributions by system.
- Polity pool, spent, reserve.
- Fleet/starbase cap and over-cap penalty.
- Empire size and overhead.
- Stability/cohesion pressure.
- No “extraction” and no “allocation down”.

### 12.3 Star Systems overview

- Add **Net**, **Upkeep**, **Shortage/Unrest** columns.
- Wealth remains a dash for non-market systems.
- Product/Prosperity/Balance/Wealth open the system dialog.

### 12.4 CSV

- System Capacity CSV: people, gross, friction, distributable, upkeep, net, shortage, access, unrest.
- State CSV: pool, net, overhead, empire size, cap penalties.
- Faction CSV unchanged except influence already delivered.

---

## 13. Phases

### Phase A — Shadow system ledger

- Implement `SystemEconomy.compute()` with the new formulas.
- Run it alongside the current command ledger; do not change behavior.
- Add calibration output and tests.
- **Exit:** both ledgers exist; market and non-market behavior unchanged.

### Phase A delivery notes

- `SystemEconomy` (`src/model/economy/system-economy.ts`) computes the shadow people-scaled ledger after each
  production run: people, productivity, gross, friction, distributable, local upkeep, shortage and net.
  It reads only and spends nothing, so current command behavior is unchanged.
- Production now calls `SystemEconomy.refresh()` after command allocation and cross-mode trade. The ledger
  covers non-market systems only and stays out of `pack` and the saved run.
- Local friction uses reach, corruption tendency and the polity profile's admin friction. Local upkeep
  starts with population needs and infrastructure; garrisons and stations are Phase C.
- Post-scarcity access floors and unrest use a per-polity profile.
- `DEFAULT_POLITY_ECONOMY_PROFILES` (`src/data/astral-economy-profiles.ts`) supplies Imperium, Grimdark,
  Federation, Union, Hive and Corporate starting values.
- `options.map.astralEconomy.profiles` stores map overrides in the `.map` settings block; absent entries use
  the defaults.
- The Astral Editors tab has an **Empire Size Profiles** table editor (`src/shell/tabs/empire-size-profiles-editor.ts`)
  for admin friction, size threshold, size overhead, unrest, needs floor and access floor, with reset and CSV.
- Tests: `system-economy.test.ts` (people scaling, friction/upkeep/net, shortage, floor, market skip),
  `polity-profiles.test.ts` (merge, clamp, reset, state mapping) and the editor test (edit/reset).

### Phase B — People-scaled gross and local upkeep

- Switch non-market gross to `people × productivity`.
- Implement local upkeep, friction, shortage and net.
- Implement `SystemUpkeep.allocateLocal()` and write local kept deals.
- Keep polity expenses on the old command ledger temporarily, fed by net.
- **Exit:** a system’s net is local-first; a deficit is a local shortage; market unchanged.

### Phase B delivery notes

- `SystemUpkeep.allocateAll()` spends each non-market system's local budget on its own demand
  categories first and writes `kept` deals. `CommandOrders.allocate()` is no longer called by production;
  the module remains for legacy tests and Phase C removal.
- Local allocation is measured in economic population: actual system people / 1M for non-market systems.
  `Prosperity.demandPopulationForBurg()` and `Accounts` use the same measure, so local kept deals and
  prosperity targets stay in one unit.
- Local goods cost replaces the fixed upkeep payment: `net = distributable − local goods paid −
  infrastructure paid`, and a need the budget cannot cover becomes `shortage`.
- The old `StateCommandLedger` still computes polity expenses and provision for now; the new net is reported
  but is not yet the state budget source. Phase C replaces that with the polity pool and force costs.
- Tests: `system-upkeep.test.ts` (local kept deals, local shortage, market skip), plus the existing
  prosperity/production/full economy suites.

### Phase C — Polity pool and force costs

- Replace central allocation with the polity pool.
- Budget shares become pool priorities.
- Rework fleet/starbase upkeep and caps.
- **Exit:** no central allocation down; fleet over-cap penalties work.

### Phase C delivery notes

- `PolityEconomy` (`src/model/economy/polity-economy.ts`) aggregates each non-market polity's system
  ledgers into `gross`, `friction`, `upkeep`, `net`, `pool` and `available`. Budget shares now allocate
  that pool; overcommitted shares are scaled down and the rest remains reserve.
- `StateCommandLedger` is now sourced from the pool for non-market states: capacity is gross, extraction is
  net pool, leakage is local friction, allocation/effective are pool priorities, access is people-weighted
  system access, and shortfall is system shortage. The old extraction path remains only as a fallback
  before a system run exists.
- Starbase upkeep is deducted from the pool. Naval and starbase caps produce progressive over-cap
  multipliers; `Military.getUpkeepNeed` raises the fleet need when over naval capacity, and
  `Military.getUpkeep` reads the pool's military priority.
- `CommandOrders` is legacy only: production uses `SystemUpkeep` and `PolityEconomy`, not central
  allocation.
- Tests: `polity-economy.test.ts` (pool aggregation, pool-fed command ledger, over-cap multiplier, market
  skip), plus the updated military upkeep test.

### Phase D — Empire size, profiles, floors, unrest

- Add empire size and overhead affecting all costs and stability.
- Add polity profiles (Imperium, Federation, Hive, Corporate, Grimdark).
- Move post-scarcity floors to the profile.
- Add unrest and stability/cohesion effects.
- **Exit:** large empires pay more to govern; nicer governments have higher floors and steadier stability.

### Phase D delivery notes

- `PolityEconomy` now exposes `empire`: size from systems, colonies, districts and people; the profile's
  threshold and rate produce `overhead`, `costMultiplier` and `stabilityPenalty`.
- `StateCommandLedger` carries `empireSize`, `overhead`, `costMultiplier` and people-weighted `unrest` for
  future views.
- Stability gains explicit **Empire size** and **Unrest** parts. Overhead and unrest are people-weighted
  from the system ledgers; profiles still set the post-scarcity floors and access.
- Public works pay the empire cost multiplier when their treasury cost is checked and spent, so a large
  empire pays more for the same project.
- Polity profiles already drive admin friction, thresholds/rates, unrest, needs floors and access floors.
- Tests: `polity-economy.test.ts` (empire overhead), `stability.test.ts` (overhead/unrest parts), plus
  the stability overview and existing suite.

### Phase E — UI, CSV, docs, calibration

- System waterfall and polity pool UI.
- CSV columns.
- Docs and wiki.
- Calibrate on Astral Trek, Imperium, Verse and Grimdark maps.
- **Exit:** docs explain the model; numbers sit in the calibration bands.

### Phase E delivery notes

- The state command dialog now shows the system-first cards — gross, friction, net pool, spent, reserve,
  access, unrest, empire size, supply, stockpile and hard currency — plus **Pool**, **Budget priorities**,
  **Forces** and **Empire** panels and a per-system net/upkeep/shortage contribution list.
- The **System Capacity** dialog shows the waterfall: people, productivity, gross, friction, distributable,
  local upkeep components, net, shortage, access and unrest. The polity panels use the pool, force caps and
  empire overhead.
- The Star Systems overview adds **Net**, **Upkeep** and **Unrest** columns.
- System Capacity CSV exports the local waterfall and polity totals. State CSV adds pool, net, reserve,
  empire size/overhead and force caps.
- The domain model, Economy wiki and Astral guide are rewritten around local-first system production and
  the polity pool.
- Calibration constants remain the first-pass values in §14; the UI now exposes the values needed to
  measure and tune them on real maps. Phase F (vassals) is the remaining proposed step.

### Phase F — Vassals (later)

- Subject contract, share of net, no empire-size drag.
- Out of scope for this plan.

---

## 14. Calibration targets

First-pass targets, to be measured on real maps:

| Metric | Command | Post-scarcity |
|---|---:|---:|
| Net / gross | 0.30–0.60 | 0.40–0.70 |
| Local shortage systems | 5–20% | 0–10% |
| Unrest | 0.05–0.30 | 0–0.15 |
| Polity overhead at threshold | 0 | 0 |
| Fleet over-cap penalty at +100% | 2–3× | 2–3× |
| Access floor | 0.65–0.80 | 0.80–0.95 |

Constants to tune:

- `BASE_PRODUCTIVITY`
- `CAPACITY_PER_MILLION`
- `NEEDS_COST` (derived from the goods catalogue)
- `SIZE_UPKEEP_DRAG`
- `REACH_RATE`, `CORRUPTION_RATE`, `MAX_FRICTION`
- `GARRISON_UPKEEP`, `STATION_UPKEEP`
- `NAVAL_OVERCAP_PENALTY`, `STARBASE_OVERCAP_PENALTY`
- `empireSizeThreshold`, `empireSizeRate`
- polity profile floors and multipliers

---

## 15. Tests

- `system-economy.test.ts`
  - 10× people → 10× gross, all else equal.
  - development raises gross.
  - reach/corruption/admin reduce distributable.
  - local upkeep and shortage.
  - net is zero when distributable is below upkeep.
- `system-upkeep.test.ts`
  - local allocation writes kept deals and consumption.
  - a shortage leaves unmet needs.
  - no central allocation is called.
- `polity-economy.test.ts`
  - polity pool is the sum of net.
  - expenses draw from the pool.
  - fleet/starbase over-cap multipliers.
  - empire size affects all costs and stability.
- `prosperity.test.ts`
  - local access from shortage/surplus.
  - post-scarcity floors by polity profile.
- `living-generator.test.ts`
  - local stockpile banking and drawdown.
  - unrest and stability feedback.
- `military-generator.test.ts`
  - local garrison vs polity fleet upkeep.
  - over-cap penalties.
- UI/CSV tests for the waterfall, dash, and columns.
- Market regression: fantasy, Sword & Planet and market Astral maps unchanged.

---

## 16. Risks and open questions

- **Equipment bridge.** Keeping `Military.getEquipped` on kept deals is the low-risk path; removing the
  goods run for non-market systems would require a second rewrite.
- **Scale calibration.** `1 capacity per million people` may produce numbers far larger than today’s
  credits; the calibration constants must be tuned before switching behavior.
- **PeopleAtOne.** Production now scales with actual people, so changing the setting’s people scale
  changes the economy. That is intended, but it needs cross-setting calibration.
- **Performance.** One ledger per burg and per state is cheap; the local allocator must stay O(goods)
  per system, not a new market run.
- **Old saves.** Stockpile/unrest fields need optional migration. Old command ledgers can be recomputed
  on load.
- **Vassals later.** Do not bake vassal taxes into the first model; leave a `subjectShare` hook.
- **Open:** exact specialization factor, whether the four budget shares survive as pool priorities,
  whether local stockpiles are per system or pooled per province, and the final polity profile table.
