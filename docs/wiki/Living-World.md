## Living World

The _Living World_ is a seasonal simulation layered on top of a finished map. It is no longer a parallel game economy: the map's own [economy](Economy.md) is the engine, and the simulation bends its levers — budgets, taxes, markets, development, prosperity, stability and armies — one season at a time.

Open it from _Options_ → _Tools_ → _Living World_, the Living World view-mode button, or type "living world" in the omnibar. The simulation is optional: old maps initialize it lazily the first time you open it or step a season, and retired OpenCiv fields are dropped on load.

### Script phases

The seasonal tick is a named, toggleable phase preset. In the action plan editor, **Scripts** opens Script Studio on the built-in `living/classic` chain: Calendar, Background Sync, Active Operations and Post-Tick, with one entry per phase (rulers/fiscal, development, provinces, armies, rebellions, schemes, notable beats, eschaton and so on). Toggle a phase, clone the chain to the user library, or swap a phase script, then **Apply to Living World** to run that preset for the session. The console API exposes `Living.getPreset()`, `Living.setPreset()`, `Living.resetPreset()` and `Living.getActionPlan()`; the last projects the coming season's rows into the generic Action Plan shape.

### The action plan editor

Living World is one editor. Its table lists **everything the simulation intends to do next season** — one row per acting state, faction, army, villain scheme and afflicted province, plus the emergent events that are forecast to happen — and you steer the season before it resolves.

The columns:

