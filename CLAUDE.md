# Warp Space Psionoj Builder (WSPB)

Standalone homebrew tool for designing custom Psionoj (psychic powers) for
*Warp Space: Heroes & Combat 2e*. Sibling project to `WSHB` (Hero Builder)
and `WSVB` (Vehicle Builder) - same folder layout, same visual shell, same
static-HTML-no-build-step approach. One "document" here is a single custom
Psiono, not a whole Hero.

## Where things live

- `WSPB.html` / `app.js` / `data.js` / `model.js` / `styles.css` - the app.
  `styles.css` is a verbatim copy of WSHB's, so visual changes there don't
  automatically carry over here (or vice versa) - port manually if wanted.
- `serve.py` - no-cache static file server. `py serve.py [port]`, default
  **8936** (WSHB uses 8935 - different port so both can run at once).
- `../Warp Space Psionikaj v2.docx` (project root, one level up from this
  `web/` folder) - **the actual design spec**. Every Domain, Operation,
  Construction Statistic table, and formula in `data.js` is a direct
  implementation of that document. If a rule ever seems to disagree with
  the code, the docx is the source of truth; fix the code, not the doc,
  unless the user says otherwise. Read it before touching `data.js` or the
  build-cost formulas (extract text via `pandoc -t markdown` or a zipfile+
  regex pull of `word/document.xml`'s `<w:t>` runs if pandoc isn't on
  PATH). The old `Psiono Creation Rules.txt` / `Psionoj Creation.xlsx`
  system (10 Base Effect categories + Modifiers) is retired and moved to
  `../Old/` - **no rules from it are retained** unless expressly re-adopted
  into the new docx.

## Architecture (v2 rewrite - Domain / Operations / Construction Statistics)

This was a full breaking rewrite, not an incremental update - the old
Base Effect/Modifier model and the new system share almost no fields.
Still mirrors WSHB's shell for everything *except* the ruleset itself:

