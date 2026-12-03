// Repository data for the Warp Space Psionoj Builder (WSPB) - a standalone
// homebrew Psiono creation tool. See "Warp Space Psionikaj v2.docx" (project
// root) for the full derivation of these tables and formulas. This is a full
// breaking rewrite of the old Base Effect / Modifier model: a Psiono is now
// built from a Domain (classification only, no cost), a Psiono Tier (1-5,
// sets the PCP budget), and independent Construction Statistics (each
// separately leveled 0-10, each costed on the same triangular table, then
// summed), minus any Limitations refund (Line of Sight Only, Opposed;
// Maintenance was retired from the doc and replaced by Concentration, a
// Duration alternative - see below; Non-Sentient was retired later at the
// user's request). Operations (descriptive tags) were retired later too, at
// the user's request - the classification is Domain only now.

// ---------------------------------------------------------------------------
// Domains - exactly one per Psiono, classification only (no PCP cost).
// ---------------------------------------------------------------------------
const PSIONO_DOMAINS = [
  { key: "aegistics", name: "Aegistics", desc: "Protection, shielding, suppression, and countermeasures." },
  { key: "manifestation", name: "Manifestation", desc: "Creation, summoning, transportation, and displacement." },
  { key: "cognition", name: "Cognition", desc: "Detection, perception, prediction, and information gathering." },
  { key: "psychodynamics", name: "Psychodynamics", desc: "Mental influence, emotions, compulsion, and behavioral modification." },
  { key: "energetics", name: "Energetics", desc: "Energy generation, projection, and manipulation." },
  { key: "perceptics", name: "Perceptics", desc: "Illusions, concealment, sensory alteration, and deception." },
  { key: "thanatology", name: "Thanatology", desc: "Death, decay, vitality, and postmortem phenomena." },
  { key: "metamorphics", name: "Metamorphics", desc: "Transformation of matter, organisms, and physical properties." },
];
function getDomainDef(key) {
  return PSIONO_DOMAINS.find((d) => d.key === key) || null;
}

// ---------------------------------------------------------------------------
// PCP Budget by Psiono Tier (1-5): Budget = Tier x 10.
// ---------------------------------------------------------------------------
function pcpBudgetForTier(tier) {
  return Math.max(1, Math.min(5, Number(tier) || 1)) * 10;
}

// ---------------------------------------------------------------------------
// Triangular PCP cost - every Construction Statistic (Ability, Base Range,
// Duration, Targets, Area) uses this same table, confirmed by the doc's
// worked Psychic Missile example (Health Damage Ability Level 3 = 6 PCP,
// Range Level 2 = 3 PCP, Targets Level 1 = 1 PCP, summed to a 10 PCP total)
// rather than one combined tier-sum like the old system.
// ---------------------------------------------------------------------------
function triangularCost(level) {
  const n = Math.max(0, Number(level) || 0);
  return (n * (n + 1)) / 2;
}

// ---------------------------------------------------------------------------
// Base Range - Band 1 is the purchased value (yards; Level 0 = Self, no
// range purchase needed). Bands 2-4 are cast-time extensions at increasing
// Disadvantage, not separate purchases - each band simply doubles the one
// before it, so only Band 1 is stored per level.
//
// Touch is a second Level 1 option (same 1 PCP cost, not a separate Level)
// for direct-contact Psionoj - unlike Level 0 Self, it can target someone
// other than the caster, just at point-blank range instead of 1 yard.
// ---------------------------------------------------------------------------
const PSIONO_BASE_RANGE_BAND1 = ["Self", 1, 3, 10, 30, 100, 300, 1000, 3000, 10000, 30000];
function baseRangeBand1(level) {
  return PSIONO_BASE_RANGE_BAND1[Math.max(0, Math.min(10, Number(level) || 0))];
}
function baseRangeBands(level) {
  const band1 = baseRangeBand1(level);
  if (typeof band1 !== "number") return [band1];
  return [band1, band1 * 2, band1 * 4, band1 * 8];
}
function displayBaseRange(level) {
  const bands = baseRangeBands(level);
  if (bands.length === 1) return bands[0]; // "Self"
  return `${bands[0]} yd (Band 1) / ${bands[1]} yd (DisAdv 1) / ${bands[2]} yd (DisAdv 2) / ${bands[3]} yd (DisAdv 3)`;
}
// Short form for dropdown option labels - Band 1 only.
function baseRangeShortLabel(level) {
  const band1 = baseRangeBand1(level);
  return typeof band1 === "number" ? `${band1.toLocaleString()} yd` : band1;
}

// ---------------------------------------------------------------------------
// Duration - Level 0-10 purchases a fixed Duration (triangular PCP cost as
// usual). Concentration is an alternative to purchasing a fixed Duration at
// all: 0 PCP, but the Psiono only remains active while the Psionisto
// maintains it (see CONCENTRATION_NOTE below for the full mechanic) - the
// two are mutually exclusive, not stacked.
// ---------------------------------------------------------------------------
const PSIONO_DURATION_LABELS = [
  "Instantaneous",
  "1 combat turn (5 seconds)",
  "3 combat turns (15 seconds)",
  "1 minute",
  "5 minutes",
  "1 hour",
  "12 hours",
  "1 day",
  "1 week",
  "1 month",
  "1 year",
];
function displayDuration(level) {
  return PSIONO_DURATION_LABELS[Math.max(0, Math.min(10, Number(level) || 0))];
}
const CONCENTRATION_NOTE =
  "Concentration (no fixed Duration purchased, 0 PCP). The Psiono remains active only while the Psionisto maintains it: it reduces his available Combat Actions by 1 each turn (no extra Resolve or Casting Task Check needed to maintain it). If he takes damage while concentrating, he must pass a Discipline Task Check vs. TN (damage taken) for each Psiono he's maintaining, or that Psiono ends immediately; he may also end it voluntarily at no Action cost.";

// ---------------------------------------------------------------------------
// Targets
// ---------------------------------------------------------------------------
const PSIONO_TARGETS_MAX = [0, 1, 3, 6, 10, 15, 20, 30, 40, 50, 100];
function displayTargets(level) {
  return PSIONO_TARGETS_MAX[Math.max(0, Math.min(10, Number(level) || 0))];
}
function targetsShortLabel(level) {
  const n = displayTargets(level);
  return `${n} target${n === 1 ? "" : "s"}`;
}

