# Plan — Astral Economy Modes: Market, Command and Post-Scarcity Ledgers

**Status:** Phases 0–6 delivered; system dialog and post-scarcity coherence follow-ups delivered
**Goal:** Keep the FMG market economy for fantasy and Sword & Planet, and give galactic polities a
**logistics/allocation ledger** that fits their fiction. A polity runs in one of three **economy modes**:
`market` (credits, prices, taxes, treasuries — today's model), `command` (one capacity pool, extraction,
allocation, leakage, supply, access, reserves) or `post-scarcity` (the same ledger with near-universal
access and minimal leakage). The physical economy — goods, production, routes, needs, infrastructure —
stays; only the accounting layer changes. The headline concepts stay: Prosperity, Corruption, Stability,
Wealth, Upkeep. Under the hood they are read from the mode's ledger.

**Branch:** `astral-factions-characters`
**Companions:** [economy.md](../domain/economy.md), [faction-personnel.md](faction-personnel.md),
[astral-goods.md](astral-goods.md), [system-population.md](system-population.md),
[astral-system-economy.md](astral-system-economy.md)

---

## 1. Why the Astral economy needs modes

Today Astral runs the FMG market day with a sci-fi coat: 32 commodities in tons, credits (⚡) or
exajoules (💠), market prices, tariffs, state budgets in credits, corruption as pocketed cash, stashes and
faction income. `applyAstralMoneyUnit()` (`src/controllers/astral-mode.ts:268`) only swaps the unit;
`sector-autarky.ts` bends the market model (domestic goods auto-supplied, crisis factors, seeded feedstock).
That is a good fit for a frontier sector. It is the wrong model for a galactic polity:

| FMG assumption | Galactic reality |
|---|---|
| One universal currency | Credits are a frontier convention, not the Empire's operating ledger |
| Prices form in markets | A handful of systems per market cannot meaningfully price 32 goods |
| A treasury is cash | An imperial treasury is a claim on output, not a bank balance |
| Corruption is pocketed cash | It is diverted allocations, patronage and bureaucratic leakage |
| Stash is crown jewels | At sector scale it is strategic reserves, relic tech, cultural archives |
| Factions earn credits | They accrue influence, logistics and favors |
| Bankruptcy disbands armies | A post-scarcity Federation suffers supply crises, not debt |

The physical layer is good and worth keeping. The accounting layer is the part that feels wrong.

---

## 2. Locked decisions

1. **Per polity.** `EconomyMode` is a property of each state, not of the map. A setting supplies a
   default; the States editor can override it per polity. This allows a command core, a post-scarcity
   Federation and a market frontier on one map.
2. **Wildlands keep credits.** The neutral lands, unclaimed systems and frontier polities stay `market`.
   Credits remain a real layer for them, and for black-market/frontier trade at the boundary of a command
   polity.
3. **One capacity pool.** No separate energy/minerals/manpower stockpiles. A command or post-scarcity
   polity has one scalar **capacity** index; the four allocation buckets are its only division.
4. **Setting mapping.** Fantasy and Sword & Planet stay `market`. Astral Trek, Astral Relay and Verse are
   `mixed` (per-polity derivation). Astral Imperium and Grimdark are `command`. The default is a setting
   pack field, not a hard-coded map flag.
5. **Keep the physical run.** `Production.regenerate()` keeps producing goods, deals, routes and needs.
   Non-market modes read that run and account for it differently; they do not replace it.
6. **Keep the headline concepts.** Prosperity, Corruption, Stability, Wealth and Upkeep keep their names.
   In non-market modes their inputs come from the command ledger: Prosperity ← Access, Corruption ←
   Leakage, Stability ← access/supply/legitimacy, Wealth ← capacity per capita, Upkeep ← allocated
   military capacity.
7. **No new production dependencies.** The ledger is computed from existing pack data and cached like
   `Accounts`.

---

## 3. What exists today (audit)

