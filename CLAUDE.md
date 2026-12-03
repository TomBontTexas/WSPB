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
- `WSPB.html`'s own `?v=...` query strings (on `styles.css` and every
  `<script src>`) must be bumped to match `version.js` on every release.
  GitHub Pages serves static assets with `Cache-Control: max-age=600`, and
  a plain `location.reload()` (what the update-banner's "Refresh Now"
  button calls) does NOT revalidate sub-resources whose URL hasn't
  changed - confirmed via CDP (`Network.requestServedFromCache`) that a
  reload serves `data.js`/`app.js`/etc. straight from disk cache within
  that window. Only a changed query string forces a real re-fetch.
- `../Warp Space Psionikaj v2.docx` (project root, one level up from this
  `web/` folder) - **the actual design spec**. Every Domain and
  Construction Statistic table/formula in `data.js` is a direct
  implementation of that document. If a rule ever seems to disagree with
  the code, the docx is the source of truth; fix the code, not the doc,
  unless the user says otherwise. Read it before touching `data.js` or the
  build-cost formulas (extract text via `pandoc -t markdown` or a zipfile+
  regex pull of `word/document.xml`'s `<w:t>` runs if pandoc isn't on
  PATH). The old `Psiono Creation Rules.txt` / `Psionoj Creation.xlsx`
  system (10 Base Effect categories + Modifiers) is retired and moved to
  `../Old/` - **no rules from it are retained** unless expressly re-adopted
  into the new docx.

## Architecture (v2 rewrite - Domain / Construction Statistics)

This was a full breaking rewrite, not an incremental update - the old
Base Effect/Modifier model and the new system share almost no fields.
Still mirrors WSHB's shell for everything *except* the ruleset itself:

- `model.js`: `PsionoData` class (analogous to WSHB's `HeroData`) - plain
  fields: `name`, `description`; classification (`domain` - one of 8 keys,
  no cost; `psionoTier` - 1-5, sets the PCP budget at Tier×10); Construction
  Statistics, each independently Level 0-10, EXCEPT Ability (renamed from
  "Potency") which is a repeatable list - `abilityEntries`, an array of
  `{ type, level, detail?, restoreKind? }` (`type` one of ""/"dr"/"sr"/
  "restore"/"move"/"telekineticweight"/"healthdamage"/"resolvedamage"/
  "advantage"/"disadvantage"/"oneshotadvantage"/"oneshotdisadvantage"/
  "invisible"/"extraaction"/"suppress"/"teleport"/
  "influence1"/"influence2"/"influence3"/"influence4"/"influence5"/
  "mindalteration1"/"mindalteration2"/"mindalteration3"/"mindreading1"/
  "mindreading2"/"mindreading3"/"mindreading4"/"telepathy1"/"telepathy2"/
  "telepathy3"/"telepathy4"/"telepathy5"/
  "detect"/"create"/"open"/"dispel"/"armorpiercingdr"/"armorpiercingsr"/
  "hold", see
  `ABILITY_TYPE_OPTIONS` in data.js, each entry now also carrying a short
  level-independent `desc` string - `abilityTypeOptionText()` appends it
  to the Type dropdown's option text as "Label - desc" so the whole
  Ability list can be skimmed without selecting each Type one at a time;
  `abilityTypeLabel()` (used for display elsewhere, e.g. the build
  summary) is unaffected, it only ever reads `label`) +
  free-text `abilityNote`. Damage Health/Damage Resolve (internal type
  keys unchanged as "healthdamage"/"resolvedamage") used to be separate
  standalone `healthDamageLevel`/`resolveDamageLevel` fields; the user
  asked to fold them into the same Ability list as two more selectable
  Types instead, so a Psiono's attack magnitude now lives alongside every
  other Ability Type, via `abilityEntries` entries rather than dedicated
  fields. A Psiono can combine any number of
  entries at once (confirmed with the user, e.g. the "Combined Shield"
  DR+SR example) - each entry costs
  exactly what it costs alone and the Ability statistic's total is just
  the sum, no limit on entry count and no combination discount
  (`computePsionoCreation` in data.js: `abilityCost =
  abilityEntries.reduce((sum, e) => sum + triangularCost(e.level), 0)`).
  "advantage"/"disadvantage"/"oneshotadvantage"/"oneshotdisadvantage"/
  "invisible"/"extraaction"/"suppress"/"teleport"/
  "influence1"-"influence5"/"mindalteration1"-"mindalteration3"/
  "mindreading1"-"mindreading4"/"telepathy1"-"telepathy5"/
  "transform1"-"transform5"/"discorporation1"-"discorporation5"/"detect"/
  "create"/"open"/"dispel" are each a
  flat benefit the doc only defines at one specific Level, no per-level
  scale like DR/SR: Influence 1 at Level 1 (1 PCP); Detect/Create/
  Open/Influence 2/Mind Reading 1/Telepathy 1/Transform 1 at Level 2
  (3 PCP each);
  Advantage/Disadvantage/One-Shot
  Advantage/One-Shot Disadvantage/Invisible/Dispel/Discorporation 1/
  Telepathy 2
  at Level 3
  (6 PCP each); Influence 3/Mind Alteration 1/Mind Reading 2/Telepathy 3/
  Transform 2 at Level 4 (10 PCP each); Mind Reading 3/Telepathy 4/
  Transform 3/Discorporation 2 at Level 5
  (15 PCP each); Influence 4/Extra Action/Teleport/Mind Alteration 2/
  Mind Reading 4 at Level 6 (21 PCP each); Suppress/Telepathy 5/
  Transform 4/Discorporation 3 at Level 7
  (28 PCP each); Influence 5/Mind Alteration 3/Discorporation 4 at Level 8
  (36 PCP each);
  Transform 5 at Level 9 (45 PCP); Discorporation 5 at Level 10 (55 PCP) -
  the UI locks that entry's Level to the one value and
  disables its Level dropdown (`flatAbilityLevelFor()` in data.js, keyed
  by `FLAT_ABILITY_LEVELS`). Extra Action was Level 4 before the user
  moved it to Level 6, and Discorporation 5 was Level 9 before the user
  moved it to Level 10; `PsionoData.fromJSON`'s generic fixed-Level
  correction (below) handles both the same way.
  Influence 1-5 are five separate Types rather than one Type scaling
  with Level, because each names a distinct, non-overlapping degree of
  mental control (calm -> friendly disposition -> one simple command ->
  successive dangerous commands -> full control of deliberate actions),
  not a single effect that gets proportionally stronger per Level the
  way DR/SR/Hold do.
  `PsionoData.fromJSON` corrects any stored entry's Level to match its
  type's current `FLAT_ABILITY_LEVELS` value on load, so a stale Level
  from before a renumbering doesn't linger disabled in the UI.
  "daze"/"stun" were retired entirely at the user's request ("they are
  handled under Restoration") - inflicting those conditions is no longer
  a purchasable Ability (Restore's Affliction magnitude still cures
  them, unchanged). Three catalog Psionoj used them as their core effect
  (Cause Pain = Stun, Flash = Stun, Slow = Daze); asked what should
  happen to those, the user said "Replace those with Restore 2" - so
  `PsionoData.fromJSON` migrates any stored "daze"/"stun" entry forward
  to `{ type: "restore", restoreKind: "affliction", level: 2 }` (3 PCP)
  regardless of which Type or Level it had stored, with no detail
  pre-filled (needs to be typed in by hand - which Affliction each one
  now represents is a per-build decision, not inferable from the old
  type alone). The same three catalog files were migrated directly on
  disk to match.
  "sleep" was retired and merged into "influence3" - it had the same
  Level 4, 10 PCP cost, so nothing else changed; `PsionoData.fromJSON`
  migrates any stored "sleep" entry forward to "influence3" at Level 4
  (then the generic fixed-Level correction above re-validates that
  Level against `FLAT_ABILITY_LEVELS.influence3`, a no-op since they
  already match). Influence 3's effect text now lists "Sleep" among its
  example one-word commands.
  "extraaction" grants the recipient 1 additional Combat Action per
  combat turn for the Psiono's Duration; purely Help-tab/display text
  beyond the flat 10 PCP cost.
  "suppress" names the target's HP or Resolve via `entry.detail` (so it
  IS in `DETAIL_ABILITY_TYPES`, same mechanic as Advantage/Disadvantage/
  Detect/Create) chosen during construction - for the Psiono's Duration,
  treat the chosen value as 0 and apply the normal consequences of that
  (e.g. 0 HP disables/kills as usual, 0 Resolve breaks as usual); damage
  and recovery keep tracking against the actual value underneath, and
  when the Psiono ends, the updated (post-damage/recovery) value applies;
  purely Help-tab/display text beyond the flat 28 PCP cost (Level 7).
  "influence1"-"influence5" (labeled "Influence 1"-"Influence 5", each
  targeting a sentient or non-sentient mind, no `entry.detail`) run from
  calming the target's fear/anger/agitation while he can still recognize
  danger and choose his response (1), to making him regard the
  Psionisto as a trusted friend who may still refuse a request (2), to
  compelling one simple command he can resist if it clearly endangers
  him or turns him against an ally (3), to compelling successive
  commands even against his own danger/instinct/allies short of his
  certain death (4), to the Psionisto directly controlling his
  deliberate actions including complex standing orders at the cost of
  his life (5); purely Help-tab/display text beyond each one's flat PCP
  cost.
  "mindalteration1"-"mindalteration3", "mindreading1"-"mindreading4", and
  "telepathy1"-"telepathy5" (each targeting a Mind, no `entry.detail`)
  are three more families of separate flat-Level Types, same rationale
  as Influence 1-5 (each member names a distinct degree/variant within
  its family rather than one Type scaling with Level): Mind Alteration
  manipulates a target's dreams/sensory experience (1, Level 4), blocks
  his access to specified memories (2, Level 6), or permanently
  creates/alters/removes specified memories (3, Level 8). Mind Reading
  reveals a target's emotions/general mental state (1, Level 2), his
  surface thoughts and emotions (2, Level 4), probes his deeper
  thoughts/memories/intentions/motivations (3, Level 5), or lets the
  Psionisto experience the target's own sensory perceptions as his own
  (4, Level 6). Telepathy projects thoughts/messages/mental images into
  a target's mind, able to disrupt his attention enough to inflict Daze
  as flavor text only (1, Level 2 - Daze itself isn't a purchasable
  Ability, see the Restore retirement note above), establishes two-way
  mental communication regardless of language, able to overwhelm him
  enough to inflict Stun likewise as flavor text (2, Level 3 - dropped
  from Level 4/10 PCP at the user's request, same generic fixed-Level
  correction as any other renumbering since its type key didn't
  change), projects a complete sensory/emotional experience into the
  target's awareness as though he were living through it (3, Level 4 -
  a new addition inserted into the family), reaches a sleeping target's
  mind through his dreams (4, Level 5, applies to a Sleeping Mind
  specifically - this was "telepathy3" before the insertion above
  pushed it to "telepathy4"; same Level 5/15 PCP, so
  `PsionoData.fromJSON` only renames the type key), or reaches a
  deceased target's consciousness (5, Level 7, applies to a Deceased
  Mind specifically - was "telepathy4", same Level 7/28 PCP, renamed to
  "telepathy5" the same way) - all purely Help-tab/display text beyond
  each one's flat PCP cost.
  "transform1"-"transform5" (each a separate flat-Level Type, no
  `entry.detail`) are a fifth such family, pasted by the user as a new
  master-list addition: unlike Mind Alteration/Mind Reading/Telepathy,
  each member targets a different kind of matter rather than one shared
  target type, and none scale smoothly with Level the way DR/SR do.
  Transform 1 (Level 2) changes a creature's or object's surface
  coloration, markings, or texture while preserving its underlying
  shape. Transform 2 (Level 4) changes an inorganic material's overall
  shape while preserving its mass and composition. Transform 3
  (Level 5) changes the shape and proportions of part or all of a
  living body or other organic material. Transform 4 (Level 7) alters
  an inorganic material's microscopic structure or chemical
  composition. Transform 5 (Level 9) alters the molecular structure of
  organic compounds or the cellular structure of living tissue - all
  purely Help-tab/display text beyond each one's flat PCP cost
  (`FLAT_ABILITY_LEVELS.transform1`-`.transform5`: 2/4/5/7/9, i.e.
  3/10/15/28/45 PCP).
  "discorporation1"-"discorporation5" (each a separate flat-Level Type,
  applies to the recipient's own Consciousness, no `entry.detail`) are a
  sixth such family, also a new master-list addition: an escalating
  progression of projecting/existing outside one's own body rather than
  a target-matter distinction like Transform. Discorporation 1 (Level 3)
  projects the recipient's consciousness outside his body to observe his
  surroundings from another perspective. Discorporation 2 (Level 5) lets
  it travel independently of his body and pass through physical
  barriers, unable to interact with the physical world or cast Psionoj
  while doing so. Discorporation 3 (Level 7) lets him exist
  independently of his body in an incorporeal state while retaining his
  Psionika capabilities. Discorporation 4 (Level 8) lets him transfer
  his consciousness into another living body, displacing its existing
  consciousness. Discorporation 5 (Level 10, moved up from Level 9 at
  the user's request) lets his consciousness survive the destruction of
  his physical body and continue existing independently - all purely
  Help-tab/display text beyond each one's flat PCP cost
  (`FLAT_ABILITY_LEVELS.discorporation1`-`.discorporation5`: 3/5/7/8/10,
  i.e. 6/15/28/36/55 PCP).
  "advantage"/"disadvantage" last the Psiono's Duration and name one
  specific skill, "detect" names a category to look for (e.g. energy,
  life, traps), "create" names a substance or phenomenon to produce
  (e.g. fire, water, air, light), and "suppress" names the target's HP
  or Resolve, via a shared free-text `entry.detail`
  (`abilityTypeNeedsDetail()` in data.js, keyed by `DETAIL_ABILITY_TYPES`,
  prompted per-type by `abilityDetailPlaceholder()`/
  `ABILITY_DETAIL_PLACEHOLDERS`) - shown as a second input line on that
  entry's row (`abilityEntryRowHTML()` in app.js) and folded into the
  display text by `abilityEntryDisplay()` in data.js ("... on Persuade" /
  "... on energy" / "... on fire"). `entry.detail` was named generically
  because Detect needed the same one-free-text-field mechanic
  Advantage/Disadvantage already had, just for a category instead of a
  skill - it was called `entry.skill` before Detect existed;
  `PsionoData.fromJSON` migrates any entry still using that old key
  forward.
  "detect" reveals whether anything in the chosen category is present
  within the region the Psiono examines - purely Help-tab/display text
  beyond the flat 3 PCP cost.
  "create" produces a small amount of the named substance/phenomenon -
  what one casting actually produces is defined in the Psiono's own
  description, not computed here; purely Help-tab/display text beyond
  the flat 3 PCP cost. It replaced an earlier "createfire" Type (Level 1,
  always fire, no detail field) - the user asked to generalize it to any
  named substance/phenomenon at Level 2; `PsionoData.fromJSON` migrates
  any entry still using the old "createfire" type (and its Level 1)
  forward to "create"/Level 2, with no detail (filled in by hand).
  "oneshotadvantage"/"oneshotdisadvantage" instead apply once to any Task
  Check with no named skill, ending the instant that Task Check resolves
  win or lose - purely Help-tab/display text, no further PCP effect.
  "invisible" makes the target undetectable by sight and electromagnetic
  senses for the Psiono's Duration (sound/touch/tracks can still reveal
  him, free movement allowed) - if he attacks, the Attack resolves while
  still invisible, then it ends regardless of hit or miss; also purely
  Help-tab/display text beyond the flat 6 PCP cost.
  "dispel" targets one other active Psiono, chosen at cast time rather
  than named during construction (so it's NOT in `DETAIL_ABILITY_TYPES` -
  no `entry.detail`), and immediately ends it as though its Duration had
  expired - anything that Psiono already caused keeps happening on its
  own (e.g. dispelling a "create" Psiono extinguishes its flame, but a
  candle it already lit keeps burning); purely Help-tab/display text
  beyond the flat 6 PCP cost.
  "open" likewise names no construction-time detail (not in
  `DETAIL_ABILITY_TYPES`) - it opens whatever mundane closure (door,
  hatch, gate, lid, clasp, etc.) is selected at cast time; purely
  Help-tab/display text beyond the flat 3 PCP cost.
  "teleport" also names no construction-time detail - it instantly
  moves a creature or object (selected at cast time) to any unoccupied
  space within the Psiono's Range, with no intervening space traversed;
  purely Help-tab/display text beyond the flat 21 PCP cost (Level 6 -
  it was Level 2/3 PCP before the user moved it, same generic
  fixed-Level migration in `PsionoData.fromJSON` as Extra Action's
  renumbering above).
  "sr" scales with Level (1 point per Level, reduces incoming Resolve
  Damage per hit per the doc's updated Ability writeup). SR doubles (2
  points per Level) for a Stationary effect - one that doesn't move with
  a recipient, e.g. a ward fixed on a location - purely Help-tab/display
  text, no separate field (a Stationary build is a description, not a
  stored value, same treatment as DR's conditions below). "dr" also
  scales with Level but grants 2 points of DR per Level (not 1) per that
  same writeup - full listed DR on a successful, aware Dodge/Parry, OR
  if the protection applies to a single damage type (e.g. lightning,
  fire, acid - this replaced the separate "Specific Damage Type Only"
  Limitation the user had me add and then remove, folding the same idea
  into DR's own effect text instead of a Psiono-level refund), otherwise
  half (Help-tab text only, not separately computed) - see
  `abilityShortLabel()`'s `dr` branch in data.js.
  "restore" merges the old standalone "healbody"/"healmind" Types into
  one, per the user's updated doc, with a second choice -
  `entry.restoreKind` ("health"/"resolve"/"affliction"/"sense"/"limb"/
  "life"/"lifepermanent", see `RESTORE_KIND_OPTIONS` in data.js) - that
  determines its permitted magnitude/Level, shown as its own dropdown
  (`.abilityEntryRestoreKind`, `abilityEntryRowHTML()` in app.js) only
  when `entry.type === "restore"`. "health"/"resolve" scale 1-10 exactly
  like the old Heal Body/Heal Mind did (1 point restored per Level,
  Resolve usable only on another target); "affliction" (Level 2 only),
  "sense" (Level 4 only), "limb" (Level 6 only), "life" (Level 8 only),
  and "lifepermanent" (Level 10 only) are flat single-magnitude kinds.
  Because Restore's Level-lock
  depends on `entry.restoreKind` rather than `entry.type` alone, the
  usual `flatAbilityLevelFor()`/`abilityTypeNeedsDetail()`/
  `abilityDetailPlaceholder()` (keyed only by type) can't express it, so
  data.js adds entry-aware equivalents - `entryFixedLevel()`,
  `entryNeedsDetail()`, `entryDetailPlaceholder()` - that check for
  "restore" first and fall back to the Type-only versions otherwise;
  every call site that used to read `entry.type` alone (app.js's row
  HTML/change handler, `abilityEntryDisplay()`, and the generic
  fixed-Level correction in `PsionoData.fromJSON`) now goes through
  these instead. "affliction" ends one instance of a named affliction
  (`entry.detail`, e.g. Daze, Stun, Sleep - poison and disease moved
  under Transform) - any Health/Resolve already lost is restored
  separately, not automatically.
  "sense" restores one named impaired/lost sense (`entry.detail`, e.g.
  sight, hearing). "limb" regrows a missing limb or restores function to
  a disabled one. "life" returns a deceased target to life with 1 Health
  (further healing follows normal rules) - the revival is temporary,
  with no fixed duration or trigger defined (left to the GM's
  judgment); "lifepermanent" (added at the user's request as a
  stronger version, Level 10 only, 55 PCP) does exactly the same thing
  except the revival doesn't expire. None of "limb"/"life"/
  "lifepermanent" need `entry.detail`, all purely Help-tab/display text
  beyond their flat cost. `PsionoData.fromJSON` migrates any stored "healbody"/"healmind"
  entry forward to `{ type: "restore", restoreKind: "health"/"resolve" }`
  (same Level/PCP, nothing recosts); I also directly updated the two
  catalog files that used them ("Restore Health.json", "Calm the
  Mind.json" - both seed-pattern, `dirty: true`).
  "move"/"telekineticweight" also scale with Level 0-10, but via their own
  lookup tables (`ABILITY_MOVE_YARDS`/`ABILITY_TELEKINETIC_WEIGHT_LB` in
  data.js - max yd/Combat Action moved, or max lb lifted/moved by
  telekinesis) rather than a flat "+1/Level"; their Total PCP column still
  matches the same `triangularCost(level)` every other statistic uses
  (confirmed against the doc's own table), so no cost-side special case
  was needed, only the display lookup. Move's rate is per Combat Action,
  NOT per combat turn (a turn is 3 Combat Actions, same distinction as
  Casting Time) - the user corrected an earlier mislabeling; the table's
  numbers themselves were unchanged, only the unit label (data.js/
  WSPB.html/this file).
  "healthdamage"/"resolvedamage" (labeled "Damage Health"/"Damage
  Resolve" in the UI) scale 1 point of Health/Resolve Damage per Ability
  Level against the target, same as Restore's Health kind/SR - reduced by the
  target's own DR/SR same as any other damage source. This resolves what
  was previously an open design question (the doc's own Outstanding
  Design Decisions list (#9) used to leave the damage-per-level formula
  undefined; the doc's updated Ability writeup gives it explicitly now).
  "armorpiercingdr"/"armorpiercingsr" (labeled "Armor Piercing (DR)"/
  "Armor Piercing (SR)") also scale 1:1 with Level (min/max 1-10, normal
  triangular cost) - meant to be combined on the same build with a
  "healthdamage"/"resolvedamage" entry respectively (same
  multiple-entries-per-build mechanic as the "Combined Shield" DR+SR
  example), each Level reducing the target's applicable
  DR/SR by 1 for that attack only, to a minimum of 0; purely
  Help-tab/display text, no cross-entry enforcement or cost interaction
  with the paired damage entry.
  "hold" also scales 1:1 with Level (min/max 1-10, normal triangular
  cost, no lookup table or flat-Level lock needed) - its Hold Strength
  equals the purchased Level, restrains the target for the Psiono's
  Duration or until broken, and the Psionisto adds that Strength to his
  Task Check opposing a break attempt; purely Help-tab/display text, no
  separate break mechanic computed here.
  The UI
  (`app.js`) renders `abilityEntries` as a dynamic row list
  (`renderAbilityEntries()`/`abilityEntryRowHTML()`, each row a Type
  select + Level select + remove button, plus the detail input when that
  type needs one, event-delegated from the `#abilityEntriesList`
  container) with a "+ Add Ability" button, instead of the old single
  Potency Level/Type select pair. `PsionoData.fromJSON` migrates forward
  from every earlier schema - single `potencyLevel`/`potencyType`, then
  repeatable `potencyEntries`/`potencyNote`, then the separate
  `healthDamageLevel`/`resolveDamageLevel` fields - into one
  `abilityEntries`/`abilityNote` pair on load, so old files of any
  vintage still load correctly.
  `baseRangeLevel` + `baseRangeTouch` (bool - a second Level 1 option, same
  1 PCP cost, for direct-contact range instead of 1 yard; unlike Level 0
  Self it can target someone other than the caster - merged into the
  Base Range Level dropdown as an extra "Level 1: Touch" option, same
  pattern as Concentration below), `durationLevel` + `durationConcentration` (bool - an
  alternative to purchasing a fixed Duration, 0 PCP either way: mutually
  exclusive with `durationLevel`'s triangular cost, which is skipped when
  this is set), `targetsLevel`, `areaShape` + `areaLevel`; Limitations,
  each an independently-chosen flat PCP refund that stacks with the others -
  `lineOfSightOnly` (bool, refunds 1 PCP: can affect only targets/
  locations directly visible to the caster, blocked by solid obstacles even
  within Range/Area), `opposed` (bool, refunds 1 PCP: casting requires
  a successful Task Check against the target - an animal, person, or
  Construct; typical TN = target's Tier × 3; failure means no effect, purely
  Help-tab/display text, no further PCP/field effect beyond the refund),
  `eyeLock` (bool, refunds 1 PCP: the Psionisto must establish direct eye
  contact with the target, even if only momentarily, to successfully cast
  the Psiono - eye contact need not be maintained after casting; purely
  Help-tab/display text, no further PCP/field effect beyond the refund,
  same pattern as `lineOfSightOnly`/`opposed`), `backlash` (bool, refunds
  1 PCP: on a failed casting Task Check, the Psionisto suffers Resolve
  Damage equal to the Psiono's Tier, ignoring SR; purely Help-tab/display
  text, no further PCP/field effect beyond the refund, same pattern as
  the others). Maintenance was retired and replaced by
  `durationConcentration` above, it's no longer a Limitation; `nonSentient`
  (bool, refunded 5 PCP: affected only non-sentient creatures) was retired
  later at the user's request - also no longer a Limitation, field removed
  entirely from `PsionoData` (constructor no longer sets it, and
  `PsionoData.fromJSON` explicitly `delete`s any stale stored value rather
  than leaving it an inert unused property); Operations (array of 0+ of 7
  descriptive-tag keys, no cost) was retired entirely at the user's request
  - same treatment, field removed from the constructor and `fromJSON`
  `delete`s any stale stored value; `manifestationTime` (string, one of
  `MANIFESTATION_TIME_OPTIONS`' values, refunding 0-7 PCP by how long the
  effect took to fully develop after casting) was likewise retired at the
  user's request and merged into Casting Time below - same treatment,
  `MANIFESTATION_TIME_OPTIONS`/`manifestationTimeLabel()`/
  `manifestationTimeRefund()` removed from data.js entirely, and `fromJSON`
  `delete`s any stale stored value; and `castingTimeLevel` (number 0-8,
  refunds `castingTimeRefundFor(level, minLevel)` PCP - base values 0/0,
  1/0, 2/1, 3/2, 4/3, 5/4, 6/5, 7/6, 8/7 per the user's pasted doc table,
  replacing the old free-text `castingTimeNote` override): Level 0 = 1
  Combat Action and Level 1 = 2 Combat Actions are the two listed no-refund
  defaults, Level 2+ is a genuine Limitation regardless of context - the
  Psionisto must stay engaged in casting for the whole chosen time or the
  Psiono fails to manifest if interrupted; the Psiono manifests immediately
  on completing Casting Time, at which point Duration begins, with no extra
  Resolve required regardless of length.
  Level 1 (2 Combat Actions) is a MINIMUM,
  not just a default, whenever an Area shape + Level > 0 is purchased -
  `minCastingTimeLevel(areaShape, areaLevel)` in data.js enforces it: the
  stored `castingTimeLevel` can still be below it (e.g. a stale catalog
  value, or Area added after Casting Time was set), so the floor is
  applied wherever the Level is actually used - `computePsionoCreation`'s
  `castingTimeLevelEffective`/refund, `displayCastingTime`, and the
  `#fCastingTimeLevel` dropdown (app.js disables the Level 0 option and
  re-syncs the select's value whenever Area or Casting Time changes)
  - rather than mutating the stored field in `fromJSON`. Per the user's
  follow-up request, Level 1's refund is now conditional rather than
  always 0: it only costs no refund when 2 Combat Actions is this
  Psiono's own required minimum (Area purchased); with no Area purchased,
  the Psiono could cast in 1 Combat Action, so choosing 2 anyway is a
  self-imposed delay refunding 1 PCP, same as any other Limitation of that
  size - `castingTimeRefundFor(level, minLevel)` takes the Psiono's
  effective minimum (passed as `castingTimeMinLevel` from
  `computePsionoCreation`) and special-cases Level 1 on that basis; Levels
  2-8 keep their fixed doc-table refund regardless of Area, since the user
  only asked to fix Level 1's gap, not the rest of the table. The
  `#fCastingTimeLevel` dropdown's Level 1 option text is rebuilt live in
  `updateComputedUI` (app.js) to show "(refunds 1 PCP)" only when it
  currently applies, since the option list itself is built once at startup
  and otherwise can't reflect a value that depends on the selected item.
  `fromJSON` `delete`s any stale `castingTimeNote` rather than guessing a
  Level from its free text - the two catalog files that had meaningful
  note text were migrated by hand).
  Plus getters for computed/display values. `toJSON`/`fromJSON`/`clone`/
  `createNew` match WSHB's pattern.
- `data.js`: `PSIONO_DOMAINS` (8, classification only),
  `pcpBudgetForTier()` (Tier×10), `triangularCost(level)` (the SAME
  Level×(Level+1)/2 table every Construction Statistic uses - confirmed
  against the doc's own worked "Psychic Missile" example), the Base
  Range/Duration/Targets/Area lookup tables + display helpers, and
  `computePsionoCreation(build)`. Area shapes (`PSIONO_AREA_SHAPES`) are
  Sphere/Hemisphere/Cone/Cylindrical Ray plus `"wall"` (added later, same
  triangular PCP cost per Level as every other shape) - Wall is a flat
  barrier, not a volume, so its purchased Level sets only its length
  (reusing Cylindrical Ray's reach column in `PSIONO_AREA_SIZES` rather
  than a new table - confirmed with the user, not guessed); its height
  (3 yd, `WALL_DEFAULT_HEIGHT_YD`) and thickness (1 ft,
  `WALL_DEFAULT_THICKNESS`) are fixed defaults with no separate Level or
  PCP cost, handled as a special case in `displayArea()`. Critical
  structural difference from the
  old system: each statistic is triangulated **independently, then
  summed** (NOT summed-then-triangulated like the old single-tier-pool
  model) - `totalCost = abilityCost + baseRangeCost + durationCost +
  targetsCost + areaCost` (where `durationCost` is 0 when
  `durationConcentration` is set, instead of the usual triangular cost),
  minus the summed Limitation refunds (`lineOfSightOnly`
  1 PCP + `opposed` 1 PCP + `eyeLock` 1 PCP + `backlash` 1 PCP + the
  chosen Casting Time's refund (0-7 PCP, `castingTimeRefund` in
  `computePsionoCreation`'s return value), independently stackable) =
  `netCost`,
  which must not exceed `pcpBudget` (`overBudget` flag). Concentration's
  actual mechanic (reduces available
  Combat Actions by 1/turn; a Discipline Task Check vs. TN = damage taken
  is required on each hit taken while maintaining it, or it ends) is kept
  as Help-tab reference text (`CONCENTRATION_NOTE` in `data.js`) - it has
  no further PCP effect, so nothing else computes it.
  `resolveCost` (via `resolveCostFor(build)`) = Psiono Tier only - it does
  NOT scale with DR/SR or any other Ability Type/Level. An earlier doc
  draft had a "+3 Resolve per point of DR/SR" add-on (confirmed at the
  time against worked examples: Tier 1, Ability Level 3 DR = 10 Resolve);
  the user explicitly retracted that add-on later, so DR/SR now costs only
  the normal triangular PCP cost like any other Construction Statistic, with
  no separate Resolve-side scaling. This also closes the old "Combined
  Shield" (simultaneous DR+SR) gap - moot now that neither affects Resolve.
  The doc's other Resolve add-ons - paying extra Resolve at cast time for
  bonus Health/Resolve Damage, or to restore Health/Resolve - are
  per-casting GM-table choices with no PCP/Tier effect, not build-time
  fields, so they're kept as Help-tab reference text only, like Bypassing
  DR/SR.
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
replaced entirely a second time (this Domain/Construction Statistics
system derived from `Warp Space Psionikaj v2.docx`, which originally also
had an Operations classification - retired entirely at the user's request,
see above). Expect more structural churn - this is still an
actively-iterated homebrew ruleset, not a stable spec.

## Open design questions (per the docx's own "Outstanding Design Decisions")

- Whether Resistance is needed as a separate statistic for opposing
  effects, and how resistance rolls interact with Domain Ability modifiers.
- How the completed Psiono determines casting difficulty/energy
  expenditure beyond the Resolve-cost-equals-Tier convention this app
  assumes (confirmed with the user, not stated in the docx itself).
- The five-Tier PCP progression is untested/unbalanced by the doc's own
  admission.
- Additional Limitations beyond Line of Sight Only, Opposed, Eye Lock,
  Backlash, and Casting Time, and other exceptions to the standard PCP
  budget, are undefined.
- Domain classifications are untested against a broad Psiono catalog.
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