// ---------------------------------------------------------------------------
// Area - choose a shape; all shapes cost the same PCP at a given level, only
// the resulting size differs. Table gives final distances (yards), shape
// bonuses already applied. Wall is a flat barrier rather than a volume -
// its purchased Level sets its length only (reusing Cylindrical Ray's reach
// column, confirmed with the user rather than guessed), while its height
// (3 yd) and thickness (1 ft) are fixed defaults, not purchasable.
// ---------------------------------------------------------------------------
const PSIONO_AREA_SHAPES = [
  { key: "sphere", label: "Sphere", unit: "radius" },
  { key: "hemisphere", label: "Hemisphere", unit: "radius" },
  { key: "cone", label: "30° Cone", unit: "reach" },
  { key: "cylinder", label: "Cylindrical Ray", unit: "reach" },
  { key: "wall", label: "Wall", unit: "long" },
];
const PSIONO_AREA_SIZES = {
  //            sphere  hemisphere  cone  cylinder  wall
  0: [0, 0, 0, 0, 0],
  1: [1, 2, 3, 4, 4],
  2: [3, 4, 10, 12, 12],
  3: [6, 8, 20, 24, 24],
  4: [10, 12, 35, 40, 40],
  5: [15, 20, 50, 60, 60],
  6: [20, 25, 65, 80, 80],
  7: [30, 35, 100, 120, 120],
  8: [40, 50, 135, 160, 160],
  9: [50, 60, 165, 200, 200],
  10: [100, 120, 335, 400, 400],
};
const WALL_DEFAULT_HEIGHT_YD = 3;
const WALL_DEFAULT_THICKNESS = "1 ft";
function getAreaShapeDef(key) {
  return PSIONO_AREA_SHAPES.find((s) => s.key === key) || null;
}
function areaSizeFor(shapeKey, level) {
  const shape = getAreaShapeDef(shapeKey);
  if (!shape) return 0;
  const idx = PSIONO_AREA_SHAPES.indexOf(shape);
  return PSIONO_AREA_SIZES[Math.max(0, Math.min(10, Number(level) || 0))][idx];
}
function displayArea(shapeKey, level) {
  const shape = getAreaShapeDef(shapeKey);
  if (!shape) return "None";
  if (shape.key === "wall") {
    return `Wall, ${areaSizeFor(shapeKey, level)} yd long, ${WALL_DEFAULT_HEIGHT_YD} yd high, ${WALL_DEFAULT_THICKNESS} thick`;
  }
  return `${shape.label}, ${areaSizeFor(shapeKey, level)} yd ${shape.unit}`;
}

// ---------------------------------------------------------------------------
// Limitations - each is independently chosen and its PCP refund stacks with
// any others. Maintenance was retired entirely and replaced by Concentration
// (see Duration above) - no PCP refund, a different Duration mechanic instead.
// ---------------------------------------------------------------------------
const LINE_OF_SIGHT_ONLY_REFUND = 1;
const OPPOSED_REFUND = 1;
const EYE_LOCK_REFUND = 1;
const BACKLASH_REFUND = 1;

// ---------------------------------------------------------------------------
// Casting Time - how long the Psionisto must spend casting a Psiono before
// its effect manifests (at which point its Duration begins). Most Psionoj
// need 1 Combat Action; those affecting an Area need a minimum of 2 Combat
// Actions (Level 1) - neither refunds PCP when it's the Psiono's own
// required minimum. Longer Casting Times are a Limitation, refunding PCP
// by Level (0-8) per the user's pasted doc table: the Psionisto must stay
// engaged in casting for the whole chosen time, or the Psiono fails to
// manifest if interrupted; extended Casting Times need no extra Resolve.
// (Manifestation Time, a separate after-casting delay, was retired at the
// user's request and merged into this Limitation.)
//
// Level 1 (2 Combat Actions) is a special case: it's the doc's listed
// 0-refund default alongside Level 0, but it only "comes free" when 2
// Combat Actions is already the Psiono's own required minimum (an Area of
// Effect is purchased). A Psiono with NO Area purchased could cast in 1
// Combat Action - choosing 2 anyway is a self-imposed (if minor) delay, so
// it refunds 1 PCP just like it would for any other Psiono that chose a
// Casting Time beyond its own minimum. Levels 2-8 keep their fixed refund
// from the doc table regardless of Area, since those are already slower
// than either possible minimum (per the user's request).
// ---------------------------------------------------------------------------
const CASTING_TIME_OPTIONS = [
  { value: 0, label: "1 Combat Action (Default)", refund: 0 },
  { value: 1, label: "2 Combat Actions (Area of Effect minimum)", refund: 0 },
  { value: 2, label: "3 Combat Turns", refund: 1 },
  { value: 3, label: "1 Minute", refund: 2 },
  { value: 4, label: "1 Hour", refund: 3 },
  { value: 5, label: "1 Day", refund: 4 },
  { value: 6, label: "1 Week", refund: 5 },
  { value: 7, label: "1 Month", refund: 6 },
  { value: 8, label: "1 Year", refund: 7 },
];
function castingTimeLabel(level) {
  const def = CASTING_TIME_OPTIONS[Math.max(0, Math.min(8, Number(level) || 0))];
  return def ? def.label : CASTING_TIME_OPTIONS[0].label;
}
// minLevel is this Psiono's own required minimum (0 normally, 1 if an Area
// of Effect is purchased - see minCastingTimeLevel). Level 1 only refunds
// 1 PCP when it's NOT that minimum, i.e. the Psionisto chose to cast
// slower than the 1 Combat Action this Psiono could otherwise manage.
function castingTimeRefundFor(level, minLevel) {
  const lvl = Math.max(0, Math.min(8, Number(level) || 0));
  const def = CASTING_TIME_OPTIONS[lvl];
  if (!def) return 0;
  if (lvl === 1) return (Number(minLevel) || 0) < 1 ? 1 : 0;
  return def.refund;
}
// A Psiono with an Area of Effect purchased (shape chosen and Level > 0)
// can't cast faster than 2 Combat Actions (Level 1) - Level 1 is a floor,
// not just a default, so a stored/selected Level 0 is bumped up to it.
function minCastingTimeLevel(areaShape, areaLevel) {
  return areaShape && Number(areaLevel) > 0 ? 1 : 0;
}