| Piece | Where | What it does today | What changes |
|---|---|---|---|
| State finance | `StateFinance` (`states-generator.ts:92`), `noFinance()` | sales/poll tax, market fee, budget, collected, spent, pocketed, treasury, stash, tariffs | gains `mode` and a nested `command` ledger; market fields stay |
| State accounts | `Accounts.ofState` (`accounts.ts:67`), `getBudget` (`:136`) | product, wealth, prosperity, taxes, budget | mode-aware figures: capacity/extraction/leakage/reserve |
| Prosperity | `Prosperity` (`prosperity.ts`) | needs, comfort, variety, infrastructure from demand/kept deals | read allocations in non-market modes; post-scarcity access floor |
| Corruption | `Corruption` (`corruption.ts`) | share of spending pocketed, curbed by administration | leakage rate over allocated capacity; same curb shape |
| Stability | `Stability.getProvinces` (`stability.ts:66`) | prosperity, court, army, remoteness, diversity, corruption, burden | burden/corruption inputs switch by mode |
| State orders | `StateOrders` (`state-orders.ts`) | spends tax money at markets, buying goods | non-market allocation from the polity's own supply |
| Money formatting | `formatPrice`/`getMoneySymbol` (`units.ts:97`) | credits ⚡ / exajoules 💠 | mode-aware capacity formatting |
| Economy terms | `EconomyTerms` (`economy-view.ts:55`) | tooltips branch on `isAstral()` | branch on mode; capacity/extraction/leakage/supply/access/reserves |
| State budget editor | `state-budget-editor.ts:179` | sales/poll tax, market license, budget, corruption, tariffs | mode selector; extraction rate; allocation/leakage; trade restrictions |
| State economy overview | `economy-overview.ts` | product, wealth, taxes, budget, prosperity | non-market cards: capacity, extraction, allocation, leakage, supply, access, reserves |
| Burg economy overview | `burg-economy-overview.ts` | production, consumption, treasury, balance | non-market: redirected to the System Capacity dialog |
| Markets | `markets-overview.ts`, `market-overview.ts` | stock, price, margin, deals | non-market: throughput/supply; no credit prices |
| States editor | `states-editor.ts:169` columns | treasury, tax burden, corruption, prosperity, product, wealth | mode column; mode-aware figures |
| Living economy | `Living.stepEconomy` (`living-generator.ts:2837`) | regenerates, settles debt | bank capacity; supply crisis instead of debt |
| Stash | `living-stash.ts:284` `stateDailySurplus` | surplus from collected − pocketed − spent | non-market surplus from extraction − allocated − leaked |
| Factions | `living-faction-economy.ts`, `Faction.treasury` | credit income and expenses | mode-aware: influence/logistics ledger |
| Astral mode | `applyAstralMoneyUnit` (`astral-mode.ts:268`) | credit/exajoule by post-scarcity count | `applyAstralEconomyMode`; mode derivation |
| Sector autarky | `sector-autarky.ts` | domestic goods auto-supplied, crisis factors | becomes the domestic/strategic supply layer |
| System profile | `StatProfile` (`system-stats.ts:32`), `forState` | product, tax burden, corruption, treasury | add mode/capacity/extraction/reserve; mode-aware burden/treasury |
| Persistence | `PolityPolicySchema` (`world-persistence.ts:132`), `auto-update.ts` | saves taxes/budget/treasury | optional mode/command fields; migration |
| Units editor | `units-editor.ts:105` | money unit selector | non-market: capacity index note; money unit irrelevant |

---

## 4. The model

### 4.1 Modes

| Mode | Fits | Money | Ledger |
|---|---|---|---|
| `market` | Fantasy, Sword & Planet, neutral lands, frontier polities, black markets | Credits | Today's FMG model, unchanged |
| `command` | Empire, Imperium, Romulan-style autocracy, feudal galactic empires | None domestically; requisition and tithe in kind | capacity → extraction → allocation → leakage → supply/access → reserves |
| `post-scarcity` | Federation, Verse archilects | None; energy/compute/attention | capacity → access → coordination; minimal leakage |

`mixed` is a **setting default**, not a fourth mode: each polity derives `market`, `command` or
`post-scarcity` from the setting, its regime and whether it is frontier/wildland.

### 4.2 The command ledger

One scalar per polity, in **base-value units** (the goods' `value`, not market prices). This keeps the
existing money constants (`ADMINISTRATION_NEED`, `PROVISION_NEED`, `UPKEEP_COST`) transferable: one
capacity point is roughly one credit at base prices.

```
capacity   = Σ outputValue × (0.5 + development/100) × (1 − 0.5 × remoteness) × (1 − 0.5 × diversity)
extraction = capacity × extractionRate
allocated[e] = extraction × budget[e] / 100
leakageRate = corruption × (1 − ADMIN_CURB × adminProvision)
leaked[e]   = allocated[e] × leakageRate
effective[e] = allocated[e] − leaked[e]
supply     = ownShare × (1 − routeRisk) + (1 − ownShare) × (1 − blockadeRisk)
access     = needs/comfort/variety from allocated consumption (Prosperity, mode-read)
surplus    = extraction − Σ effective[e]        // output left this run; unused capacity is lost
stockpile += surplus                            // stored output, not stored capacity
shortfall  = max(0, allocated − currentOutput − stockpile)
```

- **Capacity** is an index of mobilizable output, not a currency. It is not transferable between
  polities and is not shown with a money symbol.
- **Extraction** is the share of its systems' output the center can claim (tithe, requisition,
  allocation claim). It replaces sales/poll tax.
- **Allocation** reuses the four budget buckets. `corruption` is the leakage rate.
- **Leakage** is diverted capacity, curbed by administration. Same shape as `Corruption.curb`, different
  unit.
- **Supply** is physical: own production vs imports, route risk, blockade/embargo friction. Tariffs and
  embargoes remain, read as trade restrictions rather than revenue.
- **Access** is Prosperity measured from allocated consumption. Post-scarcity adds a needs floor.
- **Surplus** is output left after the run's allocation. Unused capacity itself is lost.
- **Stockpile** is stored output, not stored capacity: a granary that can cover a later allocation
  shortfall. A shortfall is a **supply crisis**, not debt.

### 4.3 Concept mapping

