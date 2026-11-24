// Repository data for the Warp Space Psionoj Builder (WSPB) - a standalone
// homebrew Psiono creation tool. See "Warp Space Psionikaj v2.docx" (project
// root) for the full derivation of these tables and formulas. This is a full
// breaking rewrite of the old Base Effect / Modifier model: a Psiono is now
// built from a Domain (classification only, no cost), any number of
// Operations (descriptive tags, no cost), a Psiono Tier (1-5, sets the PCP
// budget), and independent Construction Statistics (each separately leveled
// 0-10, each costed on the same triangular table, then summed), minus any
// Limitations refund (Maintenance).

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
// Operations - any number per Psiono, descriptive tags only (no PCP cost;
// the doc explicitly leaves "do Operations impose cost" as an open question,
// so they cost nothing here until/unless that's resolved).
// ---------------------------------------------------------------------------
const PSIONO_OPERATIONS = [
  { key: "perceive", name: "Perceive", desc: "Acquire information beyond ordinary senses." },
  { key: "project", name: "Project", desc: "Transmit thoughts, sensations, or energy." },
  { key: "influence", name: "Influence", desc: "Alter thoughts, behavior, or physical processes." },
  { key: "manipulate", name: "Manipulate", desc: "Move, control, or redirect existing phenomena." },
  { key: "generate", name: "Generate", desc: "Produce a new effect." },
  { key: "transform", name: "Transform", desc: "Change the nature or properties of something." },
  { key: "shield", name: "Shield", desc: "Prevent, resist, or suppress an effect." },
];
function getOperationDef(key) {
  return PSIONO_OPERATIONS.find((o) => o.key === key) || null;
}

// ---------------------------------------------------------------------------
// PCP Budget by Psiono Tier (1-5): Budget = Tier x 10.
// ---------------------------------------------------------------------------
function pcpBudgetForTier(tier) {
  return Math.max(1, Math.min(5, Number(tier) || 1)) * 10;
}

// ---------------------------------------------------------------------------
// Triangular PCP cost - every Construction Statistic (Potency, Base Range,
// Duration, Targets, Area, Health Damage, Resolve Damage) uses this same
// table, confirmed by the doc's worked Psychic Missile example (Health
// Damage 3 = 6 PCP, Range Level 2 = 3 PCP, Targets Level 1 = 1 PCP, summed
// to a 10 PCP total) rather than one combined tier-sum like the old system.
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

// ---------------------------------------------------------------------------
// Duration
// ---------------------------------------------------------------------------
const PSIONO_DURATION_LABELS = [
  "Instantaneous",
  "1 combat turn (5 seconds)",
  "3 combat turns (15 seconds)",
  "10 combat turns (50 seconds)",
  "3 minutes",
  "10 minutes",
  "1 hour",
  "6 hours",
  "1 day",
  "1 week",
  "1 month",
];
function displayDuration(level) {
  return PSIONO_DURATION_LABELS[Math.max(0, Math.min(10, Number(level) || 0))];
}

// ---------------------------------------------------------------------------
// Targets
// ---------------------------------------------------------------------------
const PSIONO_TARGETS_MAX = [0, 1, 3, 6, 10, 15, 20, 30, 40, 50, 100];
function displayTargets(level) {
  return PSIONO_TARGETS_MAX[Math.max(0, Math.min(10, Number(level) || 0))];
}

// ---------------------------------------------------------------------------
// Area - choose a shape; all shapes cost the same PCP at a given level, only
// the resulting size differs. Table gives final distances (yards), shape
// bonuses already applied.
// ---------------------------------------------------------------------------
const PSIONO_AREA_SHAPES = [
  { key: "sphere", label: "Sphere", unit: "radius" },
  { key: "hemisphere", label: "Hemisphere", unit: "radius" },
  { key: "cone", label: "45° Cone", unit: "reach" },
  { key: "cylinder", label: "Cylindrical Ray", unit: "reach" },
];
const PSIONO_AREA_SIZES = {
  //            sphere  hemisphere  cone  cylinder
  0: [0, 0, 0, 0],
  1: [1, 2, 3, 4],
  2: [3, 5, 6, 7],
  3: [6, 9, 10, 11],
  4: [10, 14, 15, 16],
  5: [15, 20, 21, 22],
  6: [20, 26, 27, 28],
  7: [30, 37, 38, 39],
  8: [40, 48, 49, 50],
  9: [50, 59, 60, 61],
  10: [100, 110, 111, 112],
};
function getAreaShapeDef(key) {
  return PSIONO_AREA_SHAPES.find((s) => s.key === key) || null;
}
function displayArea(shapeKey, level) {
  const shape = getAreaShapeDef(shapeKey);
  if (!shape) return "None";
  const idx = PSIONO_AREA_SHAPES.indexOf(shape);
  const size = PSIONO_AREA_SIZES[Math.max(0, Math.min(10, Number(level) || 0))][idx];
  return `${shape.label}, ${size} yd ${shape.unit}`;
}

// ---------------------------------------------------------------------------
// Maintenance (Limitation) - Actions per Turn 0-3, PCP refund = same number.
// Only applies once Duration extends beyond the first turn (Duration Level
// >= 2); a Psiono lasting one turn or less gets no Maintenance refund.
// ---------------------------------------------------------------------------
function maintenanceRefund(maintenanceLevel, durationLevel) {
  if (Number(durationLevel) < 2) return 0;
  return Math.max(0, Math.min(3, Number(maintenanceLevel) || 0));
}

// ---------------------------------------------------------------------------
// Casting Time - not a purchased Construction Statistic. Normally 1 combat
// turn; 2 combat turns if an Area of Effect was purchased. A free-text note
// can override this for "Special" cases the doc leaves to be assigned
// individually.
// ---------------------------------------------------------------------------
function defaultCastingTime(areaShapeKey, areaLevel) {
  const hasArea = !!areaShapeKey && Number(areaLevel) > 0;
  return hasArea ? "2 combat turns (Area of Effect)" : "1 combat turn";
}

// ---------------------------------------------------------------------------
// Full computation for one Psiono build. Each Construction Statistic is
// triangulated independently, then summed - NOT summed-then-triangulated
// like the old system (confirmed against the doc's Psychic Missile example).
// ---------------------------------------------------------------------------
function computePsionoCreation(build) {
  const potencyCost = triangularCost(build.potencyLevel);
  const baseRangeCost = triangularCost(build.baseRangeLevel);
  const durationCost = triangularCost(build.durationLevel);
  const targetsCost = triangularCost(build.targetsLevel);
  const areaCost = build.areaShape ? triangularCost(build.areaLevel) : 0;
  const healthDamageCost = triangularCost(build.healthDamageLevel);
  const resolveDamageCost = triangularCost(build.resolveDamageLevel);

  const totalCost = potencyCost + baseRangeCost + durationCost + targetsCost + areaCost + healthDamageCost + resolveDamageCost;
  const refund = maintenanceRefund(build.maintenanceLevel, build.durationLevel);
  const netCost = Math.max(0, totalCost - refund);

  const pcpBudget = pcpBudgetForTier(build.psionoTier);
  const overBudget = netCost > pcpBudget;
  const resolveCost = Math.max(1, Math.min(5, Number(build.psionoTier) || 1));

  return {
    potencyCost, baseRangeCost, durationCost, targetsCost, areaCost,
    healthDamageCost, resolveDamageCost, totalCost, refund, netCost,
    pcpBudget, overBudget, resolveCost,
  };
}