// Ability defines what the Psiono does and what its effect applies to;
// magnitude is the Ability Level purchased, each Ability having its own
// min/max magnitude (fixed-cost when they're equal). Freeform per-build
// (see data.js header comment) except these named Types the doc gives
// explicit numbers for:
// - Damage Reduction (DR), min/max 1-10: grants 2 points of listed DR per
//   Ability Level against incoming Health Damage, for the Psiono's
//   Duration, treated as a standard energy shield - the recipient gets
//   the full listed DR if he's aware of the attack and succeeds on a
//   Dodge or Parry, OR if the protection applies to a single damage type
//   (e.g. lightning, fire, acid); otherwise half. Purely Help-tab/display
//   text beyond the normal triangular cost - no separate field for naming
//   that single damage type, same treatment as being aware/successful on
//   a Dodge or Parry (a circumstance of the attack, not a stored value).
// - Stress Reduction (SR), min/max 1-10: grants 1 point of SR per Ability
//   Level against incoming Resolve Damage, for the Psiono's Duration;
//   each point reduces Resolve Damage from each applicable hit by 1. A
//   Stationary effect (one that doesn't move with a recipient, e.g. a
//   ward fixed on a location) grants double the listed SR instead - also
//   purely Help-tab/display text, no separate field.
// - Restore (merged the old standalone Heal Body/Heal Mind Types into
//   one, per the user's updated doc): choose a Restore Magnitude when
//   constructing the Psiono (`entry.restoreKind`, see RESTORE_KIND_OPTIONS
//   below) - that choice determines the permitted magnitude/Level.
//   Health and Resolve, min/max 1-10 each, scale exactly like the old
//   Heal Body/Heal Mind did: Health restores up to 1 point of the
//   recipient's lost Health per Ability Level, subject to the Resolve
//   Cost and his normal maximum; Resolve restores up to 1 point of
//   another recipient's lost Resolve per Ability Level, subject to the
//   same limits - usable only on another target, never the Psionisto
//   himself. Affliction (Level 2 only, 3 PCP) ends one instance of a
//   named affliction (e.g. Daze, Stun, Sleep - poison and disease moved
//   under Transform) chosen via `entry.detail` - any Health/Resolve already lost must be
//   restored separately. Sense (Level 4 only, 10 PCP) restores one
//   impaired or lost sense named via `entry.detail` (e.g. sight for
//   Remove Blindness, hearing for Remove Deafness). Limb (Level 6 only,
//   21 PCP) regrows one missing limb or restores function to one
//   permanently disabled limb - no detail needed, generic. Life,
//   Temporary (Level 8 only, 36 PCP) returns a deceased target to life
//   with 1 Health - further healing follows the normal rules; the
//   revival is temporary (no fixed duration/trigger defined - left to
//   the GM's judgment whether/when the target dies again), no detail
//   needed. Life, Permanent (Level 10 only, 55 PCP, added per the
//   user's request as a stronger version of Life, Temporary) returns a
//   deceased target to life with 1 Health exactly the same way, except
//   the revival does not expire - no detail needed. All purely
//   Help-tab/display text beyond each kind's cost.
// - Move / Telekinetic Weight, min/max 1-10: max distance moved per
//   Combat Action (NOT combat turn - a turn is 3 Combat Actions, see the
//   Casting Time comment above), or max weight lifted/moved by
//   telekinesis - scale with Level via their own lookup tables below
//   rather than a flat "+1/Level".
// - Damage Health / Damage Resolve (internal type keys "healthdamage"/
//   "resolvedamage" - unchanged since they were folded in as separate
//   standalone Levels, only their label/effect text changed), min/max
//   1-10: inflicts Health/Resolve Damage at the purchased magnitude
//   (1 point per Ability Level, same as Heal Body/SR) against the
//   target's Health/Resolve - applicable DR/SR on the target's side
//   reduces it, same as any other source of that damage. This resolves
//   the previously-open "no damage formula defined" design question.
// - Armor Piercing (DR) / Armor Piercing (SR), min/max 1-10: paired with
//   a Damage Health/Damage Resolve entry on the same attack - each
//   Ability Level reduces the target's applicable DR/SR by 1 for that
//   attack only, to a minimum of 0. Purely Help-tab/display text beyond
//   the normal triangular cost; pairing it with the matching damage
//   entry is on the build (same as any other combined-entry Ability,
//   e.g. Health Damage + Armor Piercing (DR)), not enforced here.
// - Hold, min/max 1-10: restrains the target for the Psiono's Duration or
//   until someone breaks it - the Hold's Strength equals the purchased
//   magnitude, and the Psionisto adds that Strength to his Task Check
//   when opposing a break attempt. Purely Help-tab/display text beyond
//   the normal triangular cost - no separate break mechanic computed
//   here.
// - Fixed, Level-only Types with no per-Level scaling (this list only
//   tracks the original Influence/Mind Alteration/Mind Reading/Telepathy
//   families - see the dedicated Transform/Discorporation comment blocks
//   above for those two): Influence 1
//   (Level 1, 1 PCP); Detect, Create, Open, Influence 2, Mind
//   Reading 1, and Telepathy 1 (Level 2, 3 PCP each); Advantage/
//   Disadvantage/One-Shot Advantage/One-Shot Disadvantage/Invisible/
//   Dispel/Telepathy 2 (Level 3, 6 PCP each); Influence 3, Mind
//   Alteration 1, Mind Reading 2, and Telepathy 3 (Level 4, 10 PCP
//   each); Mind Reading 3 and Telepathy 4 (Level 5, 15 PCP each);
//   Influence 4, Extra Action,
//   Teleport, Mind Alteration 2, and Mind Reading 4 (Level 6, 21 PCP
//   each); Suppress and Telepathy 5 (Level 7, 28 PCP each); and
//   Influence 5 and Mind Alteration 3 (Level 8, 36 PCP each). Sleep was
//   retired and merged into Influence 3 - it had the same Level 4,
//   10 PCP cost, so no PCP changed; `PsionoData.fromJSON` migrates any
//   stored "sleep" entry forward to "influence3" at the same Level.
//   Daze and Stun were retired at the user's request - inflicting those
//   conditions is now handled elsewhere (they're still curable via
//   Restore's Affliction magnitude, see above); `PsionoData.fromJSON`
//   migrates any stored "daze"/"stun" entry forward to
//   "restore"/"affliction" at Level 2 (3 PCP) - the user's specified
//   replacement ("Restore 2") for both, regardless of which one it was
//   or what Level it had stored, with no detail pre-filled (the
//   Affliction name needs to be typed in by hand afterward, same as the
//   old "createfire" -> "create" migration left its detail blank).
//   Influence 1-5 are five separate, independently selectable Ability
//   Types (not one Type with a sub-tier) because each names a distinct,
//   non-overlapping degree of mental control over a target's mind - from
//   calming him (1) up to the Psionisto directly controlling his
//   deliberate actions (5) - rather than a single effect that scales
//   smoothly with Level the way DR/SR/Hold do.
//   Advantage/Disadvantage last the Psiono's Duration and name one
//   specific skill via `entry.detail` that receives the bonus/penalty.
//   One-Shot Advantage/Disadvantage instead apply to any one Task Check
//   the recipient/target makes - no named skill - and the Psiono ends the
//   instant that Task Check resolves, win or lose. Invisible conceals the
//   target from sight and electromagnetic senses for the Psiono's
//   Duration (sound, touch, and tracks can still reveal him, and he may
//   move freely) - if he attacks, the Attack resolves while he's still
//   invisible, then the effect ends regardless of hit or miss.
//   Detect also names a category via `entry.detail` (e.g. energy, life,
//   traps) - it reveals whether anything in that category is present
//   within the region the Psiono examines. Create names a substance or
//   phenomenon via `entry.detail` (e.g. fire, water, air, light) and
//   produces a small amount of it - what one casting actually produces is
//   defined in the Psiono's own description, not computed here. Dispel
//   targets one active Psiono selected at cast time (not named during
//   construction, so no `entry.detail`) and immediately ends it as though
//   its Duration had expired - anything that Psiono already caused keeps
//   happening on its own (e.g. dispelling Create's flame extinguishes it,
//   but a candle it already lit keeps burning). Open likewise names no
//   construction-time detail - it opens whatever mundane closure (door,
//   hatch, gate, lid, clasp, etc.) is selected when it's cast. Teleport
//   also names no construction-time detail - it instantly moves a
//   creature or object (selected at cast time) to any unoccupied space
//   within the Psiono's Range, with no intervening space traversed.
//   Extra Action grants the recipient 1 additional Combat Action per
//   combat turn for the Psiono's Duration. Suppress names the target's
//   HP or Resolve via `entry.detail` (chosen during construction) -
//   treat the chosen value as 0 for the Psiono's Duration and apply the
//   normal consequences of that (e.g. 0 HP disables/kills as usual, 0
//   Resolve breaks as usual); damage and recovery still track against
//   the actual value underneath, and when the suppression ends, the
//   updated (post-damage/recovery) value applies.
//   Influence 1-5 (target a sentient or non-sentient mind, no
//   `entry.detail`) run from calming the target's fear/anger/agitation
//   (1) up through making him regard the Psionisto as a trusted friend
//   who may still refuse a request (2), obeying one simple command (3,
//   e.g. "Sleep," "Stop," "Come here," "Drop it" - this is where the
//   retired Sleep Type's effect now lives) with the right to resist
//   anything clearly endangering him or turning him against an ally,
//   obeying successive commands even against his own danger/instinct/
//   allies short of certain death (4), to the Psionisto directly
//   controlling his deliberate actions including complex standing
//   orders at the cost of his life (5).
//   Mind Alteration 1-3, Mind Reading 1-4, and Telepathy 1-5 (each a
//   separate selectable Type targeting a Mind, no `entry.detail`) are
//   likewise escalating degrees within their own family rather than one
//   scaling Type: Mind Alteration manipulates a target's dreams/sensory
//   experience (1), blocks his access to specified memories (2), or
//   permanently creates/alters/removes specified memories (3). Mind
//   Reading reveals a target's emotions/general mental state (1), his
//   surface thoughts and emotions (2), probes his deeper thoughts/
//   memories/intentions/motivations (3), or lets the Psionisto
//   experience the target's own sensory perceptions as his own (4).
//   Telepathy projects thoughts/messages/mental images into a target's
//   mind, able to disrupt his attention enough to inflict Daze (1, flavor
//   text only - Daze itself isn't a purchasable Ability, see Restore's
//   Affliction magnitude), establishes two-way mental communication
//   regardless of language, able to overwhelm him enough to inflict Stun
//   likewise as flavor text (2), projects a complete sensory/emotional
//   experience into the target's awareness - sights, sounds, sensations,
//   and emotions together as though he were living through it (3),
//   reaches a sleeping target's mind through his dreams (4), or reaches
//   a deceased target's consciousness (5). A new (3) was inserted into
//   the family at the user's request, renumbering the old (3)/(4) to
//   (4)/(5) - `PsionoData.fromJSON` migrates any stored "telepathy3"/
//   "telepathy4" entry forward to "telepathy4"/"telepathy5" (same Level
//   each, so no PCP changed for either); Telepathy 2 also dropped from
//   Level 4 to Level 3 (10 PCP to 6 PCP), handled by the normal
//   fixed-Level correction since its type key didn't change.
//   Discorporation 1-5 (each a separate selectable Type, fixed at one
//   Level only, applies to the recipient's own Consciousness, no
//   `entry.detail`) are an escalating family letting the recipient
//   project/exist outside his own body: Discorporation 1 (Level 3,
//   6 PCP) projects his consciousness outside his body to observe his
//   surroundings from another perspective; Discorporation 2 (Level 5,
//   15 PCP) lets his consciousness travel independently of his body and
//   pass through physical barriers, unable to interact with the physical
//   world or cast Psionoj while doing so; Discorporation 3 (Level 7,
//   28 PCP) lets him exist independently of his body in an incorporeal
//   state while retaining his Psionika capabilities; Discorporation 4
//   (Level 8, 36 PCP) lets him transfer his consciousness into another
//   living body, displacing its existing consciousness; Discorporation 5
//   (Level 10, 55 PCP) lets his consciousness survive the destruction of
//   his physical body and continue existing independently.
//   Transform 1-5 (each a separate selectable Type, fixed at one Level
//   only, no `entry.detail`) are an escalating family that reshapes or
//   restructures matter: Transform 1 (Level 2, 3 PCP) changes a creature's
//   or object's surface coloration, markings, or texture while preserving
//   its underlying shape; Transform 2 (Level 4, 10 PCP) changes an
//   inorganic material's overall shape while preserving its mass and
//   composition; Transform 3 (Level 5, 15 PCP) changes the shape and
//   proportions of part or all of a living body or other organic
//   material; Transform 4 (Level 7, 28 PCP) alters an inorganic
//   material's microscopic structure or chemical composition; Transform 5
//   (Level 9, 45 PCP) alters the molecular structure of organic compounds
//   or the cellular structure of living tissue.
//
// A Psiono can combine any number of these on one `abilityEntries` array
// (e.g. Combined Shield = DR + SR) -
// confirmed with the user: each entry costs exactly what it costs alone
// (its own triangular cost, or its flat cost for the fixed-Level-only
// uses), and the Ability statistic's total is just the sum of all entries,
// with no limit on how many can be combined and no combination discount.
const FLAT_ABILITY_LEVELS = {
  advantage: 3, disadvantage: 3, oneshotadvantage: 3, oneshotdisadvantage: 3,
  invisible: 3, detect: 2, create: 2, dispel: 3, open: 2,
  influence1: 1, influence2: 2, influence3: 4, influence4: 6,
  influence5: 8, extraaction: 6, suppress: 7, teleport: 6,
  mindalteration1: 4, mindalteration2: 6, mindalteration3: 8,
  mindreading1: 2, mindreading2: 4, mindreading3: 5, mindreading4: 6,
  telepathy1: 2, telepathy2: 3, telepathy3: 4, telepathy4: 5, telepathy5: 7,
  transform1: 2, transform2: 4, transform3: 5, transform4: 7, transform5: 9,
  discorporation1: 3, discorporation2: 5, discorporation3: 7,
  discorporation4: 8, discorporation5: 10,
};
function flatAbilityLevelFor(abilityType) {
  return FLAT_ABILITY_LEVELS[abilityType] || null;
}
// These name a free-text detail (entry.detail) - the skill that receives
// Advantage/Disadvantage, the category Detect looks for, or the substance/
// phenomenon Create produces. The One Shot Advantage/Disadvantage variants
// apply to any Task Check instead, so they don't need one.
const DETAIL_ABILITY_TYPES = ["advantage", "disadvantage", "detect", "create", "suppress"];
function abilityTypeNeedsDetail(abilityType) {
  return DETAIL_ABILITY_TYPES.includes(abilityType);
}
// Per-type prompt for that free-text detail input.
const ABILITY_DETAIL_PLACEHOLDERS = {
  advantage: "Skill that receives the Advantage...",
  disadvantage: "Skill that receives the Disadvantage...",
  detect: "Category to detect (energy, life, traps...)...",
  create: "Substance or phenomenon to create (fire, water, air, light...)...",
  suppress: "HP or Resolve to suppress...",
};
function abilityDetailPlaceholder(abilityType) {
  return ABILITY_DETAIL_PLACEHOLDERS[abilityType] || "";
}
// Restore's "Restore Magnitude" sub-choice (entry.restoreKind) - unlike
// every other Ability Type, Restore's Level-lock (and whether it needs a
// detail field) depends on this second choice, not on `entry.type` alone,
// so it gets its own small set of tables/helpers rather than overloading
// FLAT_ABILITY_LEVELS/DETAIL_ABILITY_TYPES with entries that aren't valid
// `entry.type` values.
const RESTORE_KIND_OPTIONS = [
  { value: "health", label: "Health (magnitude 1-10)" },
  { value: "resolve", label: "Resolve (magnitude 1-10)" },
  { value: "affliction", label: "Affliction (magnitude 2 only)" },
  { value: "sense", label: "Sense (magnitude 4 only)" },
  { value: "limb", label: "Limb (magnitude 6 only)" },
  { value: "life", label: "Life, Temporary (magnitude 8 only)" },
  { value: "lifepermanent", label: "Life, Permanent (magnitude 10 only)" },
];
function restoreKindLabel(restoreKind) {
  const def = RESTORE_KIND_OPTIONS.find((o) => o.value === restoreKind);
  return def ? def.label : restoreKind;
}
const RESTORE_KIND_FIXED_LEVEL = { affliction: 2, sense: 4, limb: 6, life: 8, lifepermanent: 10 };
function restoreKindFixedLevel(restoreKind) {
  return RESTORE_KIND_FIXED_LEVEL[restoreKind] || null;
}
const RESTORE_KIND_NEEDS_DETAIL = ["affliction", "sense"];
function restoreKindNeedsDetail(restoreKind) {
  return RESTORE_KIND_NEEDS_DETAIL.includes(restoreKind);
}
const RESTORE_KIND_DETAIL_PLACEHOLDERS = {
  affliction: "Affliction to end (Daze, Stun, Sleep...)...",
  sense: "Sense to restore (sight, hearing...)...",
};
function restoreKindDetailPlaceholder(restoreKind) {
  return RESTORE_KIND_DETAIL_PLACEHOLDERS[restoreKind] || "";
}
// Entry-aware equivalents of flatAbilityLevelFor()/abilityTypeNeedsDetail()/
// abilityDetailPlaceholder() above - Restore needs the whole entry (for
// `entry.restoreKind`), not just `entry.type`, so these are what callers
// that have a full entry object should use; the Type-only versions above
// stay for anything that only has the type string (e.g. a dropdown with no
// entry context yet).
function entryFixedLevel(entry) {
  if (!entry) return null;
  if (entry.type === "restore") return restoreKindFixedLevel(entry.restoreKind);
  return flatAbilityLevelFor(entry.type);
}
function entryNeedsDetail(entry) {
  if (!entry) return false;
  if (entry.type === "restore") return restoreKindNeedsDetail(entry.restoreKind);
  return abilityTypeNeedsDetail(entry.type);
}
function entryDetailPlaceholder(entry) {
  if (!entry) return "";
  if (entry.type === "restore") return restoreKindDetailPlaceholder(entry.restoreKind);
  return abilityDetailPlaceholder(entry.type);
}
// Move (yd per Combat Action) and Telekinetic Weight (lb) - Levels 0-10,
// same Total PCP column as the triangular cost every other Construction
// Statistic uses, confirmed against the doc's own table.
const ABILITY_MOVE_YARDS = [0, 1, 2, 5, 10, 15, 30, 60, 120, 250, 500];
const ABILITY_TELEKINETIC_WEIGHT_LB = [0, 1, 5, 15, 60, 250, 500, 1000, 2000, 4000, 10000];
// Alphabetized by label (ignoring the "(Level N only)"/"(DR)"/"(SR)"
// suffixes) so the dropdown is easy to scan - order here has no effect
// on cost/behavior, only the option list's on-screen sequence.
// `desc` is a short, level-independent summary shown in the dropdown
// itself (appended to `label`) so the whole Ability list can be skimmed
// without selecting each Type one at a time - see abilityTypeOptionText()
// below. It deliberately doesn't restate the Level/PCP already in `label`.
const ABILITY_TYPE_OPTIONS = [
  { value: "advantage", label: "Advantage (Level 3 only)", desc: "grants 1 Level of Advantage on a named skill" },
  { value: "armorpiercingdr", label: "Armor Piercing (DR)", desc: "reduces target's DR by 1/Level for one attack" },
  { value: "armorpiercingsr", label: "Armor Piercing (SR)", desc: "reduces target's SR by 1/Level for one attack" },
  { value: "create", label: "Create (Level 2 only)", desc: "produces a small amount of a named substance/phenomenon" },
  { value: "healthdamage", label: "Damage Health", desc: "inflicts Health Damage, reduced by DR" },
  { value: "dr", label: "Damage Reduction (DR)", desc: "grants 2 DR/Level vs. Health Damage" },
  { value: "resolvedamage", label: "Damage Resolve", desc: "inflicts Resolve Damage, reduced by SR" },
  { value: "detect", label: "Detect (Level 2 only)", desc: "reveals presence in a named category" },
  { value: "disadvantage", label: "Disadvantage (Level 3 only)", desc: "imposes 1 Level of Disadvantage on a named skill" },
  { value: "discorporation1", label: "Discorporation 1 (Level 3 only)", desc: "projects consciousness outside the body to observe" },
  { value: "discorporation2", label: "Discorporation 2 (Level 5 only)", desc: "consciousness travels independently, passes through barriers" },
  { value: "discorporation3", label: "Discorporation 3 (Level 7 only)", desc: "exists incorporeally while retaining Psionika capabilities" },
  { value: "discorporation4", label: "Discorporation 4 (Level 8 only)", desc: "transfers consciousness into another body, displacing it" },
  { value: "discorporation5", label: "Discorporation 5 (Level 10 only)", desc: "consciousness survives the body's destruction" },
  { value: "dispel", label: "Dispel (Level 3 only)", desc: "ends one active Psiono, chosen at cast time" },
  { value: "extraaction", label: "Extra Action (Level 6 only)", desc: "grants 1 extra Combat Action per turn" },
  { value: "hold", label: "Hold", desc: "restrains target; Hold Strength equals Level" },
  { value: "influence1", label: "Influence 1 (Level 1 only)", desc: "eases fear, anger, or agitation" },
  { value: "influence2", label: "Influence 2 (Level 2 only)", desc: "target regards Psionisto as a trusted friend" },
  { value: "influence3", label: "Influence 3 (Level 4 only)", desc: "target obeys one simple command (e.g. Sleep, Stop)" },
  { value: "influence4", label: "Influence 4 (Level 6 only)", desc: "target obeys successive commands, even against instinct" },
  { value: "influence5", label: "Influence 5 (Level 8 only)", desc: "Psionisto controls target's deliberate actions" },
  { value: "invisible", label: "Invisible (Level 3 only)", desc: "conceals target from sight/EM senses" },
  { value: "mindalteration1", label: "Mind Alteration 1 (Level 4 only)", desc: "manipulates dreams or sensory experience" },
  { value: "mindalteration2", label: "Mind Alteration 2 (Level 6 only)", desc: "blocks access to specified memories" },
  { value: "mindalteration3", label: "Mind Alteration 3 (Level 8 only)", desc: "creates/alters/removes memories permanently" },
  { value: "mindreading1", label: "Mind Reading 1 (Level 2 only)", desc: "reveals emotions and general mental state" },
  { value: "mindreading2", label: "Mind Reading 2 (Level 4 only)", desc: "reveals surface thoughts and emotions" },
  { value: "mindreading3", label: "Mind Reading 3 (Level 5 only)", desc: "probes deeper thoughts, memories, motivations" },
  { value: "mindreading4", label: "Mind Reading 4 (Level 6 only)", desc: "Psionisto experiences target's own senses" },
  { value: "move", label: "Move", desc: "moves target up to the listed distance per Action" },
  { value: "oneshotadvantage", label: "One Shot Advantage (Level 3 only)", desc: "grants 1 Level of Advantage, one Task Check only" },
  { value: "oneshotdisadvantage", label: "One Shot Disadvantage (Level 3 only)", desc: "imposes 1 Level of Disadvantage, one Task Check only" },
  { value: "open", label: "Open (Level 2 only)", desc: "opens one mundane closure, chosen at cast time" },
  { value: "restore", label: "Restore", desc: "choose Health/Resolve/Affliction/Sense/Limb/Life below" },
  { value: "sr", label: "Stress Reduction (SR)", desc: "grants 1 SR/Level vs. Resolve Damage (2x if Stationary)" },
  { value: "suppress", label: "Suppress (Level 7 only)", desc: "treats named HP or Resolve as 0 for Duration" },
  { value: "telekineticweight", label: "Telekinetic Weight", desc: "lifts/moves up to the listed weight" },
  { value: "telepathy1", label: "Telepathy 1 (Level 2 only)", desc: "projects thoughts/messages/images into target's mind; can inflict Daze" },
  { value: "telepathy2", label: "Telepathy 2 (Level 3 only)", desc: "two-way mental communication regardless of language; can inflict Stun" },
  { value: "telepathy3", label: "Telepathy 3 (Level 4 only)", desc: "projects a complete sensory/emotional experience into target's mind" },
  { value: "telepathy4", label: "Telepathy 4 (Level 5 only)", desc: "reaches a sleeping target through his dreams" },
  { value: "telepathy5", label: "Telepathy 5 (Level 7 only)", desc: "reaches a deceased target's consciousness" },
  { value: "teleport", label: "Teleport (Level 6 only)", desc: "instantly moves target within Range, chosen at cast time" },
  { value: "transform1", label: "Transform 1 (Level 2 only)", desc: "changes a surface's coloration, markings, or texture" },
  { value: "transform2", label: "Transform 2 (Level 4 only)", desc: "changes inorganic material's shape, same mass/composition" },
  { value: "transform3", label: "Transform 3 (Level 5 only)", desc: "changes shape/proportions of a living body or organic material" },
  { value: "transform4", label: "Transform 4 (Level 7 only)", desc: "alters inorganic material's microstructure or chemistry" },
  { value: "transform5", label: "Transform 5 (Level 9 only)", desc: "alters organic compounds'/tissue's molecular/cellular structure" },
];
function abilityTypeLabel(abilityType) {
  const def = ABILITY_TYPE_OPTIONS.find((o) => o.value === abilityType);
  return def ? def.label.replace(/ \(Level \d+ only\)$/, "") : abilityType;
}
// Dropdown option text: label + short description, for skimming the whole
// Ability Type list without selecting each one - see ABILITY_TYPE_OPTIONS.
function abilityTypeOptionText(abilityType) {
  const def = ABILITY_TYPE_OPTIONS.find((o) => o.value === abilityType);
  if (!def) return abilityType;
  return def.desc ? `${def.label} - ${def.desc}` : def.label;
}
function abilityShortLabel(level, abilityType, restoreKind) {
  const n = Math.max(0, Math.min(10, Number(level) || 0));
  // Always spell out "Level N" rather than a bare number - this string is
  // used verbatim as a dropdown option's text (abilityEntryRowHTML in
  // app.js) as well as in the combined entry display below, and a bare
  // number followed by a dash-separated value (e.g. "3 - 10 yd") reads as
  // a range instead of "Level 3, 10 yd" - confirmed confusing, same fix
  // applied to every other Level dropdown in app.js.
  // DR grants 2 points per Ability Level (not 1) per the doc's Ability
  // table - the recipient gets the full listed amount on a successful,
  // aware Dodge/Parry, otherwise half (Help-tab text only, not computed).
  if (abilityType === "dr") return `Level ${n} (+${n * 2} DR)`;
  if (abilityType === "sr") return `Level ${n} (+${n} SR)`;
  if (abilityType === "restore") {
    if (restoreKind === "health") return `Level ${n} (restores ${n} Health)`;
    if (restoreKind === "resolve") return `Level ${n} (restores ${n} Resolve)`;
    if (restoreKind === "affliction") return n === 2 ? `Level ${n} (ends one affliction)` : `Level ${n}`;
    if (restoreKind === "sense") return n === 4 ? `Level ${n} (restores one sense)` : `Level ${n}`;
    if (restoreKind === "limb") return n === 6 ? `Level ${n} (regrows/restores one limb)` : `Level ${n}`;
    if (restoreKind === "life") return n === 8 ? `Level ${n} (returns target to life, 1 Health - temporary)` : `Level ${n}`;
    if (restoreKind === "lifepermanent") return n === 10 ? `Level ${n} (returns target to life, 1 Health - permanent)` : `Level ${n}`;
    return `Level ${n}`;
  }
  if (abilityType === "healthdamage") return `Level ${n} (inflicts ${n} Health Damage, reduced by DR)`;
  if (abilityType === "resolvedamage") return `Level ${n} (inflicts ${n} Resolve Damage, reduced by SR)`;
  if (abilityType === "armorpiercingdr") return `Level ${n} (reduces target's DR by ${n}, min 0, for this attack)`;
  if (abilityType === "armorpiercingsr") return `Level ${n} (reduces target's SR by ${n}, min 0, for this attack)`;
  if (abilityType === "move") return `Level ${n} (moves target ${ABILITY_MOVE_YARDS[n]} yd/Action)`;
  if (abilityType === "telekineticweight") return `Level ${n} (lifts/moves ${ABILITY_TELEKINETIC_WEIGHT_LB[n].toLocaleString()} lb)`;
  if (abilityType === "advantage") return n === 3 ? `Level ${n} (grants 1 Level of Advantage)` : `Level ${n}`;
  if (abilityType === "disadvantage") return n === 3 ? `Level ${n} (imposes 1 Level of Disadvantage)` : `Level ${n}`;
  if (abilityType === "discorporation1") return n === 3 ? `Level ${n} (projects consciousness outside the body to observe)` : `Level ${n}`;
  if (abilityType === "discorporation2") return n === 5 ? `Level ${n} (consciousness travels independently, passes through barriers)` : `Level ${n}`;
  if (abilityType === "discorporation3") return n === 7 ? `Level ${n} (exists incorporeally, retains Psionika capabilities)` : `Level ${n}`;
  if (abilityType === "discorporation4") return n === 8 ? `Level ${n} (transfers consciousness into another body)` : `Level ${n}`;
  if (abilityType === "discorporation5") return n === 10 ? `Level ${n} (consciousness survives the body's destruction)` : `Level ${n}`;
  if (abilityType === "oneshotadvantage") return n === 3 ? `Level ${n} (grants 1 Level of Advantage, one Task Check only)` : `Level ${n}`;
  if (abilityType === "oneshotdisadvantage") return n === 3 ? `Level ${n} (imposes 1 Level of Disadvantage, one Task Check only)` : `Level ${n}`;
  if (abilityType === "invisible") return n === 3 ? `Level ${n} (grants Invisibility)` : `Level ${n}`;
  if (abilityType === "extraaction") return n === 6 ? `Level ${n} (grants 1 extra Combat Action/turn)` : `Level ${n}`;
  if (abilityType === "suppress") return n === 7 ? `Level ${n} (treats chosen HP or Resolve as 0)` : `Level ${n}`;
  if (abilityType === "influence1") return n === 1 ? `Level ${n} (eases fear/anger/agitation)` : `Level ${n}`;
  if (abilityType === "influence2") return n === 2 ? `Level ${n} (target regards Psionisto as a trusted friend)` : `Level ${n}`;
  if (abilityType === "influence3") return n === 4 ? `Level ${n} (target obeys one simple command, e.g. Sleep/Stop)` : `Level ${n}`;
  if (abilityType === "influence4") return n === 6 ? `Level ${n} (target obeys successive commands, even against instinct)` : `Level ${n}`;
  if (abilityType === "influence5") return n === 8 ? `Level ${n} (Psionisto controls target's deliberate actions)` : `Level ${n}`;
  if (abilityType === "detect") return n === 2 ? `Level ${n} (reveals presence in one category)` : `Level ${n}`;
  if (abilityType === "create") return n === 2 ? `Level ${n} (produces a small amount of one substance/phenomenon)` : `Level ${n}`;
  if (abilityType === "open") return n === 2 ? `Level ${n} (opens one mundane closure)` : `Level ${n}`;
  if (abilityType === "teleport") return n === 6 ? `Level ${n} (teleports target within Range)` : `Level ${n}`;
  if (abilityType === "dispel") return n === 3 ? `Level ${n} (ends one active Psiono)` : `Level ${n}`;
  if (abilityType === "hold") return `Level ${n} (Hold Strength ${n})`;
  if (abilityType === "mindalteration1") return n === 4 ? `Level ${n} (manipulates dreams/sensory experience)` : `Level ${n}`;
  if (abilityType === "mindalteration2") return n === 6 ? `Level ${n} (blocks access to specified memories)` : `Level ${n}`;
  if (abilityType === "mindalteration3") return n === 8 ? `Level ${n} (creates/alters/removes memories permanently)` : `Level ${n}`;
  if (abilityType === "mindreading1") return n === 2 ? `Level ${n} (reveals emotions/general mental state)` : `Level ${n}`;
  if (abilityType === "mindreading2") return n === 4 ? `Level ${n} (reveals surface thoughts and emotions)` : `Level ${n}`;
  if (abilityType === "mindreading3") return n === 5 ? `Level ${n} (probes deeper thoughts/memories/motivations)` : `Level ${n}`;
  if (abilityType === "mindreading4") return n === 6 ? `Level ${n} (Psionisto experiences target's own senses)` : `Level ${n}`;
  if (abilityType === "telepathy1") return n === 2 ? `Level ${n} (projects thoughts/messages/images; can inflict Daze)` : `Level ${n}`;
  if (abilityType === "telepathy2") return n === 3 ? `Level ${n} (two-way mental communication; can inflict Stun)` : `Level ${n}`;
  if (abilityType === "telepathy3") return n === 4 ? `Level ${n} (projects a complete sensory/emotional experience)` : `Level ${n}`;
  if (abilityType === "telepathy4") return n === 5 ? `Level ${n} (reaches a sleeping target through his dreams)` : `Level ${n}`;
  if (abilityType === "telepathy5") return n === 7 ? `Level ${n} (reaches a deceased target's consciousness)` : `Level ${n}`;
  if (abilityType === "transform1") return n === 2 ? `Level ${n} (changes surface coloration/markings/texture)` : `Level ${n}`;
  if (abilityType === "transform2") return n === 4 ? `Level ${n} (changes inorganic material's shape, same mass/composition)` : `Level ${n}`;
  if (abilityType === "transform3") return n === 5 ? `Level ${n} (changes shape/proportions of organic material)` : `Level ${n}`;
  if (abilityType === "transform4") return n === 7 ? `Level ${n} (alters inorganic material's microstructure/chemistry)` : `Level ${n}`;
  if (abilityType === "transform5") return n === 9 ? `Level ${n} (alters organic/tissue molecular/cellular structure)` : `Level ${n}`;
  return `Level ${n}`;
}
function abilityEntryDisplay(entry) {
  const base = abilityShortLabel(entry.level, entry.type, entry.restoreKind);
  const detail = entryNeedsDetail(entry) && entry.detail && entry.detail.trim();
  return detail ? `${base} on ${entry.detail.trim()}` : base;
}