| FMG concept | Market | Command | Post-scarcity |
|---|---|---|---|
| Money | Credits | Requisition / tithe in kind | None; energy/compute |
| Treasury | Cash reserve | Output stockpile | Strategic output stockpile |
| Taxes | Sales/poll tax | Extraction rate | Allocation claim |
| Budget | % of taxes | % of extraction | % of extraction |
| Corruption | Pocketed cash | Leakage | Bureaucratic drag |
| Trade | Market deals | Supply convoys | Replicator distribution |
| Prices | Supply/demand | Priority and scarcity | Abundance |
| Prosperity | Consumption | Access and rations | Access and quality of life |
| Stability | Prosperity + court + army | Cohesion + supply + legitimacy | Cohesion + legitimacy |
| Stash | Crown jewels | Strategic reserves | Art and culture archives |
| Wealth | Product per person | Capacity per capita | Access index |

### 4.4 Post-scarcity

The same ledger, with different defaults:

- `extractionRate` high (basic needs are claimable), but only a share is spent on public projects.
- `access` has a needs floor (e.g. 0.9); luxury and variety still come from allocation.
- `leakageRate` is "bureaucratic drag": low, but not zero.
- `supplySecurity` is high; the constraint is coordination and political will, not scarcity.
- The starting 30-day buffer is a stockpile of **output** (30 days of current allocation), never 30
  days of capacity.
- Stability leans on legitimacy, access and low drag; extraction is not a burden.

### 4.5 Market and mixed

- `market`: every existing path is unchanged. `effectiveEconomyMode(state) === "market"` is a no-op for
  the new code.
- `mixed`: per-polity derivation. Neutral lands and frontier/wildland polities are `market`; core polities
  follow `classifyAstralRegime`: `postScarcity` → `post-scarcity`, otherwise `command`. The frontier rule
  is a calibration knob (`isFrontierPolity`, §9).

---

## 5. Data model

```ts
export type EconomyMode = "market" | "command" | "post-scarcity";

export interface StateCommandLedger {
  capacity: number;                 // daily mobilizable output, base-value units
  extractionRate: number;           // 0..1
  extraction: number;               // capacity × extractionRate
  allocated: Record<Expense, number>;
  leaked: number;                   // capacity lost to leakage
  effective: Record<Expense, number>;
  provision: Record<Expense, number>;
  surplus: number;                  // output left after allocation; unused capacity is lost
  stockpile: number;                // stored output that can cover a later shortage
  shortfall: number;                // allocation neither output nor stockpile covered
  supplySecurity: number;           // 0..1
  access: number;                   // 0..1
  consumed?: Record<Expense, Record<number, number>>;
}

export interface StateFinance {
  // existing fields unchanged
  mode?: EconomyMode;               // explicit override; absent derives from setting/regime
  command?: StateCommandLedger;     // present only for non-market modes
}
```

- `mode` is optional so old saves and fantasy maps need no change. `effectiveEconomyMode(state)` derives
  it when absent; the States editor writes an override.
- `command` is optional and recomputed from the last run. It is not authoritative for market states.
- `SettingPack` gains `economy?: "market" | "command" | "post-scarcity" | "mixed"`; absent means
  `market`.
- `StatProfile` gains `economyMode`, `capacity`, `extraction`, `reserve`; `taxBurden`/`treasury` become
  mode-aware (extraction burden / reserve).
- `SystemOriginContext` (`src/types/planetary.ts`) gains `capacity?`/`reserve?` and a mode, so a world
  adopted from a command system does not read sector credits as its own treasury.
- `PolityPolicySchema` (`world-persistence.ts:132`) gains the optional fields. `auto-update.ts` migrates:
  derive `mode`; if non-market and `command` is missing, compute from the last run or zero it.

---

## 6. Computation

### 6.1 Capacity

`CommandLedger.ofState(stateId)` reads the state's burgs and rural cells:

```
outputValue = Σ (burg.production units × good.value) + Σ (rural output units × good.value)
capacity    = Σ outputValue × developmentFactor × reachFactor × loyaltyFactor
```

- `good.value` is the base value, not the market price: stable, catalog-defined and already used for
  calibration.
- `developmentFactor = 0.5 + Development.ofCell(cell)/100`.
- `reachFactor = 1 − 0.5 × Corruption.getProvinces(state)[province].remoteness`.
- `loyaltyFactor = 1 − 0.5 × province.diversity`.
- Cache keyed on `pack.deals`, `Pack.revision`, `pack.states`, `pack.burgs`, like `Accounts`.
- Only computed for non-market states; market states skip it.

### 6.2 Extraction and allocation

- `States.defineExtractionRate(state)` sets the default:
  - command: `0.45` base, `+0.10` autocracy/despotism, `−0.05` republic/union;
  - post-scarcity: `0.75`;
  - market: unused.
- `extraction = capacity × extractionRate`.
- `allocated[e] = extraction × budget[e] / 100`; the four shares stay whole percents and may sum past
  100 (over-allocation draws the reserve down).
- `command.allocated` is separate from `state.economy.spent` so market settings survive a mode switch.

### 6.3 Allocation of goods

`StateOrders` buys with money at markets; that is wrong for a command polity. Add a thin
`CommandOrders` allocator:

- Reads `EXPENSE_NEEDS` (the same needs per bucket).
- Draws goods from the polity's own production and imports, by priority: military, administration,
  infrastructure, court. It does not use market prices, margins or taxes.
