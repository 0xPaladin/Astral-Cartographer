## Living World

The _Living World_ is a seasonal simulation layered on top of a finished map. It is no longer a parallel game economy: the map's own [economy](Economy.md) is the engine, and the simulation bends its levers — budgets, taxes, markets, development, prosperity, stability and armies — one season at a time.

Open it from _Options_ → _Tools_ → _Living World_, the Living World view-mode button, or type "living world" in the omnibar. The simulation is optional: old maps initialize it lazily the first time you open it or step a season, and retired OpenCiv fields are dropped on load.

### The action plan editor

Living World is one editor. Its table lists **everything the simulation intends to do next season** — one row per acting state, faction, army and villain scheme, plus the emergent events that are forecast to happen — and you steer the season before it resolves.

The columns:

- **Actor** — the state, faction, regiment, province, mastermind or "the world". Click to zoom.
- **Type** — `State · Monarchy`, `Faction · underworld`, `Army`, `Province`, `World`, `Villain`.
- **Action** — an inline select of what the actor's standing orders will do (attack, pacify, build, muster, suppress; a faction's five agendas; an army's march). Picking one without a target applies at once; picking one that needs a target waits for the Target pick.
- **Target** — an inline select of valid targets, preselecting the standing order's current one.
- **Progress** — the standing order's `progress / required`, read live.
- **Priority** — the director's score, with its reason as a tooltip ("war agenda", "raid pending", "rotation").
- **Origin** — `Director` (the simulation's pick), `Player` (your edit) or `Standby` (on the bench).
- **Status** — ✓ done, ✗ failed, ⏸ skipped for the season that just resolved.

Below the table: the filters (search, type, and toggles for standby rows, army rows and last season's outcomes), the transport (pause, step a season, step a year, play 1× / 4×), the **date** (opens the Legends browser), the **eschaton clock**, *Beats per season*, *Re-plan*, and the add form (actor → action → target → `+ Order`).

At the bottom sits the scrollable band: the **dispatches** — the season's headlines, click one to zoom — and the **inspector** (see below).

### Planning, editing, pausing

The director scores every candidate beat at the end of a season and writes the next season's rows: the top *Beats per season* (2 by default) become **director** rows, the rest wait as grey **standby** rows you can promote with ＋. One row per combat regiment forecasts its march, siege or battle; every active villain scheme gets a row for its push; and the emergent events are frozen as concrete forecasts ("Sudmark Rising erupts in Sudmark", "Nordmark drifts from Aeloria to Khazadia", "Aeloria sues Khazadia for peace").

Rows are forecasts plus participation, never copies of the orders: stepping the season executes the shown rows through the same machinery, re-deriving every detail at the moment it fires.

- **Edit** — change an action or target and the standing order is rewritten at once (the state's agenda, the faction's agenda, an army's march destination), so the armies march on the new order that very season. An invalid pick is refused with the reason.
- **Delete = pause** — a paused row stays in the table (struck through, restorable with ↺). The actor sits the season out while its standing order survives: a state's armies **hold** — no march, no battle, no siege — and next season the director may re-issue the march. A paused villain row lifts the scheme's expense line and holds the design; a paused forecast row means the event does not happen.
- **Add** — queue an order for any living state or faction.
- **Revert** — ✖ on a player row returns the director's choice.

Player orders always execute, even beyond the beat budget, and their headlines count. Every edit survives the automatic re-plan at step time, and is saved into the `.map` with the rest of the living state.

### The inspector

The panel below the dispatches has two tabs. **Inspector** shows whatever you select — by clicking the map (burg, then alt-click cell, state, marker), a table row, or *Manage* links:

- **State** — ruler, fiscal policy chips (click to pin a line against the ruler's drift), public works, treasury / stash / prosperity / stability / development era / upkeep, agenda with progress, manage links (Provinces, Burgs, Regiments), suppression targets, issues & crises (instability with rebellion ages, dangerous factions, troubles with their drain, casus belli, grudges) and Sandbox God Mode.
- **Province / Burg** — stock stability, active rebellion, silent trouble flavor or drain, resident faction with its raid pressure, quick links to the native editors, and god buttons.
- **Cell** — biome, owner, development with era, prosperity, deposit, improvement, rural output.
- **Figure** — a hero's vitals, doctrine and paths; a background character's identity and progression.
- **Landmark** — marker type and site notes.

The **Villain Schemes** tab is the world god view: every mastermind with their goal, secrecy meter, ordered step list and the Force / Expose / Abort / Re-roll actions. The same actions hang off the villain rows in the table.

### What the simulation does

The Living World reads and mutates the live `pack`, so every native editor stays authoritative: editing a burg's walls, a state's treasury, stability adjustments, cell ownership, goods or regiments is adopted when the next season is planned.

#### Seasons: plan, resolve, plan again

One tick is one season; four seasons make a year. A tick runs in phases:

- **Phase A (silent background sync)**: advances the calendar, regenerates the economy in spring or when dirty, drifts ruler fiscal sliders, fades grudges, captures Legends snapshots, diffuses development, updates silent trouble labels and drain lines, moves and fights the armies, wanders the mobile burgs and counts down builds.
- **Army rows resolve** in the armies' old slot: every regiment marches, fights, besieges or holds per its orders — a paused regiment does none of those.
- **Schemes resolve**: every active villain scheme pushes its active step through its row.
- **The planned rows resolve**: the director's picks (and always your player orders) — rebellions rise, spread, are crushed or secede exactly as forecast; borders drift; exhausted realms sign the peace they planned; faiths convert; fiscal turns dispatch; states and factions advance their agendas and works.
- **The next season is planned**: the director scores every candidate and writes the rows you see in the table.

The forecast rows carry concrete outcomes decided in advance and applied verbatim, each re-checked against a world that may have moved on. Headlines stay capped per season so every tick stays readable.

#### Rulers and fiscal policy

Every ruler (plus half their magistrate) has a temperament read from traits and culture: **martial**, **civic**, **pious** and **cruel**. It sets a fiscal target each spring, and the real budget lines, corruption and the two taxes drift toward it by a form-dependent stride: 2 points a season under a monarchy or theocracy, 1 under a republic or union, 0 under an anarchy. War raises the army share, rebellion the chancery, provincial trouble the works, and a negative treasury forces austerity. Once a line has moved far enough, the plan carries a fiscal dispatch row and the news carries the headline. Pin a line in the inspector (🔒) and the ruler cannot drift it.

#### Public works

Rulers commission one work at a time from a 13-work catalog: Granary, Aqueduct, Royal Road, Market Charter, Mint, Courthouse, Harbor Works, Walls, Temple Works, College, Guild Hall, Land Improvement and Army Camp. Each has a development gate, a treasury price, sometimes a bill of real goods, and a scale (state, province or burg). Funding is real: the treasury cost is paid up front, and completion draws its goods from the town's market stock. Effects land on the rails: works write daily `simAdjustments` lines, raise native burg flags, add development, cut stored corruption, lay farms/mills/mines, connect towns to the road network and let resting forces recover faster. God mode can commission a specific work.

#### The economy underneath

The simulation sits on the map's own economy: goods, markets, prices, taxes, budgets, prosperity, corruption and stability. It reads them, bends them, and writes a little back. The run feeds the sim (improvements, buildings, prosperity, scholarly goods); the sim feeds the run (each spring the economy regenerates while treasuries stay honest stock Day Balances). **Patrimony**: states and factions accumulate a `stash` of crown jewels, art, relics and bullion from positive surpluses; its splendor adds stability or influence, tempts officials, and can be sold at a loss. **Sim-owned lines**: works, drain troubles, rebellions, pacification and hostile raids write named `simAdjustments` / `simStabilityAdjustments` lines, separate from the player's own.

#### Technology and development

There is no research tree. A people's **development** (1–100) is the technology: it gates goods tiers, unlocks unit tiers and raises productivity. Development comes from the map, diffusion and policy; a state's **era** is the stock era its population-weighted mean development falls in. Faction ascension needs an Iron-Age people (development 18+).

#### Armies

Armies stay culture-unique combined-arms stacks: every FMG regiment is up to 20 roster blocks (`{ type, hp, exp }`), and `hp` is a block's capability (0–1). Mustering is gated twice (development thresholds and market goods; unequipped blocks take the field as levies). Upkeep is the stock military budget: fully funded forces hold the line, a bankrupt state's melt toward nothing. Each regiment plans a row — march, siege, engage or hold — and the resolution re-derives the actual engagement; pausing a regiment (or its whole state) makes it hold and recover its stance.

#### Factions (10 Epic Archetypes & 5 Agendas)

Map generation produces at most 10 unique epic archetypes (*Grand Merchant Consortium, Adventurers' Conclave, Arcane Conclave, Frontier Warden Order, Crusader Knightly Order, Apocalyptic Cult, Shadow Brotherhood, Claimant Confederacy, Iron Free Company, Dread Sovereign Host*). Income comes from the economy underneath (market commissions, graft and smuggling, retainers, court tithes, charter tithes, hinterland dues). Factions act via `expand_network`, `build_work`, `subvert`, `crusade_or_raid` and `ascend` — all five plannable and editable in the table.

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

The inspector's _Sandbox God Mode_ intervenes without waiting for the simulation: spark rebellion, smite ruler, force war, assault / send adventurers / ascend / smite / spawn factions, quell or spawn trouble, pacify unrest and complete assets. The fiscal chips pin lines; the works and faction assets are commissioned through the console API; the villain tab exposes, aborts, forces and re-rolls designs.

The table itself is the gentler god mode: pause anything, reorder a conquest, muster a peacekeeping army, promote a standby actor, or hold a villain's design for a season — each a one-click edit that the resolution honors exactly.

### Console API

`window.FMG.Living` (or `Living` in `read_map` scripts) exposes: `init`, `tick`, `turnAge`, `fiscalPolicy`, `toggleFiscalLock`, `commissionProject`, `commissionFactionAsset`, `religiousPressure`, `convertProvince`, `auditCorruption`, `sabotageDeposit`, `startFactionSuppression`, `assaultFactionNode`, `spawnTrouble`, `quellTrouble`, `assaultFaction`, `sendAdventurersToFaction`, `smiteFaction`, `spawnDangerousFaction`, `ascendFactionToState`, `spawnRemnantFaction`, `sparkRebellion`, `smiteRuler`, `forceWar`, `pacifyBurg`, `completeAsset`, `muster`, `upgradeRegiment`, `colonize`, `conquerBurg`, `reclaimBurg`, `offerTreaty`, `offerConfederation`, `signPeace`, and the hero/suppression helpers.

The plan is scriptable too: `ensurePlan`, `beatBudget`, `pauseAction`, `resumeAction`, `removeAction`, `editAction`, `addAction`, `promoteStandby`, `resetRow`, `validateAction`, `actionOptions` and `actionTargets` drive the table (`FMG.Controllers.LivingPlanEditor.open()` shows it), and `Living.getState().plan` / `.lastPlan` are the rows themselves.