// ---------------------------------------------------------------------------
// Resolve Cost - separate from PCP entirely (PCP sets what the Psiono CAN
// do; Resolve is the mental effort to cast it, spent on the attempt whether
// it succeeds or fails). Base = Psiono Tier only - it does NOT scale with
// DR/SR (or any other Ability Type/Level): confirmed with the user that an
// earlier doc draft's "+3 Resolve per point of DR/SR" add-on is retracted,
// so DR/SR's PCP cost is the normal triangular cost like any other
// Construction Statistic (1 DR = 1 PCP, 2 DR = 3 PCP, 3 DR = 6 PCP, etc.)
// with no separate Resolve-side scaling.
// The doc's other additions - paying extra Resolve at cast time for bonus
// Health/Resolve Damage, or to restore Health/Resolve - are per-casting
// GM-table choices with "no upper limit beyond available Resolve" and no
// effect on PCP/Tier, so they aren't build-time fields here; see the Help
// tab for that reference text, same treatment as Bypassing DR/SR.
// ---------------------------------------------------------------------------
function resolveCostFor(build) {
  return Math.max(1, Math.min(5, Number(build.psionoTier) || 1));
}

// ---------------------------------------------------------------------------
// Full computation for one Psiono build. Each Construction Statistic is
// triangulated independently, then summed - NOT summed-then-triangulated
// like the old system (confirmed against the doc's Psychic Missile example).
// ---------------------------------------------------------------------------
function computePsionoCreation(build) {
  const abilityEntries = Array.isArray(build.abilityEntries) ? build.abilityEntries : [];
  const abilityCost = abilityEntries.reduce((sum, e) => sum + triangularCost(e.level), 0);
  const baseRangeCost = triangularCost(build.baseRangeLevel);
  const durationCost = build.durationConcentration ? 0 : triangularCost(build.durationLevel);
  const targetsCost = triangularCost(build.targetsLevel);
  const areaCost = build.areaShape ? triangularCost(build.areaLevel) : 0;

  const totalCost = abilityCost + baseRangeCost + durationCost + targetsCost + areaCost;
  const castingTimeMinLevel = minCastingTimeLevel(build.areaShape, build.areaLevel);
  const castingTimeLevelEffective = Math.max(Number(build.castingTimeLevel) || 0, castingTimeMinLevel);
  const castingTimeRefund = castingTimeRefundFor(castingTimeLevelEffective, castingTimeMinLevel);
  const refund = (build.lineOfSightOnly ? LINE_OF_SIGHT_ONLY_REFUND : 0) + (build.opposed ? OPPOSED_REFUND : 0) + (build.eyeLock ? EYE_LOCK_REFUND : 0) + (build.backlash ? BACKLASH_REFUND : 0) + castingTimeRefund;
  const netCost = Math.max(0, totalCost - refund);

  const pcpBudget = pcpBudgetForTier(build.psionoTier);
  const overBudget = netCost > pcpBudget;
  const resolveCost = resolveCostFor(build);

  return {
    abilityCost, baseRangeCost, durationCost, targetsCost, areaCost,
    totalCost, refund, netCost,
    castingTimeLevelEffective, castingTimeRefund,
    pcpBudget, overBudget, resolveCost,
  };
}