- Records allocations as `kept` deals at base value (price 0) so `Prosperity`, `Accounts` and
  `Military.getEquipped` can read them without a parallel indexing path.
- Writes `command.consumed[expense][goodId]` for the dialog and CSV.
- If a good is short, the allocation is short; that feeds `access` and `supplySecurity`.

Alternative considered: run `StateOrders` in a "requisition" mode with capacity as money and base values
as prices. It reuses more code but still routes through `Trade` and market margins, which is the thing we
are trying to stop pretending. `CommandOrders` is the recommendation.

### 6.4 Leakage

```
adminProvision = effective.administration / (ADMINISTRATION_NEED × people)
leakageRate    = corruption × (1 − ADMIN_CURB × adminProvision)
leaked[e]      = allocated[e] × leakageRate
```

`ADMINISTRATION_NEED` and `ADMIN_CURB` are reused from `corruption.ts` (export them, or move them to a
shared economy constants module); capacity is in base-value units, so the constants transfer.
`Corruption.curb` can be generalized to take a capacity base, or `CommandLedger.leakage` can mirror its
solve.

### 6.5 Supply security

```
ownShare     = own consumption value / total consumption value
routeRisk    = min(1, average route cost / ROUTE_RISK_TOP)
blockadeRisk = share of imports under embargo or high tariff
supplySecurity = ownShare × (1 − routeRisk) + (1 − ownShare) × (1 − blockadeRisk)
```

- `own` vs `imported` comes from `pack.deals` and `burg.production`.
- `routeRisk` uses `TradeRoutes`/route costs; `blockadeRisk` reads the state's tariff rules and
  diplomacy.
- This is a 0..1 index; it feeds stability and access.

### 6.6 Access

`Prosperity` already measures needs, comfort, variety and infrastructure. In non-market modes:

- Read `demand`/`kept` deals as allocations (the same tuples, different narrative).
- `access` is the people-weighted prosperity of the polity.
- Post-scarcity applies a needs floor (`max(needs, 0.9)`) and keeps comfort/variety from allocation.
- The headline stays **Prosperity**; the tooltip says it is access to allocated goods.

### 6.7 Stability

Keep the formula shape; switch the inputs by mode:

| Part | Market | Command / post-scarcity |
|---|---|---|
| Prosperity | consumption | access |
| Court | court provision | legitimacy allocation provision |
| Army | upkeep from spent military | upkeep from effective military allocation |
| Remoteness | province remoteness | same |
| Diversity | province diversity | same |
| Corruption | curbed pocketed share | curbed leakage rate |
| Burden | taxes / product | extraction / capacity |

`Stability` gains a mode-aware input helper; the parts and weights stay.

### 6.8 Stockpiles and supply crisis

- `surplus = extraction − Σ effective[e]` per run: output left after allocation. Unused capacity itself
  is lost; the Living World banks `surplus × 90` into the **stockpile** of output each season.
- A run's allocation first draws on current production and imports, then on the stockpile. A
  **shortfall** is what neither covered; it raises a **supply crisis**: stability penalty, military
  upkeep penalty, attrition. It never becomes a credit debt.
- `stateDailySurplus` for non-market states returns `surplus`; the stash target and splendor logic reuse
  it.
- The stash becomes **strategic reserves** of output: rare materials, relic tech, cultural archives. The
  composition labels change; `sellStash` becomes "mobilize reserves" and credits the stockpile, not
  `treasury`.

---

## 7. UI

### 7.1 Terms and formatters

- `EconomyTerms` gains mode-aware definitions: capacity, extraction, leakage, supply security, access,
  reserves. Existing tooltips keep their market text.
- `formatPrice` stays for credits. Add `formatCapacity(value)` and `formatValue(value, mode)`; use
  `formatValue` in state-specific views.
- `getMoneySymbol` stays global; non-market views use a capacity symbol (e.g. ⚙), not ⚡/💠.
- The Units editor notes that the money unit is irrelevant in non-market modes; the capacity index is
  the unit.

### 7.2 State budget editor

- Add an **Economy mode** selector at the top: Market / Command / Post-scarcity. Changing it writes the
  override, recomputes the ledger and refreshes the dialog; it does not regenerate the physical economy.
- Market: unchanged.
- Command/post-scarcity:
  - Revenue block becomes **Extraction**: extraction rate (%), capacity, extraction, adjustments.
  - Expenses block keeps the four shares and corruption, but the amounts are capacity, not credits.
  - Day Balance becomes **Daily surplus**; a shortfall reads "supply crisis".
  - Tariffs become **Trade restrictions**: embargo and tariff rates still apply, but as supply friction,
    not revenue.
  - Effects keep Army upkeep, Corruption curbed, Infrastructure served, Court served.

### 7.3 State and province economy overviews

- Non-market top cards: Capacity, Extraction, Allocation, Leakage, Supply security, Access, Stockpile.
- Prosperity, Stability, Wealth stay; Wealth is capacity per capita in non-market modes.
- No credits, no treasury, no tax burden.
- Province cards show supply/access and its share of the polity's capacity.

### 7.4 Burg economy overview

- Non-market: show output and allocation instead of money; hide treasury, balance, poll tax and market
  license. Production/consumption stay physical.

