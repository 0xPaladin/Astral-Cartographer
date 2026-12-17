## Characters

Every person on the map is a **Character**. Characters are the rulers, generals, prophets, adventurers and specialists of the chronicle, and the same record backs the Living World's heroes. There is one registry, `pack.history.figures`; there is no separate hero store.

Open the editor from _Tools_ → _Characters_, the **Characters** tool button, or **Shift+I**. The Characters layer is off by default and switches on with the editor. Click a marker on the map to open that character's sheet.

### Background characters

A background character carries identity and story, but no stat block:

* name, culture, birth and death;
* dated roles (`ruler`, `general`, `prophet`, `rebel`, `adventurer`, `specialist`, `agent`) with a target;
* alignment, virtues and vices;
* last known location, chosen from a burg or a marker, plus captor, tags and notes;
* a relationship matrix toward factions, states and other characters.

The Characters table adds a **Villain** column: **Yes** marks an elected mastermind, and clicking it opens their scheme sheet. See [Villains](https://github.com/0xPaladin/Fantasy-Map-Generator/wiki/Villains). Under a powers pack (Cosmic Supers) it also carries a **Tier** column — see [Power tiers](#power-tiers).

A background character can be promoted to a hero at any time.

### The hero sheet

Promoting a character adds the compact **hero sheet**:

* **Attributes** — `might`, `agility`, `wits` and `presence`, each rated `-1..+2`; every point is a flat `+1`. A new hero rolls one of three balanced spreads — `2,-1,-1,0`, `1,1,-1,-1` or `1,-1,0,0` — shuffled across the four, so every spread sums to zero;
* **Actions** — all twelve actions rated `d4`, `d6`, `d8`, `d10` or `d12`;
* **Abilities** and **inventory**;
* **XP** and **progression**;
* **Condition** — Resolve, Stamina, maximums, injuries, down state and Push. A new hero starts at full Resolve and Stamina, at the archetype's level-1 maxima;
* **Doctrine**, temperament and cooldown.

The sheet lives on `Character.hero`. Hero vitals live on `hero.condition`. A character without `hero` is a background character.

### Power tiers

Under a setting pack that defines powers — for now only **Cosmic Supers** — a figure can carry an innate **power tier** (`Character.powerTier`, `0..6`; absent = `0`). The ladder is in shared battle-power units:

| Tier | Label | Power | Reads as |
|---:|---|---:|---|
| 0 | Baseline | 0 | an ordinary person |
| 1 | Enhanced | 25 | a platoon |
| 2 | Metahuman | 250 | a battalion |
| 3 | Planetary | 1 500 | a strike group |
| 4 | Galactic | 9 000 | a fleet |
| 5 | Cosmic | 60 000 | a war formation — outweighs a fleet |
| 6 | Abstract | 400 000 | beyond any single polity |

**Rolling.** Tiers roll deterministically from the figure's seed against the pack's rarity weights (`55, 25, 12, 5, 2, 0.9, 0.1` in Cosmic Supers) when a figure becomes a hero, is promoted, is generated as a formation general, or is elected a mastermind villain — villains roll one band higher. Background figures stay at tier 0. Packs without powers (every pack except Cosmic Supers) never roll and never apply multipliers. Users can set or clear a tier on the character sheet; tier 0 saves as absent.

**Battle swing.** A side's power multiplier is its readiness/upkeep factor times `characterPowerMult` — `1 + Σ tier power ÷ side power`, clamped at `×3` — over the figures attached to the side: the top-level formation's **Characters** (`Formation.characterIds`, whichever group the engaged regiment belongs to) and each regiment's `crew` commanders, deduped and living only. The battle dialog shows the breakdown (`Attacker champions: Admiral Vex (Planetary) +150% → ×2.50`); seasonal auto-resolve uses the same formula. The Formation Inspector's Characters table shows each attached character's tier.

### Tier-granting relics

Under a powers pack, relics created with villain schemes can carry a power tier: roughly one relic in four grants, weighted toward the low tiers (`Relic.grantsTier`, 1–6). A figure's **effective tier** is the better of its own tier and the best tier a relic it holds grants (`effectivePowerTier`) — resolved in the battle-power funnel and in hero-team block sync, so every consumer sees it with no extra wiring.

- **The arms race** — a successful `seize_relic` push hands the relic to the villain and announces it (`Nerath seizes The Crown of Dawn — Galactic power awakens.`); the effective tier jumps at the next battle automatically. When a mastermind dies, the heir inherits both the scheme and the relics it holds.
- **Reading it** — scheme cards name the relic on seize steps (with its granted tier and a `— seized` mark once held); the battle champions line tags relic-granted power (`Nerath (Cosmic, relic)`); the character sheet shows a **Wields** line listing the granting relics the figure holds (the tier select still edits the innate tier only).
- **Generation** — rolled deterministically from the relic's id under a powers pack only; fantasy and other packs never create granting relics.

### Hero teams

Under a powers pack, the Formation Inspector's **Hero teams** section turns 3–7 living characters into a strike team — a child formation (`echelon: "heroTeam"`) under a top-level fleet or army, mirroring the strike-group pattern. Each member serves in one team per state; disbanding harms no one.

**Champion blocks.** A team fights through one backing regiment with **one champion block per member**, typed by the member's tier (`champion_t0..t6` unit types, dual-domain so they fight in space and ground; 100 abstract men per block so attrition is gradual). Champion stats are calibrated in the battle engine's own power units: a block's engine power is about the tier's battle power × 0.39 (Baseline ≈ 5, Enhanced ≈ 10, Metahuman ≈ 97, Planetary ≈ 585 — a strike group, Galactic ≈ 3,500, Cosmic ≈ 23,400 — a median fleet, Abstract ≈ 156,000 — beyond almost any single fleet). Team members are fielded as blocks, so their regiment's crew is **not** also counted in the passive `characterPowerMult`.

**Before the battle** (`syncHeroTeamBlocks`), each engaged team re-reads its living members and current tiers and rewrites the blocks, carrying per-type block health and experience forward — damage sticks between battles, and a promotion or new member takes effect at the next engagement.

**After the battle** the block delta maps onto the members:

| Outcome | Member effect |
|---|---|
| block survives | none; the block keeps its experience |
| block destroyed | one member of that tier gets a `wounded` or `shaken` injury and is benched (`downUntilTick` two seasons out) |
| team wiped | every member gets the lasting `lost` injury and is benched |

Characters never die automatically in battle; a wiped team's formation is pruned on the next formation refresh while its members live on and heal through the usual seasonal recovery.

### Checks

A heroic task resolves as one **action check**:

`action die + the action's attribute + modifiers` against a DC.

The ladder is easy `4`, standard `6`, hard `8`, extreme `10`.

* **Advantage** rolls two action dice and keeps the best.
* **Disadvantage** rolls two and keeps the worst.
* A `1` is a **complication**; the die's maximum is a **critical**.

Advantage and disadvantage never step the die; they add or remove a die. Provincial trouble and lair domain resolution uses the same check.

### Archetypes and abilities

Ten archetypes — Warden, Ranger, Scholar, Priest, Shadow, Factor, Envoy, Alchemist, Warlock and Freeblade — set a hero's starting attributes, action dice, one ability, temperament and default doctrine.

An archetype is a **starting package**, not a permanent class. Abilities such as `melee`, `barter` or `arcana_divination` are labels and tags; a matching ability grants up to `+2` on a check. They are not a second numeric skill list.

### Aspects

Each hero's first virtue and first vice are mechanically active. A virtue matched to the task gives `+1`; a matching vice gives `-1`; the net bonus is clamped to `[-1, +1]`. The remaining traits stay flavour.

### Growth and paths

Each level steps action dice, and levels 3 and 6 present two small path choices that add an action step or an ability. Ignored choices are resolved after two idle seasons using the hero's doctrine.

### Vitals and injuries

Heroes have **Resolve** (staying power) and **Stamina** (extra effort) in `hero.condition`.

* At 0 Resolve the hero is **downed** for two seasons.
* Resolve recovers `+1` per season (`+2` with a healer); a healer can clear one injury per season.

### Stamina

Before a check a hero may spend Stamina for `+1` per point.

* Below level 5 that is capped at **1 Stamina per task**; at level 5+ it is capped at **2**.
* The hero inspector's **Push** toggle spends up to that cap from the hero's current Stamina.

### Relationships

Standing toward factions, states and other characters uses the same tiers as factions: `Ally`, `Friendly`, `Neutral`, `Suspicion`, `Rival`, `Enemy`.

Characters have no `renown`; standing is the relationship matrix on the sheet. Faction membership is derived from `memberIds` / `candidateIds`, never stored on the character.

### Rulers and the economy

In the Living World a state's ruler and its **magistrate** specialist lean on the [economy](Economy.md#the-living-world-economy):

* a just, diligent ruler curbs official corruption by a few points and gets more out of administration and infrastructure;
* a pious one gets more out of the court, which steadies stability and adds culture and faith;
* a cruel or greedy one lets corruption rise, and with it unrest;
* a martial one keeps troops keen and presses sieges harder.

Their culture's values count too, and the magistrate's traits count for half. A ruler may also **audit** the officials — cutting corruption and recovering graft into the treasury — or **sabotage** a rival's working.

### Where to read more

* [Living World](https://github.com/0xPaladin/Fantasy-Map-Generator/wiki/Living-World) — the seasonal simulation and god-mode inspector.
* [Legends browser](https://github.com/0xPaladin/Fantasy-Map-Generator/wiki/Legends) — the chronicle's figures.
* [Character plan](https://github.com/0xPaladin/Fantasy-Map-Generator/blob/master/docs/plans/characters.md) and [data model](https://github.com/0xPaladin/Fantasy-Map-Generator/blob/master/docs/architecture/data-model.md).