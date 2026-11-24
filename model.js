// Calculation core for the Warp Space Psionoj Builder (WSPB). One document =
// one custom Psiono. Mirrors the structure of WSHB/WSVB's model.js: a
// single data class with plain fields the UI binds to directly, plus
// getters for derived/computed values. Full breaking rewrite to match the
// Domain / Operations / Construction Statistics system in
// "Warp Space Psionikaj v2.docx" - see data.js for the tables/formulas.

function generateId() {
  return "p-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 10);
}

class PsionoData {
  constructor() {
    this.dirty = false;
    this.id = generateId();
    this.fileName = "";

    this.name = "";
    this.description = "";

    // Classification - no PCP cost.
    this.domain = "aegistics";
    this.operations = []; // array of PSIONO_OPERATIONS keys, any number
    this.psionoTier = 1;  // 1-5, sets the PCP budget (Tier x 10)

    // Construction Statistics - each independently Level 0-10, each
    // triangulated separately (see computePsionoCreation).
    this.potencyLevel = 0;
    this.potencyProtectionType = ""; // "" | "dr" | "sr" - only meaningful for protective uses
    this.potencyNote = "";           // free-text: what each level provides for this build
    this.baseRangeLevel = 0;
    this.durationLevel = 0;
    this.targetsLevel = 0;
    this.areaShape = "";             // "" | "sphere" | "hemisphere" | "cone" | "cylinder"
    this.areaLevel = 0;
    this.healthDamageLevel = 0;
    this.resolveDamageLevel = 0;

    // Limitations.
    this.maintenanceLevel = 0; // 0-3 Actions per Turn, PCP refund = same number

    // Casting Time is not a purchased statistic - optional override note
    // for "Special" cases; otherwise computed from whether Area was bought.
    this.castingTimeNote = "";
  }

  get psionoTitle() { return this.name || "Unnamed Psiono"; }

  get domainDef() { return getDomainDef(this.domain); }

  get stats() { return computePsionoCreation(this); }

  get displayOperations() {
    if (!this.operations || this.operations.length === 0) return "None";
    return this.operations.map((k) => (getOperationDef(k) || {}).name || k).join(", ");
  }

  get displayBaseRange() { return displayBaseRange(this.baseRangeLevel); }
  get displayDuration() { return displayDuration(this.durationLevel); }
  get displayTargets() { return displayTargets(this.targetsLevel); }
  get displayArea() { return displayArea(this.areaShape, this.areaLevel); }

  get displayPotency() {
    if (!this.potencyLevel) return "None";
    const type = this.potencyProtectionType === "dr" ? " (+" + this.potencyLevel + " DR)"
      : this.potencyProtectionType === "sr" ? " (+" + this.potencyLevel + " SR)"
      : "";
    const note = this.potencyNote.trim() ? ` - ${this.potencyNote.trim()}` : "";
    return `Level ${this.potencyLevel}${type}${note}`;
  }

  get displayCastingTime() {
    return this.castingTimeNote.trim() || defaultCastingTime(this.areaShape, this.areaLevel);
  }

  toJSON() {
    return { ...this };
  }

  static fromJSON(data) {
    const p = new PsionoData();
    Object.assign(p, data);
    if (!p.id) p.id = generateId();
    if (!Array.isArray(p.operations)) p.operations = [];
    return p;
  }

  static createNew() {
    return new PsionoData();
  }

  clone() {
    const copy = PsionoData.fromJSON(JSON.parse(JSON.stringify(this.toJSON())));
    copy.id = generateId();
    copy.fileName = "";
    copy.dirty = true;
    copy.name = this.name ? `${this.name} (Copy)` : "";
    return copy;
  }
}