### 7.5 Markets

- Market polities: unchanged.
- Non-market: show throughput (units in/out), route capacity and supply share instead of stock price,
  margin and credit deals. A command polity's market is a logistics hub, not a price-setting market.

### 7.6 States editor

- Add an **Economy** column (mode selector) and mode-aware figures: for non-market states show Stockpile,
  Extraction burden, Leakage, Supply, Access instead of Treasury, Tax burden, Corruption.
- Footer averages handle mixed maps by averaging within each mode or showing "—".

### 7.7 System and world views

- `StatProfile`/`forState` expose mode, capacity, extraction and reserve.
- `SystemOriginContext` carries capacity/reserve, not just sector credits.
- World region `product` is mode-aware: a capacity contribution in non-market modes.

### 7.8 CSV and exports

- State/province CSVs add mode-specific columns; market columns stay for market states.
- Factions CSV follows phase 5.

---

## 8. Living World

- `Living.stepEconomy` (`living-generator.ts:2837`) keeps `Production.regenerate()`, then recomputes the
  command ledger for non-market states.
- `settleDebt` is skipped for non-market states. A negative reserve triggers `settleSupplyCrisis`:
  stability penalty, military upkeep penalty, attrition of the newest block.
- `stepStateStash` uses `stateDailySurplus`, which is mode-aware; stash labels/composition switch.
- `applyFactionTreasury` banks an influence reserve for non-market factions; market factions keep
  credits. `factionUpstreamIncome` reads command allocations instead of credit spending.
- `living-fiscal.ts` targets: replace sales/poll tax targets with `extractionRate` for non-market states;
  keep budget and corruption (leakage). `FiscalLock` gains `extractionRate`; tax lines are market-only.
- `Military.getUpkeep` reads `command.effective.military` in non-market modes; equipment still comes from
  allocated goods.

---

## 9. Setting packs

| Setting | `economy` | Per-polity derivation |
|---|---|---|
| Fantasy | `market` | all market |
| Sword & Planet | `market` | all market |
| Astral Trek | `mixed` | post-scarcity for post-scarcity cultures, command otherwise; frontier/wildlands market |
| Astral Imperium | `command` | command; frontier/wildlands market |
| Grimdark | `command` | command (feudal tithe); frontier/wildlands market |
| Verse | `mixed` | post-scarcity/command; frontier/wildlands market |
| Astral Relay | `mixed` | command/market; frontier/wildlands market |
| Near Future | `market` | all market (system pack) |

`isFrontierPolity(state)` is a calibration knob. First proposal: a polity with at most `FRONTIER_SYSTEMS`
systems (2) or without a capital is market; everything else follows the setting/regime. Neutral lands are
always market. The threshold is measured on real maps before it is fixed.

`effectiveEconomyMode(state)`:

```
if (!state.i || state.removed || state.form === "Anarchy") return "market";
if (state.economy.mode) return state.economy.mode;
const setting = getSettingPack(options.generation?.setting);
if (!setting.sciFi || setting.economy === "market" || setting.id === "swordAndPlanet") return "market";
if (isFrontierPolity(state)) return "market";
if (setting.economy === "post-scarcity") return "post-scarcity";
if (setting.economy === "command") return "command";
// mixed
return classifyAstralRegime(culture) === "postScarcity" ? "post-scarcity" : "command";
```

---

## 10. Phases

### Phase 0 — Mode model and setting defaults

**Files:** `src/data/settings/types.ts`, the setting packs, `src/model/economy/economy-mode.ts` (new),
`src/model/political/states-generator.ts`, tests `settings.test.ts`, `astral-mode.test.ts`.

1. Add `EconomyMode` and `SettingPack.economy`.
2. Add `effectiveEconomyMode(state)` and `isFrontierPolity(state)`.
3. Add `state.economy.mode` (optional) and the override setter on `States`.
4. Set the pack defaults from §9.

**Exit:** every setting derives the expected modes; fantasy and Sword & Planet are all market; the
override wins; neutral lands and anarchies are market.

### Phase 0 delivery notes

- `EconomyMode` lives in `src/types/economy.ts`; `SettingEconomy` and `SettingPack.economy` in
  `src/data/settings/types.ts`, with `getSettingEconomy()` in `src/data/settings/index.ts`.
- Pack defaults: fantasy, Sword & Planet and Near Future `market`; Trek, Relay and Verse `mixed`;
  Imperium and Grimdark `command`.
- `src/model/economy/economy-mode.ts` exports `ECONOMY_MODES`, `FRONTIER_SETTLEMENTS`,
  `isEconomyMode`, `isFrontierPolity` and `effectiveEconomyMode` (override → setting → frontier →
  regime).
- `StateFinance.mode` is optional; `States.setEconomyMode(id, mode?)` sets or clears the override.
  Absent mode derives from the setting, regime and frontier status, so old saves and fantasy maps need
  no migration.
- Tests: `economy-mode.test.ts`, `settings.test.ts` (pack defaults) and
  `states-generator.test.ts` (setter/clear/validation).

### Phase 1 — Shadow ledger and presentation