- **Actor** — the state, faction, regiment, province, mastermind or "the world". Click to zoom.
- **Type** — `State · Monarchy`, `Faction · underworld`, `Army`, `Province`, `World`, `Villain`.
- **Action** — a short verb. State and faction rows offer an inline select of what their standing orders will do (Attack, Pacify, Build, Muster, Suppress; a faction's five agendas). Forecast rows read as their event: Uprising, Spreads, Crushed, Defects, Secession, Collapse, Drift, Peace, Conversions, Fiscal turn, Succession. Army rows read March, Engage, Siege or Hold; villain rows the active step's verb (Research lore, Perform ritual...).
- **Target** — the concrete aim: a burg for state orders, `Burg (attack)` for an army marching on one, the enemy army's name when it means to fight one, the province it spreads into, the neighbour it defects to, the burg it secedes around.
- **Progress** — the standing order's `progress / required`, or a villain step's seasons left.
- **Priority** — the director's score, with its reason as a tooltip ("war agenda", "raid pending", "rotation").
- **Origin** — `Director` (the simulation's pick), `Player` (your edit) or `Standby` (on the bench).
- **Status** — ✓ done, ✗ failed, ⏸ skipped for the season that just resolved.

Below the table: the filters — search, type, **Show army rows**, **Show standby rows**, **Show last season** — the transport (pause, step a season, step a year, play 1× / 4×), the **date** (opens the Legends browser), the **eschaton clock**, *Beats per season*, *Re-plan*, and the add form (actor → action → target → `+ Order`).

At the bottom sits the scrollable **dispatches** band — the season's headlines, click one to zoom. There is no inspector here: the native editors and the [Characters](Characters.md) editor carry the same information (each Living link opens the editor and zooms to the entity).

### Planning, editing, pausing

The director scores every candidate beat at the end of a season and writes the next season's rows: the top *Beats per season* (2 by default) become **director** rows, the rest wait as grey **standby** rows you can promote with ＋. One row per combat regiment forecasts its march, siege, engagement or hold; every active villain scheme gets a row for its push; every afflicted province gets its own rebellion row, one per event; and the emergent events are frozen as concrete forecasts ("Sudmark Rising erupts in Sudmark", "Nordmark drifts from Aeloria to Khazadia", "Aeloria sues Khazadia for peace"). Army, scheme and rebellion rows resolve outside the beat budget — they never compete with states and factions for the season's notable beats.

Rows are forecasts plus participation, never copies of the orders: stepping the season executes the shown rows through the same machinery, re-deriving every detail at the moment it fires.

- **Edit** — change an action or target and the standing order is rewritten at once (the state's agenda, the faction's agenda, an army's march destination), so the armies march on the new order that very season. An invalid pick is refused with the reason.
- **Delete = pause** — a paused row stays in the table (struck through, restorable with ↺). The actor sits the season out while its standing order survives: a state's armies **hold** — no march, no battle, no siege — and next season the director may re-issue the march. A paused villain row lifts the scheme's expense line and holds the design; a paused forecast row means the event does not happen, province by province.
- **Add** — queue an order for any living state or faction.
- **Revert** — ✖ on a player row returns the director's choice.

Player orders always execute, even beyond the beat budget, and their headlines count. Every edit survives the automatic re-plan at step time, and is saved into the `.map` with the rest of the living state.

### The native editors

The inspector is gone: every card it showed lives in the editors that own the data. A state's ruler, fiscal chips with pins, works, treasury, stash, prosperity, stability and era are in the States editor and the Budget; its instability, troubles and rebellion ages are in the Stability overview and the Provinces editor; a burg's unrest, faith and outpost presence in the Burgs editor; a cell's development, prosperity and deposit in the Cell info; a hero's vitals, doctrine and paths in the [Characters](Characters.md) editor, where each villain's scheme sheet also carries the secrecy meter, step list and the Force / Expose / Abort / Re-roll actions. The Living links in those editors open the plan and zoom to the entity.

### The native editors

The inspector is gone: every card it showed lives in the editors that own the data. A state's ruler, fiscal chips with pins, works, treasury, stash, prosperity, stability and era are in the States editor and the Budget; its instability, troubles and rebellion ages are in the Stability overview and the Provinces editor; a burg's unrest, faith and outpost presence in the Burgs editor; a cell's development, prosperity and deposit in the Cell info; a hero's vitals, doctrine and paths in the [Characters](Characters.md) editor, where each villain's scheme sheet also carries the secrecy meter, step list and the Force / Expose / Abort / Re-roll actions. The Living links in those editors open the plan and zoom to the entity.

### What the simulation does

The Living World reads and mutates the live `pack`, so every native editor stays authoritative: editing a burg's walls, a state's treasury, stability adjustments, cell ownership, goods or regiments is adopted when the next season is planned.

#### Seasons: plan, resolve, plan again

One tick is one season; four seasons make a year. A tick runs in phases:

- **Phase A (silent background sync)**: advances the calendar, regenerates the economy in spring or when dirty, drifts ruler fiscal sliders, fades grudges, captures Legends snapshots, diffuses development, updates silent trouble labels and drain lines, moves and fights the armies, wanders the mobile burgs and counts down builds.
- **Army rows resolve** in the armies' old slot: every regiment marches, fights, besieges or holds per its orders — a paused regiment does none of those.
- **Rebellion rows resolve** province by province, exactly the events they forecast.
- **Schemes resolve**: every active villain scheme pushes its active step through its row.
- **The planned rows resolve**: the director's picks (and always your player orders) — borders drift; exhausted realms sign the peace they planned; faiths convert; fiscal turns dispatch; states and factions advance their agendas and works.
- **The next season is planned**: the director scores every candidate and writes the rows you see in the table.

The forecast rows carry concrete outcomes decided in advance and applied verbatim, each re-checked against a world that may have moved on. Headlines stay capped per season so every tick stays readable.

#### Rulers and fiscal policy

Every ruler (plus half their magistrate) has a temperament read from traits and culture: **martial**, **civic**, **pious** and **cruel**. It sets a fiscal target each spring, and the real budget lines, corruption and the two taxes drift toward it by a form-dependent stride: 2 points a season under a monarchy or theocracy, 1 under a republic or union, 0 under an anarchy. War raises the army share, rebellion the chancery, provincial trouble the works, and a negative treasury forces austerity. Once a line has moved far enough, the plan carries a fiscal dispatch row and the news carries the headline. Pin a line from the state's Budget dialog (🔒) and the ruler cannot drift it.

#### Public works

Rulers commission one work at a time from a 13-work catalog: Granary, Aqueduct, Royal Road, Market Charter, Mint, Courthouse, Harbor Works, Walls, Temple Works, College, Guild Hall, Land Improvement and Army Camp. Each has a development gate, a treasury price, sometimes a bill of real goods, and a scale (state, province or burg). Funding is real: the treasury cost is paid up front, and completion draws its goods from the town's market stock. Effects land on the rails: works write daily `simAdjustments` lines, raise native burg flags, add development, cut stored corruption, lay farms/mills/mines, connect towns to the road network and let resting forces recover faster. God mode can commission a specific work.

#### The economy underneath

The simulation sits on the map's own economy: goods, markets, prices, taxes, budgets, prosperity, corruption and stability. It reads them, bends them, and writes a little back. The run feeds the sim (improvements, buildings, prosperity, scholarly goods); the sim feeds the run (each spring the economy regenerates while treasuries stay honest stock Day Balances). **Patrimony**: sovereign states accumulate a `stash` of crown jewels, art, relics and bullion from positive surpluses; its splendor adds stability, tempts officials, and can be sold at a loss. Organizations keep their own Pathfinder 1e **Capitals** pool (`gp`, `Goods`, `Influence`, `Labor`, `Magic`) separately without reading host economies or paying charter tithes. **Sim-owned lines**: works, drain troubles, rebellions, pacification and hostile raids write named `simAdjustments` / `simStabilityAdjustments` lines, separate from the player's own.

#### Technology and development

There is no research tree. A people's **development** (1–100) is the technology: it gates goods tiers, unlocks unit tiers and raises productivity. Development comes from the map, diffusion and policy; a state's **era** is the stock era its population-weighted mean development falls in. Faction ascension needs an Iron-Age people (development 18+).

#### Armies

Armies stay culture-unique combined-arms stacks: every FMG regiment is up to 20 roster blocks (`{ type, hp, exp }`), and `hp` is a block's capability (0–1). Mustering is gated twice (development thresholds and market goods; unequipped blocks take the field as levies). Upkeep is the stock military budget: fully funded forces hold the line, a bankrupt state's melt toward nothing. Each regiment plans a row — march, siege, engage or hold — and the resolution re-derives the actual engagement; pausing a regiment (or its whole state) makes it hold and recover its stance.

**Astral formations.** In Astral view, fleets and armies are strategic formations on top of the regiments. Each season they lose readiness while deployed or engaged and recover at home; supply follows the hyperlanes from the homeport, and foreign or unreachable stations run leaner. Formations rotate home after six seasons (or below 45% readiness), refit for two seasons and redeploy to their forward station; reserves stay at the capital. Readiness multiplies battle power and shows in the Formation Inspector and Armed Forces overview.

#### Organizations / Factions (10 Epic Archetypes & 5 Agendas)

Map generation produces at most 10 unique epic archetypes (*Grand Merchant Consortium, Adventurers' Conclave, Arcane Conclave, Frontier Warden Order, Crusader Knightly Order, Apocalyptic Cult, Shadow Brotherhood, Claimant Confederacy, Iron Free Company, Dread Sovereign Host*). Each organization uses **Pathfinder 1e Downtime** directly (unified across market and non-market states): each season (`stepFactionEmpire`), it resolves 90 Take-10 days of its active sites, buildings, teams and managers into `faction.capital` (`gp` and Capitals) and marks an intact room broken if unmanaged with stability `< 40%`, while clearing any legacy host/charter-tithe adjustment lines. Organizations act via `expand_network`, `build_work`, `subvert`, `crusade_or_raid` and `ascend` — all five plannable and editable in the table.

#### Religion

Faith drifts without prophets or missionaries. Each spring, a province whose majority is not its state's faith may convert: pressure comes from court spending, the ruler's zeal, the share of co-religionists and a held holy site; resistance from the holdout share. A success converts a slice of holdout cells — rural first, the province capital last — and a majority flip is chronicled. The season's conversions are forecast as concrete rows.

#### Troubles, rebellions & border drift

Instability acts directly through stock **Stability** and **Corruption**, and the plan shows exactly what will happen:

- **Troubles as Silent Flavor & Drain**: below 55% stability a province silently takes a cause-matched flavor name; below 40% for 2+ seasons it steps up to a drain (`-3/day`, `-5` provincial stability), silently.
- **Provincial Rebellions**: below 30% stability without a full-upkeep garrison a rebellion ignites; unchecked it spreads to restive neighbours, defects to a stable kin neighbour or secedes after 2+ seasons below 25%, or collapses on its own. Checked by a `pacify` agenda, a garrison or recovery, it is crushed and grants a temporary `+10` "Pacified" bonus. Each season's ignite / spread / crush / defect / secede / collapse are frozen as forecast rows.
- **Border Drift**: a border province with corruption > 35 and stability < 35% drifts frontier cells toward an adjacent high-stability (> 70%) neighbour — one flip per season, forecast with its cells.
- **Cleared threats leave ruins** with looted profiles; see [Ruin generation](Ruin-generation.md), [Underground site generation](Underground-site-generation.md) and [Creature generation](Creature-generation.md).

#### Agendas, diplomacy and the chronicle

States choose one realm-level agenda at a time from **5 State Agendas** (`conquer`, `pacify`, `build_work`, `muster`, `suppress_faction`), weighted by ruler traits and culture. Wars last at least ten seasons; peace locks a ten-season truce — an exhausted realm's suit and the season's treaty feelers are forecast as diplomacy rows. Confederation merges friendly kin states. Rulers age and are succeeded (a spring row per doomed ruler), grudges fade, and rebellions or border drift reshape boundaries. Every `snapshotIntervalYears` (ten by default) the political map is captured for the Legends browser.

The simulation is deterministic: the same map, seed and seasons produce the same yields, growth, borders, works, battles, conversions and chronicle events. Its state — including the next season's plan — lives in `pack.history.living`, so a saved `.map` keeps rulers, treasuries, works, armies, unrest, faith, snapshots and the queued season.

### God mode

The plan table intervenes without waiting for the simulation: pause anything, reorder a conquest, muster a peacekeeping army, promote a standby actor, or hold a villain's design for a season — each a one-click edit the resolution honors exactly. The villain rows carry Force / Expose / Abort / Re-roll; the villain's scheme sheet in the Characters editor carries the same actions with the full step list.

The heavier interventions live in the console API: spark rebellions, smite rulers, force wars, assault or descend on factions, quell or spawn trouble, pacify unrest and complete assets. Fiscal lines are pinned from the state's Budget dialog, and works and faction assets are commissioned through the API.

### Console API

`window.FMG.Living` (or `Living` in `read_map` scripts) exposes: `init`, `tick`, `turnAge`, `fiscalPolicy`, `toggleFiscalLock`, `commissionProject`, `religiousPressure`, `convertProvince`, `auditCorruption`, `sabotageDeposit`, `startFactionSuppression`, `assaultFactionNode`, `spawnTrouble`, `quellTrouble`, `assaultFaction`, `sendAdventurersToFaction`, `smiteFaction`, `spawnDangerousFaction`, `ascendFactionToState`, `spawnRemnantFaction`, `sparkRebellion`, `smiteRuler`, `forceWar`, `pacifyBurg`, `completeAsset`, `muster`, `upgradeRegiment`, `colonize`, `conquerBurg`, `reclaimBurg`, `offerTreaty`, `offerConfederation`, `signPeace`, and the hero/suppression helpers.

The plan is scriptable too: `ensurePlan`, `beatBudget`, `pauseAction`, `resumeAction`, `removeAction`, `editAction`, `addAction`, `promoteStandby`, `resetRow`, `validateAction`, `actionOptions` and `actionTargets` drive the table (`FMG.Controllers.LivingPlanEditor.open()` shows it), and `Living.getState().plan` / `.lastPlan` are the rows themselves.