- `model.js`: `PsionoData` class (analogous to WSHB's `HeroData`) - plain
  fields: `name`, `description`; classification (`domain` - one of 8 keys,
  no cost; `operations` - array of 0+ of 7 keys, descriptive tags, no
  cost; `psionoTier` - 1-5, sets the PCP budget at Tier×10); Construction
  Statistics, each independently Level 0-10 (`potencyLevel` +
  `potencyProtectionType` "" /"dr"/"sr" + free-text `potencyNote`,
  `baseRangeLevel`, `durationLevel`, `targetsLevel`, `areaShape` + `areaLevel`,
  `healthDamageLevel`, `resolveDamageLevel`); the Maintenance Limitation
  (`maintenanceLevel`, 0-3); and an optional `castingTimeNote` override for
  GM-assigned special cases (Casting Time is NOT a purchased statistic).
  Plus getters for computed/display values. `toJSON`/`fromJSON`/`clone`/
  `createNew` match WSHB's pattern.
- `data.js`: `PSIONO_DOMAINS` (8, classification only), `PSIONO_OPERATIONS`
  (7, descriptive tags only - the source doc explicitly leaves "do
  Operations cost anything" as an open question, so they're free here),
  `pcpBudgetForTier()` (Tier×10), `triangularCost(level)` (the SAME
  Level×(Level+1)/2 table every Construction Statistic uses - confirmed
  against the doc's own worked "Psychic Missile" example), the Base
  Range/Duration/Targets/Area lookup tables + display helpers, and
  `computePsionoCreation(build)`. Critical structural difference from the
  old system: each statistic is triangulated **independently, then
  summed** (NOT summed-then-triangulated like the old single-tier-pool
  model) - `totalCost = potencyCost + baseRangeCost + durationCost +
  targetsCost + areaCost + healthDamageCost + resolveDamageCost`, minus
  the Maintenance refund (only applies once `durationLevel >= 2`, i.e.
  Duration extends beyond the first combat turn) = `netCost`, which must
  not exceed `pcpBudget` (`overBudget` flag). `resolveCost` = `psionoTier`
  (the old "Resolve: {Level}" rule's closest analog, confirmed with the
  user since the new doc never states a cast-time Resolve formula).
  Health/Resolve Damage deliberately expose Level only, no computed damage
  number - the doc's own Outstanding Design Decisions list (#9) leaves the
  actual damage-per-level table undefined; don't invent one.
- `app.js`: toolbar file management (New/Open/Open Folder/Clone/Save
  As/Save All/Close, localStorage autosave key `wspb.psionoj.v2` - bumped
  from `.v1` since this is a breaking schema change, File System Access
  API with plain-download fallback) unchanged from before, ported
  directly from WSHB's hero-list machinery. The builder form binds
  directly to the selected `PsionoData`'s fields rather than a separate
  "draft + Add" step. No more dynamic per-category field-switching logic
  (the old `refreshBaseEffectControls()`) - every Construction Statistic
  field is always visible; the only dynamic bit is disabling Area Level
  when no Area Shape is chosen.
- **Add to Hero Repository** button: writes the current Psiono's JSON into
  the shared `Warp Space/Psionoj/` folder (sibling to `Heroes/` and
  `Vehicles/`) via `window.showDirectoryPicker()`. The directory handle is
  remembered for the session only (not persisted - can't be stored in
  localStorage), so it re-prompts once per session on first use. The 58
  Psionoj previously built there under the old schema were deliberately
  deleted (sent to the Recycle Bin, not left on disk) when this rewrite
  landed, per the user's explicit call - the folder starts empty again
  and gets rebuilt by hand under the new system as needed.
- Rules deliberately NOT modeled as `PsionoData` fields, kept as Help-tab
  reference text only: Bypassing DR/SR (a cast-time choice available to
  any damaging Psiono, costs one extra level of Disadvantage, not PCP),
  Learned vs. Ad Hoc / Domain Ability training tiers (Hero-side casting
  mechanics, not Psiono construction). Precision is listed in the doc as
  "on hold" with no table - omitted from the builder entirely until it's
  defined.

## History

This started as a tab inside WSHB (`Psiono Creation`), built and tested
there first, then fully ripped out and rebuilt as this standalone app once
the ruleset was mature enough to deserve its own project. WSHB's
`selectedPsionoj`/Character Sheet code no longer knows anything about
custom Psionoj - the two projects are fully decoupled. If a future feature
needs Heroes to actually *use* Psionoj built here, that integration doesn't
exist yet and would need to be designed (e.g. WSHB reading `.json` files
out of `Warp Space/Psionoj/`).

The ruleset itself has now been rewritten from scratch once (the "v2"
Base Effect/Modifier system derived from `Psionoj Creation.xlsx`) and then
replaced entirely a second time (this Domain/Operations/Construction
Statistics system derived from `Warp Space Psionikaj v2.docx`). Expect
more structural churn - this is still an actively-iterated homebrew
ruleset, not a stable spec.

## Open design questions (per the docx's own "Outstanding Design Decisions")

- Whether Resistance is needed as a separate statistic for opposing
  effects, and how resistance rolls interact with Domain Ability modifiers.
- Whether Operations impose construction requirements or costs (currently
  modeled as free, descriptive-only tags).
- Whether combining multiple Operations increases PCP cost.
- How the completed Psiono determines casting difficulty/energy
  expenditure beyond the Resolve-cost-equals-Tier convention this app
  assumes (confirmed with the user, not stated in the docx itself).
- The five-Tier PCP progression is untested/unbalanced by the doc's own
  admission.
- Additional Limitations beyond Maintenance, and other exceptions to the
  standard PCP budget, are undefined.
- Special casting-time rules beyond the default 1/2-combat-turn split are
  assigned individually, not systematized.
- Domain classifications are untested against a broad Psiono catalog.
- **The actual damage dealt by each Health Damage / Resolve Damage Level
  is undefined** - only the PCP cost per Level is given. The app shows
  the Level with no computed damage number until this is defined.
- Rounding/damage calculation for a failed DR/SR-bypass attempt isn't
  fully specified beyond "half the damage."
- Whether casting beyond Band 4 (Base Range) is permitted, and whether
  accumulated Disadvantage has a maximum.

## Dev workflow

```
py serve.py 8936
```
then open `http://localhost:8936/WSPB.html`. No build step - edit the four
JS/HTML files directly and reload.