**Files:** `src/model/economy/command-ledger.ts` (new), `src/ui/economy-view.ts`,
`src/model/units.ts`, `state-budget-editor.ts`, `economy-overview.ts`,
`burg-economy-overview.ts`, `states-editor.ts`, tests.

1. Compute `StateCommandLedger` from the last run, without changing behavior.
2. Mode-aware terms and formatters.
3. Show capacity/extraction/allocation/leakage/supply/access/reserves in the state dialog; hide credits
   for non-market states.
4. Add the mode selector to the budget editor and the States editor.

**Exit:** non-market states show the command ledger and no credits; market states are pixel-identical;
fantasy and Sword & Planet unchanged.

### Phase 1 delivery notes

- `StateCommandLedger` and `StateFinance.command` are in `states-generator.ts`; `StateFinance.extractionRate`
  is the optional lever Phase 2 will edit.
- `src/model/economy/command-ledger.ts` computes capacity from base-value production, applies development,
  reach and loyalty, then extraction, allocation, leakage, supply security, access and a daily reserve.
  It caches per run and writes `state.economy.command`.
- `formatCapacity`, `formatValue` and the capacity symbol are in `model/units.ts`; `EconomyTerms` gained
  capacity/extraction/allocation/leakage/supply/access/reserve/mode terms (and `strategicReserves`).
- The state budget editor has a mode selector (default/market/command/post-scarcity), a command form with
  extraction, capacity, allocation, leakage and a daily reserve, and no credit rows. The mode row is
  hidden when the setting is pure market and the state has no override, so fantasy and Sword & Planet
  keep their exact budget form.
- The state economy dialog branches to a command view: capacity, extraction, allocation, leakage, supply,
  access, reserve and population cards, plus extraction/allocation/supply/reserve panels. Province dialogs
  branch to a capacity-share/access view. No credit lines are rendered for non-market states.
- The States editor has a hidden-by-default **Economy** column with a mode selector; treasury, burden,
  corruption, product and wealth cells read the command ledger for non-market rows. The footer average
  balance covers market states only.
- Market states keep their existing markup and figures. Tests: `command-ledger.test.ts`,
  `state-budget-editor.test.ts`, `economy-overview.test.ts`, `states-editor.test.ts` (mode selector).

### Phase 2 — Command ledger in the simulation

**Files:** `command-ledger.ts`, `command-orders.ts` (new), `state-orders.ts`, `corruption.ts`,
`stability.ts`, `military-generator.ts`, `living-generator.ts`, `living-stash.ts`, tests.

1. `CommandOrders` allocates goods from own supply and writes `kept` deals/consumption.
2. Leakage, supply security, access and reserve.
3. Stability, military upkeep and stash read the command ledger in non-market modes.
4. `settleSupplyCrisis` replaces `settleDebt` for non-market states.

**Exit:** non-market states no longer use treasury, debt or tax spending; supply crises and stockpiles
work; market states unchanged.

### Phase 2 delivery notes

- `src/model/economy/command-orders.ts` allocates each command polity's extraction from its own
  production plus imports, cheapest coverage first, and writes `kept` deals at price 0. It records
  `state.economy.command.consumed` and marks the pack changed so prosperity, accounts and equipment
  read the new consumption.
- `Production.produce()` assigns `burg.production` before command allocation and computes prosperity
  afterwards. `StateOrders` skips non-market states and clears their `spent`; `Taxes.collect` zeroes
  their `collected`, `pocketed` and `treasury`, so no tax ledger or debt remains.
- `StateCommandLedger` gains `provision`, `surplus` (output left after allocation), `stockpile`
  (stored output, not capacity) and `shortfall`. The Living World banks `surplus × 90` into the
  stockpile each season.
- `Military.getUpkeep` reads `command.effective.military`; `Stability` reads command provision, extraction
  burden and leakage; `Prosperity` gets command infrastructure provision; `stateDailySurplus` uses
  `surplus` for stash growth.
- A shortfall — allocation that neither current output nor stockpile covers — triggers
  `settleSupplyCrisis`, which disbands the newest block with supply-crisis news instead of `settleDebt`;
  fiscal `bankrupt` reads the shortfall for command states.
- Tests: `command-orders.test.ts` (allocation/consumption, market skip, no supply), `command-ledger`
  provision, `state-orders` command skip, `military-generator` command upkeep, `living-stash` command
  surplus.

### Phase 3 — Post-scarcity tuning

**Files:** `command-ledger.ts`, `living-fiscal.ts`, setting packs, tests.

1. Access floor, drag defaults, output stockpile.
2. Fiscal targets for extraction/leakage.
3. Calibration on Astral Trek and Verse maps.

**Exit:** Federation-like polities show high access, low leakage and no credits; stability is
legitimacy/cohesion-driven.

### Phase 3 delivery notes

- `accessFromParts()` in `prosperity.ts` reuses the prosperity formula with an optional needs floor.
  Post-scarcity access floors basic needs at 0.9 and the overall access index at 0.8, so a
  Federation-like polity stays high even when comfort and variety are thin; allocation can raise it
  further.
- Post-scarcity drag is 40% of the normal corruption rate, capped at 8 points. The ledger, stability,
  budget editor and access card label it **Drag** for post-scarcity and **Leakage** for command.
- A post-scarcity polity seeds a 30-day **stockpile of output** (30 days of current allocation) on its
  first ledger and keeps banking `surplus × 90` into the stockpile each season. Capacity itself is never
  banked.
- Post-scarcity extraction is treated as no extraction burden in stability; the prosperity part reads
  the floored command access, so stability leans on court legitimacy, access and low drag.
- `FiscalProfile.extractionRate` and `living-generator.driftExtraction()` let rulers drift a
  non-market polity's extraction rate: command 0.3–0.7, post-scarcity 0.5–0.8. The forecast path
  checks the drift without writing it.
- Tests: command-ledger access/drag/stockpile, post-scarcity stability parts, fiscal extraction target.

### Phase 4 — Mixed maps and cross-mode trade

**Files:** `command-orders.ts`, `trade.ts`, `taxes.ts`, `markets-generator.ts`, tests.

1. Frontier markets keep credits; a command polity's external trade uses a hard-currency reserve.
2. Trade restrictions (tariff/embargo) apply as supply friction at the boundary.
3. Cross-mode deals: the market side books credits, the command side books supply.

**Exit:** a mixed map has a market frontier and a command core; cross-mode trade is coherent; no credit
leakage into the command domestic ledger.

### Phase 4 delivery notes

- `src/model/economy/cross-mode-trade.ts` sums a command polity's trade with market polities only:
  exports earn hard currency, imports spend it. Partner tariffs raise the import cost and reduce supply
  security; partner embargoes add boundary friction.
- `StateFinance.hardCurrency` is a persistent external credit reserve. The ledger gains
  `hardCurrencyFlow` (daily net), `hardCurrencyTariff`, `tradeFriction` and `hardCurrencyShortfall`.
- `Production.produce()` calls `CrossModeTrade.settleAll()` after command allocation; the Living World
  banks `hardCurrencyFlow × 90` into `hardCurrency` and records any deficit. It never touches command
  `treasury` or `collected`.
- The command state card shows **Hard currency** and its daily external flow; the frontier market side
  keeps booking credits through the normal market run.
- Tests: `cross-mode-trade.test.ts` (export/import flow, partner tariff friction, no treasury leakage,
  positive and deficit banking).

### Phase 5 — Factions

**Files:** `living-faction-economy.ts`, `factions-editor.ts`, `types/factions.ts`, tests.

1. `FactionYieldBreakdown` gains `mode` and `influenceDaily`.
2. Non-market factions earn influence/logistics; `faction.treasury` becomes an influence reserve.
3. Faction expenses/upkeep read capacity/influence.

**Exit:** factions in non-market polities no longer show credits; market factions unchanged.

### Phase 5 delivery notes

- `FactionYieldBreakdown` gains `mode` and `influenceDaily`; `effectiveFactionMode()` derives it from the
  faction's HQ host state, then its patron. Market factions keep credits; command and post-scarcity
  factions bank **influence**, still in `faction.treasury` as the reserve.
- `factionUpstreamIncome()` reads the host polity's command ledger for non-market hosts: court,
  administration and military lines use `command.effective`, and graft uses `command.leaked`. Market
  hosts still read `spent` and `pocketed`, so fantasy and Sword & Planet are unchanged.
- `computeFactionEconomy()` keeps the same expense shares and required-upkeep checks; in non-market
  polities those amounts are influence. A deficit disbands the newest block with an influence message
  instead of a credit-debt one.
- The Factions editor formats income, expenses, charter tithe, stash and the footer average through
  `formatFactionValue()`: the map's credit symbol in market polities, `✦` influence otherwise. The manage
  dialog labels the balance **Daily influence**, shows the mode badge and uses the same formatter in the
  header and nodes.
- Tests: `living-faction-economy.test.ts` (command allocations for temples, companies and syndicates),
  `living-generator.test.ts` (mode, daily influence, reserve banking, no state-credit leak) and
  `factions-editor.test.ts` (influence markup, no credit symbol).

### Phase 6 — Docs and exports

**Files:** `docs/domain/economy.md`, `docs/wiki/Economy.md`, `docs/wiki/Astral-Cartographer.md`,
CSV exports.

**Exit:** user-facing docs explain the three modes; CSV columns match the dialogs.

### Phase 6 delivery notes

- `docs/domain/economy.md` gains an **Economy modes** section: the three ledgers, `effectiveEconomyMode`
  and frontier derivation, capacity/extraction/allocation/leakage/supply/access/surplus/stockpile/shortfall
  formulas, post-scarcity floors, cross-mode hard currency, faction influence and the export view. The
  Living World and faction sections now note their non-market paths.
- `docs/wiki/Economy.md` gains a user-facing **Economy modes (Astral)** guide: what each mode shows, the
  setting defaults and frontier rule, how to change a state, boundary hard currency, faction influence and
  how to read the mode columns in exports.
- `docs/wiki/Astral-Cartographer.md` gains an **Economy modes** subsection beside Astral Goods and links
  the wiki and design plan.
- CSVs now carry the mode. `STATE_FIGURES` adds **Economy Mode**, capacity, extraction, extraction rate,
  leakage, supply security, access, surplus, stockpile, shortfall and hard-currency columns;
  `PROVINCE_FIGURES` adds the mode, capacity, share of polity, access and supply security. Market states and
  provinces leave the command columns blank. The Factions CSV adds **Mode** and **Influence / Day**.
- Tests: `economy-overview.test.ts` checks the mode-aware state and province figure arrays; the full suite
  remains green.

### Follow-up delivery — non-market systems

- `BurgEconomyOverview.open()` now redirects command and post-scarcity systems to a new **System Capacity**
  dialog in `economy-overview.ts`. The dialog shows the system's own capacity, output, allocation,
  consumption and prosperity, then the polity's extraction, allocation, supply, stockpile and hard
  currency.
- The Star Systems overview opens that dialog from Product, Prosperity, Balance and Wealth for non-market
  systems, and shows **Wealth** as a dash.
- `capacityOfBurg()` exposes a system's contribution to its polity's capacity.
- Tests: `command-ledger.test.ts` (burg capacity) and `economy-overview.test.ts` (System Capacity dialog).

### Follow-up delivery — post-scarcity coherence

- `DEMAND_TARGET_FACTORS` stays the physical need model in every mode; post-scarcity changes supply and access, not need quantities.
- `postScarcityLiving()` in `prosperity.ts` applies the needs 0.9 and access 0.8 floors to every burg, rural cell and system reading, not only the state card. `commandLedger.access` reuses the same floors.
- Sector autarky is now mode-aware: market polities keep local `kept` consumption, while command and post-scarcity polities seed domestic goods into production for `CommandOrders`, avoiding a second household consumption layer. Domestic feedstock is unchanged.
- Post-scarcity wants get a higher luxury cap and broader variety through `POST_SCARCITY_LUXURY_LIMIT` and `POST_SCARCITY_VARIETY`; needs still use the normal variety.
- Tests: `prosperity.test.ts` (shared post-scarcity floors), `sector-autarky.test.ts` (command seeding, no local consumption) and `production-generator.test.ts` (post-scarcity luxury cap).

**Successor:** the central extraction/allocation flow described above is superseded for non-market Astral worlds by [astral-system-economy.md](astral-system-economy.md). The market ledger, the post-scarcity floors and the faction influence model remain.

---

## 11. Tests

- `economy-mode.test.ts`: derivation per setting, regime, frontier and override; neutral lands/anarchy
  market; fantasy and Sword & Planet all market.
- `command-ledger.test.ts`: capacity from production/base values; extraction; allocation; leakage;
  supply security; access; reserve; supply crisis.
- `command-orders.test.ts`: priority allocation, shortage, `kept` deals, consumption.
- `stability.test.ts`: burden/corruption inputs by mode.
- `military-generator.test.ts`: upkeep from allocation in non-market modes.
- `state-budget-editor.test.ts`: mode selector, extraction rate, labels, trade restrictions.
- `economy-overview.test.ts` / `burg-economy-overview.test.ts`: non-market cards, no credits.
- `astral-mode.test.ts`: mode defaults per setting.
- `auto-update.test.ts`: migration of old saves.
- `living-stash.test.ts`: non-market surplus/reserves.
- Real-map scenarios: each sci-fi setting, verify mode distribution and ledger sanity; fantasy and
  Sword & Planet regression.

Calibration targets (first pass, to be measured):

| Metric | Command | Post-scarcity |
|---|---|---|
| Extraction burden (extraction/capacity) | 0.35–0.65 | 0.50–0.80 |
| Leakage | 5–25% | 0–8% |
| Supply security | 0.60–0.90 | 0.80–1.00 |
| Access | 0.40–0.80 | 0.80–1.00 |
| Stockpile (days of allocation) | 0–30 | 10–60 |

---

## 12. Risks and open questions

- **Capacity scale.** Base-value units keep the money constants transferable, but the calibration must be
  measured; a wrong scale makes every non-market polity look rich or starving.
- **`CommandOrders` complexity.** Keep it thin: priority allocation from own supply, `kept` deals, no
  market prices. Do not rebuild `StateOrders`.
- **Prosperity indexing.** Allocations must be visible to `Prosperity`; writing `kept` deals is the
  lowest-friction path.
- **Mixed maps.** Cross-mode trade is the hardest part; phase 4 isolates it.
- **UI breadth.** Credits appear in many dialogs; a formatter layer and mode-aware terms keep the change
  mechanical.
- **Naming collision.** The old MWSC capacity ledger was deleted (`conquest-retirement.md`). Call the new
  module `CommandLedger` and its field `capacity` only inside it; document that it is not the removed
  domain-pool ledger.
- **Open:** frontier threshold; exact extraction defaults; whether tariffs stay as trade restrictions;
  whether the Units editor should show a capacity index.
- **Resolved:** factions are in scope (phase 5); their non-market treasury is an influence reserve.
- **Follow-up:** public works and bounties still read `state.economy.treasury`; command states have no
  operating cash, so those actions need a reserve bridge before they are fully usable.

---

## 13. Non-goals

- No per-resource stockpiles (one pool).
- No new trade simulation; the physical FMG run stays.
- No changes to fantasy or Sword & Planet market behavior.
- No full galactic logistics/war simulation.
- No new production dependencies.
